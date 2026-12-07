//! Calculadora de costos y precios (port de `src/domain/pricing.ts`).
//!
//! ```text
//! Markup (%)  = (precio − costo) / costo × 100
//! Margen (%)  = (precio − costo) / precio × 100
//! Precio con cargos % sobre el precio = (costo + fijos por unidad) / (1 − cargos% − margen)
//! Punto de equilibrio                 = (costo + fijos por unidad) / (1 − cargos%)
//! ```
//! Margen y markup NO son sinónimos: 50 % de markup equivale a 33,3 % de margen.

use serde::Serialize;

use crate::money::{Dec, MONEY_SCALE, Rounding, pct_of};

fn hundred() -> Dec {
    Dec::from_i64(100)
}

pub fn markup_pct(price: &Dec, cost: &Dec) -> Option<Dec> {
    if !cost.is_positive() {
        return None; // indefinido con costo cero o negativo
    }
    Some(price.sub(cost).div(cost)?.mul(&hundred()))
}

pub fn margin_pct(price: &Dec, cost: &Dec) -> Option<Dec> {
    if !price.is_positive() {
        return None; // indefinido con precio cero
    }
    Some(price.sub(cost).div(price)?.mul(&hundred()))
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum SolveFailure {
    Denominator,
    NegativeCost,
    InvalidMargin,
}

/// Mismo JSON que `PriceSolveResult` en TS: `{ ok: true, price }` o `{ ok: false, reason }`.
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(untagged)]
pub enum PriceSolveResult {
    Ok { ok: bool, price: Dec },
    Err { ok: bool, reason: SolveFailure },
}

impl PriceSolveResult {
    pub fn price(&self) -> Option<&Dec> {
        match self {
            PriceSolveResult::Ok { price, .. } => Some(price),
            PriceSolveResult::Err { .. } => None,
        }
    }
    fn fail(reason: SolveFailure) -> Self {
        PriceSolveResult::Err { ok: false, reason }
    }
}

#[derive(Clone, Debug, Default)]
pub struct SolveParams {
    pub unit_cost: Dec,
    pub fixed_per_unit: Dec,
    pub pct_charges: Dec,
    pub target_margin_pct: Dec,
}
crate::from_json!(SolveParams {
    unit_cost: "unitCost",
    fixed_per_unit: "fixedPerUnit",
    pct_charges: "pctCharges",
    target_margin_pct: "targetMarginPct"
});

/// Precio que logra `target_margin_pct` sobre el precio final, con cargos % sobre el precio.
pub fn solve_price(p: &SolveParams) -> PriceSolveResult {
    let cost = p.unit_cost.add(&p.fixed_per_unit);
    if cost.is_negative() {
        return PriceSolveResult::fail(SolveFailure::NegativeCost);
    }
    if p.target_margin_pct.is_negative() || p.pct_charges.is_negative() {
        return PriceSolveResult::fail(SolveFailure::InvalidMargin);
    }
    let h = hundred();
    let denom = Dec::from_i64(1)
        .sub(&p.pct_charges.div(&h).expect("100"))
        .sub(&p.target_margin_pct.div(&h).expect("100"));
    if !denom.is_positive() {
        return PriceSolveResult::fail(SolveFailure::Denominator);
    }
    PriceSolveResult::Ok {
        ok: true,
        price: cost.div(&denom).expect("denominador positivo"),
    }
}

pub fn break_even_price(unit_cost: &Dec, fixed_per_unit: &Dec, pct_charges: &Dec) -> PriceSolveResult {
    solve_price(&SolveParams {
        unit_cost: unit_cost.clone(),
        fixed_per_unit: fixed_per_unit.clone(),
        pct_charges: pct_charges.clone(),
        target_margin_pct: Dec::zero(),
    })
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum RoundingRule {
    None,
    Cent10,
    Unit,
    Ten,
    Hundred,
    Thousand,
    End99,
}
crate::from_json_enum!(RoundingRule { None = "none", Cent10 = "cent10", Unit = "unit", Ten = "ten", Hundred = "hundred", Thousand = "thousand", End99 = "end99" });

/// Redondeo comercial de precios: siempre hacia arriba para no perder margen.
pub fn apply_rounding(price: &Dec, rule: RoundingRule) -> Dec {
    let ceil_to = |step: i64| {
        let s = Dec::pow10(step);
        price.div(&s).expect("paso positivo").round_with(0, Rounding::Up).mul(&s)
    };
    match rule {
        RoundingRule::None => price.round_with(MONEY_SCALE, Rounding::Up),
        RoundingRule::Cent10 => ceil_to(-1),
        RoundingRule::Unit => ceil_to(0),
        RoundingRule::Ten => ceil_to(1),
        RoundingRule::Hundred => ceil_to(2),
        RoundingRule::Thousand => ceil_to(3),
        RoundingRule::End99 => {
            let whole = price.round_with(0, Rounding::Down);
            let candidate = whole.add(&"0.99".parse().expect("literal"));
            if candidate >= *price {
                candidate
            } else {
                whole.add(&"1.99".parse().expect("literal"))
            }
        }
    }
}

/// `quantity` ausente cuenta como 1; presente pero vacío, como 0 (igual que `??` en TS).
#[derive(Clone, Debug, Default)]
pub struct PriceAnalysisInput {
    pub unit_cost: Dec,
    pub price: Dec,
    pub quantity: Option<Dec>,
    pub fixed_per_unit: Dec,
    pub pct_charges: Dec,
    pub tax_pct: Dec,
    pub discount_pct: Dec,
}
crate::from_json!(PriceAnalysisInput {
    unit_cost: "unitCost",
    price: "price",
    quantity: "quantity",
    fixed_per_unit: "fixedPerUnit",
    pct_charges: "pctCharges",
    tax_pct: "taxPct",
    discount_pct: "discountPct"
});

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PriceAnalysis {
    pub net_price: Dec,
    pub price_with_tax: Dec,
    pub variable_costs_per_unit: Dec,
    pub unit_profit: Dec,
    pub total_profit: Dec,
    pub gross_margin_pct: Option<Dec>,
    pub net_margin_pct: Option<Dec>,
    pub markup_pct: Option<Dec>,
    pub break_even: PriceSolveResult,
    pub is_loss: bool,
}

pub fn analyze_price(input: &PriceAnalysisInput) -> PriceAnalysis {
    let qty = input.quantity.clone().unwrap_or_else(|| Dec::from_i64(1));
    let net_price = input.price.sub(&pct_of(&input.price, &input.discount_pct));
    let variable = pct_of(&net_price, &input.pct_charges).add(&input.fixed_per_unit);
    let cost = &input.unit_cost;
    let unit_profit = net_price.sub(cost).sub(&variable);
    PriceAnalysis {
        price_with_tax: net_price.add(&pct_of(&net_price, &input.tax_pct)),
        variable_costs_per_unit: variable,
        total_profit: unit_profit.mul(&qty),
        gross_margin_pct: margin_pct(&net_price, cost),
        net_margin_pct: if net_price.is_positive() {
            unit_profit.div(&net_price).map(|v| v.mul(&hundred()))
        } else {
            None
        },
        markup_pct: markup_pct(&net_price, cost),
        break_even: break_even_price(cost, &input.fixed_per_unit, &input.pct_charges),
        is_loss: unit_profit.is_negative(),
        unit_profit,
        net_price,
    }
}

#[derive(Clone, Debug)]
pub struct ScenarioParams {
    pub unit_cost: Dec,
    pub fixed_per_unit: Dec,
    pub pct_charges: Dec,
    /// Texto tal como lo escribió la persona: se usa en la etiqueta.
    pub margins: Vec<String>,
    pub rounding: RoundingRule,
    pub quantity: Option<Dec>,
}
crate::from_json!(ScenarioParams {
    unit_cost: "unitCost",
    fixed_per_unit: "fixedPerUnit",
    pct_charges: "pctCharges",
    margins: "margins",
    rounding: "rounding",
    quantity: "quantity"
});

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Scenario {
    pub label: String,
    pub target_margin_pct: String,
    pub result: PriceSolveResult,
    pub rounded: Option<Dec>,
    pub analysis: Option<PriceAnalysis>,
}

pub fn build_scenarios(p: &ScenarioParams) -> Result<Vec<Scenario>, crate::money::ParseDecError> {
    p.margins
        .iter()
        .map(|m| {
            let result = solve_price(&SolveParams {
                unit_cost: p.unit_cost.clone(),
                fixed_per_unit: p.fixed_per_unit.clone(),
                pct_charges: p.pct_charges.clone(),
                target_margin_pct: crate::money::d(Some(m))?,
            });
            let rounded = result.price().map(|price| apply_rounding(price, p.rounding));
            let analysis = rounded.as_ref().map(|r| {
                analyze_price(&PriceAnalysisInput {
                    unit_cost: p.unit_cost.clone(),
                    // toDec(rounded): precio a 2 decimales, como en TS.
                    price: r.to_fixed(MONEY_SCALE).parse().expect("texto propio"),
                    quantity: p.quantity.clone(),
                    fixed_per_unit: p.fixed_per_unit.clone(),
                    pct_charges: p.pct_charges.clone(),
                    ..Default::default()
                })
            });
            Ok(Scenario {
                label: format!("Margen {m} %"),
                target_margin_pct: m.clone(),
                result,
                rounded,
                analysis,
            })
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn dec(s: &str) -> Dec {
        s.parse().unwrap()
    }

    #[test]
    fn margen_y_markup() {
        assert_eq!(markup_pct(&dec("150"), &dec("100")).unwrap().to_fixed(2), "50.00");
        assert_eq!(margin_pct(&dec("150"), &dec("100")).unwrap().to_fixed(2), "33.33");
        assert!(markup_pct(&dec("100"), &dec("0")).is_none());
        assert!(margin_pct(&dec("0"), &dec("10")).is_none());
    }

    #[test]
    fn precio_con_margen() {
        let r = solve_price(&SolveParams {
            unit_cost: dec("60"),
            target_margin_pct: dec("40"),
            ..Default::default()
        });
        assert_eq!(r.price().unwrap().to_fixed(2), "100.00");
        let r = solve_price(&SolveParams {
            unit_cost: dec("60"),
            target_margin_pct: dec("100"),
            ..Default::default()
        });
        assert_eq!(r, PriceSolveResult::fail(SolveFailure::Denominator));
    }

    #[test]
    fn redondeo_comercial() {
        assert_eq!(apply_rounding(&dec("123.401"), RoundingRule::None).to_string(), "123.41");
        assert_eq!(apply_rounding(&dec("123.41"), RoundingRule::Ten).to_string(), "130");
        assert_eq!(apply_rounding(&dec("123.41"), RoundingRule::Cent10).to_string(), "123.5");
        assert_eq!(apply_rounding(&dec("123.41"), RoundingRule::End99).to_string(), "123.99");
        assert_eq!(apply_rounding(&dec("123.995"), RoundingRule::End99).to_string(), "124.99");
    }

    #[test]
    fn json_igual_que_ts() {
        let ok = serde_json::to_string(&solve_price(&SolveParams {
            unit_cost: dec("60"),
            target_margin_pct: dec("40"),
            ..Default::default()
        }))
        .unwrap();
        assert_eq!(ok, r#"{"ok":true,"price":"100"}"#);
        let err = serde_json::to_string(&PriceSolveResult::fail(SolveFailure::NegativeCost)).unwrap();
        assert_eq!(err, r#"{"ok":false,"reason":"negative-cost"}"#);
    }
}
