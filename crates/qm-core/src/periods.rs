//! Períodos del panel de gastos (port de `src/domain/periods.ts`). Quincena = del 1 al 15 y del
//! 16 al último día del mes (períodos calendario, no móviles). Fechas YYYY-MM-DD, sin zonas horarias.

use serde::Serialize;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum PeriodKind {
    Dia,
    Quincena,
    Mes,
}
crate::from_json_enum!(PeriodKind { Dia = "dia", Quincena = "quincena", Mes = "mes" });

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
pub struct Period {
    pub kind: PeriodKind,
    pub from: String,
    pub to: String,
    pub days: i64,
    pub label: String,
}
crate::from_json!(Period {
    kind: "kind",
    from: "from",
    to: "to",
    days: "days",
    label: "label"
});

const MONTHS: [&str; 12] = [
    "enero",
    "febrero",
    "marzo",
    "abril",
    "mayo",
    "junio",
    "julio",
    "agosto",
    "septiembre",
    "octubre",
    "noviembre",
    "diciembre",
];

fn parse(date: &str) -> Result<(i64, i64, i64), String> {
    let bad = || format!("Fecha inválida: {date:?}");
    let mut parts = date.split('-').map(|p| p.parse::<i64>().map_err(|_| bad()));
    let (y, m, d) = (
        parts.next().ok_or_else(bad)??,
        parts.next().ok_or_else(bad)??,
        parts.next().ok_or_else(bad)??,
    );
    if parts.next().is_some() || !(1..=12).contains(&m) || !(1..=31).contains(&d) {
        return Err(bad());
    }
    Ok((y, m, d))
}

fn iso(y: i64, m: i64, d: i64) -> String {
    format!("{y}-{m:02}-{d:02}")
}

fn last_day(y: i64, m: i64) -> i64 {
    match m {
        2 if (y % 4 == 0 && y % 100 != 0) || y % 400 == 0 => 29,
        2 => 28,
        4 | 6 | 9 | 11 => 30,
        _ => 31,
    }
}

/// Días desde 1970-01-01 (calendario gregoriano proléptico; algoritmo de H. Hinnant).
fn days_from_civil(y: i64, m: i64, d: i64) -> i64 {
    let y = if m <= 2 { y - 1 } else { y };
    let era = y.div_euclid(400);
    let yoe = y - era * 400;
    let doy = (153 * (if m > 2 { m - 3 } else { m + 9 }) + 2) / 5 + d - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    era * 146_097 + doe - 719_468
}

fn civil_from_days(z: i64) -> (i64, i64, i64) {
    let z = z + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    (yoe + era * 400 + i64::from(m <= 2), m, d)
}

pub fn period_of(kind: PeriodKind, date: &str) -> Result<Period, String> {
    let (y, m, d) = parse(date)?;
    let month = MONTHS[(m - 1) as usize];
    let ld = last_day(y, m);
    Ok(match kind {
        PeriodKind::Dia => Period {
            kind,
            from: date.to_string(),
            to: date.to_string(),
            days: 1,
            label: format!("{d} de {month} de {y}"),
        },
        PeriodKind::Mes => {
            let mut cap = month.to_string();
            cap[..1].make_ascii_uppercase();
            Period {
                kind,
                from: iso(y, m, 1),
                to: iso(y, m, ld),
                days: ld,
                label: format!("{cap} {y}"),
            }
        }
        PeriodKind::Quincena if d <= 15 => Period {
            kind,
            from: iso(y, m, 1),
            to: iso(y, m, 15),
            days: 15,
            label: format!("1 al 15 de {month} {y}"),
        },
        PeriodKind::Quincena => Period {
            kind,
            from: iso(y, m, 16),
            to: iso(y, m, ld),
            days: ld - 15,
            label: format!("16 al {ld} de {month} {y}"),
        },
    })
}

/// Período anterior (`dir` < 0) o siguiente.
pub fn shift_period(p: &Period, dir: i32) -> Result<Period, String> {
    let (y, m, d) = parse(if dir < 0 { &p.from } else { &p.to })?;
    let (ny, nm, nd) = civil_from_days(days_from_civil(y, m, d) + if dir < 0 { -1 } else { 1 });
    period_of(p.kind, &iso(ny, nm, nd))
}

/// Días transcurridos del período hasta `today` (para el promedio diario de un período en curso).
pub fn elapsed_days(p: &Period, today: &str) -> Result<i64, String> {
    if today < p.from.as_str() {
        return Ok(0);
    }
    if today >= p.to.as_str() {
        return Ok(p.days);
    }
    let (fy, fm, fd) = parse(&p.from)?;
    let (ty, tm, td) = parse(today)?;
    Ok(days_from_civil(ty, tm, td) - days_from_civil(fy, fm, fd) + 1)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn quincenas_y_meses() {
        let p = period_of(PeriodKind::Quincena, "2028-02-20").unwrap();
        assert_eq!((p.from.as_str(), p.to.as_str(), p.days), ("2028-02-16", "2028-02-29", 14));
        assert_eq!(p.label, "16 al 29 de febrero 2028");
        let next = shift_period(&p, 1).unwrap();
        assert_eq!(next.from, "2028-03-01");
        let prev = shift_period(&period_of(PeriodKind::Mes, "2026-01-10").unwrap(), -1).unwrap();
        assert_eq!(prev.label, "Diciembre 2025");
        assert_eq!(period_of(PeriodKind::Dia, "2026-12-06").unwrap().label, "6 de diciembre de 2026");
        assert_eq!(elapsed_days(&p, "2028-02-18").unwrap(), 3);
    }

    #[test]
    fn calendario_ida_y_vuelta() {
        for z in -800_000..800_000 {
            let (y, m, d) = civil_from_days(z);
            assert_eq!(days_from_civil(y, m, d), z);
        }
    }
}
