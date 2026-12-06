//! Distribución de gastos entre lotes/productos (port de `src/domain/allocation.ts`).
//!
//! Método del «mayor resto» a nivel centavo: cada destino recibe su parte truncada al centavo y
//! los centavos residuales van a los destinos con mayor fracción descartada (desempate estable
//! por orden de entrada). La suma de las partes es SIEMPRE exactamente el importe del gasto.

use serde::Serialize;

use crate::money::{Dec, MONEY_SCALE, Rounding, sum};

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum AllocationMethod {
    Units,
    Value,
    Weight,
    Volume,
    Percent,
    Amount,
}
crate::from_json_enum!(AllocationMethod { Units = "units", Value = "value", Weight = "weight", Volume = "volume", Percent = "percent", Amount = "amount" });

#[derive(Clone, Debug)]
pub struct AllocationTarget {
    pub key: String,
    /// Base de distribución: unidades, valor, peso o volumen totales del destino.
    pub basis: Dec,
    pub percent: Dec,
    pub amount: Dec,
}
crate::from_json!(AllocationTarget {
    key: "key",
    basis: "basis",
    percent: "percent",
    amount: "amount"
});

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Share {
    pub key: String,
    /// Importe con 2 decimales fijos.
    pub amount: String,
}

/// Reparte `total` en proporción a `weights` con el método del mayor resto.
pub fn largest_remainder(total: &Dec, weights: &[Dec]) -> Result<Vec<Dec>, String> {
    let unit = Dec::pow10(-(MONEY_SCALE as i64)); // 0.01
    let total_weight = sum(weights);
    if !total_weight.is_positive() {
        return Err("La base de distribución total debe ser mayor que cero".into());
    }
    let raw: Vec<Dec> = weights
        .iter()
        .map(|w| total.mul(w).div(&total_weight).expect("peso total positivo"))
        .collect();
    let mut floored: Vec<Dec> = raw.iter().map(|r| r.round_with(MONEY_SCALE, Rounding::Down)).collect();
    let mut remainder = total.sub(&sum(&floored));
    let mut order: Vec<(usize, Dec)> = raw.iter().enumerate().map(|(i, r)| (i, r.sub(&floored[i]))).collect();
    // sort estable: mayor fracción primero; a igual fracción, orden de entrada.
    order.sort_by(|a, b| b.1.cmp(&a.1).then(a.0.cmp(&b.0)));
    let mut k = 0;
    while remainder >= unit && !order.is_empty() {
        let idx = order[k % order.len()].0;
        floored[idx] = floored[idx].add(&unit);
        remainder = remainder.sub(&unit);
        k += 1;
    }
    Ok(floored)
}

/// Igual que `allocate` en TS. `total_amount` llega como texto porque un importe inválido es un
/// error de validación («Importe inválido.»), no una excepción.
pub fn allocate(total_amount: &str, method: AllocationMethod, targets: &[AllocationTarget]) -> Result<Vec<Share>, String> {
    if targets.is_empty() {
        return Err("Elegí al menos un destino para el gasto.".into());
    }
    let mut keys = std::collections::HashSet::new();
    if !targets.iter().all(|t| keys.insert(t.key.as_str())) {
        return Err("Hay destinos repetidos.".into());
    }
    let total = match crate::money::d(Some(total_amount)) {
        Ok(v) => v.round(MONEY_SCALE),
        Err(_) => return Err("Importe inválido.".into()),
    };
    if !total.is_positive() {
        return Err("El importe del gasto debe ser mayor que cero.".into());
    }
    let shares = |parts: Vec<Dec>| -> Vec<Share> {
        targets
            .iter()
            .zip(parts)
            .map(|(t, p)| Share {
                key: t.key.clone(),
                amount: p.to_fixed(MONEY_SCALE),
            })
            .collect()
    };

    if method == AllocationMethod::Amount {
        let amounts: Vec<Dec> = targets.iter().map(|t| t.amount.clone()).collect();
        if amounts.iter().any(Dec::is_negative) {
            return Err("Los importes no pueden ser negativos.".into());
        }
        let s = sum(&amounts);
        if s != total {
            return Err(format!(
                "Los importes suman {} y deben sumar exactamente {}.",
                s.to_fixed(2),
                total.to_fixed(2)
            ));
        }
        return Ok(shares(amounts));
    }

    let weights: Vec<Dec> = if method == AllocationMethod::Percent {
        let w: Vec<Dec> = targets.iter().map(|t| t.percent.clone()).collect();
        if w.iter().any(Dec::is_negative) {
            return Err("Los porcentajes no pueden ser negativos.".into());
        }
        let s = sum(&w);
        if s != Dec::from_i64(100) {
            return Err(format!("Los porcentajes suman {s} % y deben sumar 100 %."));
        }
        w
    } else {
        let w: Vec<Dec> = targets.iter().map(|t| t.basis.clone()).collect();
        if w.iter().any(Dec::is_negative) {
            return Err("La base de distribución no puede ser negativa.".into());
        }
        if !sum(&w).is_positive() {
            let what = match method {
                AllocationMethod::Units => "unidades",
                AllocationMethod::Value => "valor de compra",
                AllocationMethod::Weight => "peso",
                _ => "volumen",
            };
            return Err(format!("No hay {what} cargado en los destinos elegidos para distribuir."));
        }
        w
    };
    Ok(shares(largest_remainder(&total, &weights)?))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn t(key: &str, basis: &str) -> AllocationTarget {
        AllocationTarget {
            key: key.into(),
            basis: basis.parse().unwrap(),
            percent: Dec::zero(),
            amount: Dec::zero(),
        }
    }

    #[test]
    fn suma_exacta_con_mayor_resto() {
        let r = allocate("100", AllocationMethod::Units, &[t("a", "1"), t("b", "1"), t("c", "1")]).unwrap();
        let amounts: Vec<&str> = r.iter().map(|s| s.amount.as_str()).collect();
        assert_eq!(amounts, ["33.34", "33.33", "33.33"]);
    }

    #[test]
    fn errores_de_validacion() {
        assert_eq!(
            allocate("100", AllocationMethod::Units, &[]).unwrap_err(),
            "Elegí al menos un destino para el gasto."
        );
        assert_eq!(
            allocate("x", AllocationMethod::Units, &[t("a", "1")]).unwrap_err(),
            "Importe inválido."
        );
        assert_eq!(
            allocate("0", AllocationMethod::Units, &[t("a", "1")]).unwrap_err(),
            "El importe del gasto debe ser mayor que cero."
        );
        assert_eq!(
            allocate("10", AllocationMethod::Weight, &[t("a", "0")]).unwrap_err(),
            "No hay peso cargado en los destinos elegidos para distribuir."
        );
        assert_eq!(
            allocate("10", AllocationMethod::Units, &[t("a", "1"), t("a", "2")]).unwrap_err(),
            "Hay destinos repetidos."
        );
    }
}
