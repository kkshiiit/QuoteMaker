/**
 * Estimador de envíos (sin servicios pagos: la distancia se carga a mano o se copia de un
 * mapa). Todo con decimales exactos.
 *
 *   km del recorrido = distancia × (2 si es ida y vuelta)
 *   nafta            = km × consumo (l/100 km) ÷ 100 × precio por litro    (auto / moto)
 *   pasajes          = boletos × precio del boleto × (2 si es ida y vuelta) (transporte)
 *   tiempo           = km ÷ velocidad promedio × 60 + espera (minutos)
 *   valor del tiempo = minutos ÷ 60 × valor de la hora
 *   costo            = nafta + pasajes + peajes/estacionamiento + valor del tiempo
 *   precio sugerido  = costo × (1 + recargo %), redondeado hacia arriba al múltiplo elegido
 *
 * El costo es INTERNO; al cliente sólo le llega el precio de envío que se decida cobrar.
 *
 * El cálculo corre en Rust (crates/qm-core/src/shipping.rs).
 */
import { callJson, core } from '../wasm/core';
import type { Dec } from './money';

export type TransportMode = 'auto' | 'moto' | 'bici' | 'transporte' | 'pie';

export const TRANSPORT_LABELS: Record<TransportMode, string> = {
  auto: 'Auto',
  moto: 'Moto',
  bici: 'Bicicleta',
  transporte: 'Colectivo / tren',
  pie: 'A pie',
};

/** Velocidad promedio urbana por defecto (km/h). */
export const DEFAULT_SPEED: Record<TransportMode, Dec> = { auto: '25', moto: '30', bici: '14', transporte: '18', pie: '4.5' };

export interface ShippingDefaults {
  fuelPrice: Dec; // $ por litro
  carConsumption: Dec; // l / 100 km
  motoConsumption: Dec; // l / 100 km
  fare: Dec; // $ por boleto
  hourValue: Dec; // $ por hora de trabajo
  markupPct: Dec;
  roundTo: Dec; // redondeo hacia arriba
}

export const SHIPPING_DEFAULTS: ShippingDefaults = {
  fuelPrice: '0',
  carConsumption: '8',
  motoConsumption: '3',
  fare: '0',
  hourValue: '0',
  markupPct: '0',
  roundTo: '100',
};

export interface ShippingInput {
  mode: TransportMode;
  distanceKm: Dec;
  roundTrip: boolean;
  /** Boletos por tramo (transporte público). */
  tickets: Dec;
  waitMinutes: Dec;
  extras: Dec; // peajes, estacionamiento
  speedKmh?: Dec; // vacío = el por defecto del medio
}

export interface ShippingEstimate {
  km: Dec;
  minutes: number;
  fuelLiters: Dec;
  fuel: Dec;
  fares: Dec;
  time: Dec;
  extras: Dec;
  cost: Dec;
  suggested: Dec;
}

export function estimateShipping(input: ShippingInput, d: ShippingDefaults): ShippingEstimate {
  const raw = callJson<Omit<ShippingEstimate, 'minutes'> & { minutes: string }>(core.estimateShippingJson, {
    input: {
      mode: input.mode,
      distanceKm: input.distanceKm,
      roundTrip: input.roundTrip,
      tickets: input.tickets,
      waitMinutes: input.waitMinutes,
      extras: input.extras,
      // vacío = la velocidad por defecto del medio
      speedKmh: input.speedKmh || DEFAULT_SPEED[input.mode],
    },
    defaults: {
      fuelPrice: d.fuelPrice,
      carConsumption: d.carConsumption,
      motoConsumption: d.motoConsumption,
      fare: d.fare,
      hourValue: d.hourValue,
      markupPct: d.markupPct,
      roundTo: d.roundTo,
    },
  });
  return { ...raw, minutes: Number(raw.minutes) };
}

/** Resumen interno legible: «8,5 km ida y vuelta en Auto · 41 min». */
export function shippingNote(i: ShippingInput, e: ShippingEstimate): string {
  return `${String(i.distanceKm).replace('.', ',')} km ${i.roundTrip ? 'ida y vuelta' : 'ida'} en ${TRANSPORT_LABELS[i.mode]} · ${e.minutes} min`;
}

/** Link para ver la ruta en Google Maps (gratis, sin clave): la distancia se copia de ahí. */
export function mapsRouteUrl(origin: string, destination: string, mode: TransportMode): string {
  const travel = mode === 'transporte' ? 'transit' : mode === 'bici' ? 'bicycling' : mode === 'pie' ? 'walking' : 'driving';
  const q = new URLSearchParams({ api: '1', origin, destination, travelmode: travel });
  return `https://www.google.com/maps/dir/?${q.toString()}`;
}
