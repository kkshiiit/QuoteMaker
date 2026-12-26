import { describe, expect, it } from 'vitest';
import { friendlyCloudError } from '../../src/sync/friendlyError';

describe('friendlyCloudError: avisos simples en vez de errores técnicos', () => {
  it('traduce los errores comunes de la nube', () => {
    expect(friendlyCloudError('Invalid login credentials')).toMatch(/email o la contraseña no coinciden/);
    expect(friendlyCloudError(new Error('Email not confirmed'))).toMatch(/confirmar tu email/);
    expect(friendlyCloudError('User already registered')).toMatch(/Ya hay una cuenta/);
    expect(friendlyCloudError(new TypeError('Failed to fetch'))).toMatch(/Revisá tu internet/);
    expect(friendlyCloudError('JWT expired')).toMatch(/sesión venció/);
    expect(friendlyCloudError('email rate limit exceeded')).toMatch(/muchos intentos/);
  });

  it('lo desconocido da un aviso general, nunca el texto crudo', () => {
    const raw = 'PGRST301: relation "qm_records" violates row-level security';
    const msg = friendlyCloudError(new Error(raw));
    expect(msg).not.toContain('PGRST');
    expect(msg).toMatch(/siguen guardados en este dispositivo/);
    expect(friendlyCloudError(undefined)).toMatch(/Probá de nuevo/);
  });
});
