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
