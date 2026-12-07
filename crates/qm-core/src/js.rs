//! Equivalentes exactos de pequeñas funciones de texto de JavaScript, para que las validaciones
//! y agrupaciones den lo mismo que en TS.

/// Blancos que quita `String.prototype.trim` (WhiteSpace + LineTerminator de ECMAScript).
/// No es igual a `char::is_whitespace`: JS quita U+FEFF y no quita U+0085.
pub fn is_js_space(c: char) -> bool {
    matches!(
        c,
        '\u{9}'..='\u{D}' | ' ' | '\u{A0}' | '\u{1680}' | '\u{2000}'..='\u{200A}' | '\u{2028}' | '\u{2029}' | '\u{202F}' | '\u{205F}' | '\u{3000}' | '\u{FEFF}'
    )
}

pub fn trim(s: &str) -> &str {
    s.trim_matches(is_js_space)
}

pub fn is_blank(s: &str) -> bool {
    trim(s).is_empty()
}

/// `/^\d{4}-\d{2}-\d{2}$/` (dígitos ASCII, sin multilínea).
pub fn is_iso_date(s: &str) -> bool {
    let b = s.as_bytes();
    b.len() == 10
        && b.iter()
            .enumerate()
            .all(|(i, c)| if i == 4 || i == 7 { *c == b'-' } else { c.is_ascii_digit() })
}

/// Mapa que recuerda el orden de inserción, como `Map` de JS.
#[derive(Clone, Debug)]
pub struct OrderedMap<V> {
    keys: Vec<String>,
    values: std::collections::HashMap<String, V>,
}

impl<V> Default for OrderedMap<V> {
    fn default() -> Self {
        Self {
            keys: Vec::new(),
            values: std::collections::HashMap::new(),
        }
    }
}

impl<V> OrderedMap<V> {
    pub fn get(&self, k: &str) -> Option<&V> {
        self.values.get(k)
    }

    pub fn set(&mut self, k: String, v: V) {
        if !self.values.contains_key(&k) {
            self.keys.push(k.clone());
        }
        self.values.insert(k, v);
    }

    pub fn keys(&self) -> impl Iterator<Item = &String> {
        self.keys.iter()
    }

    pub fn into_entries(mut self) -> Vec<(String, V)> {
        self.keys
            .into_iter()
            .map(|k| {
                let v = self.values.remove(&k).expect("clave presente");
                (k, v)
            })
            .collect()
    }

    pub fn from_entries(entries: impl IntoIterator<Item = (String, V)>) -> Self {
        let mut m = Self::default();
        for (k, v) in entries {
            m.set(k, v);
        }
        m
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn trim_como_js() {
        assert_eq!(trim("\u{FEFF} hola\u{3000}\n"), "hola");
        assert_eq!(trim("\u{85}x"), "\u{85}x");
        assert!(is_blank(" \t\u{A0}"));
    }

    #[test]
    fn fecha_iso() {
        assert!(is_iso_date("2026-12-06"));
        assert!(!is_iso_date("2026-12-6"));
        assert!(!is_iso_date("2026-12-06\n"));
        assert!(!is_iso_date("２026-12-06"));
    }

    #[test]
    fn mapa_ordenado() {
        let mut m = OrderedMap::default();
        m.set("b".into(), 1);
        m.set("a".into(), 2);
        m.set("b".into(), 3);
        assert_eq!(m.into_entries(), vec![("b".into(), 3), ("a".into(), 2)]);
    }
}
