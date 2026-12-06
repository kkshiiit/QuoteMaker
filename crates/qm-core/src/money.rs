//! Aritmética monetaria decimal exacta, con la misma semántica que `src/domain/money.ts` (big.js).
//!
//! Reglas (ver docs/ARCHITECTURE.md § Precisión decimal):
//! - Los importes viajan como string decimal. Nunca se usa `f64`.
//! - Suma, resta y multiplicación son exactas.
//! - La división se redondea a [`DIV_SCALE`] decimales, half-up (como `Big.DP = 30`, `Big.RM = roundHalfUp`).
//! - Redondeo half-up: el empate se aleja del cero (`2.345 → 2.35`, `-2.345 → -2.35`).
//! - No existe el «cero negativo»: `-0.001` redondeado a 2 decimales es `0.00`, igual que big.js 7.

use core::cmp::Ordering;
use core::fmt;
use core::str::FromStr;

use num_bigint::{BigInt, Sign};
use num_integer::Integer;
use num_traits::{Signed, Zero};

pub const MONEY_SCALE: u32 = 2;
pub const UNIT_COST_SCALE: u32 = 4;
pub const PCT_SCALE: u32 = 4;
/// Decimales de una división (equivale a `Big.DP = 30`).
pub const DIV_SCALE: u32 = 30;

/// Número decimal exacto: `mantissa × 10^-scale`, siempre normalizado (sin ceros finales).
#[derive(Clone, Debug)]
pub struct Dec {
    mantissa: BigInt,
    scale: u32,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ParseDecError;

impl fmt::Display for ParseDecError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str("Número decimal inválido")
    }
}

impl std::error::Error for ParseDecError {}

fn pow10(n: u32) -> BigInt {
    BigInt::from(10u8).pow(n)
}

impl Default for Dec {
    fn default() -> Self {
        Dec::zero()
    }
}

impl Dec {
    pub fn zero() -> Self {
        Dec {
            mantissa: BigInt::zero(),
            scale: 0,
        }
    }

    fn new(mantissa: BigInt, scale: i64) -> Self {
        let (mantissa, scale) = if scale < 0 {
            (mantissa * pow10(scale.unsigned_abs() as u32), 0)
        } else {
            (mantissa, scale as u32)
        };
        Dec { mantissa, scale }.normalized()
    }

    fn normalized(mut self) -> Self {
        if self.mantissa.is_zero() {
            self.scale = 0;
            return self;
        }
        let ten = BigInt::from(10u8);
        while self.scale > 0 {
            let (q, r) = self.mantissa.div_rem(&ten);
            if !r.is_zero() {
                break;
            }
            self.mantissa = q;
            self.scale -= 1;
        }
        self
    }

    /// Mantisas alineadas a la misma escala.
    fn aligned(&self, other: &Dec) -> (BigInt, BigInt, u32) {
        let scale = self.scale.max(other.scale);
        let a = &self.mantissa * pow10(scale - self.scale);
        let b = &other.mantissa * pow10(scale - other.scale);
        (a, b, scale)
    }

    pub fn is_zero(&self) -> bool {
        self.mantissa.is_zero()
    }

    pub fn is_negative(&self) -> bool {
        self.mantissa.is_negative()
    }

    pub fn add(&self, other: &Dec) -> Dec {
        let (a, b, scale) = self.aligned(other);
        Dec::new(a + b, scale as i64)
    }

    pub fn sub(&self, other: &Dec) -> Dec {
        let (a, b, scale) = self.aligned(other);
        Dec::new(a - b, scale as i64)
    }

    pub fn mul(&self, other: &Dec) -> Dec {
        Dec::new(&self.mantissa * &other.mantissa, self.scale as i64 + other.scale as i64)
    }

    pub fn neg(&self) -> Dec {
        Dec::new(-&self.mantissa, self.scale as i64)
    }

    pub fn abs(&self) -> Dec {
        Dec::new(self.mantissa.abs(), self.scale as i64)
    }

    /// División redondeada a [`DIV_SCALE`] decimales (half-up). `None` si el divisor es cero.
    pub fn div(&self, other: &Dec) -> Option<Dec> {
        if other.is_zero() {
            return None;
        }
        // self/other = (ma·10^-sa)/(mb·10^-sb); escalado a DIV_SCALE decimales:
        // q = ma·10^(DIV_SCALE + sb - sa) / mb  (con exponentes negativos pasados al divisor).
        let exp = DIV_SCALE as i64 + other.scale as i64 - self.scale as i64;
        let (num, den) = if exp >= 0 {
            (&self.mantissa * pow10(exp as u32), other.mantissa.clone())
        } else {
            (self.mantissa.clone(), &other.mantissa * pow10(exp.unsigned_abs() as u32))
        };
        Some(Dec::new(div_half_up(&num, &den), DIV_SCALE as i64))
    }

    /// Redondeo half-up a `scale` decimales.
    pub fn round(&self, scale: u32) -> Dec {
        self.round_with(scale, Rounding::HalfUp)
    }

    /// Redondeo a `scale` decimales con el modo indicado (como `Big#round(dp, rm)`).
    pub fn round_with(&self, scale: u32, mode: Rounding) -> Dec {
        if self.scale <= scale {
            return self.clone();
        }
        let d = pow10(self.scale - scale);
        let q = match mode {
            Rounding::HalfUp => div_half_up(&self.mantissa, &d),
            Rounding::Down => &self.mantissa / &d, // BigInt trunca hacia cero
            Rounding::Up => {
                let (q, r) = self.mantissa.div_rem(&d);
                if r.is_zero() {
                    q
                } else if self.mantissa.is_negative() {
                    q - 1
                } else {
                    q + 1
                }
            }
        };
        Dec::new(q, scale as i64)
    }

    pub fn from_i64(v: i64) -> Dec {
        Dec::new(BigInt::from(v), 0)
    }

    pub fn is_positive(&self) -> bool {
        self.mantissa.is_positive()
    }

    /// `10^n` (n puede ser negativo: `10^-2 = 0.01`).
    pub fn pow10(n: i64) -> Dec {
        Dec::new(BigInt::from(1), -n)
    }

    /// Texto con exactamente `scale` decimales (como `Big#toFixed`, tras redondear half-up).
    /// Notación decimal sin exponente y con todos sus decimales (`Big#toFixed()` sin argumento).
    pub fn to_plain(&self) -> String {
        self.to_fixed(self.scale)
    }

    pub fn to_fixed(&self, scale: u32) -> String {
        let r = self.round(scale);
        let m = &r.mantissa * pow10(scale - r.scale);
        let neg = m.is_negative();
        let digits = m.abs().to_string();
        let mut out = String::with_capacity(digits.len() + 3);
        if neg {
            out.push('-');
        }
        if scale == 0 {
            out.push_str(&digits);
            return out;
        }
        let s = scale as usize;
        if digits.len() <= s {
            out.push_str("0.");
            out.extend(core::iter::repeat_n('0', s - digits.len()));
            out.push_str(&digits);
        } else {
            let (int, frac) = digits.split_at(digits.len() - s);
            out.push_str(int);
            out.push('.');
            out.push_str(frac);
        }
        out
    }
}

/// Modos de redondeo usados por la app (equivalen a `Big.roundHalfUp`, `Big.roundDown`, `Big.roundUp`).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Rounding {
    /// Al más cercano; el empate se aleja del cero.
    HalfUp,
    /// Trunca hacia el cero.
    Down,
    /// Se aleja del cero si hay resto.
    Up,
}

/// Los importes viajan como string. Vacío, `null` o ausente cuentan como cero (igual que `D()`).
impl crate::json::FromJson for Dec {
    fn from_json(v: &crate::json::Json) -> Result<Self, String> {
        match v {
            crate::json::Json::Null => Ok(Dec::zero()),
            crate::json::Json::Str(s) => d(Some(s.as_str())).map_err(|e| e.to_string()),
            other => Err(crate::json::type_error("un importe (texto)", other)),
        }
    }
}

impl serde::Serialize for Dec {
    fn serialize<S: serde::Serializer>(&self, ser: S) -> Result<S::Ok, S::Error> {
        ser.collect_str(self)
    }
}

/// `n / d` redondeado half-up (el empate se aleja del cero).
fn div_half_up(n: &BigInt, d: &BigInt) -> BigInt {
    let (q, r) = n.div_rem(d); // trunca hacia cero; r tiene el signo de n
    if r.is_zero() {
        return q;
    }
    if (r.abs() * 2u8) >= d.abs() {
        let negative = (n.sign() == Sign::Minus) != (d.sign() == Sign::Minus);
        if negative { q - 1 } else { q + 1 }
    } else {
        q
    }
}

impl PartialEq for Dec {
    fn eq(&self, other: &Self) -> bool {
        self.cmp(other) == Ordering::Equal
    }
}

impl Eq for Dec {}

impl PartialOrd for Dec {
    fn partial_cmp(&self, other: &Self) -> Option<Ordering> {
        Some(self.cmp(other))
    }
}

impl Ord for Dec {
    fn cmp(&self, other: &Self) -> Ordering {
        let (a, b, _) = self.aligned(other);
        a.cmp(&b)
    }
}

/// Sintaxis aceptada por big.js: `-?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?`, sin espacios ni `+` inicial.
impl FromStr for Dec {
    type Err = ParseDecError;

    fn from_str(s: &str) -> Result<Self, Self::Err> {
        let (neg, rest) = match s.strip_prefix('-') {
            Some(r) => (true, r),
            None => (false, s),
        };
        let (num, exp) = match rest.find(['e', 'E']) {
            Some(i) => (&rest[..i], Some(&rest[i + 1..])),
            None => (rest, None),
        };
        let (int, frac) = match num.find('.') {
            Some(i) => (&num[..i], &num[i + 1..]),
            None => (num, ""),
        };
        let all_digits = |t: &str| t.bytes().all(|b| b.is_ascii_digit());
        if (int.is_empty() && frac.is_empty()) || !all_digits(int) || !all_digits(frac) {
            return Err(ParseDecError);
        }
        let exp: i64 = match exp {
            None => 0,
            Some(e) => {
                let digits = e.strip_prefix(['+', '-']).unwrap_or(e);
                if digits.is_empty() || !all_digits(digits) {
                    return Err(ParseDecError);
                }
                // big.js admite exponentes de hasta 1e6; más allá no tiene sentido para importes.
                let v: i64 = e.parse().map_err(|_| ParseDecError)?;
                if v.abs() > 1_000_000 {
                    return Err(ParseDecError);
                }
                v
            }
        };
        let mut joined = String::with_capacity(int.len() + frac.len() + 1);
        if neg {
            joined.push('-');
        }
        joined.push_str(int);
        joined.push_str(frac);
        let mantissa = BigInt::from_str(if joined == "-" || joined.is_empty() { "0" } else { &joined }).map_err(|_| ParseDecError)?;
        Ok(Dec::new(mantissa, frac.len() as i64 - exp))
    }
}

/// Igual que `Big#toString`: notación normal salvo exponente ≤ -7 o ≥ 21 (`Big.NE`, `Big.PE`).
impl fmt::Display for Dec {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        if self.is_zero() {
            return f.write_str("0");
        }
        let digits = self.mantissa.abs().to_string();
        let sign = if self.is_negative() { "-" } else { "" };
        // Exponente científico del primer dígito significativo.
        let e = digits.len() as i64 - 1 - self.scale as i64;
        if e <= -7 || e >= 21 {
            let (first, rest) = digits.split_at(1);
            let rest = rest.trim_end_matches('0');
            let mantissa = if rest.is_empty() {
                first.to_string()
            } else {
                format!("{first}.{rest}")
            };
            let exp_sign = if e < 0 { "-" } else { "+" };
            return write!(f, "{sign}{mantissa}e{exp_sign}{}", e.abs());
        }
        let s = self.scale as usize;
        if s == 0 {
            write!(f, "{sign}{digits}")
        } else if digits.len() <= s {
            write!(f, "{sign}0.{}{digits}", "0".repeat(s - digits.len()))
        } else {
            let (int, frac) = digits.split_at(digits.len() - s);
            write!(f, "{sign}{int}.{frac}")
        }
    }
}

/// Como `D()` en TS: vacío o ausente cuenta como cero.
pub fn d(value: Option<&str>) -> Result<Dec, ParseDecError> {
    match value {
        None | Some("") => Ok(Dec::zero()),
        Some(v) => v.parse(),
    }
}

pub fn is_valid_dec(value: &str) -> bool {
    !value.trim().is_empty() && value.parse::<Dec>().is_ok()
}

pub fn round_money(value: &Dec) -> Dec {
    value.round(MONEY_SCALE)
}

pub fn round_unit_cost(value: &Dec) -> Dec {
    value.round(UNIT_COST_SCALE)
}

/// Serializa con escala fija (como `toDec`).
pub fn to_dec(value: &Dec, scale: u32) -> String {
    value.to_fixed(scale)
}

pub fn sum<'a>(values: impl IntoIterator<Item = &'a Dec>) -> Dec {
    values.into_iter().fold(Dec::zero(), |acc, v| acc.add(v))
}

/// `base × pct / 100`.
pub fn pct_of(base: &Dec, pct: &Dec) -> Dec {
    base.mul(pct)
        .div(&Dec::from_str("100").expect("literal"))
        .expect("divisor distinto de cero")
}

/// Interpreta texto ingresado por la persona usuaria (formatos es-AR y en-US). Misma lógica que
/// `parseDecimalInput` en TS: `"1.234,56" → "1234.56"`, `"100.000" → "100000"`, `"0.125" → "0.125"`.
pub fn parse_decimal_input(raw: &str) -> Option<String> {
    let mut s: String = raw
        .trim()
        .chars()
        .filter(|c| !c.is_whitespace() && *c != '$' && *c != '%')
        .collect();
    if s.is_empty() {
        return None;
    }
    let neg = s.starts_with('-');
    if neg {
        s.remove(0);
    }
    let last_comma = s.rfind(',');
    let last_dot = s.rfind('.');
    let count = |s: &str, c: char| s.chars().filter(|&x| x == c).count();
    match (last_comma, last_dot) {
        (Some(c), Some(p)) => {
            let (dec_sep, thou_sep) = if c > p { (',', '.') } else { ('.', ',') };
            s = s.replace(thou_sep, "");
            if dec_sep == ',' {
                s = s.replacen(',', ".", 1);
            }
        }
        (Some(_), None) => {
            if count(&s, ',') > 1 {
                s = s.replace(',', "");
            } else {
                s = s.replacen(',', ".", 1);
            }
        }
        (None, Some(_)) if count(&s, '.') > 1 => {
            s = s.replace('.', "");
        }
        (None, Some(p)) if is_thousands_group(&s, p) => {
            // Convención es-AR: "100.000" son cien mil (un solo punto + 3 dígitos).
            s = s.replacen('.', "", 1);
        }
        _ => {}
    }
    // /^\d*\.?\d*$/ y distinto de "."
    let dots = count(&s, '.');
    if s == "." || dots > 1 || !s.chars().all(|c| c.is_ascii_digit() || c == '.') {
        return None;
    }
    let v: Dec = if s.is_empty() { Dec::zero() } else { s.parse().ok()? };
    Some(if neg { v.neg() } else { v }.to_string())
}

/// `^[1-9]\d{0,2}\.\d{3}$`
fn is_thousands_group(s: &str, dot: usize) -> bool {
    let (int, frac) = (&s[..dot], &s[dot + 1..]);
    let digits = |t: &str| t.bytes().all(|b| b.is_ascii_digit());
    (1..=3).contains(&int.len()) && digits(int) && !int.starts_with('0') && frac.len() == 3 && digits(frac)
}

#[cfg(test)]
mod tests {
    use super::*;
    use proptest::prelude::*;

    fn dec(s: &str) -> Dec {
        s.parse().unwrap()
    }

    #[test]
    fn sin_errores_de_coma_flotante() {
        assert_eq!(dec("0.1").add(&dec("0.2")).to_string(), "0.3");
        let tenths: Vec<Dec> = (0..10).map(|_| dec("0.1")).collect();
        assert_eq!(to_dec(&sum(&tenths), 2), "1.00");
    }

    #[test]
    fn redondea_half_up() {
        assert_eq!(to_dec(&round_money(&dec("2.345")), 2), "2.35");
        assert_eq!(to_dec(&round_money(&dec("2.344999")), 2), "2.34");
        assert_eq!(to_dec(&round_money(&dec("-2.345")), 2), "-2.35");
        assert_eq!(dec("-0.001").to_fixed(2), "0.00");
        assert_eq!(dec("-0.005").to_fixed(2), "-0.01");
    }

    #[test]
    fn cantidades_grandes() {
        assert_eq!(dec("99999999999.99").mul(&dec("1000000")).to_fixed(2), "99999999999990000.00");
    }

    #[test]
    fn division_a_30_decimales() {
        assert_eq!(dec("1").div(&dec("3")).unwrap().to_string(), "0.333333333333333333333333333333");
        assert_eq!(dec("2").div(&dec("-4")).unwrap().to_string(), "-0.5");
        assert_eq!(dec("2").div(&dec("3")).unwrap().to_string(), "0.666666666666666666666666666667");
        assert_eq!(dec("-1e-40").div(&dec("1")).unwrap().to_string(), "0");
        assert!(dec("1").div(&Dec::zero()).is_none());
    }

    #[test]
    fn texto_como_big_js() {
        assert_eq!(dec("1e21").to_string(), "1e+21");
        assert_eq!(dec("0.0000001").to_string(), "1e-7");
        assert_eq!(dec("0.000001").to_string(), "0.000001");
        assert_eq!(dec("12.50").to_string(), "12.5");
        assert_eq!(dec(".5").to_string(), "0.5");
        assert_eq!(dec("5.").to_string(), "5");
        assert_eq!(dec("1E3").to_string(), "1000");
        assert_eq!(dec("-0").to_string(), "0");
        assert!("+1".parse::<Dec>().is_err());
        assert!(" 1".parse::<Dec>().is_err());
        assert!(".".parse::<Dec>().is_err());
        assert!("1e".parse::<Dec>().is_err());
    }

    #[test]
    fn porcentajes() {
        assert_eq!(pct_of(&dec("200"), &dec("15")).to_string(), "30");
        assert_eq!(pct_of(&dec("10"), &dec("33.3333")).to_fixed(4), "3.3333");
    }

    #[test]
    fn entrada_de_la_persona_usuaria() {
        for (input, expected) in [
            ("1.234,56", Some("1234.56")),
            ("1234,5", Some("1234.5")),
            ("1,234.56", Some("1234.56")),
            ("12.5", Some("12.5")),
            ("1.234.567", Some("1234567")),
            ("$ 1.000,00", Some("1000")),
            ("-3,5", Some("-3.5")),
            ("0", Some("0")),
            ("abc", None),
            ("", None),
            ("1,2,3", Some("123")),
            ("100.000", Some("100000")),
            ("1.234", Some("1234")),
            ("0.125", Some("0.125")),
            ("12.50", Some("12.5")),
            ("1234.567", Some("1234.567")),
        ] {
            assert_eq!(parse_decimal_input(input).as_deref(), expected, "entrada {input:?}");
        }
    }

    fn arb_dec() -> impl Strategy<Value = Dec> {
        (any::<i64>(), 0u32..8).prop_map(|(m, s)| Dec::new(BigInt::from(m), s as i64))
    }

    proptest! {
        #[test]
        fn texto_ida_y_vuelta(a in arb_dec()) {
            prop_assert_eq!(a.to_string().parse::<Dec>().unwrap(), a);
        }

        #[test]
        fn suma_y_resta_se_anulan(a in arb_dec(), b in arb_dec()) {
            prop_assert_eq!(a.add(&b).sub(&b), a);
        }

        #[test]
        fn redondeo_idempotente(a in arb_dec(), s in 0u32..6) {
            let r = a.round(s);
            prop_assert_eq!(r.round(s), r.clone());
            // nunca se aleja más de media unidad del último decimal
            let half = Dec::new(BigInt::from(5), s as i64 + 1);
            prop_assert!(r.sub(&a).abs() <= half);
        }

        #[test]
        fn division_por_uno_redondea(a in arb_dec()) {
            prop_assert_eq!(a.div(&Dec::new(BigInt::from(1), 0)).unwrap(), a.round(DIV_SCALE));
        }
    }
}
