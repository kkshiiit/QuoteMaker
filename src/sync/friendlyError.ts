/**
 * Traduce los errores de la nube (Supabase, red del navegador) a avisos en castellano simple:
 * qué pasó y qué puede hacer la persona. Nunca muestra mensajes técnicos ni en inglés.
 */
const RULES: Array<[RegExp, string]> = [
  [/invalid login credentials|invalid (email|password)|wrong password/i, 'El email o la contraseña no coinciden. Revisalos y probá de nuevo.'],
  [/email not confirmed|confirm(ation)? (your )?email/i, 'Falta confirmar tu email. Abrí el correo que te llegó y tocá el enlace.'],
  [/already (registered|exists)|user already/i, 'Ya hay una cuenta con ese email. Tocá «Iniciar sesión».'],
  [/rate limit|too many|over_request|429/i, 'Hubo muchos intentos seguidos. Esperá unos minutos y probá de nuevo.'],
  [/password.*(weak|short|at least|characters)|weak password/i, 'La contraseña es muy fácil de adivinar. Usá al menos 8 letras y números.'],
  [/jwt|token.*(expired|invalid)|session.*(expired|missing|not found)|refresh token/i, 'Tu sesión venció. Cerrá sesión y volvé a entrar.'],
  [/failed to fetch|networkerror|network request failed|load failed|fetch failed|timeout|timed out|offline|ERR_/i, 'No se pudo conectar con la nube. Revisá tu internet y probá de nuevo.'],
  [/signups? (not allowed|disabled)/i, 'Por ahora no se pueden crear cuentas nuevas en esta nube.'],
];

const DEFAULT = 'Algo falló al conectar con la nube. Tus datos siguen guardados en este dispositivo. Probá de nuevo en un rato.';

export function friendlyCloudError(e: unknown): string {
  const raw = e instanceof Error ? e.message : typeof e === 'string' ? e : '';
  for (const [re, msg] of RULES) if (re.test(raw)) return msg;
  return DEFAULT;
}
