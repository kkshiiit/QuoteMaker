//! API para JavaScript. Cada función recibe y devuelve strings decimales; un texto inválido o una
//! división por cero lanzan un `Error` de JavaScript (igual que big.js).

use wasm_bindgen::prelude::*;

use crate::money::{self, Dec};

fn parse(value: &str) -> Result<Dec, JsError> {
    money::d(Some(value)).map_err(|e| JsError::new(&format!("{e}: {value:?}")))
}

#[wasm_bindgen(js_name = decAdd)]
pub fn dec_add(a: &str, b: &str) -> Result<String, JsError> {
    Ok(parse(a)?.add(&parse(b)?).to_string())
}

#[wasm_bindgen(js_name = decSub)]
pub fn dec_sub(a: &str, b: &str) -> Result<String, JsError> {
    Ok(parse(a)?.sub(&parse(b)?).to_string())
}

#[wasm_bindgen(js_name = decMul)]
pub fn dec_mul(a: &str, b: &str) -> Result<String, JsError> {
    Ok(parse(a)?.mul(&parse(b)?).to_string())
}

#[wasm_bindgen(js_name = decDiv)]
pub fn dec_div(a: &str, b: &str) -> Result<String, JsError> {
    parse(a)?
        .div(&parse(b)?)
        .map(|q| q.to_string())
        .ok_or_else(|| JsError::new("División por cero"))
}

#[wasm_bindgen(js_name = decCmp)]
pub fn dec_cmp(a: &str, b: &str) -> Result<i32, JsError> {
    Ok(parse(a)?.cmp(&parse(b)?) as i32)
}

#[wasm_bindgen(js_name = decRound)]
pub fn dec_round(value: &str, scale: u32) -> Result<String, JsError> {
    Ok(parse(value)?.round(scale).to_string())
}

/// Texto normalizado (igual que `new Big(x).toString()`); lanza si no es un número válido.
#[wasm_bindgen(js_name = decNormalize)]
pub fn dec_normalize(value: &str) -> Result<String, JsError> {
    Ok(value
        .parse::<Dec>()
        .map_err(|e| JsError::new(&format!("{e}: {value:?}")))?
        .to_string())
}

/// `Big#round(dp, rm)` con los modos de big.js: 0 = hacia el cero, 1 = mitad hacia arriba, 3 = hacia arriba.
#[wasm_bindgen(js_name = decRoundMode)]
pub fn dec_round_mode(value: &str, scale: u32, mode: u8) -> Result<String, JsError> {
    let rounding = match mode {
        0 => money::Rounding::Down,
        1 => money::Rounding::HalfUp,
        3 => money::Rounding::Up,
        _ => return Err(JsError::new("Modo de redondeo no soportado")),
    };
    Ok(parse(value)?.round_with(scale, rounding).to_string())
}

/// `Big#toFixed(dp)` (mitad hacia arriba) o `toFixed()` sin decimales fijos.
#[wasm_bindgen(js_name = decToFixed)]
pub fn dec_to_fixed(value: &str, scale: Option<u32>) -> Result<String, JsError> {
    let v = parse(value)?;
    Ok(match scale {
        Some(s) => v.round(s).to_fixed(s),
        None => v.to_plain(),
    })
}

#[wasm_bindgen(js_name = toDec)]
pub fn to_dec(value: &str, scale: u32) -> Result<String, JsError> {
    Ok(money::to_dec(&parse(value)?, scale))
}

#[wasm_bindgen(js_name = decSum)]
pub fn dec_sum(values: Vec<String>) -> Result<String, JsError> {
    let parsed = values.iter().map(|v| parse(v)).collect::<Result<Vec<_>, _>>()?;
    Ok(money::sum(&parsed).to_string())
}

#[wasm_bindgen(js_name = pctOf)]
pub fn pct_of(base: &str, pct: &str) -> Result<String, JsError> {
    Ok(money::pct_of(&parse(base)?, &parse(pct)?).to_string())
}

#[wasm_bindgen(js_name = isValidDec)]
pub fn is_valid_dec(value: &str) -> bool {
    money::is_valid_dec(value)
}

#[wasm_bindgen(js_name = parseDecimalInput)]
pub fn parse_decimal_input(raw: &str) -> Option<String> {
    money::parse_decimal_input(raw)
}

// ---------------- Dominio (JSON de entrada y de salida) ----------------
//
// Los objetos cruzan la frontera como JSON: el TS arma la entrada con sólo los campos necesarios
// y convierte los importes de la salida a `Big`. Un JSON inválido lanza un `Error`.

use serde::Serialize;

use crate::{allocation, costing, pricing};

fn input<T: crate::json::FromJson>(json: &str) -> Result<T, JsError> {
    crate::json::from_str(json).map_err(|e| JsError::new(&format!("Entrada inválida para el núcleo: {e}")))
}

fn output<T: Serialize>(value: &T) -> Result<String, JsError> {
    serde_json::to_string(value).map_err(|e| JsError::new(&e.to_string()))
}

#[derive(serde::Serialize)]
#[serde(untagged)]
enum Outcome<T: Serialize> {
    Ok { ok: bool, value: T },
    Err { ok: bool, error: String },
}

fn outcome<T: Serialize>(r: Result<T, String>) -> Outcome<T> {
    match r {
        Ok(value) => Outcome::Ok { ok: true, value },
        Err(error) => Outcome::Err { ok: false, error },
    }
}

struct AllocateIn {
    total: String,
    method: allocation::AllocationMethod,
    targets: Vec<allocation::AllocationTarget>,
}
crate::from_json!(AllocateIn {
    total: "total",
    method: "method",
    targets: "targets"
});

/// `{ ok: true, value: [{ key, amount }] }` o `{ ok: false, error }`.
#[wasm_bindgen(js_name = allocateJson)]
pub fn allocate_json(json: &str) -> Result<String, JsError> {
    let i: AllocateIn = input(json)?;
    output(&outcome(allocation::allocate(&i.total, i.method, &i.targets)))
}

struct LargestRemainderIn {
    total: Dec,
    weights: Vec<Dec>,
}
crate::from_json!(LargestRemainderIn {
    total: "total",
    weights: "weights"
});

#[wasm_bindgen(js_name = largestRemainderJson)]
pub fn largest_remainder_json(json: &str) -> Result<String, JsError> {
    let i: LargestRemainderIn = input(json)?;
    let parts = allocation::largest_remainder(&i.total, &i.weights).map_err(|e| JsError::new(&e))?;
    output(&parts)
}

#[wasm_bindgen(js_name = markupPct)]
pub fn markup_pct(price: &str, cost: &str) -> Result<Option<String>, JsError> {
    Ok(pricing::markup_pct(&parse(price)?, &parse(cost)?).map(|v| v.to_string()))
}

#[wasm_bindgen(js_name = marginPct)]
pub fn margin_pct(price: &str, cost: &str) -> Result<Option<String>, JsError> {
    Ok(pricing::margin_pct(&parse(price)?, &parse(cost)?).map(|v| v.to_string()))
}

#[wasm_bindgen(js_name = solvePriceJson)]
pub fn solve_price_json(json: &str) -> Result<String, JsError> {
    output(&pricing::solve_price(&input(json)?))
}

struct RoundingIn {
    price: Dec,
    rule: pricing::RoundingRule,
}
crate::from_json!(RoundingIn {
    price: "price",
    rule: "rule"
});

#[wasm_bindgen(js_name = applyRoundingJson)]
pub fn apply_rounding_json(json: &str) -> Result<String, JsError> {
    let i: RoundingIn = input(json)?;
    Ok(pricing::apply_rounding(&i.price, i.rule).to_string())
}

#[wasm_bindgen(js_name = analyzePriceJson)]
pub fn analyze_price_json(json: &str) -> Result<String, JsError> {
    output(&pricing::analyze_price(&input(json)?))
}

#[wasm_bindgen(js_name = buildScenariosJson)]
pub fn build_scenarios_json(json: &str) -> Result<String, JsError> {
    let p: pricing::ScenarioParams = input(json)?;
    output(&pricing::build_scenarios(&p).map_err(|e| JsError::new(&e.to_string()))?)
}

#[wasm_bindgen(js_name = purchaseTotalsJson)]
pub fn purchase_totals_json(json: &str) -> Result<String, JsError> {
    output(&costing::purchase_totals(&input(json)?))
}

struct ValidatePurchaseIn {
    purchase: costing::Purchase,
    base_currency: Option<String>,
}
crate::from_json!(ValidatePurchaseIn {
    purchase: "purchase",
    base_currency: "baseCurrency"
});

#[wasm_bindgen(js_name = validatePurchaseJson)]
pub fn validate_purchase_json(json: &str) -> Result<String, JsError> {
    let i: ValidatePurchaseIn = input(json)?;
    output(&costing::validate_purchase(&i.purchase, i.base_currency.as_deref()).map_err(|e| JsError::new(&e.to_string()))?)
}

#[wasm_bindgen(js_name = lotsOfPurchaseJson)]
pub fn lots_of_purchase_json(json: &str) -> Result<String, JsError> {
    output(&costing::lots_of_purchase(&input(json)?).map_err(|e| JsError::new(&e))?)
}

struct LotCostsIn {
    purchases: Vec<costing::Purchase>,
    expenses: Vec<costing::Expense>,
}
crate::from_json!(LotCostsIn {
    purchases: "purchases",
    expenses: "expenses"
});

#[wasm_bindgen(js_name = lotCostsJson)]
pub fn lot_costs_json(json: &str) -> Result<String, JsError> {
    let i: LotCostsIn = input(json)?;
    output(&costing::lot_costs(&i.purchases, &i.expenses).map_err(|e| JsError::new(&e))?)
}

struct OverheadPerUnitIn {
    overheads: Vec<costing::Overhead>,
    estimated_monthly_units: Option<String>,
}
crate::from_json!(OverheadPerUnitIn {
    overheads: "overheads",
    estimated_monthly_units: "estimatedMonthlyUnits"
});

#[wasm_bindgen(js_name = overheadPerUnitJson)]
pub fn overhead_per_unit_json(json: &str) -> Result<Option<String>, JsError> {
    let i: OverheadPerUnitIn = input(json)?;
    Ok(costing::overhead_per_unit(&i.overheads, &i.estimated_monthly_units)
        .map_err(|e| JsError::new(&e))?
        .map(|v| v.to_string()))
}

struct OverheadMonthlyIn {
    amount: Dec,
    frequency: costing::OverheadFrequency,
}
crate::from_json!(OverheadMonthlyIn {
    amount: "amount",
    frequency: "frequency"
});

#[wasm_bindgen(js_name = overheadMonthlyEquivalentJson)]
pub fn overhead_monthly_equivalent_json(json: &str) -> Result<String, JsError> {
    let i: OverheadMonthlyIn = input(json)?;
    Ok(costing::overhead_monthly_equivalent(&i.amount, i.frequency).to_string())
}

struct LedgerIn {
    expenses: Vec<costing::Expense>,
    overheads: Vec<costing::Overhead>,
    from: String,
    to: String,
}
crate::from_json!(LedgerIn {
    expenses: "expenses",
    overheads: "overheads",
    from: "from",
    to: "to"
});

#[wasm_bindgen(js_name = expenseLedgerJson)]
pub fn expense_ledger_json(json: &str) -> Result<String, JsError> {
    let i: LedgerIn = input(json)?;
    output(&costing::expense_ledger(&i.expenses, &i.overheads, &i.from, &i.to))
}

/// Tipo de cambio efectivo: vacío o no positivo cuenta como 1.
#[wasm_bindgen(js_name = purchaseRate)]
pub fn purchase_rate(exchange_rate: Option<String>) -> Result<String, JsError> {
    let p = costing::Purchase {
        exchange_rate,
        ..Default::default()
    };
    Ok(costing::purchase_rate(&p).map_err(|e| JsError::new(&e.to_string()))?.to_string())
}

// ---------------- Paso 4: presupuestos, ventas, stock, envíos y períodos ----------------

use crate::{periods, quote, sales, shipping, stock};

fn js_err(e: impl std::fmt::Display) -> JsError {
    JsError::new(&e.to_string())
}

#[wasm_bindgen(js_name = commercialTotalsJson)]
pub fn commercial_totals_json(json: &str) -> Result<String, JsError> {
    output(&quote::commercial_totals(&input(json)?))
}

struct InternalIn {
    quote: quote::QuoteIn,
    totals: quote::TotalsRef,
}
crate::from_json!(InternalIn {
    quote: "quote",
    totals: "totals"
});

#[wasm_bindgen(js_name = quoteInternalJson)]
pub fn quote_internal_json(json: &str) -> Result<String, JsError> {
    let i: InternalIn = input(json)?;
    output(&quote::internal(&i.quote, &i.totals).map_err(js_err)?)
}

#[wasm_bindgen(js_name = quoteTotalsJson)]
pub fn quote_totals_json(json: &str) -> Result<String, JsError> {
    output(&quote::quote_totals(&input(json)?))
}

#[wasm_bindgen(js_name = validateQuoteJson)]
pub fn validate_quote_json(json: &str) -> Result<String, JsError> {
    output(&quote::validate_quote(&input(json)?).map_err(js_err)?)
}

#[wasm_bindgen(js_name = saleTotalsJson)]
pub fn sale_totals_json(json: &str) -> Result<String, JsError> {
    output(&sales::sale_totals(&input(json)?))
}

struct PaymentsIn {
    payments: Option<Vec<sales::PaymentIn>>,
    total: Dec,
}
crate::from_json!(PaymentsIn {
    payments: "payments",
    total: "total"
});

#[wasm_bindgen(js_name = salePaymentsJson)]
pub fn sale_payments_json(json: &str) -> Result<String, JsError> {
    let i: PaymentsIn = input(json)?;
    output(&sales::sale_payments(i.payments.as_deref(), &i.total))
}

#[wasm_bindgen(js_name = validateSaleJson)]
pub fn validate_sale_json(json: &str) -> Result<String, JsError> {
    output(&sales::validate_sale(&input(json)?).map_err(js_err)?)
}

#[wasm_bindgen(js_name = summarizeSalesJson)]
pub fn summarize_sales_json(json: &str) -> Result<String, JsError> {
    let list: Vec<sales::SaleIn> = input(json)?;
    output(&sales::summarize_sales(&list).map_err(js_err)?)
}

#[wasm_bindgen(js_name = toQty)]
pub fn to_qty(value: &str) -> Result<String, JsError> {
    Ok(stock::to_qty(&parse(value)?))
}

#[wasm_bindgen(js_name = adjustmentDelta)]
pub fn adjustment_delta(current: &str, target: &str) -> Result<String, JsError> {
    Ok(stock::adjustment_delta(&parse(current)?, &parse(target)?))
}

#[wasm_bindgen(js_name = stockBalancesJson)]
pub fn stock_balances_json(json: &str) -> Result<String, JsError> {
    let moves: Vec<stock::MoveIn> = input(json)?;
    output(&stock::stock_balances(&moves))
}

#[wasm_bindgen(js_name = productStockJson)]
pub fn product_stock_json(json: &str) -> Result<String, JsError> {
    output(&stock::product_stock(&input(json)?).map_err(js_err)?)
}

#[wasm_bindgen(js_name = saleStockDeltasJson)]
pub fn sale_stock_deltas_json(json: &str) -> Result<String, JsError> {
    output(&stock::sale_stock_deltas(&input(json)?).map_err(js_err)?)
}

#[wasm_bindgen(js_name = stockShortagesJson)]
pub fn stock_shortages_json(json: &str) -> Result<String, JsError> {
    output(&stock::stock_shortages(&input(json)?).map_err(js_err)?)
}

struct ShippingIn {
    input: shipping::ShippingInput,
    defaults: shipping::ShippingDefaults,
}
crate::from_json!(ShippingIn {
    input: "input",
    defaults: "defaults"
});

#[wasm_bindgen(js_name = estimateShippingJson)]
pub fn estimate_shipping_json(json: &str) -> Result<String, JsError> {
    let i: ShippingIn = input(json)?;
    output(&shipping::estimate_shipping(&i.input, &i.defaults))
}

struct PeriodOfIn {
    kind: periods::PeriodKind,
    date: String,
}
crate::from_json!(PeriodOfIn {
    kind: "kind",
    date: "date"
});

#[wasm_bindgen(js_name = periodOfJson)]
pub fn period_of_json(json: &str) -> Result<String, JsError> {
    let i: PeriodOfIn = input(json)?;
    output(&periods::period_of(i.kind, &i.date).map_err(js_err)?)
}

struct ShiftIn {
    period: periods::Period,
    dir: i32,
}
crate::from_json!(ShiftIn {
    period: "period",
    dir: "dir"
});

#[wasm_bindgen(js_name = shiftPeriodJson)]
pub fn shift_period_json(json: &str) -> Result<String, JsError> {
    let i: ShiftIn = input(json)?;
    output(&periods::shift_period(&i.period, i.dir).map_err(js_err)?)
}

struct ElapsedIn {
    period: periods::Period,
    today: String,
}
crate::from_json!(ElapsedIn {
    period: "period",
    today: "today"
});

#[wasm_bindgen(js_name = elapsedDaysJson)]
pub fn elapsed_days_json(json: &str) -> Result<i32, JsError> {
    let i: ElapsedIn = input(json)?;
    let days = periods::elapsed_days(&i.period, &i.today).map_err(js_err)?;
    i32::try_from(days).map_err(js_err)
}

// ---------------- Paso 5: frontera de privacidad ----------------

use crate::privacy;

/// Arma el documento público y verifica de nuevo sus claves antes de devolverlo.
fn public_output<T: Serialize>(doc: &T, allowlist: privacy::Allowlist) -> Result<String, JsError> {
    let text = output(doc)?;
    let value = crate::json::parse(&text).map_err(|e| JsError::new(&e))?;
    let extra = privacy::violations(&value, allowlist);
    if let Some(first) = extra.first() {
        return Err(JsError::new(&format!("Campo no permitido en documento público: {first}")));
    }
    Ok(text)
}

#[wasm_bindgen(js_name = publicQuoteJson)]
pub fn public_quote_json(json: &str) -> Result<String, JsError> {
    let doc = privacy::public_quote(&input(json)?).map_err(js_err)?;
    public_output(&doc, privacy::QUOTE_ALLOWLIST)
}

#[wasm_bindgen(js_name = publicReceiptJson)]
pub fn public_receipt_json(json: &str) -> Result<String, JsError> {
    let doc = privacy::public_receipt(&input(json)?).map_err(js_err)?;
    public_output(&doc, privacy::RECEIPT_ALLOWLIST)
}

#[wasm_bindgen(js_name = publicProductJson)]
pub fn public_product_json(json: &str) -> Result<String, JsError> {
    public_output(&privacy::public_product(&input(json)?), privacy::PRODUCT_ALLOWLIST)
}

/// Las allowlists de Rust, para que las pruebas verifiquen que son las mismas que en TS.
#[wasm_bindgen(js_name = publicAllowlistsJson)]
pub fn public_allowlists_json() -> String {
    privacy::allowlists_json().to_string()
}
