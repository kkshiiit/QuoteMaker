//! Núcleo de QuoteMaker en Rust (plan: docs/RUST.md, opción A).
//!
//! La lógica es pura y se prueba de forma nativa (`cargo test`). Con la característica `wasm` se
//! exporta a JavaScript con wasm-bindgen. Los importes cruzan la frontera siempre como string
//! decimal, nunca como `number` (regla 2 de CLAUDE.md).

pub mod allocation;
pub mod costing;
pub mod js;
pub mod json;
pub mod money;
pub mod periods;
pub mod pricing;
pub mod privacy;
pub mod quote;
pub mod sales;
pub mod shipping;
pub mod stock;

#[cfg(feature = "wasm")]
mod wasm;
