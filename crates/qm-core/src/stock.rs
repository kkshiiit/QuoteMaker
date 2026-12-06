//! Stock por producto y variante (port de la aritmética de `src/domain/stock.ts`).
//!
//! El saldo nunca se guarda: es la suma de movimientos inmutables. Las claves son
//! `productoId|varianteId` y los mapas conservan el orden de inserción (como `Map` de JS).
//! Los textos (etiquetas de variantes, colores, talles) siguen en TypeScript.

use std::collections::HashMap;

use serde::Serialize;

use crate::js::OrderedMap;
use crate::money::{Dec, MONEY_SCALE, ParseDecError, Rounding, d};
use crate::sales::sale_counts;

pub fn stock_key(product_id: &str, variant_id: &str) -> String {
    format!("{product_id}|{variant_id}")
}

fn whole(v: &Dec) -> Dec {
    v.round_with(0, Rounding::Down)
}

/// Cantidades enteras (unidades) con signo: trunca hacia el cero.
pub fn to_qty(v: &Dec) -> String {
    v.round_with(0, Rounding::Down).to_fixed(0)
}

#[derive(Clone, Debug, Default)]
pub struct MoveIn {
    pub product_id: String,
    pub variant_id: Option<String>,
    pub qty: Dec,
}
crate::from_json!(MoveIn {
    product_id: "productId",
    variant_id: "variantId",
    qty: "qty"
});

/// Saldos por clave, en orden de primera aparición.
pub fn stock_balances(moves: &[MoveIn]) -> Vec<(String, String)> {
    let mut m: OrderedMap<Dec> = OrderedMap::default();
    for mv in moves {
        let k = stock_key(&mv.product_id, mv.variant_id.as_deref().unwrap_or(""));
        let next = m.get(&k).cloned().unwrap_or_default().add(&mv.qty);
        m.set(k, whole(&next));
    }
    m.into_entries().into_iter().map(|(k, v)| (k, v.to_fixed(0))).collect()
}

#[derive(Clone, Debug, Default)]
pub struct ProductStockIn {
    pub product_id: String,
    pub low_stock_at: Option<String>,
    pub variant_ids: Vec<String>,
    /// Sólo hace falta pasar los saldos de este producto (el resto se ignora).
    pub balances: Vec<(String, String)>,
}
crate::from_json!(ProductStockIn {
    product_id: "productId",
    low_stock_at: "lowStockAt",
    variant_ids: "variantIds",
    balances: "balances"
});

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StockLine {
    pub variant_id: String,
    /// Tal como está en el mapa de saldos (o "0").
    pub qty: String,
    pub low: bool,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct ProductStock {
    pub lines: Vec<StockLine>,
    pub total: String,
    pub low: bool,
}

/// Stock de un producto: una línea por variante (o una sola si no tiene) + total.
pub fn product_stock(p: &ProductStockIn) -> Result<ProductStock, ParseDecError> {
    let threshold = match p.low_stock_at.as_deref() {
        None | Some("") => None,
        Some(v) => Some(v.parse::<Dec>()?),
    };
    let balances: HashMap<&str, &str> = p.balances.iter().map(|(k, v)| (k.as_str(), v.as_str())).collect();
    let is_low = |qty: &Dec| threshold.as_ref().is_some_and(|t| qty <= t);
    let mut lines = Vec::with_capacity(p.variant_ids.len().max(1));
    if p.variant_ids.is_empty() {
        let qty = balances.get(stock_key(&p.product_id, "").as_str()).copied().unwrap_or("0");
        lines.push(StockLine {
            variant_id: String::new(),
            qty: qty.to_string(),
            low: false,
        });
    } else {
        for v in &p.variant_ids {
            let qty = balances.get(stock_key(&p.product_id, v).as_str()).copied().unwrap_or("0");
            lines.push(StockLine {
                variant_id: v.clone(),
                qty: qty.to_string(),
                low: is_low(&d(Some(qty))?),
            });
        }
    }
    // Movimientos de variantes ya borradas: se suman al total para no «perder» unidades.
    let prefix = format!("{}|", p.product_id);
    let mut total = Dec::zero();
    for (k, q) in &p.balances {
        if k.starts_with(&prefix) {
            total = total.add(&d(Some(q))?);
        }
    }
    let total = whole(&total);
    if p.variant_ids.is_empty() {
        lines[0].low = is_low(&total);
    }
    Ok(ProductStock {
        low: lines.iter().any(|l| l.low),
        lines,
        total: total.to_fixed(0),
    })
}

/// Cantidad a registrar para que el saldo pase de `current` a `target` (ajuste por conteo).
pub fn adjustment_delta(current: &Dec, target: &Dec) -> String {
    to_qty(&target.sub(current))
}

#[derive(Clone, Debug, Default)]
pub struct StockItemIn {
    pub product_id: String,
    pub variant_id: Option<String>,
    pub quantity: Dec,
}
crate::from_json!(StockItemIn {
    product_id: "productId",
    variant_id: "variantId",
    quantity: "quantity"
});

#[derive(Clone, Debug, Default)]
pub struct SaleStockIn {
    pub status: Option<String>,
    pub cancelled: Option<bool>,
    /// Sólo los renglones de productos con stock controlado (el TS filtra).
    pub items: Vec<StockItemIn>,
    pub existing: Vec<MoveIn>,
}
crate::from_json!(SaleStockIn {
    status: "status",
    cancelled: "cancelled",
    items: "items",
    existing: "existing"
});

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StockDelta {
    pub product_id: String,
    pub variant_id: String,
    pub qty: String,
}

/// Movimientos compensatorios para que el stock refleje la venta tal como está ahora (idempotente).
pub fn sale_stock_deltas(s: &SaleStockIn) -> Result<Vec<StockDelta>, ParseDecError> {
    let mut want: OrderedMap<Dec> = OrderedMap::default();
    if sale_counts(s.status.as_deref(), s.cancelled) {
        for it in &s.items {
            if it.product_id.is_empty() {
                continue;
            }
            let k = stock_key(&it.product_id, it.variant_id.as_deref().unwrap_or(""));
            let next = want.get(&k).cloned().unwrap_or_default().sub(&it.quantity);
            want.set(k, whole(&next));
        }
    }
    let have = OrderedMap::from_entries(stock_balances(&s.existing));
    let mut keys: OrderedMap<()> = OrderedMap::default();
    for k in want.keys().chain(have.keys()) {
        keys.set(k.clone(), ());
    }
    let mut out = Vec::new();
    for (k, ()) in keys.into_entries() {
        let have_k = d(have.get(&k).map(String::as_str))?;
        let delta = want.get(&k).cloned().unwrap_or_default().sub(&have_k);
        if delta.is_zero() {
            continue;
        }
        let mut parts = k.split('|');
        let product_id = parts.next().unwrap_or("").to_string();
        let variant_id = parts.next().unwrap_or("").to_string();
        out.push(StockDelta {
            product_id,
            variant_id,
            qty: to_qty(&delta),
        });
    }
    Ok(out)
}

#[derive(Clone, Debug, Default)]
pub struct ShortagesIn {
    /// Sólo los renglones de productos con stock controlado (el TS filtra).
    pub items: Vec<StockItemIn>,
    pub balances: Vec<(String, String)>,
    pub already_taken: Vec<(String, String)>,
}
crate::from_json!(ShortagesIn {
    items: "items",
    balances: "balances",
    already_taken: "alreadyTaken"
});

/// Claves de los renglones que piden más unidades de las disponibles (aviso, no bloqueo).
pub fn stock_shortages(s: &ShortagesIn) -> Result<Vec<String>, ParseDecError> {
    let mut need: OrderedMap<Dec> = OrderedMap::default();
    for it in &s.items {
        if it.product_id.is_empty() {
            continue;
        }
        let k = stock_key(&it.product_id, it.variant_id.as_deref().unwrap_or(""));
        let next = need.get(&k).cloned().unwrap_or_default().add(&it.quantity);
        need.set(k, next.round(MONEY_SCALE)); // `toDec` en cada paso, como en TS
    }
    let balances: HashMap<&str, &str> = s.balances.iter().map(|(k, v)| (k.as_str(), v.as_str())).collect();
    let taken: HashMap<&str, &str> = s.already_taken.iter().map(|(k, v)| (k.as_str(), v.as_str())).collect();
    let mut out = Vec::new();
    for (k, q) in need.into_entries() {
        // lo que esta misma venta ya descontó vuelve a estar disponible para ella
        let available = d(balances.get(k.as_str()).copied())?.sub(&d(taken.get(k.as_str()).copied())?);
        if q > available {
            out.push(k);
        }
    }
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn mv(p: &str, v: &str, q: &str) -> MoveIn {
        MoveIn {
            product_id: p.into(),
            variant_id: Some(v.into()),
            qty: q.parse().unwrap(),
        }
    }

    #[test]
    fn saldos_y_stock_de_producto() {
        let b = stock_balances(&[mv("p", "a", "5"), mv("p", "b", "2"), mv("p", "a", "-1.7"), mv("p", "gone", "3")]);
        assert_eq!(
            b,
            vec![
                ("p|a".into(), "3".into()),
                ("p|b".into(), "2".into()),
                ("p|gone".into(), "3".into())
            ]
        );
        let s = product_stock(&ProductStockIn {
            product_id: "p".into(),
            low_stock_at: Some("2".into()),
            variant_ids: vec!["a".into(), "b".into()],
            balances: b,
        })
        .unwrap();
        assert_eq!(s.total, "8");
        assert!(s.low);
        assert!(!s.lines[0].low && s.lines[1].low);
    }

    #[test]
    fn deltas_idempotentes_y_cancelacion() {
        let items = vec![StockItemIn {
            product_id: "p".into(),
            variant_id: Some("a".into()),
            quantity: "3".parse().unwrap(),
        }];
        let mut s = SaleStockIn {
            status: Some("confirmado".into()),
            items,
            ..Default::default()
        };
        let d1 = sale_stock_deltas(&s).unwrap();
        assert_eq!(d1[0].qty, "-3");
        s.existing = vec![mv("p", "a", "-3")];
        assert!(sale_stock_deltas(&s).unwrap().is_empty());
        s.cancelled = Some(true);
        assert_eq!(sale_stock_deltas(&s).unwrap()[0].qty, "3");
    }

    #[test]
    fn cantidades_enteras() {
        assert_eq!(to_qty(&"-0.5".parse().unwrap()), "0");
        assert_eq!(to_qty(&"-2.9".parse().unwrap()), "-2");
        assert_eq!(adjustment_delta(&"3".parse().unwrap(), &"10".parse().unwrap()), "7");
    }
}
