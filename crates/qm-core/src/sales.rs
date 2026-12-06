//! Ventas (port de la aritmética de `src/domain/sales.ts`).
//!
//! Mismas reglas decimales que los presupuestos; la ganancia es INTERNA (usa el costo unitario
//! congelado al registrar la venta).

use serde::Serialize;

use crate::js::{self, OrderedMap};
use crate::money::{Dec, MONEY_SCALE, ParseDecError, d, round_money, sum, to_dec};
use crate::quote::{CommercialTotals, LineIn, QuoteIn, commercial_totals, dec};

#[derive(Clone, Debug, Default)]
pub struct PaymentIn {
    pub amount: Dec,
}
crate::from_json!(PaymentIn { amount: "amount" });

#[derive(Clone, Debug, Default)]
pub struct SaleIn {
    pub items: Vec<LineIn>,
    pub global_discount_pct: Dec,
    pub shipping_charged: Dec,
    pub tax_pct: Dec,
    pub status: Option<String>,
    pub cancelled: Option<bool>,
    pub channel: String,
    pub platform: String,
    pub customer_id: Option<String>,
    pub customer_name: String,
}
crate::from_json!(SaleIn {
    items: "items",
    global_discount_pct: "globalDiscountPct",
    shipping_charged: "shippingCharged",
    tax_pct: "taxPct",
    status: "status",
    cancelled: "cancelled",
    channel: "channel",
    platform: "platform",
    customer_id: "customerId",
    customer_name: "customerName"
});

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SaleTotals {
    pub commercial: CommercialTotals,
    pub total: String,
    /// INTERNO
    pub cost: String,
    /// INTERNO: base sin impuesto ni envío − costo de mercadería.
    pub profit: String,
}

fn money(v: &Dec) -> String {
    to_dec(v, MONEY_SCALE)
}

pub fn sale_totals(s: &SaleIn) -> SaleTotals {
    let commercial = commercial_totals(&QuoteIn {
        items: s.items.clone(),
        global_discount_pct: s.global_discount_pct.clone(),
        tax_pct: s.tax_pct.clone(),
        shipping_charged: s.shipping_charged.clone(),
        shipping_cost: Dec::zero(),
    });
    let cost = sum(&s
        .items
        .iter()
        .map(|it| round_money(&it.quantity.mul(&it.unit_cost)))
        .collect::<Vec<_>>());
    let base: Dec = commercial.taxable_base.parse().expect("importe propio");
    SaleTotals {
        total: commercial.total.clone(),
        cost: money(&cost),
        profit: money(&base.sub(&cost)),
        commercial,
    }
}

/// Estado efectivo (registros viejos sin `status` = entregado; `cancelled` manda).
pub fn sale_status(status: Option<&str>, cancelled: Option<bool>) -> &str {
    if cancelled == Some(true) {
        return "cancelado";
    }
    status.unwrap_or("entregado")
}

/// ¿Suma en el historial (y descuenta stock)? Borradores y cancelados no.
pub fn sale_counts(status: Option<&str>, cancelled: Option<bool>) -> bool {
    matches!(sale_status(status, cancelled), "confirmado" | "entregado")
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SalePaymentInfo {
    pub paid: String,
    pub balance: String,
    pub fully_paid: bool,
}

/// Cobrado y saldo. Sin lista de pagos = cobrada en su totalidad.
pub fn sale_payments(payments: Option<&[PaymentIn]>, total: &Dec) -> SalePaymentInfo {
    let Some(payments) = payments else {
        return SalePaymentInfo {
            paid: money(total),
            balance: "0.00".into(),
            fully_paid: true,
        };
    };
    let paid = round_money(&sum(&payments.iter().map(|p| round_money(&p.amount)).collect::<Vec<_>>()));
    let balance = round_money(&total.sub(&paid));
    SalePaymentInfo {
        paid: money(&paid),
        fully_paid: !balance.is_positive(),
        balance: money(&balance),
    }
}

// ---------------- Validación (texto crudo) ----------------

#[derive(Clone, Debug, Default)]
pub struct SaleItemCheck {
    pub description: String,
    pub quantity: Option<String>,
    pub unit_price: Option<String>,
    pub discount_pct: Option<String>,
}
crate::from_json!(SaleItemCheck {
    description: "description",
    quantity: "quantity",
    unit_price: "unitPrice",
    discount_pct: "discountPct"
});

#[derive(Clone, Debug, Default)]
pub struct PaymentCheck {
    pub amount: Option<String>,
    pub date: String,
}
crate::from_json!(PaymentCheck {
    amount: "amount",
    date: "date"
});

#[derive(Clone, Debug, Default)]
pub struct DeliveryCheck {
    pub mode: String,
    pub address: String,
    pub internal_cost: Option<String>,
}
crate::from_json!(DeliveryCheck {
    mode: "mode",
    address: "address",
    internal_cost: "internalCost"
});

#[derive(Clone, Debug, Default)]
pub struct SaleCheck {
    pub date: String,
    pub items: Vec<SaleItemCheck>,
    pub global_discount_pct: Option<String>,
    pub shipping_charged: Option<String>,
    pub tax_pct: Option<String>,
    pub channel: String,
    pub platform: String,
    pub payments: Option<Vec<PaymentCheck>>,
    pub delivery: Option<DeliveryCheck>,
}
crate::from_json!(SaleCheck {
    date: "date",
    items: "items",
    global_discount_pct: "globalDiscountPct",
    shipping_charged: "shippingCharged",
    tax_pct: "taxPct",
    channel: "channel",
    platform: "platform",
    payments: "payments",
    delivery: "delivery"
});

/// `!x` de JS para un texto opcional: vacío, `null` o ausente.
fn falsy(v: &Option<String>) -> bool {
    v.as_deref().is_none_or(str::is_empty)
}

fn out_of_pct(v: &Option<String>) -> Result<bool, ParseDecError> {
    if falsy(v) {
        return Ok(false);
    }
    let x = dec(v)?;
    Ok(x < Dec::zero() || x > Dec::from_i64(100))
}

/// Mismos mensajes que `validateSale` en TS.
pub fn validate_sale(s: &SaleCheck) -> Result<Vec<String>, ParseDecError> {
    let zero = Dec::zero();
    let mut e = Vec::new();
    if !js::is_iso_date(&s.date) {
        e.push("Indicá la fecha de la venta.".to_string());
    }
    if s.items.is_empty() {
        e.push("Agregá al menos un producto o concepto vendido.".to_string());
    }
    for (i, it) in s.items.iter().enumerate() {
        let n = i + 1;
        if js::is_blank(&it.description) {
            e.push(format!("Renglón {n}: falta la descripción."));
        }
        if falsy(&it.quantity) || dec(&it.quantity)? <= zero {
            e.push(format!("Renglón {n}: la cantidad debe ser mayor que 0."));
        }
        if falsy(&it.unit_price) || dec(&it.unit_price)? < zero {
            e.push(format!("Renglón {n}: el precio no puede ser negativo."));
        }
        if out_of_pct(&it.discount_pct)? {
            e.push(format!("Renglón {n}: el descuento debe estar entre 0 y 100 %."));
        }
    }
    if out_of_pct(&s.global_discount_pct)? {
        e.push("El descuento general debe estar entre 0 y 100 %.".to_string());
    }
    if !falsy(&s.shipping_charged) && dec(&s.shipping_charged)? < zero {
        e.push("El envío no puede ser negativo.".to_string());
    }
    if out_of_pct(&s.tax_pct)? {
        e.push("El impuesto debe estar entre 0 y 100 %.".to_string());
    }
    if s.channel == "online" && js::is_blank(&s.platform) {
        e.push("Indicá por dónde se hizo la venta online.".to_string());
    }
    for (i, p) in s.payments.iter().flatten().enumerate() {
        if falsy(&p.amount) || dec(&p.amount)? <= zero {
            e.push(format!("Pago {}: el importe debe ser mayor que 0.", i + 1));
        }
        if !js::is_iso_date(&p.date) {
            e.push(format!("Pago {}: indicá la fecha.", i + 1));
        }
    }
    if let Some(delivery) = &s.delivery {
        if delivery.mode == "envio" && js::is_blank(&delivery.address) {
            e.push("Indicá la dirección de entrega.".to_string());
        }
        if d(delivery.internal_cost.as_deref())? < zero {
            e.push("El costo del envío no puede ser negativo.".to_string());
        }
    }
    Ok(e)
}

// ---------------- Resumen ----------------

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct ChannelSummary {
    pub count: u32,
    pub total: String,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct ByChannel {
    pub presencial: ChannelSummary,
    pub online: ChannelSummary,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct PlatformSummary {
    pub platform: String,
    pub count: u32,
    pub total: String,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct CustomerSummary {
    pub key: String,
    pub name: String,
    pub count: u32,
    pub total: String,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SalesSummary {
    pub count: u32,
    pub total: String,
    /// INTERNO
    pub profit: String,
    pub by_channel: ByChannel,
    pub by_platform: Vec<PlatformSummary>,
    pub by_customer: Vec<CustomerSummary>,
}

struct Acc {
    name: String,
    count: u32,
    total: Dec,
}

fn add_to(acc: &mut Acc, total: &Dec) {
    acc.count += 1;
    acc.total = round_money(&acc.total.add(total));
}

/// Resume ventas confirmadas o entregadas. `byCustomer` agrupa por cliente registrado o por nombre libre.
/// Error si una venta contada tiene un canal desconocido (en TS fallaría igual).
pub fn summarize_sales(sales: &[SaleIn]) -> Result<SalesSummary, String> {
    let live: Vec<&SaleIn> = sales.iter().filter(|s| sale_counts(s.status.as_deref(), s.cancelled)).collect();
    let mut presencial = Acc {
        name: String::new(),
        count: 0,
        total: Dec::zero(),
    };
    let mut online = Acc {
        name: String::new(),
        count: 0,
        total: Dec::zero(),
    };
    let mut platforms: OrderedMap<Acc> = OrderedMap::default();
    let mut customers: OrderedMap<Acc> = OrderedMap::default();
    let mut totals = Vec::with_capacity(live.len());
    let mut profits = Vec::with_capacity(live.len());
    for s in &live {
        let t = sale_totals(s);
        let total: Dec = t.total.parse().expect("importe propio");
        match s.channel.as_str() {
            "presencial" => add_to(&mut presencial, &total),
            "online" => add_to(&mut online, &total),
            other => return Err(format!("Canal de venta desconocido: {other:?}")),
        }
        if s.channel == "online" {
            let mut p = platforms.get(&s.platform).map(|a| Acc {
                name: String::new(),
                count: a.count,
                total: a.total.clone(),
            });
            let acc = p.get_or_insert_with(|| Acc {
                name: String::new(),
                count: 0,
                total: Dec::zero(),
            });
            add_to(acc, &total);
            platforms.set(s.platform.clone(), p.expect("recién creado"));
        }
        let name = js::trim(&s.customer_name);
        let key = match &s.customer_id {
            Some(id) => id.clone(),
            None => format!(
                "nombre:{}",
                if name.is_empty() {
                    "consumidor final".to_string()
                } else {
                    name.to_lowercase()
                }
            ),
        };
        let mut c = match customers.get(&key) {
            Some(a) => Acc {
                name: a.name.clone(),
                count: a.count,
                total: a.total.clone(),
            },
            None => Acc {
                name: if name.is_empty() {
                    "Consumidor final".into()
                } else {
                    name.to_string()
                },
                count: 0,
                total: Dec::zero(),
            },
        };
        add_to(&mut c, &total);
        customers.set(key, c);
        totals.push(total);
        profits.push(t.profit.parse::<Dec>().expect("importe propio"));
    }
    let by_total = |a: &Dec, b: &Dec| b.cmp(a);
    let mut by_platform: Vec<PlatformSummary> = platforms
        .into_entries()
        .into_iter()
        .map(|(platform, a)| PlatformSummary {
            platform,
            count: a.count,
            total: money(&a.total),
        })
        .collect();
    by_platform.sort_by(|a, b| by_total(&a.total.parse().expect("propio"), &b.total.parse().expect("propio")));
    let mut by_customer: Vec<CustomerSummary> = customers
        .into_entries()
        .into_iter()
        .map(|(key, a)| CustomerSummary {
            key,
            name: a.name,
            count: a.count,
            total: money(&a.total),
        })
        .collect();
    by_customer.sort_by(|a, b| by_total(&a.total.parse().expect("propio"), &b.total.parse().expect("propio")));
    let channel = |a: Acc| ChannelSummary {
        count: a.count,
        total: money(&a.total),
    };
    Ok(SalesSummary {
        count: live.len() as u32,
        total: money(&sum(&totals)),
        profit: money(&sum(&profits)),
        by_channel: ByChannel {
            presencial: channel(presencial),
            online: channel(online),
        },
        by_platform,
        by_customer,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sale(channel: &str, platform: &str, name: &str, price: &str, status: Option<&str>) -> SaleIn {
        SaleIn {
            items: vec![LineIn {
                quantity: "2".parse().unwrap(),
                unit_price: price.parse().unwrap(),
                discount_pct: Dec::zero(),
                unit_cost: "100".parse().unwrap(),
            }],
            channel: channel.into(),
            platform: platform.into(),
            customer_name: name.into(),
            status: status.map(Into::into),
            ..Default::default()
        }
    }

    #[test]
    fn resumen_por_canal_y_cliente() {
        let sales = vec![
            sale("presencial", "", " Ana ", "150", None),
            sale("online", "Instagram", "ana", "500", Some("confirmado")),
            sale("online", "Instagram", "", "10", Some("borrador")),
            sale("online", "WhatsApp", "", "50", Some("entregado")),
        ];
        let r = summarize_sales(&sales).unwrap();
        assert_eq!(r.count, 3);
        assert_eq!(r.total, "1400.00");
        assert_eq!(r.profit, "800.00");
        assert_eq!(r.by_channel.online.total, "1100.00");
        assert_eq!(r.by_platform[0].platform, "Instagram");
        assert_eq!(r.by_customer[0].key, "nombre:ana");
        assert_eq!(r.by_customer[0].name, "Ana");
        assert_eq!(r.by_customer[0].count, 2);
        assert_eq!(r.by_customer[1].name, "Consumidor final");
    }

    #[test]
    fn pagos() {
        let total: Dec = "100".parse().unwrap();
        assert!(sale_payments(None, &total).fully_paid);
        let p = sale_payments(
            Some(&[PaymentIn {
                amount: "30.005".parse().unwrap(),
            }]),
            &total,
        );
        assert_eq!((p.paid.as_str(), p.balance.as_str(), p.fully_paid), ("30.01", "69.99", false));
    }
}
