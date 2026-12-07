//! Costeo real por lotes (port de la parte aritmética de `src/domain/costing.ts`).
//!
//! Un «lote» es un renglón de una compra. Su costo total es:
//! neto del renglón + cargos de la factura (por valor) − descuento general (por valor)
//! + gastos asignados al lote; y su costo unitario real = costo total / cantidad (escala 4).
//!
//! Lo que no es aritmética (elegir el lote más reciente, fechas de calendario, mapas de la UI)
//! sigue en TypeScript.

use serde::Serialize;

use crate::allocation::{AllocationMethod, AllocationTarget, allocate};
use crate::money::{Dec, MONEY_SCALE, UNIT_COST_SCALE, sum};

/// Vacío o ausente se interpreta con el valor por defecto de TS (`x || '1'`, `x || '0'`).
fn or_default(v: &Option<String>, default: &str) -> Result<Dec, crate::money::ParseDecError> {
    match v.as_deref() {
        None | Some("") => default.parse(),
        Some(s) => s.parse(),
    }
}

#[derive(Clone, Debug, Default)]
pub struct PurchaseItem {
    pub id: String,
    pub product_id: String,
    pub quantity: Dec,
    pub unit_price: Dec,
    pub discount: Dec,
    pub unit_weight: Dec,
    pub unit_volume: Dec,
}
crate::from_json!(PurchaseItem {
    id: "id",
    product_id: "productId",
    quantity: "quantity",
    unit_price: "unitPrice",
    discount: "discount",
    unit_weight: "unitWeight",
    unit_volume: "unitVolume"
});

/// Sólo los campos que intervienen en el costo (nunca adjuntos ni notas).
#[derive(Clone, Debug, Default)]
pub struct Purchase {
    pub id: String,
    pub date: String,
    pub created_at: String,
    pub exchange_rate: Option<String>,
    pub items: Vec<PurchaseItem>,
    pub discount: Dec,
    pub extra_charges: Dec,
    pub voided: bool,
    pub currency: Option<String>,
}
crate::from_json!(Purchase {
    id: "id",
    date: "date",
    created_at: "createdAt",
    exchange_rate: "exchangeRate",
    items: "items",
    discount: "discount",
    extra_charges: "extraCharges",
    voided: "voided",
    currency: "currency"
});

pub fn item_net(item: &PurchaseItem) -> Dec {
    item.quantity.mul(&item.unit_price).sub(&item.discount)
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PurchaseTotals {
    pub items_net: Dec,
    pub total: Dec,
}

pub fn purchase_totals(p: &Purchase) -> PurchaseTotals {
    let items_net = sum(&p.items.iter().map(item_net).collect::<Vec<_>>());
    let total = items_net.sub(&p.discount).add(&p.extra_charges);
    PurchaseTotals { items_net, total }
}

/// Mismos mensajes que `validatePurchase` en TS.
pub fn validate_purchase(p: &Purchase, base_currency: Option<&str>) -> Result<Vec<String>, crate::money::ParseDecError> {
    let mut errors = Vec::new();
    let rate = match p.exchange_rate.as_deref() {
        None | Some("") => None,
        Some(r) => Some(r.parse::<Dec>()?),
    };
    let currency = p.currency.as_deref().filter(|c| !c.is_empty());
    let foreign = matches!((base_currency.filter(|b| !b.is_empty()), currency), (Some(b), Some(c)) if b != c);
    let one = Dec::from_i64(1);
    if foreign && rate.as_ref().is_none_or(|r| !r.is_positive() || *r == one) {
        // Un tipo de cambio 1 entre monedas distintas casi siempre es un olvido: se exige cargarlo.
        let (b, c) = (base_currency.unwrap_or_default(), currency.unwrap_or_default());
        errors.push(format!("La compra está en {c}: indicá cuántos {b} vale 1 {c} (tipo de cambio)."));
    } else if rate.as_ref().is_some_and(|r| !r.is_positive()) {
        errors.push("El tipo de cambio debe ser mayor que cero.".into());
    }
    if p.date.is_empty() {
        errors.push("Indicá la fecha de la compra.".into());
    }
    if p.items.is_empty() {
        errors.push("Agregá al menos un artículo.".into());
    }
    for (i, it) in p.items.iter().enumerate() {
        let n = i + 1;
        if it.product_id.is_empty() {
            errors.push(format!("Artículo {n}: elegí un producto."));
        }
        if !it.quantity.is_positive() {
            errors.push(format!("Artículo {n}: la cantidad debe ser mayor que cero."));
        }
        if it.unit_price.is_negative() {
            errors.push(format!("Artículo {n}: el precio no puede ser negativo."));
        }
        if it.discount.is_negative() {
            errors.push(format!("Artículo {n}: el descuento no puede ser negativo."));
        }
        if it.quantity.is_positive() && item_net(it).is_negative() {
            errors.push(format!("Artículo {n}: el descuento supera el importe."));
        }
    }
    if p.discount.is_negative() || p.extra_charges.is_negative() {
        errors.push("Descuento y cargos deben ser positivos.".into());
    }
    let net = sum(&p
        .items
        .iter()
        .map(|it| if it.quantity.is_positive() { item_net(it) } else { Dec::zero() })
        .collect::<Vec<_>>());
    if p.discount > net {
        errors.push("El descuento general supera el total de los artículos.".into());
    }
    Ok(errors)
}

/// Cargos − descuento general de la factura, prorrateados por valor (o por unidades si todo es gratis).
fn invoice_adjustments(p: &Purchase) -> Result<Vec<Dec>, String> {
    let mut res = vec![Dec::zero(); p.items.len()];
    let values: Vec<AllocationTarget> = p
        .items
        .iter()
        .map(|it| AllocationTarget {
            key: it.id.clone(),
            basis: item_net(it),
            percent: Dec::zero(),
            amount: Dec::zero(),
        })
        .collect();
    let total_value = sum(&values.iter().map(|v| v.basis.clone()).collect::<Vec<_>>());
    let mut spread = |amount: &Dec, negative: bool| {
        if !amount.is_positive() {
            return;
        }
        let (method, targets) = if total_value.is_positive() {
            (AllocationMethod::Value, values.clone())
        } else {
            let by_units = p
                .items
                .iter()
                .map(|it| AllocationTarget {
                    key: it.id.clone(),
                    basis: it.quantity.clone(),
                    percent: Dec::zero(),
                    amount: Dec::zero(),
                })
                .collect();
            (AllocationMethod::Units, by_units)
        };
        let Ok(shares) = allocate(&amount.to_fixed(MONEY_SCALE), method, &targets) else {
            return;
        };
        for share in shares {
            // Los ids de renglón son únicos (si no, allocate ya devolvió error).
            if let Some(i) = p.items.iter().position(|it| it.id == share.key) {
                let v: Dec = share.amount.parse().expect("importe propio");
                res[i] = if negative { res[i].sub(&v) } else { res[i].add(&v) };
            }
        }
    };
    spread(&p.extra_charges, false);
    spread(&p.discount, true);
    Ok(res)
}

/// Tipo de cambio de la compra a la moneda del negocio (1 si es la misma moneda o no es válido).
pub fn purchase_rate(p: &Purchase) -> Result<Dec, crate::money::ParseDecError> {
    let r = or_default(&p.exchange_rate, "1")?;
    Ok(if r.is_positive() { r } else { Dec::from_i64(1) })
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Lot {
    pub lot_key: String,
    pub purchase_id: String,
    pub item_id: String,
    pub product_id: String,
    pub date: String,
    pub created_at: String,
    pub quantity: Dec,
    pub net: Dec,
    pub value: Dec,
    pub weight: Dec,
    pub volume: Dec,
    pub invoice_adjustment: Dec,
}

pub fn lots_of_purchase(p: &Purchase) -> Result<Vec<Lot>, String> {
    if p.voided {
        return Ok(Vec::new());
    }
    let adj = invoice_adjustments(p)?;
    let rate = purchase_rate(p).map_err(|e| e.to_string())?;
    Ok(p.items
        .iter()
        .zip(adj)
        .map(|(it, adj)| {
            let net = item_net(it).mul(&rate);
            Lot {
                lot_key: format!("{}:{}", p.id, it.id),
                purchase_id: p.id.clone(),
                item_id: it.id.clone(),
                product_id: it.product_id.clone(),
                date: p.date.clone(),
                created_at: p.created_at.clone(),
                quantity: it.quantity.clone(),
                value: net.clone(),
                net,
                weight: it.unit_weight.mul(&it.quantity),
                volume: it.unit_volume.mul(&it.quantity),
                invoice_adjustment: adj.mul(&rate),
            }
        })
        .collect())
}

#[derive(Clone, Debug, Default)]
pub struct ExpenseAllocation {
    pub lot_key: String,
    pub amount: Dec,
}
crate::from_json!(ExpenseAllocation {
    lot_key: "lotKey",
    amount: "amount"
});

/// Sólo lo que el costeo necesita de un gasto.
#[derive(Clone, Debug, Default)]
pub struct Expense {
    pub id: String,
    pub date: String,
    pub category: String,
    pub amount: Dec,
    pub status: String,
    pub allocations: Vec<ExpenseAllocation>,
}
crate::from_json!(Expense {
    id: "id",
    date: "date",
    category: "category",
    amount: "amount",
    status: "status",
    allocations: "allocations"
});

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LotExpense {
    pub expense_id: String,
    pub category: String,
    pub amount: Dec,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LotCost {
    pub lot: Lot,
    pub expenses: Vec<LotExpense>,
    pub expenses_total: Dec,
    pub total: Dec,
    pub unit_cost: Dec,
    /// Costo unitario de compra sin gastos, escala 4 (vacío si la cantidad no es positiva).
    pub purchase_unit_cost: String,
    /// Gastos asignados por unidad, escala 4 (vacío si la cantidad no es positiva).
    pub allocated_per_unit: String,
}

/// Costos por lote, en el orden de las compras y sus renglones.
pub fn lot_costs(purchases: &[Purchase], expenses: &[Expense]) -> Result<Vec<LotCost>, String> {
    let mut res: Vec<LotCost> = Vec::new();
    let mut index = std::collections::HashMap::new();
    for p in purchases {
        for lot in lots_of_purchase(p)? {
            index.insert(lot.lot_key.clone(), res.len());
            res.push(LotCost {
                lot,
                expenses: Vec::new(),
                expenses_total: Dec::zero(),
                total: Dec::zero(),
                unit_cost: Dec::zero(),
                purchase_unit_cost: String::new(),
                allocated_per_unit: String::new(),
            });
        }
    }
    for e in expenses.iter().filter(|e| e.status == "allocated") {
        for a in &e.allocations {
            // Compra anulada o renglón eliminado: el gasto queda huérfano (se reporta aparte).
            let Some(&i) = index.get(&a.lot_key) else { continue };
            let lc = &mut res[i];
            lc.expenses.push(LotExpense {
                expense_id: e.id.clone(),
                category: e.category.clone(),
                amount: a.amount.clone(),
            });
            lc.expenses_total = lc.expenses_total.add(&a.amount);
        }
    }
    for lc in &mut res {
        let purchase_part = lc.lot.net.add(&lc.lot.invoice_adjustment);
        lc.total = purchase_part.add(&lc.expenses_total);
        if lc.lot.quantity.is_positive() {
            let q = &lc.lot.quantity;
            lc.unit_cost = lc.total.div(q).expect("cantidad positiva").round(UNIT_COST_SCALE);
            lc.purchase_unit_cost = purchase_part.div(q).expect("cantidad positiva").to_fixed(UNIT_COST_SCALE);
            lc.allocated_per_unit = lc.expenses_total.div(q).expect("cantidad positiva").to_fixed(UNIT_COST_SCALE);
        }
    }
    Ok(res)
}

// ---------------- Gastos generales ----------------

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum OverheadFrequency {
    Once,
    Weekly,
    Monthly,
    Quarterly,
    Yearly,
}
crate::from_json_enum!(OverheadFrequency { Once = "once", Weekly = "weekly", Monthly = "monthly", Quarterly = "quarterly", Yearly = "yearly" });

fn monthly_factor(f: OverheadFrequency) -> Dec {
    let ratio = |a: i64, b: i64| Dec::from_i64(a).div(&Dec::from_i64(b)).expect("divisor distinto de cero");
    match f {
        OverheadFrequency::Once => Dec::zero(),
        OverheadFrequency::Weekly => ratio(52, 12),
        OverheadFrequency::Monthly => Dec::from_i64(1),
        OverheadFrequency::Quarterly => ratio(1, 3),
        OverheadFrequency::Yearly => ratio(1, 12),
    }
}

#[derive(Clone, Debug)]
pub struct Overhead {
    pub amount: Dec,
    pub frequency: OverheadFrequency,
    pub active: bool,
    pub include_in_unit_cost: bool,
    /// Ocurrencias dentro del período (las calcula TS, que maneja el calendario).
    pub occurrences: u32,
}
crate::from_json!(Overhead {
    amount: "amount",
    frequency: "frequency",
    active: "active",
    include_in_unit_cost: "includeInUnitCost",
    occurrences: "occurrences"
});

pub fn overhead_monthly_equivalent(amount: &Dec, frequency: OverheadFrequency) -> Dec {
    amount.mul(&monthly_factor(frequency))
}

pub fn overhead_per_unit(overheads: &[Overhead], estimated_monthly_units: &Option<String>) -> Result<Option<Dec>, String> {
    let units = or_default(estimated_monthly_units, "0").map_err(|e| e.to_string())?;
    if !units.is_positive() {
        return Ok(None);
    }
    let monthly = sum(&overheads
        .iter()
        .filter(|o| o.active && o.include_in_unit_cost)
        .map(|o| overhead_monthly_equivalent(&o.amount, o.frequency))
        .collect::<Vec<_>>());
    Ok(monthly.div(&units))
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ExpenseLedger {
    pub allocated_to_cost: Dec,
    pub unassigned: Dec,
    pub overhead: Dec,
    pub total: Dec,
    pub voided: Dec,
}

/// Cada gasto se cuenta UNA sola vez: los asignados ya están en el costo de los productos.
pub fn expense_ledger(expenses: &[Expense], overheads: &[Overhead], from: &str, to: &str) -> ExpenseLedger {
    let in_range: Vec<&Expense> = expenses
        .iter()
        .filter(|e| e.date.as_str() >= from && e.date.as_str() <= to)
        .collect();
    let total_of = |status: &str| {
        sum(&in_range
            .iter()
            .filter(|e| e.status == status)
            .map(|e| e.amount.clone())
            .collect::<Vec<_>>())
    };
    let allocated_to_cost = total_of("allocated");
    let unassigned = total_of("unassigned");
    let voided = total_of("void");
    let overhead = sum(&overheads
        .iter()
        .map(|o| o.amount.mul(&Dec::from_i64(o.occurrences.into())))
        .collect::<Vec<_>>());
    ExpenseLedger {
        total: allocated_to_cost.add(&unassigned).add(&overhead),
        allocated_to_cost,
        unassigned,
        overhead,
        voided,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn item(id: &str, qty: &str, price: &str) -> PurchaseItem {
        PurchaseItem {
            id: id.into(),
            product_id: format!("p-{id}"),
            quantity: qty.parse().unwrap(),
            unit_price: price.parse().unwrap(),
            ..Default::default()
        }
    }

    #[test]
    fn cargos_y_descuento_por_valor() {
        let p = Purchase {
            id: "c1".into(),
            date: "2026-01-01".into(),
            items: vec![item("a", "10", "100"), item("b", "5", "200")],
            extra_charges: "300".parse().unwrap(),
            discount: "100".parse().unwrap(),
            ..Default::default()
        };
        let costs = lot_costs(&[p], &[]).unwrap();
        // valor 1000 y 1000: cada renglón recibe +150 −50
        assert_eq!(costs[0].total.to_string(), "1100");
        assert_eq!(costs[0].unit_cost.to_string(), "110");
        assert_eq!(costs[1].unit_cost.to_string(), "220");
        assert_eq!(costs[0].purchase_unit_cost, "110.0000");
    }

    #[test]
    fn compra_anulada_no_genera_lotes() {
        let p = Purchase {
            voided: true,
            items: vec![item("a", "1", "1")],
            ..Default::default()
        };
        assert!(lots_of_purchase(&p).unwrap().is_empty());
    }

    #[test]
    fn tipo_de_cambio_olvidado() {
        let p = Purchase {
            date: "2026-01-01".into(),
            currency: Some("USD".into()),
            items: vec![item("a", "1", "1")],
            ..Default::default()
        };
        assert_eq!(
            validate_purchase(&p, Some("ARS")).unwrap(),
            ["La compra está en USD: indicá cuántos ARS vale 1 USD (tipo de cambio)."]
        );
    }
}
