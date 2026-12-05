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
use serde::de::DeserializeOwned;

use crate::{allocation, costing, pricing};

fn input<T: DeserializeOwned>(json: &str) -> Result<T, JsError> {
    serde_json::from_str(json).map_err(|e| JsError::new(&format!("Entrada inválida para el núcleo: {e}")))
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

#[derive(serde::Deserialize)]
struct AllocateIn {
    total: String,
    method: allocation::AllocationMethod,
    targets: Vec<allocation::AllocationTarget>,
}

/// `{ ok: true, value: [{ key, amount }] }` o `{ ok: false, error }`.
#[wasm_bindgen(js_name = allocateJson)]
pub fn allocate_json(json: &str) -> Result<String, JsError> {
    let i: AllocateIn = input(json)?;
    output(&outcome(allocation::allocate(&i.total, i.method, &i.targets)))
}

#[derive(serde::Deserialize)]
struct LargestRemainderIn {
    total: Dec,
    weights: Vec<Dec>,
}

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

#[derive(serde::Deserialize)]
struct RoundingIn {
    price: Dec,
    rule: pricing::RoundingRule,
}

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

#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase")]
struct ValidatePurchaseIn {
    purchase: costing::Purchase,
    base_currency: Option<String>,
}

#[wasm_bindgen(js_name = validatePurchaseJson)]
pub fn validate_purchase_json(json: &str) -> Result<String, JsError> {
    let i: ValidatePurchaseIn = input(json)?;
    output(&costing::validate_purchase(&i.purchase, i.base_currency.as_deref()).map_err(|e| JsError::new(&e.to_string()))?)
}

#[wasm_bindgen(js_name = lotsOfPurchaseJson)]
pub fn lots_of_purchase_json(json: &str) -> Result<String, JsError> {
    output(&costing::lots_of_purchase(&input(json)?).map_err(|e| JsError::new(&e))?)
}

#[derive(serde::Deserialize)]
struct LotCostsIn {
    purchases: Vec<costing::Purchase>,
    expenses: Vec<costing::Expense>,
}

#[wasm_bindgen(js_name = lotCostsJson)]
pub fn lot_costs_json(json: &str) -> Result<String, JsError> {
    let i: LotCostsIn = input(json)?;
    output(&costing::lot_costs(&i.purchases, &i.expenses).map_err(|e| JsError::new(&e))?)
}

#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase")]
struct OverheadPerUnitIn {
    overheads: Vec<costing::Overhead>,
    estimated_monthly_units: Option<String>,
}

#[wasm_bindgen(js_name = overheadPerUnitJson)]
pub fn overhead_per_unit_json(json: &str) -> Result<Option<String>, JsError> {
    let i: OverheadPerUnitIn = input(json)?;
    Ok(costing::overhead_per_unit(&i.overheads, &i.estimated_monthly_units)
        .map_err(|e| JsError::new(&e))?
        .map(|v| v.to_string()))
}

#[derive(serde::Deserialize)]
struct OverheadMonthlyIn {
    amount: Dec,
    frequency: costing::OverheadFrequency,
}

#[wasm_bindgen(js_name = overheadMonthlyEquivalentJson)]
pub fn overhead_monthly_equivalent_json(json: &str) -> Result<String, JsError> {
    let i: OverheadMonthlyIn = input(json)?;
    Ok(costing::overhead_monthly_equivalent(&i.amount, i.frequency).to_string())
}

#[derive(serde::Deserialize)]
struct LedgerIn {
    expenses: Vec<costing::Expense>,
    overheads: Vec<costing::Overhead>,
    from: String,
    to: String,
}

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
