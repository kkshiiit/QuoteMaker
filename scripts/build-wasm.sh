#!/usr/bin/env bash
# Compila crates/qm-core a WebAssembly y genera el módulo JS en src/wasm/pkg (no se versiona).
# Requisitos (gratis): rustup target add wasm32-unknown-unknown
#                      cargo install wasm-bindgen-cli --version 0.2.130 --locked
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root/crates/qm-core"
cargo build --release --locked --target wasm32-unknown-unknown --features wasm
wasm-bindgen --target web --remove-name-section --remove-producers-section --out-dir "$root/src/wasm/pkg" --out-name qm_core \
  target/wasm32-unknown-unknown/release/qm_core.wasm
wasm="$root/src/wasm/pkg/qm_core_bg.wasm"; echo "qm_core_bg.wasm: $(wc -c <"$wasm") bytes ($(gzip -9c "$wasm" | wc -c) con gzip)"
