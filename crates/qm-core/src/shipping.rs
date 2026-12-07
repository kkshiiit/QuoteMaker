//! Estimador de envíos (port de `estimateShipping` de `src/domain/shipping.ts`).
//!
//!   km del recorrido = distancia × (2 si es ida y vuelta)
//!   nafta            = km × consumo (l/100 km) ÷ 100 × precio por litro    (auto / moto)
//!   pasajes          = boletos × precio del boleto × (2 si es ida y vuelta) (transporte)
//!   tiempo           = km ÷ velocidad promedio × 60 + espera (minutos)
//!   valor del tiempo = minutos ÷ 60 × valor de la hora
//!   costo            = nafta + pasajes + peajes/estacionamiento + valor del tiempo
//!   precio sugerido  = costo × (1 + recargo %), redondeado hacia arriba al múltiplo elegido
//!
//! La velocidad llega ya resuelta: el TS completa la del medio de transporte si está vacía.

use serde::Serialize;

use crate::money::{Dec, MONEY_SCALE, Rounding, round_money, to_dec};

#[derive(Clone, Debug, Default)]
pub struct ShippingInput {
    pub mode: String,
    pub distance_km: Dec,
    pub round_trip: Option<bool>,
    pub tickets: Dec,
    pub wait_minutes: Dec,
    pub extras: Dec,
    pub speed_kmh: Dec,
}
crate::from_json!(ShippingInput {
    mode: "mode",
    distance_km: "distanceKm",
    round_trip: "roundTrip",
    tickets: "tickets",
    wait_minutes: "waitMinutes",
    extras: "extras",
    speed_kmh: "speedKmh"
});

#[derive(Clone, Debug, Default)]
pub struct ShippingDefaults {
    pub fuel_price: Dec,
    pub car_consumption: Dec,
    pub moto_consumption: Dec,
    pub fare: Dec,
    pub hour_value: Dec,
    pub markup_pct: Dec,
    pub round_to: Dec,
}
crate::from_json!(ShippingDefaults {
    fuel_price: "fuelPrice",
    car_consumption: "carConsumption",
    moto_consumption: "motoConsumption",
    fare: "fare",
    hour_value: "hourValue",
    markup_pct: "markupPct",
    round_to: "roundTo"
});

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ShippingEstimate {
    pub km: String,
    /// Minutos enteros (el TS lo convierte a `number`).
    pub minutes: String,
    pub fuel_liters: String,
    pub fuel: String,
    pub fares: String,
    pub time: String,
    pub extras: String,
    pub cost: String,
    pub suggested: String,
}

fn div(a: &Dec, b: &Dec) -> Dec {
    a.div(b).expect("divisor distinto de cero")
}

pub fn estimate_shipping(input: &ShippingInput, d: &ShippingDefaults) -> ShippingEstimate {
    let money = |v: &Dec| to_dec(v, MONEY_SCALE);
    let hundred = Dec::from_i64(100);
    let sixty = Dec::from_i64(60);
    let trips = Dec::from_i64(if input.round_trip == Some(true) { 2 } else { 1 });
    let km = input.distance_km.mul(&trips);
    let consumption = match input.mode.as_str() {
        "auto" => d.car_consumption.clone(),
        "moto" => d.moto_consumption.clone(),
        _ => Dec::zero(),
    };
    let liters = div(&km.mul(&consumption), &hundred);
    let fuel = round_money(&liters.mul(&d.fuel_price));
    let fares = if input.mode == "transporte" {
        round_money(&input.tickets.mul(&d.fare).mul(&trips))
    } else {
        Dec::zero()
    };
    let minutes = if input.speed_kmh.is_positive() {
        div(&km, &input.speed_kmh).mul(&sixty).add(&input.wait_minutes)
    } else {
        input.wait_minutes.clone()
    };
    let time = round_money(&div(&minutes, &sixty).mul(&d.hour_value));
    let extras = round_money(&input.extras);
    let cost = fuel.add(&fares).add(&time).add(&extras);
    let raw = cost.mul(&Dec::from_i64(1).add(&div(&d.markup_pct, &hundred)));
    let suggested = if d.round_to.is_positive() {
        div(&raw, &d.round_to).round_with(0, Rounding::Up).mul(&d.round_to)
    } else {
        round_money(&raw)
    };
    ShippingEstimate {
        km: km.round(2).to_string(),
        minutes: minutes.round(0).to_string(),
        fuel_liters: liters.round(2).to_string(),
        fuel: money(&fuel),
        fares: money(&fares),
        time: money(&time),
        extras: money(&extras),
        cost: money(&cost),
        suggested: money(&suggested),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn auto_ida_y_vuelta() {
        let i = ShippingInput {
            mode: "auto".into(),
            distance_km: "8.5".parse().unwrap(),
            round_trip: Some(true),
            wait_minutes: "10".parse().unwrap(),
            speed_kmh: "25".parse().unwrap(),
            ..Default::default()
        };
        let d = ShippingDefaults {
            fuel_price: "1200".parse().unwrap(),
            car_consumption: "8".parse().unwrap(),
            hour_value: "6000".parse().unwrap(),
            markup_pct: "10".parse().unwrap(),
            round_to: "100".parse().unwrap(),
            ..Default::default()
        };
        let e = estimate_shipping(&i, &d);
        assert_eq!(e.km, "17");
        assert_eq!(e.minutes, "51");
        assert_eq!(e.fuel_liters, "1.36");
        assert_eq!(e.fuel, "1632.00");
        assert_eq!(e.time, "5080.00");
        assert_eq!(e.cost, "6712.00");
        assert_eq!(e.suggested, "7400.00");
    }
}
