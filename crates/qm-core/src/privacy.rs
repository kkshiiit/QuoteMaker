//! Frontera de privacidad (port de `src/privacy/publicQuote.ts`, `publicReceipt.ts` y
//! `publicProduct.ts`).
//!
//! Los documentos públicos son structs que **no tienen** campos internos: costos, márgenes,
//! ganancia, costo real del envío, proveedores, notas internas, stock ni adjuntos. Las entradas se
//! leen con structs que tampoco los tienen, así que la lectura los descarta: un dato
//! interno no puede llegar a la salida porque ningún tipo lo puede guardar.
//!
//! Lo que sigue en TypeScript: normalizar los links de redes (usa `URL` de la web) y dar formato
//! al precio de un producto (`Intl`). Ambos llegan ya listos y se copian campo por campo.

use serde::Serialize;

use crate::json::{FromJson, Json};

use crate::js;
use crate::money::{Dec, ParseDecError, d};
use crate::quote::{LineIn, QuoteIn, commercial_totals};
use crate::sales::{PaymentIn, SaleIn, sale_payments, sale_status, sale_totals};

// ---------------- Lectura tolerante, como en TS ----------------

/// `str()` de TS: el texto si es string; si no, vacío.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct Text(pub String);

impl FromJson for Text {
    fn from_json(v: &Json) -> Result<Self, String> {
        Ok(Text(match v {
            Json::Str(s) => s.clone(),
            _ => String::new(),
        }))
    }
}

/// Verdad de JavaScript (`if (x)`).
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Truthy(pub bool);

impl FromJson for Truthy {
    fn from_json(v: &Json) -> Result<Self, String> {
        Ok(Truthy(match v {
            Json::Null | Json::Bool(false) => false,
            // cero si todos los dígitos de la mantisa son 0 (sin pasar por f64)
            Json::Num(n) => n
                .split(['e', 'E'])
                .next()
                .unwrap_or("")
                .bytes()
                .any(|c| c.is_ascii_digit() && c != b'0'),
            Json::Str(s) => !s.is_empty(),
            _ => true,
        }))
    }
}

/// `x || fallback` para textos.
fn or(v: &str, fallback: &str) -> String {
    if v.is_empty() { fallback.to_string() } else { v.to_string() }
}

/// `x || '0'` para porcentajes que se copian tal cual.
fn pct_text(v: &Option<String>) -> String {
    or(v.as_deref().unwrap_or(""), "0")
}

// ---------------- Entradas (sólo campos públicos o necesarios para calcular) ----------------

#[derive(Clone, Debug, Default)]
pub struct SettingsSrc {
    pub business_name: Text,
    pub legal_name: Text,
    pub tax_id: Text,
    pub phone: Text,
    pub email: Text,
    pub address: Text,
    pub website: Text,
    pub currency: Text,
    pub locale: Text,
    pub tax_label: Text,
    pub show_business_tax_id: Truthy,
    pub show_business_contact_phone: Truthy,
    pub show_business_contact_email: Truthy,
    pub show_business_address: Truthy,
}
crate::from_json!(SettingsSrc {
    business_name: "businessName",
    legal_name: "legalName",
    tax_id: "taxId",
    phone: "phone",
    email: "email",
    address: "address",
    website: "website",
    currency: "currency",
    locale: "locale",
    tax_label: "taxLabel",
    show_business_tax_id: "showBusinessTaxId",
    show_business_contact_phone: "showBusinessContactPhone",
    show_business_contact_email: "showBusinessContactEmail",
    show_business_address: "showBusinessAddress"
});

#[derive(Clone, Debug, Default)]
pub struct BusinessSnap {
    pub business_name: Text,
    pub legal_name: Text,
    pub tax_id: Text,
    pub phone: Text,
    pub email: Text,
    pub address: Text,
    pub website: Text,
}
crate::from_json!(BusinessSnap {
    business_name: "businessName",
    legal_name: "legalName",
    tax_id: "taxId",
    phone: "phone",
    email: "email",
    address: "address",
    website: "website"
});

#[derive(Clone, Debug, Default)]
pub struct CustomerSnap {
    pub name: Text,
    pub phone: Text,
    pub email: Text,
    pub address: Text,
    pub tax_id: Text,
}
crate::from_json!(CustomerSnap {
    name: "name",
    phone: "phone",
    email: "email",
    address: "address",
    tax_id: "taxId"
});

/// Renglón: descripción, unidad y números. Ni costo unitario ni notas.
#[derive(Clone, Debug, Default)]
pub struct ItemSrc {
    pub description: Text,
    pub unit: Text,
    pub quantity: Option<String>,
    pub unit_price: Dec,
    pub discount_pct: Option<String>,
}
crate::from_json!(ItemSrc {
    description: "description",
    unit: "unit",
    quantity: "quantity",
    unit_price: "unitPrice",
    discount_pct: "discountPct"
});

#[derive(Clone, Debug, Default)]
pub struct FrozenSrc {
    pub business: Option<BusinessSnap>,
    pub customer: Option<CustomerSnap>,
    pub items: Vec<ItemSrc>,
    pub global_discount_pct: Option<String>,
    pub tax_pct: Option<String>,
    pub tax_label: Option<Text>,
    pub shipping_charged: Dec,
    pub conditions: Text,
    pub commercial_notes: Text,
    pub issue_date: Text,
    pub valid_until: Text,
    pub currency: Option<Text>,
}
crate::from_json!(FrozenSrc {
    business: "business",
    customer: "customer",
    items: "items",
    global_discount_pct: "globalDiscountPct",
    tax_pct: "taxPct",
    tax_label: "taxLabel",
    shipping_charged: "shippingCharged",
    conditions: "conditions",
    commercial_notes: "commercialNotes",
    issue_date: "issueDate",
    valid_until: "validUntil",
    currency: "currency"
});

#[derive(Clone, Debug, Default)]
pub struct QuoteSrc {
    pub status: Text,
    pub number: Text,
    pub customer_snapshot: Option<CustomerSnap>,
    pub items: Vec<ItemSrc>,
    pub global_discount_pct: Option<String>,
    pub tax_pct: Option<String>,
    pub shipping_charged: Dec,
    pub conditions: Text,
    pub commercial_notes: Text,
    pub issue_date: Text,
    pub valid_until: Text,
    pub frozen: Option<FrozenSrc>,
}
crate::from_json!(QuoteSrc {
    status: "status",
    number: "number",
    customer_snapshot: "customerSnapshot",
    items: "items",
    global_discount_pct: "globalDiscountPct",
    tax_pct: "taxPct",
    shipping_charged: "shippingCharged",
    conditions: "conditions",
    commercial_notes: "commercialNotes",
    issue_date: "issueDate",
    valid_until: "validUntil",
    frozen: "frozen"
});

#[derive(Clone, Debug, Default, Serialize, PartialEq, Eq)]
pub struct SocialLink {
    pub network: String,
    pub label: String,
    pub url: String,
}
crate::from_json!(SocialLink {
    network: "network",
    label: "label",
    url: "url"
});

// ---------------- Salidas: los documentos públicos ----------------

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PublicBusiness {
    pub name: String,
    pub legal_name: String,
    pub tax_id: String,
    pub phone: String,
    pub email: String,
    pub address: String,
    pub website: String,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PublicCustomer {
    pub name: String,
    pub phone: String,
    pub email: String,
    pub address: String,
    pub tax_id: String,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PublicLine {
    pub description: String,
    pub unit: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub quantity: Option<String>,
    pub unit_price: String,
    pub discount_pct: String,
    pub line_total: String,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PublicTotals {
    pub subtotal: String,
    pub line_discounts: String,
    pub global_discount_pct: String,
    pub global_discount: String,
    pub tax_label: String,
    pub tax_pct: String,
    pub tax: String,
    pub shipping: String,
    pub total: String,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PublicQuoteDocument {
    pub schema: &'static str,
    pub is_draft: bool,
    pub number: String,
    pub issue_date: String,
    pub valid_until: String,
    pub currency: String,
    pub locale: String,
    pub business: PublicBusiness,
    pub customer: PublicCustomer,
    pub lines: Vec<PublicLine>,
    pub totals: PublicTotals,
    pub conditions: String,
    pub notes: String,
    pub socials: Vec<SocialLink>,
}

pub const QUOTE_SCHEMA: &str = "quotemaker.public-quote/1";
pub const RECEIPT_SCHEMA: &str = "quotemaker.public-receipt/1";
pub const PRODUCT_SCHEMA: &str = "chediek.public-product/1";

fn business_from_settings(s: &SettingsSrc) -> PublicBusiness {
    let shown = |flag: Truthy, v: &Text| if flag.0 { v.0.clone() } else { String::new() };
    PublicBusiness {
        name: s.business_name.0.clone(),
        legal_name: s.legal_name.0.clone(),
        tax_id: shown(s.show_business_tax_id, &s.tax_id),
        phone: shown(s.show_business_contact_phone, &s.phone),
        email: shown(s.show_business_contact_email, &s.email),
        address: shown(s.show_business_address, &s.address),
        website: s.website.0.clone(),
    }
}

fn copy_socials(socials: &[SocialLink]) -> Vec<SocialLink> {
    socials
        .iter()
        .map(|l| SocialLink {
            network: l.network.clone(),
            label: l.label.clone(),
            url: l.url.clone(),
        })
        .collect()
}

fn line_in(it: &ItemSrc) -> Result<LineIn, ParseDecError> {
    Ok(LineIn {
        quantity: d(it.quantity.as_deref())?,
        unit_price: it.unit_price.clone(),
        discount_pct: d(it.discount_pct.as_deref())?,
        unit_cost: Dec::zero(),
    })
}

/// Renglones públicos a partir de los totales comerciales ya calculados.
fn public_lines(items: &[ItemSrc], totals: &crate::quote::CommercialTotals) -> Vec<PublicLine> {
    items
        .iter()
        .zip(&totals.lines)
        .map(|(it, l)| PublicLine {
            description: it.description.0.clone(),
            unit: it.unit.0.clone(),
            quantity: it.quantity.clone(),
            unit_price: l.unit_price.clone(),
            discount_pct: pct_text(&it.discount_pct),
            line_total: l.net.clone(),
        })
        .collect()
}

#[derive(Clone, Debug, Default)]
pub struct PublicQuoteIn {
    pub quote: QuoteSrc,
    pub settings: SettingsSrc,
    /// Ya normalizados (y vacío si se eligió no incluirlos).
    pub socials: Vec<SocialLink>,
}
crate::from_json!(PublicQuoteIn {
    quote: "quote",
    settings: "settings",
    socials: "socials"
});

/// Único punto por donde un presupuesto pasa a un documento comercial.
pub fn public_quote(i: &PublicQuoteIn) -> Result<PublicQuoteDocument, String> {
    let q = &i.quote;
    let s = &i.settings;
    let f = q.frozen.as_ref();
    // versión efectiva: la congelada si existe
    let items = f.map_or(&q.items, |f| &f.items);
    let global_pct = f.map_or(&q.global_discount_pct, |f| &f.global_discount_pct);
    let tax_pct = f.map_or(&q.tax_pct, |f| &f.tax_pct);
    let shipping_charged = f.map_or(&q.shipping_charged, |f| &f.shipping_charged);
    let customer = match f {
        Some(f) => f.customer.as_ref(),
        None => q.customer_snapshot.as_ref(),
    }
    .ok_or("El presupuesto no tiene datos del cliente.")?;
    let parse = |e: ParseDecError| e.to_string();
    let totals = commercial_totals(&QuoteIn {
        items: items.iter().map(line_in).collect::<Result<_, _>>().map_err(parse)?,
        global_discount_pct: d(global_pct.as_deref()).map_err(parse)?,
        tax_pct: d(tax_pct.as_deref()).map_err(parse)?,
        shipping_charged: shipping_charged.clone(),
        shipping_cost: Dec::zero(),
    });
    let business = match f.and_then(|f| f.business.as_ref()) {
        Some(b) => PublicBusiness {
            name: b.business_name.0.clone(),
            legal_name: b.legal_name.0.clone(),
            tax_id: b.tax_id.0.clone(),
            phone: b.phone.0.clone(),
            email: b.email.0.clone(),
            address: b.address.0.clone(),
            website: b.website.0.clone(),
        },
        None => business_from_settings(s),
    };
    let currency = f.and_then(|f| f.currency.as_ref()).unwrap_or(&s.currency);
    let tax_label = f.and_then(|f| f.tax_label.as_ref()).unwrap_or(&s.tax_label);
    Ok(PublicQuoteDocument {
        schema: QUOTE_SCHEMA,
        is_draft: q.status.0 == "draft",
        number: q.number.0.clone(),
        issue_date: f.map_or(&q.issue_date, |f| &f.issue_date).0.clone(),
        valid_until: f.map_or(&q.valid_until, |f| &f.valid_until).0.clone(),
        currency: currency.0.clone(),
        locale: or(&s.locale.0, "es-AR"),
        business,
        customer: PublicCustomer {
            name: customer.name.0.clone(),
            phone: customer.phone.0.clone(),
            email: customer.email.0.clone(),
            address: customer.address.0.clone(),
            tax_id: customer.tax_id.0.clone(),
        },
        lines: public_lines(items, &totals),
        totals: PublicTotals {
            subtotal: totals.subtotal.clone(),
            line_discounts: totals.line_discounts.clone(),
            global_discount_pct: pct_text(global_pct),
            global_discount: totals.global_discount.clone(),
            tax_label: or(&tax_label.0, "Impuestos"),
            tax_pct: pct_text(tax_pct),
            tax: totals.tax.clone(),
            shipping: totals.shipping.clone(),
            total: totals.total.clone(),
        },
        conditions: f.map_or(&q.conditions, |f| &f.conditions).0.clone(),
        notes: f.map_or(&q.commercial_notes, |f| &f.commercial_notes).0.clone(),
        socials: copy_socials(&i.socials),
    })
}

// ---------------- Recibos de ventas y pedidos ----------------

#[derive(Clone, Debug, Default)]
pub struct PaymentSrc {
    pub date: Text,
    pub note: Text,
    pub method: Text,
    pub amount: Option<String>,
}
crate::from_json!(PaymentSrc {
    date: "date",
    note: "note",
    method: "method",
    amount: "amount"
});

/// Entrega: modo, dirección y fecha. Nunca el costo interno ni el detalle del cálculo.
#[derive(Clone, Debug, Default)]
pub struct DeliverySrc {
    pub mode: Text,
    pub address: Text,
    pub date: Text,
}
crate::from_json!(DeliverySrc {
    mode: "mode",
    address: "address",
    date: "date"
});

#[derive(Clone, Debug, Default)]
pub struct SaleSrc {
    pub number: Text,
    pub date: Text,
    pub status: Option<String>,
    pub cancelled: Option<bool>,
    pub customer_name: Text,
    pub items: Vec<ItemSrc>,
    pub global_discount_pct: Option<String>,
    pub tax_pct: Option<String>,
    pub shipping_charged: Dec,
    pub payments: Option<Vec<PaymentSrc>>,
    pub delivery: Option<DeliverySrc>,
    pub payment_method: Text,
}
crate::from_json!(SaleSrc {
    number: "number",
    date: "date",
    status: "status",
    cancelled: "cancelled",
    customer_name: "customerName",
    items: "items",
    global_discount_pct: "globalDiscountPct",
    tax_pct: "taxPct",
    shipping_charged: "shippingCharged",
    payments: "payments",
    delivery: "delivery",
    payment_method: "paymentMethod"
});

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
pub struct PublicReceiptCustomer {
    pub name: String,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
pub struct PublicDelivery {
    pub mode: &'static str,
    pub address: String,
    pub date: String,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
pub struct PublicReceiptPayment {
    pub date: String,
    pub note: String,
    pub method: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub amount: Option<String>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PublicReceipt {
    pub schema: &'static str,
    pub kind: &'static str,
    pub number: String,
    pub date: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub status: Option<&'static str>,
    pub currency: String,
    pub locale: String,
    pub business: PublicBusiness,
    pub customer: PublicReceiptCustomer,
    pub delivery: PublicDelivery,
    pub lines: Vec<PublicLine>,
    pub totals: PublicTotals,
    pub payments: Vec<PublicReceiptPayment>,
    pub paid: String,
    pub balance: String,
    pub payment_method: String,
    pub socials: Vec<SocialLink>,
}

/// Igual que `ORDER_STATUS_LABELS` en `src/domain/types.ts`.
pub fn order_status_label(status: &str) -> Option<&'static str> {
    match status {
        "borrador" => Some("Borrador"),
        "confirmado" => Some("Confirmado · por entregar"),
        "entregado" => Some("Entregado"),
        "cancelado" => Some("Cancelado"),
        _ => None,
    }
}

#[derive(Clone, Debug, Default)]
pub struct PublicReceiptIn {
    pub sale: SaleSrc,
    pub settings: SettingsSrc,
    pub socials: Vec<SocialLink>,
}
crate::from_json!(PublicReceiptIn {
    sale: "sale",
    settings: "settings",
    socials: "socials"
});

pub fn public_receipt(i: &PublicReceiptIn) -> Result<PublicReceipt, String> {
    let s = &i.sale;
    let parse = |e: ParseDecError| e.to_string();
    let payments_in = match &s.payments {
        Some(ps) => Some(
            ps.iter()
                .map(|p| {
                    Ok(PaymentIn {
                        amount: d(p.amount.as_deref())?,
                    })
                })
                .collect::<Result<Vec<_>, ParseDecError>>()
                .map_err(parse)?,
        ),
        None => None,
    };
    let t = sale_totals(&SaleIn {
        items: s.items.iter().map(line_in).collect::<Result<_, _>>().map_err(parse)?,
        global_discount_pct: d(s.global_discount_pct.as_deref()).map_err(parse)?,
        tax_pct: d(s.tax_pct.as_deref()).map_err(parse)?,
        shipping_charged: s.shipping_charged.clone(),
        ..Default::default()
    });
    let c = &t.commercial;
    let total: Dec = t.total.parse().map_err(parse)?;
    let pay = sale_payments(payments_in.as_deref(), &total);
    let st = sale_status(s.status.as_deref(), s.cancelled);
    let envio = s.delivery.as_ref().is_some_and(|d| d.mode.0 == "envio");
    Ok(PublicReceipt {
        schema: RECEIPT_SCHEMA,
        kind: if st == "entregado" { "Recibo" } else { "Pedido" },
        number: s.number.0.clone(),
        date: s.date.0.clone(),
        status: order_status_label(st),
        currency: i.settings.currency.0.clone(),
        locale: or(&i.settings.locale.0, "es-AR"),
        business: business_from_settings(&i.settings),
        customer: PublicReceiptCustomer {
            name: s.customer_name.0.clone(),
        },
        delivery: PublicDelivery {
            mode: if envio { "envio" } else { "retiro" },
            address: if envio {
                s.delivery.as_ref().map(|d| d.address.0.clone()).unwrap_or_default()
            } else {
                String::new()
            },
            date: s.delivery.as_ref().map(|d| d.date.0.clone()).unwrap_or_default(),
        },
        lines: public_lines(&s.items, c),
        totals: PublicTotals {
            subtotal: c.subtotal.clone(),
            line_discounts: c.line_discounts.clone(),
            global_discount_pct: pct_text(&s.global_discount_pct),
            global_discount: c.global_discount.clone(),
            tax_label: or(&i.settings.tax_label.0, "Impuestos"),
            tax_pct: pct_text(&s.tax_pct),
            tax: c.tax.clone(),
            shipping: c.shipping.clone(),
            total: c.total.clone(),
        },
        payments: s
            .payments
            .iter()
            .flatten()
            .map(|p| PublicReceiptPayment {
                date: p.date.0.clone(),
                note: p.note.0.clone(),
                method: p.method.0.clone(),
                amount: p.amount.clone(),
            })
            .collect(),
        paid: pay.paid,
        balance: pay.balance,
        payment_method: s.payment_method.0.clone(),
        socials: copy_socials(&i.socials),
    })
}

// ---------------- Compartir productos ----------------

#[derive(Clone, Debug, Default)]
pub struct ProductSrc {
    pub name: Text,
    pub description: Text,
    pub unit: Text,
}
crate::from_json!(ProductSrc {
    name: "name",
    description: "description",
    unit: "unit"
});

#[derive(Clone, Debug, Default)]
pub struct PublicProductIn {
    pub product: ProductSrc,
    pub business_name: Text,
    /// Precio ya formateado, o vacío si no se incluye.
    pub price: Text,
    pub socials: Vec<SocialLink>,
}
crate::from_json!(PublicProductIn {
    product: "product",
    business_name: "businessName",
    price: "price",
    socials: "socials"
});

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PublicProduct {
    pub schema: &'static str,
    pub name: String,
    pub description: String,
    pub unit: String,
    pub price: String,
    pub business_name: String,
    pub socials: Vec<SocialLink>,
}

pub fn public_product(i: &PublicProductIn) -> PublicProduct {
    PublicProduct {
        schema: PRODUCT_SCHEMA,
        name: js::trim(&i.product.name.0).to_string(),
        description: js::trim(&i.product.description.0).to_string(),
        unit: i.product.unit.0.clone(),
        price: i.price.0.clone(),
        business_name: js::trim(&i.business_name.0).to_string(),
        socials: copy_socials(&i.socials),
    }
}

// ---------------- Allowlists (las mismas que en TS; una prueba lo verifica) ----------------

pub type Allowlist = &'static [(&'static str, &'static [&'static str])];

const BUSINESS: &[&str] = &["name", "legalName", "taxId", "phone", "email", "address", "website"];
const LINE: &[&str] = &["description", "unit", "quantity", "unitPrice", "discountPct", "lineTotal"];
const TOTALS: &[&str] = &[
    "subtotal",
    "lineDiscounts",
    "globalDiscountPct",
    "globalDiscount",
    "taxLabel",
    "taxPct",
    "tax",
    "shipping",
    "total",
];
const SOCIAL: &[&str] = &["network", "label", "url"];

pub const QUOTE_ALLOWLIST: Allowlist = &[
    (
        "root",
        &[
            "schema",
            "isDraft",
            "number",
            "issueDate",
            "validUntil",
            "currency",
            "locale",
            "business",
            "customer",
            "lines",
            "totals",
            "conditions",
            "notes",
            "socials",
        ],
    ),
    ("social", SOCIAL),
    ("business", BUSINESS),
    ("customer", &["name", "phone", "email", "address", "taxId"]),
    ("line", LINE),
    ("totals", TOTALS),
];

pub const RECEIPT_ALLOWLIST: Allowlist = &[
    (
        "root",
        &[
            "schema",
            "kind",
            "number",
            "date",
            "status",
            "currency",
            "locale",
            "business",
            "customer",
            "delivery",
            "lines",
            "totals",
            "payments",
            "paid",
            "balance",
            "paymentMethod",
            "socials",
        ],
    ),
    ("business", BUSINESS),
    ("customer", &["name"]),
    ("delivery", &["mode", "address", "date"]),
    ("line", LINE),
    ("totals", TOTALS),
    ("payment", &["date", "note", "method", "amount"]),
    ("social", SOCIAL),
];

pub const PRODUCT_ALLOWLIST: Allowlist = &[
    (
        "root",
        &["schema", "name", "description", "unit", "price", "businessName", "socials"],
    ),
    ("social", SOCIAL),
];

fn list<'a>(a: Allowlist, part: &str) -> &'a [&'static str] {
    a.iter().find(|(k, _)| *k == part).map(|(_, v)| *v).unwrap_or(&[])
}

/// Claves de un objeto JSON fuera de la allowlist (`ruta.clave`).
fn extra_keys(v: &Json, allowed: &[&str], path: &str, out: &mut Vec<String>) {
    if let Json::Obj(m) = v {
        for (k, _) in m {
            if !allowed.contains(&k.as_str()) {
                out.push(format!("{path}.{k}"));
            }
        }
    }
}

/// Recorre un documento serializado y devuelve toda clave fuera de su allowlist.
pub fn violations(doc: &Json, a: Allowlist) -> Vec<String> {
    let mut out = Vec::new();
    extra_keys(doc, list(a, "root"), "doc", &mut out);
    for part in ["business", "customer", "totals", "delivery"] {
        if let Some(v) = doc.get(part) {
            extra_keys(v, list(a, part), part, &mut out);
        }
    }
    for (field, part) in [("lines", "line"), ("payments", "payment"), ("socials", "social")] {
        for (i, v) in doc.get(field).and_then(Json::as_array).into_iter().flatten().enumerate() {
            extra_keys(v, list(a, part), &format!("{field}[{i}]"), &mut out);
        }
    }
    out
}

/// Las allowlists como JSON (`{"quote":{"root":[...]},"receipt":…,"product":…}`), para comparar con TS.
pub fn allowlists_json() -> String {
    let list = |v: &[&str]| v.iter().map(|k| format!("{k:?}")).collect::<Vec<_>>().join(",");
    let obj = |a: Allowlist| a.iter().map(|(k, v)| format!("{k:?}:[{}]", list(v))).collect::<Vec<_>>().join(",");
    format!(
        "{{\"quote\":{{{}}},\"receipt\":{{{}}},\"product\":{{{}}}}}",
        obj(QUOTE_ALLOWLIST),
        obj(RECEIPT_ALLOWLIST),
        obj(PRODUCT_ALLOWLIST)
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::Value;

    /// Entrada desde un `json!` de prueba, por el mismo lector que usa el wasm.
    fn read<T: FromJson>(v: Value) -> T {
        crate::json::from_str(&v.to_string()).unwrap()
    }

    /// Documento serializado y vuelto a leer, como hace `public_output`.
    fn serialized<T: Serialize>(doc: &T) -> Json {
        crate::json::parse(&serde_json::to_string(doc).unwrap()).unwrap()
    }

    /// Valores «canario»: si alguno aparece en la salida, hubo una filtración.
    const CANARIES: &[&str] = &[
        "987654.3210",
        "SECRETO-INTERNO",
        "Proveedor Oculto",
        "4321.98",
        "MARGEN-77",
        "costo-real-envio",
    ];

    fn settings() -> Value {
        serde_json::json!({
            "businessName": "Chediek Home", "legalName": "Chediek SRL", "taxId": "30-1", "phone": "11", "email": "a@b.c",
            "address": "Calle 1", "website": "https://x.test", "currency": "ARS", "locale": "", "taxLabel": "",
            "showBusinessTaxId": true, "showBusinessContactPhone": 0, "showBusinessContactEmail": "sí", "showBusinessAddress": null,
            "defaultTargetMarginPct": "MARGEN-77", "supabaseKey": "SECRETO-INTERNO"
        })
    }

    fn leaky_item() -> Value {
        serde_json::json!({
            "id": "i1", "description": "Mesa", "unit": "u", "quantity": "2", "unitPrice": "1000", "discountPct": "",
            "unitCost": "987654.3210", "supplier": "Proveedor Oculto", "internalNotes": "SECRETO-INTERNO", "marginPct": "MARGEN-77"
        })
    }

    fn assert_clean(out: &str) {
        for c in CANARIES {
            assert!(!out.contains(c), "se filtró {c:?} en {out}");
        }
    }

    #[test]
    fn presupuesto_sin_datos_internos_y_con_claves_permitidas() {
        let input: PublicQuoteIn = read(serde_json::json!({
            "quote": {
                "status": "sent", "number": "P-00001", "customerSnapshot": { "name": "Ana", "taxId": 5, "notes": "SECRETO-INTERNO" },
                "items": [leaky_item()], "globalDiscountPct": "10", "taxPct": "21", "shippingCharged": "500",
                "shippingCost": "4321.98", "internalNotes": "SECRETO-INTERNO", "issueDate": "2026-12-01", "validUntil": "2026-12-15",
                "frozen": null, "events": [{ "type": "status", "note": "costo-real-envio" }]
            },
            "settings": settings(),
            "socials": [{ "network": "instagram", "label": "Instagram", "url": "https://instagram.com/x", "token": "SECRETO-INTERNO" }]
        }));
        let doc = public_quote(&input).unwrap();
        let out = serde_json::to_value(&doc).unwrap();
        assert_clean(&out.to_string());
        assert!(violations(&serialized(&doc), QUOTE_ALLOWLIST).is_empty());
        assert_eq!(doc.totals.total, "2678.00");
        assert_eq!(doc.locale, "es-AR");
        assert_eq!(doc.totals.tax_label, "Impuestos");
        assert_eq!(doc.business.tax_id, "30-1");
        assert_eq!(doc.business.phone, "");
        assert_eq!(doc.business.email, "a@b.c");
        assert_eq!(doc.customer.tax_id, "");
        assert_eq!(doc.lines[0].discount_pct, "0");
    }

    #[test]
    fn presupuesto_congelado_usa_la_copia() {
        let input: PublicQuoteIn = read(serde_json::json!({
            "quote": {
                "status": "sent", "number": "P-2", "customerSnapshot": { "name": "Nuevo" }, "items": [],
                "frozen": {
                    "business": { "businessName": "Viejo SA", "taxId": "20-9" }, "customer": { "name": "Ana" },
                    "items": [leaky_item()], "taxPct": "", "currency": null, "taxLabel": "IVA", "shippingCost": "4321.98"
                }
            },
            "settings": settings(),
        }));
        let doc = public_quote(&input).unwrap();
        assert_clean(&serde_json::to_string(&doc).unwrap());
        assert_eq!((doc.business.name.as_str(), doc.business.tax_id.as_str()), ("Viejo SA", "20-9"));
        assert_eq!(doc.customer.name, "Ana");
        assert_eq!((doc.currency.as_str(), doc.totals.tax_label.as_str()), ("ARS", "IVA"));
        assert_eq!(doc.totals.total, "2000.00");
    }

    #[test]
    fn recibo_sin_costos_ni_envio_interno() {
        let input: PublicReceiptIn = read(serde_json::json!({
            "sale": {
                "number": "V-1", "date": "2026-12-01", "status": "confirmado", "customerName": "Ana", "items": [leaky_item()],
                "payments": [{ "id": "p", "date": "2026-12-01", "amount": "500", "method": "Efectivo", "note": "Seña", "cost": "4321.98" }],
                "delivery": { "mode": "envio", "address": "Calle 2", "date": "", "internalCost": "4321.98", "internalNote": "costo-real-envio" },
                "notes": "SECRETO-INTERNO", "profit": "MARGEN-77"
            },
            "settings": settings(),
        }));
        let doc = public_receipt(&input).unwrap();
        let out = serde_json::to_value(&doc).unwrap();
        assert_clean(&out.to_string());
        assert!(violations(&serialized(&doc), RECEIPT_ALLOWLIST).is_empty());
        assert_eq!((doc.kind, doc.status), ("Pedido", Some("Confirmado · por entregar")));
        assert_eq!((doc.paid.as_str(), doc.balance.as_str()), ("500.00", "1500.00"));
        assert_eq!(doc.delivery.address, "Calle 2");
    }

    #[test]
    fn producto_sin_costo_ni_proveedor() {
        let input: PublicProductIn = read(serde_json::json!({
            "product": { "name": " Mesa ", "description": "\u{FEFF}Roble", "unit": "u", "currentCost": "987654.3210", "supplier": "Proveedor Oculto" },
            "businessName": "Chediek Home", "price": "$ 1.000,00", "socials": []
        }));
        let doc = public_product(&input);
        let out = serde_json::to_value(&doc).unwrap();
        assert_clean(&out.to_string());
        assert!(violations(&serialized(&doc), PRODUCT_ALLOWLIST).is_empty());
        assert_eq!((doc.name.as_str(), doc.description.as_str()), ("Mesa", "Roble"));
    }

    #[test]
    fn la_verificacion_detecta_claves_extra() {
        let doc = crate::json::parse(r#"{ "schema": "x", "unitCost": "1", "lines": [{ "description": "a", "cost": "2" }] }"#).unwrap();
        assert_eq!(violations(&doc, QUOTE_ALLOWLIST), vec!["doc.unitCost", "lines[0].cost"]);
    }
}
