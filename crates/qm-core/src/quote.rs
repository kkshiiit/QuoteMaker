//! Presupuestos (port de la aritmética de `src/domain/quote.ts`).
//!
//! Comercial (lo que ve el cliente):
//!   subtotal renglón = round2(cantidad × precio)
//!   descuento renglón = round2(subtotal renglón × desc% / 100)
//!   subtotal = Σ (subtotal renglón − descuento renglón)
//!   descuento general = round2(subtotal × descGeneral% / 100)
//!   base imponible = subtotal − descuento general
//!   impuesto = round2(base imponible × impuesto% / 100)
//!   total = base imponible + impuesto + envío cobrado
//!
//! Interno (nunca sale hacia documentos):
//!   costo mercadería = Σ round2(cantidad × costo unitario congelado)
//!   ganancia = base imponible + envío cobrado − costo mercadería − costo de envío
//!
//! Los textos del renglón (id, descripción, unidad) no cruzan la frontera: los agrega el TS.
//! `quote.frozen` no se modifica: sólo se lee lo que el TS manda.

use serde::Serialize;

use crate::js;
use crate::money::{Dec, MONEY_SCALE, ParseDecError, d, pct_of, round_money, sum, to_dec};
use crate::pricing::{margin_pct, markup_pct};

/// Renglón con sólo los números (vacío o ausente = 0, como `D()`).
#[derive(Clone, Debug, Default)]
pub struct LineIn {
    pub quantity: Dec,
    pub unit_price: Dec,
    pub discount_pct: Dec,
    pub unit_cost: Dec,
}
crate::from_json!(LineIn {
    quantity: "quantity",
    unit_price: "unitPrice",
    discount_pct: "discountPct",
    unit_cost: "unitCost"
});

#[derive(Clone, Debug, Default)]
pub struct QuoteIn {
    pub items: Vec<LineIn>,
    pub global_discount_pct: Dec,
    pub tax_pct: Dec,
    pub shipping_charged: Dec,
    pub shipping_cost: Dec,
}
crate::from_json!(QuoteIn {
    items: "items",
    global_discount_pct: "globalDiscountPct",
    tax_pct: "taxPct",
    shipping_charged: "shippingCharged",
    shipping_cost: "shippingCost"
});

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CommercialLine {
    pub unit_price: String,
    pub gross: String,
    pub discount: String,
    pub net: String,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CommercialTotals {
    pub lines: Vec<CommercialLine>,
    pub subtotal: String,
    pub line_discounts: String,
    pub global_discount: String,
    pub taxable_base: String,
    pub tax: String,
    pub shipping: String,
    pub total: String,
}

/// Lo que `computeInternal` usa de los totales comerciales.
#[derive(Clone, Debug, Default)]
pub struct TotalsRef {
    pub nets: Vec<Dec>,
    pub taxable_base: Dec,
    pub shipping: Dec,
}
crate::from_json!(TotalsRef {
    nets: "nets",
    taxable_base: "taxableBase",
    shipping: "shipping"
});

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct InternalLine {
    pub cost: String,
    pub revenue: String,
    pub profit: String,
    pub margin_pct: Option<String>,
    pub below_cost: bool,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Internal {
    pub goods_cost: String,
    pub shipping_cost: String,
    pub revenue_net: String,
    pub profit: String,
    pub margin_pct: Option<String>,
    pub markup_pct: Option<String>,
    pub lines: Vec<InternalLine>,
    pub has_missing_costs: bool,
}

fn money(v: &Dec) -> String {
    to_dec(v, MONEY_SCALE)
}

/// Totales comerciales y la base que necesita el cálculo interno.
fn commercial(items: &[LineIn], global_discount_pct: &Dec, tax_pct: &Dec, shipping_charged: &Dec) -> (CommercialTotals, TotalsRef) {
    let mut lines = Vec::with_capacity(items.len());
    let mut nets = Vec::with_capacity(items.len());
    let mut discounts = Vec::with_capacity(items.len());
    for it in items {
        let gross = round_money(&it.quantity.mul(&it.unit_price));
        let discount = round_money(&pct_of(&gross, &it.discount_pct));
        let net = gross.sub(&discount);
        lines.push(CommercialLine {
            unit_price: money(&it.unit_price),
            gross: money(&gross),
            discount: money(&discount),
            net: money(&net),
        });
        nets.push(net);
        discounts.push(discount);
    }
    let subtotal = sum(&nets);
    let global_discount = round_money(&pct_of(&subtotal, global_discount_pct));
    let taxable_base = subtotal.sub(&global_discount);
    let tax = round_money(&pct_of(&taxable_base, tax_pct));
    let shipping = round_money(shipping_charged);
    let totals = CommercialTotals {
        lines,
        subtotal: money(&subtotal),
        line_discounts: money(&sum(&discounts)),
        global_discount: money(&global_discount),
        taxable_base: money(&taxable_base),
        tax: money(&tax),
        shipping: money(&shipping),
        total: money(&taxable_base.add(&tax).add(&shipping)),
    };
    let reference = TotalsRef {
        nets,
        taxable_base: round_money(&taxable_base),
        shipping,
    };
    (totals, reference)
}

pub fn commercial_totals(q: &QuoteIn) -> CommercialTotals {
    commercial(&q.items, &q.global_discount_pct, &q.tax_pct, &q.shipping_charged).0
}

/// Cálculo interno. Error si los totales tienen menos renglones que el presupuesto.
pub fn internal(q: &QuoteIn, totals: &TotalsRef) -> Result<Internal, String> {
    let hundred = Dec::from_i64(100);
    let g_factor = Dec::from_i64(1).sub(&q.global_discount_pct.div(&hundred).expect("100 ≠ 0"));
    let mut lines = Vec::with_capacity(q.items.len());
    let mut costs = Vec::with_capacity(q.items.len());
    for (i, it) in q.items.iter().enumerate() {
        let cost = round_money(&it.quantity.mul(&it.unit_cost));
        let net = totals
            .nets
            .get(i)
            .ok_or_else(|| format!("Falta el renglón {} en los totales.", i + 1))?;
        // ingreso de la línea después del descuento general prorrateado
        let revenue = round_money(&net.mul(&g_factor));
        lines.push(InternalLine {
            cost: money(&cost),
            revenue: money(&revenue),
            profit: money(&revenue.sub(&cost)),
            margin_pct: margin_pct(&revenue, &cost).map(|v| v.to_string()),
            below_cost: revenue < cost,
        });
        costs.push(cost);
    }
    let goods_cost = sum(&costs);
    let shipping_cost = round_money(&q.shipping_cost);
    let revenue_net = totals.taxable_base.add(&totals.shipping);
    let total_cost = goods_cost.add(&shipping_cost);
    Ok(Internal {
        goods_cost: money(&goods_cost),
        shipping_cost: money(&shipping_cost),
        revenue_net: money(&revenue_net),
        profit: money(&revenue_net.sub(&total_cost)),
        margin_pct: margin_pct(&revenue_net, &total_cost).map(|v| v.to_string()),
        markup_pct: markup_pct(&revenue_net, &total_cost).map(|v| v.to_string()),
        lines,
        has_missing_costs: q.items.iter().any(|it| !it.unit_cost.is_positive()),
    })
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct QuoteTotals {
    pub totals: CommercialTotals,
    pub internal: Internal,
}

pub fn quote_totals(q: &QuoteIn) -> QuoteTotals {
    let (totals, reference) = commercial(&q.items, &q.global_discount_pct, &q.tax_pct, &q.shipping_charged);
    let internal = internal(q, &reference).expect("mismos renglones");
    QuoteTotals { totals, internal }
}

// ---------------- Validación (texto crudo: "" y "0" no siempre significan lo mismo) ----------------

#[derive(Clone, Debug, Default)]
pub struct ItemCheck {
    pub description: String,
    pub quantity: Option<String>,
    pub unit_price: Option<String>,
    pub discount_pct: Option<String>,
}
crate::from_json!(ItemCheck {
    description: "description",
    quantity: "quantity",
    unit_price: "unitPrice",
    discount_pct: "discountPct"
});

#[derive(Clone, Debug, Default)]
pub struct QuoteCheck {
    pub items: Vec<ItemCheck>,
    pub global_discount_pct: Option<String>,
    pub tax_pct: Option<String>,
    pub shipping_charged: Option<String>,
    pub issue_date: Option<String>,
    pub valid_until: Option<String>,
}
crate::from_json!(QuoteCheck {
    items: "items",
    global_discount_pct: "globalDiscountPct",
    tax_pct: "taxPct",
    shipping_charged: "shippingCharged",
    issue_date: "issueDate",
    valid_until: "validUntil"
});

pub(crate) fn dec(v: &Option<String>) -> Result<Dec, ParseDecError> {
    d(v.as_deref())
}

pub(crate) fn non_empty(v: &Option<String>) -> Option<&str> {
    v.as_deref().filter(|s| !s.is_empty())
}

/// Mismos mensajes que `validateQuote` en TS.
pub fn validate_quote(q: &QuoteCheck) -> Result<Vec<String>, ParseDecError> {
    let zero = Dec::zero();
    let hundred = Dec::from_i64(100);
    let mut errors = Vec::new();
    if q.items.is_empty() {
        errors.push("Agregá al menos un producto o concepto.".to_string());
    }
    for (i, it) in q.items.iter().enumerate() {
        let n = i + 1;
        if js::is_blank(&it.description) {
            errors.push(format!("Ítem {n}: escribí una descripción."));
        }
        if dec(&it.quantity)? <= zero {
            errors.push(format!("Ítem {n}: la cantidad debe ser mayor que cero."));
        }
        if dec(&it.unit_price)? < zero {
            errors.push(format!("Ítem {n}: el precio no puede ser negativo."));
        }
        let dp = dec(&it.discount_pct)?;
        if dp < zero || dp > hundred {
            errors.push(format!("Ítem {n}: el descuento debe estar entre 0 y 100 %."));
        }
    }
    let g = dec(&q.global_discount_pct)?;
    if g < zero || g > hundred {
        errors.push("El descuento general debe estar entre 0 y 100 %.".to_string());
    }
    if dec(&q.tax_pct)? < zero {
        errors.push("El impuesto no puede ser negativo.".to_string());
    }
    if dec(&q.shipping_charged)? < zero {
        errors.push("El envío no puede ser negativo.".to_string());
    }
    if let (Some(valid), Some(issue)) = (non_empty(&q.valid_until), non_empty(&q.issue_date))
        && valid < issue
    {
        errors.push("La validez no puede ser anterior a la fecha del presupuesto.".to_string());
    }
    Ok(errors)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn line(q: &str, p: &str, disc: &str, cost: &str) -> LineIn {
        LineIn {
            quantity: q.parse().unwrap(),
            unit_price: p.parse().unwrap(),
            discount_pct: disc.parse().unwrap(),
            unit_cost: cost.parse().unwrap(),
        }
    }

    #[test]
    fn totales_con_descuentos_impuesto_y_envio() {
        let q = QuoteIn {
            items: vec![line("3", "1000", "10", "400"), line("1", "999.99", "0", "0")],
            global_discount_pct: "5".parse().unwrap(),
            tax_pct: "21".parse().unwrap(),
            shipping_charged: "1500".parse().unwrap(),
            shipping_cost: "1200".parse().unwrap(),
        };
        let r = quote_totals(&q);
        assert_eq!(r.totals.subtotal, "3699.99");
        assert_eq!(r.totals.line_discounts, "300.00");
        assert_eq!(r.totals.global_discount, "185.00");
        assert_eq!(r.totals.taxable_base, "3514.99");
        assert_eq!(r.totals.tax, "738.15");
        assert_eq!(r.totals.total, "5753.14");
        assert_eq!(r.internal.goods_cost, "1200.00");
        assert_eq!(r.internal.revenue_net, "5014.99");
        assert_eq!(r.internal.profit, "2614.99");
        assert!(r.internal.has_missing_costs);
        assert_eq!(r.internal.lines[0].revenue, "2565.00");
    }

    #[test]
    fn validacion() {
        let q = QuoteCheck {
            items: vec![ItemCheck {
                description: " \u{FEFF}".into(),
                quantity: Some("0".into()),
                unit_price: Some("-1".into()),
                discount_pct: Some("101".into()),
            }],
            valid_until: Some("2026-01-01".into()),
            issue_date: Some("2026-02-01".into()),
            ..Default::default()
        };
        assert_eq!(validate_quote(&q).unwrap().len(), 5);
    }
}
