//! Lectura de JSON de entrada, chica a propósito (paso 6 de docs/RUST.md).
//!
//! `serde::Deserialize` genera código por cada tipo y por cada lector: con ~60 tipos de entrada
//! eso era más de la mitad del `.wasm`. Acá el JSON se analiza una sola vez a [`Json`] (código no
//! genérico) y cada tipo se arma campo por campo con [`field`], que sólo se instancia por tipo de
//! campo (texto, importe, lista…), no por struct.
//!
//! Reglas (las mismas que tenían los structs con `#[serde(default)]`):
//! - un campo ausente toma su valor por defecto; las claves desconocidas se ignoran;
//! - `null` vale para `Option` (→ `None`) y para importes (→ 0), no para textos ni listas;
//! - un tipo equivocado (un número donde va un texto) es un error.
//!
//! La salida sigue usando `serde::Serialize`, que es poco código.

/// Valor JSON. Los números se guardan como texto: nunca pasan por `f64`.
#[derive(Clone, Debug, PartialEq)]
pub enum Json {
    Null,
    Bool(bool),
    Num(String),
    Str(String),
    Arr(Vec<Json>),
    Obj(Vec<(String, Json)>),
}

impl Json {
    fn kind(&self) -> &'static str {
        match self {
            Json::Null => "null",
            Json::Bool(_) => "booleano",
            Json::Num(_) => "número",
            Json::Str(_) => "texto",
            Json::Arr(_) => "lista",
            Json::Obj(_) => "objeto",
        }
    }

    pub fn as_array(&self) -> Option<&Vec<Json>> {
        match self {
            Json::Arr(items) => Some(items),
            _ => None,
        }
    }

    /// Valor de una clave de un objeto (la primera, si se repite).
    pub fn get(&self, key: &str) -> Option<&Json> {
        match self {
            Json::Obj(entries) => entries.iter().find(|(k, _)| k == key).map(|(_, v)| v),
            _ => None,
        }
    }
}

pub fn type_error(expected: &str, got: &Json) -> String {
    format!("se esperaba {expected} y llegó {}", got.kind())
}

// ---------------- Analizador ----------------

struct Parser<'a> {
    s: &'a [u8],
    i: usize,
}

/// Analiza un texto JSON completo (RFC 8259).
pub fn parse(text: &str) -> Result<Json, String> {
    let mut p = Parser { s: text.as_bytes(), i: 0 };
    let v = p.value(0)?;
    p.ws();
    if p.i != p.s.len() {
        return Err(p.err("texto sobrante"));
    }
    Ok(v)
}

impl Parser<'_> {
    fn err(&self, what: &str) -> String {
        format!("JSON inválido en la posición {}: {what}", self.i)
    }

    fn ws(&mut self) {
        while let Some(b' ' | b'\n' | b'\r' | b'\t') = self.s.get(self.i) {
            self.i += 1;
        }
    }

    fn eat(&mut self, lit: &str) -> Result<(), String> {
        if self.s[self.i..].starts_with(lit.as_bytes()) {
            self.i += lit.len();
            Ok(())
        } else {
            Err(self.err("valor desconocido"))
        }
    }

    fn value(&mut self, depth: u32) -> Result<Json, String> {
        if depth > 128 {
            return Err(self.err("demasiado anidado"));
        }
        self.ws();
        match self.s.get(self.i) {
            Some(b'n') => self.eat("null").map(|()| Json::Null),
            Some(b't') => self.eat("true").map(|()| Json::Bool(true)),
            Some(b'f') => self.eat("false").map(|()| Json::Bool(false)),
            Some(b'"') => self.string().map(Json::Str),
            Some(b'[') => {
                self.i += 1;
                let mut items = Vec::new();
                self.ws();
                if self.s.get(self.i) == Some(&b']') {
                    self.i += 1;
                    return Ok(Json::Arr(items));
                }
                loop {
                    items.push(self.value(depth + 1)?);
                    self.ws();
                    match self.s.get(self.i) {
                        Some(b',') => self.i += 1,
                        Some(b']') => {
                            self.i += 1;
                            return Ok(Json::Arr(items));
                        }
                        _ => return Err(self.err("se esperaba , o ]")),
                    }
                }
            }
            Some(b'{') => {
                self.i += 1;
                let mut entries = Vec::new();
                self.ws();
                if self.s.get(self.i) == Some(&b'}') {
                    self.i += 1;
                    return Ok(Json::Obj(entries));
                }
                loop {
                    self.ws();
                    if self.s.get(self.i) != Some(&b'"') {
                        return Err(self.err("se esperaba una clave"));
                    }
                    let k = self.string()?;
                    self.ws();
                    if self.s.get(self.i) != Some(&b':') {
                        return Err(self.err("se esperaba :"));
                    }
                    self.i += 1;
                    let v = self.value(depth + 1)?;
                    entries.push((k, v));
                    self.ws();
                    match self.s.get(self.i) {
                        Some(b',') => self.i += 1,
                        Some(b'}') => {
                            self.i += 1;
                            return Ok(Json::Obj(entries));
                        }
                        _ => return Err(self.err("se esperaba , o }")),
                    }
                }
            }
            Some(b'-' | b'0'..=b'9') => self.number(),
            _ => Err(self.err("se esperaba un valor")),
        }
    }

    fn digits(&mut self) -> usize {
        let start = self.i;
        while let Some(b'0'..=b'9') = self.s.get(self.i) {
            self.i += 1;
        }
        self.i - start
    }

    fn number(&mut self) -> Result<Json, String> {
        let start = self.i;
        if self.s.get(self.i) == Some(&b'-') {
            self.i += 1;
        }
        let int_start = self.i;
        if self.digits() == 0 || (self.s[int_start] == b'0' && self.i - int_start > 1) {
            return Err(self.err("número inválido"));
        }
        if self.s.get(self.i) == Some(&b'.') {
            self.i += 1;
            if self.digits() == 0 {
                return Err(self.err("número inválido"));
            }
        }
        if let Some(b'e' | b'E') = self.s.get(self.i) {
            self.i += 1;
            if let Some(b'+' | b'-') = self.s.get(self.i) {
                self.i += 1;
            }
            if self.digits() == 0 {
                return Err(self.err("número inválido"));
            }
        }
        Ok(Json::Num(String::from_utf8_lossy(&self.s[start..self.i]).into_owned()))
    }

    fn hex4(&mut self) -> Result<u32, String> {
        let h = self.s.get(self.i..self.i + 4).ok_or_else(|| self.err("escape \\u incompleto"))?;
        let h = std::str::from_utf8(h).map_err(|_| self.err("escape \\u inválido"))?;
        let v = u32::from_str_radix(h, 16).map_err(|_| self.err("escape \\u inválido"))?;
        self.i += 4;
        Ok(v)
    }

    fn string(&mut self) -> Result<String, String> {
        self.i += 1; // comilla de apertura
        let mut out = Vec::new();
        loop {
            match self.s.get(self.i) {
                None => return Err(self.err("texto sin cerrar")),
                Some(b'"') => {
                    self.i += 1;
                    return String::from_utf8(out).map_err(|_| self.err("UTF-8 inválido"));
                }
                Some(b'\\') => {
                    self.i += 1;
                    let c = *self.s.get(self.i).ok_or_else(|| self.err("escape incompleto"))?;
                    self.i += 1;
                    let ch = match c {
                        b'"' => '"',
                        b'\\' => '\\',
                        b'/' => '/',
                        b'b' => '\u{8}',
                        b'f' => '\u{c}',
                        b'n' => '\n',
                        b'r' => '\r',
                        b't' => '\t',
                        b'u' => {
                            let hi = self.hex4()?;
                            let code = if (0xD800..0xDC00).contains(&hi) && self.s[self.i..].starts_with(b"\\u") {
                                let save = self.i;
                                self.i += 2;
                                let lo = self.hex4()?;
                                if (0xDC00..0xE000).contains(&lo) {
                                    0x10000 + ((hi - 0xD800) << 10) + (lo - 0xDC00)
                                } else {
                                    self.i = save;
                                    hi
                                }
                            } else {
                                hi
                            };
                            // Un sustituto suelto (posible en JS) se reemplaza, como hace TextDecoder.
                            char::from_u32(code).unwrap_or('\u{FFFD}')
                        }
                        _ => return Err(self.err("escape desconocido")),
                    };
                    let mut buf = [0u8; 4];
                    out.extend_from_slice(ch.encode_utf8(&mut buf).as_bytes());
                }
                Some(&b) if b < 0x20 => return Err(self.err("carácter de control sin escapar")),
                Some(&b) => {
                    out.push(b);
                    self.i += 1;
                }
            }
        }
    }
}

// ---------------- Conversión a tipos de Rust ----------------

pub trait FromJson: Sized {
    fn from_json(v: &Json) -> Result<Self, String>;

    /// Valor cuando el campo no está (por defecto, igual que `null`).
    fn absent() -> Result<Self, String> {
        Self::from_json(&Json::Null)
    }
}

/// Lee el campo `name` de un objeto: ausente → [`FromJson::absent`].
pub fn field<T: FromJson>(obj: &Json, name: &str) -> Result<T, String> {
    match obj.get(name) {
        None => T::absent(),
        Some(v) => T::from_json(v).map_err(|e| format!("{name}: {e}")),
    }
}

/// Analiza el texto y lo convierte al tipo pedido.
pub fn from_str<T: FromJson>(text: &str) -> Result<T, String> {
    T::from_json(&parse(text)?)
}

/// Comprueba que sea un objeto (los structs de entrada).
pub fn object(v: &Json) -> Result<&Json, String> {
    match v {
        Json::Obj(_) => Ok(v),
        other => Err(type_error("un objeto", other)),
    }
}

impl FromJson for String {
    fn from_json(v: &Json) -> Result<Self, String> {
        match v {
            Json::Str(s) => Ok(s.clone()),
            other => Err(type_error("un texto", other)),
        }
    }

    fn absent() -> Result<Self, String> {
        Ok(String::new())
    }
}

impl FromJson for bool {
    fn from_json(v: &Json) -> Result<Self, String> {
        match v {
            Json::Bool(b) => Ok(*b),
            other => Err(type_error("un booleano", other)),
        }
    }

    fn absent() -> Result<Self, String> {
        Ok(false)
    }
}

fn integer(v: &Json) -> Result<i64, String> {
    match v {
        Json::Num(n) => n.parse().map_err(|_| format!("se esperaba un entero y llegó {n}")),
        other => Err(type_error("un entero", other)),
    }
}

impl FromJson for i64 {
    fn from_json(v: &Json) -> Result<Self, String> {
        integer(v)
    }

    fn absent() -> Result<Self, String> {
        Ok(0)
    }
}

impl FromJson for i32 {
    fn from_json(v: &Json) -> Result<Self, String> {
        i32::try_from(integer(v)?).map_err(|_| "entero fuera de rango".to_string())
    }

    fn absent() -> Result<Self, String> {
        Ok(0)
    }
}

impl FromJson for u32 {
    fn from_json(v: &Json) -> Result<Self, String> {
        u32::try_from(integer(v)?).map_err(|_| "entero fuera de rango".to_string())
    }

    fn absent() -> Result<Self, String> {
        Ok(0)
    }
}

impl<T: FromJson> FromJson for Option<T> {
    fn from_json(v: &Json) -> Result<Self, String> {
        match v {
            Json::Null => Ok(None),
            other => T::from_json(other).map(Some),
        }
    }
}

impl<T: FromJson> FromJson for Vec<T> {
    fn from_json(v: &Json) -> Result<Self, String> {
        match v {
            Json::Arr(items) => items.iter().map(T::from_json).collect(),
            other => Err(type_error("una lista", other)),
        }
    }

    fn absent() -> Result<Self, String> {
        Ok(Vec::new())
    }
}

impl<A: FromJson, B: FromJson> FromJson for (A, B) {
    fn from_json(v: &Json) -> Result<Self, String> {
        match v {
            Json::Arr(items) if items.len() == 2 => Ok((A::from_json(&items[0])?, B::from_json(&items[1])?)),
            other => Err(type_error("un par", other)),
        }
    }
}

/// Struct de entrada: `from_json!(Tipo { campo: "nombreJson", … });`. Todo campo ausente toma su
/// valor por defecto (ver [`FromJson::absent`]); un struct ausente se lee como `{}`.
#[macro_export]
macro_rules! from_json {
    ($ty:ident { $($field:ident : $name:literal),* $(,)? }) => {
        impl $crate::json::FromJson for $ty {
            fn from_json(v: &$crate::json::Json) -> Result<Self, String> {
                let _o = $crate::json::object(v)?;
                Ok($ty { $($field: $crate::json::field(_o, $name)?,)* })
            }

            fn absent() -> Result<Self, String> {
                Self::from_json(&$crate::json::Json::Obj(Vec::new()))
            }
        }
    };
}

/// Enum de textos fijos: `from_json_enum!(Tipo { Variante = "texto", … });`.
#[macro_export]
macro_rules! from_json_enum {
    ($ty:ident { $($variant:ident = $name:literal),* $(,)? }) => {
        impl $crate::json::FromJson for $ty {
            fn from_json(v: &$crate::json::Json) -> Result<Self, String> {
                match v {
                    $($crate::json::Json::Str(s) if s == $name => Ok($ty::$variant),)*
                    $crate::json::Json::Str(s) => Err(format!("valor desconocido: {s:?}")),
                    other => Err($crate::json::type_error("un texto", other)),
                }
            }
        }
    };
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn analiza_como_json_parse() {
        let v = parse(r#" {"a": [1, -2.5e3, true, null], "b": "x\"á😀\n", "c": {}} "#).unwrap();
        assert_eq!(
            v.get("a"),
            Some(&Json::Arr(vec![
                Json::Num("1".into()),
                Json::Num("-2.5e3".into()),
                Json::Bool(true),
                Json::Null
            ]))
        );
        assert_eq!(v.get("b"), Some(&Json::Str("x\"á😀\n".into())));
        for bad in ["", "{", "[1,]", "{\"a\" 1}", "01", "1.", "tru", "\"a", "\"\u{1}\"", "{} x", "-"] {
            assert!(parse(bad).is_err(), "{bad:?}");
        }
    }

    #[derive(Debug, Default, PartialEq)]
    struct Ejemplo {
        texto: String,
        lista: Vec<i64>,
        opcional: Option<String>,
        par: Option<(String, i32)>,
    }
    from_json!(Ejemplo {
        texto: "texto",
        lista: "lista",
        opcional: "opcional",
        par: "par"
    });

    #[test]
    fn campos_ausentes_null_y_errores() {
        let e: Ejemplo = from_str(r#"{"lista":[1,2],"opcional":null,"otra":5,"par":["a",3]}"#).unwrap();
        assert_eq!(
            e,
            Ejemplo {
                texto: String::new(),
                lista: vec![1, 2],
                opcional: None,
                par: Some(("a".into(), 3)),
            }
        );
        assert!(from_str::<Ejemplo>(r#"{"texto":1}"#).unwrap_err().starts_with("texto:"));
        assert!(from_str::<Ejemplo>(r#"{"texto":null}"#).is_err());
        assert!(from_str::<Ejemplo>("[]").is_err());
    }
}
