/**
 * Comprobantes de compra: las fotos se re-codifican (sin EXIF ni GPS) y el nombre cambia de
 * extensión según el formato final. Los PDF se guardan tal cual, con su tope.
 */
import { describe, expect, it } from 'vitest';
import { attachmentFromFile, attachmentName, dataUrlBytes, MAX_ATTACHMENT_BYTES } from '../../src/platform/image';

describe('comprobantes: nombre y tamaño', () => {
  it('cambia la extensión según el formato final', () => {
    expect(attachmentName('ticket.HEIC', 'image/webp')).toBe('ticket.webp');
    expect(attachmentName('factura luz.jpeg', 'image/jpeg')).toBe('factura luz.jpg');
    expect(attachmentName('sin-extension', 'image/webp')).toBe('sin-extension.webp');
    expect(attachmentName('', 'image/jpeg')).toBe('comprobante.jpg');
    expect(attachmentName('remito.pdf', 'application/pdf')).toBe('remito.pdf');
  });

  it('calcula los bytes de una data URL', () => {
    expect(dataUrlBytes('data:text/plain;base64,aG9sYQ==')).toBe(4); // «hola»
    expect(dataUrlBytes('data:text/plain;base64,aG9sYSE=')).toBe(5); // «hola!»
  });

  it('un PDF se guarda tal cual', async () => {
    const pdf = new File(['%PDF-1.4 prueba'], 'remito.pdf', { type: 'application/pdf' });
    const a = await attachmentFromFile(pdf);
    expect(a.name).toBe('remito.pdf');
    expect(a.type).toBe('application/pdf');
    expect(a.dataUrl.startsWith('data:application/pdf')).toBe(true);
  });

  it('un PDF muy grande se rechaza con el tope en KB', async () => {
    const big = new File([new Uint8Array(MAX_ATTACHMENT_BYTES + 1)], 'grande.pdf', { type: 'application/pdf' });
    await expect(attachmentFromFile(big)).rejects.toThrow(/supera 900 KB/);
  });
});
