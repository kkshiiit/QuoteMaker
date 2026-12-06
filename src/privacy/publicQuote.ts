/**
 * Frontera de privacidad.
 *
 * `buildPublicQuoteDocument` es el ÚNICO punto por donde datos de un presupuesto pasan hacia
 * documentos comerciales. Copia campo por campo una allowlist explícita; jamás hace spread
 * (`...quote`) de modelos internos. Los generadores de PDF y WhatsApp sólo aceptan
 * `PublicQuoteDocument`, y `assertPublicDocument` verifica en tiempo de ejecución que el
 * objeto no tenga claves fuera de la allowlist.
 *
 * El documento lo arma el núcleo en Rust (crates/qm-core/src/privacy.rs) con tipos que no tienen
 * campos internos: aunque el presupuesto completo cruce la frontera, serde descarta todo lo que
 * no esté en esos tipos. Rust verifica la allowlist antes de devolverlo y acá se verifica otra vez.
 */
import { callJson, core } from '../wasm/core';
import type { BusinessSettings, Quote } from '../domain/types';
import type { Dec } from '../domain/money';
import { socialLinks, type SocialLink } from './social';

export interface PublicBusiness {
  name: string;
  legalName: string;
  taxId: string;
  phone: string;
  email: string;
  address: string;
  website: string;
}

export interface PublicCustomer {
  name: string;
  phone: string;
  email: string;
  address: string;
  taxId: string;
}

export interface PublicLine {
  description: string;
  unit: string;
  quantity: Dec;
  unitPrice: Dec;
  discountPct: Dec;
  lineTotal: Dec;
}

export interface PublicTotals {
  subtotal: Dec;
  lineDiscounts: Dec;
  globalDiscountPct: Dec;
  globalDiscount: Dec;
  taxLabel: string;
  taxPct: Dec;
  tax: Dec;
  shipping: Dec;
  total: Dec;
}

export interface PublicQuoteDocument {
  schema: 'quotemaker.public-quote/1';
  isDraft: boolean;
  number: string;
  issueDate: string;
  validUntil: string;
  currency: string;
  locale: string;
  business: PublicBusiness;
  customer: PublicCustomer;
  lines: PublicLine[];
  totals: PublicTotals;
  conditions: string;
  notes: string;
  /** Links a los perfiles del negocio (Instagram, Facebook, TikTok). Vacío si se eligió no incluirlos. */
  socials: SocialLink[];
}

/** Allowlist declarativa: cualquier clave no listada hace fallar `assertPublicDocument`. */
export const PUBLIC_DOCUMENT_ALLOWLIST = {
  root: ['schema', 'isDraft', 'number', 'issueDate', 'validUntil', 'currency', 'locale', 'business', 'customer', 'lines', 'totals', 'conditions', 'notes', 'socials'],
  social: ['network', 'label', 'url'],
  business: ['name', 'legalName', 'taxId', 'phone', 'email', 'address', 'website'],
  customer: ['name', 'phone', 'email', 'address', 'taxId'],
  line: ['description', 'unit', 'quantity', 'unitPrice', 'discountPct', 'lineTotal'],
  totals: ['subtotal', 'lineDiscounts', 'globalDiscountPct', 'globalDiscount', 'taxLabel', 'taxPct', 'tax', 'shipping', 'total'],
} as const;

export function buildPublicQuoteDocument(quote: Quote, settings: BusinessSettings, opts: { includeSocials?: boolean } = {}): PublicQuoteDocument {
  const socials = opts.includeSocials === false ? [] : socialLinks(settings);
  const doc = callJson<PublicQuoteDocument>(core.publicQuoteJson, { quote, settings, socials });
  assertPublicDocument(doc);
  return doc;
}

export class PrivacyViolationError extends Error {}

function checkKeys(obj: object, allowed: readonly string[], path: string) {
  for (const k of Object.keys(obj)) {
    if (!allowed.includes(k)) throw new PrivacyViolationError(`Campo no permitido en documento público: ${path}.${k}`);
  }
}

export function assertPublicDocument(doc: PublicQuoteDocument): void {
  const a = PUBLIC_DOCUMENT_ALLOWLIST;
  checkKeys(doc, a.root, 'doc');
  checkKeys(doc.business, a.business, 'business');
  checkKeys(doc.customer, a.customer, 'customer');
  checkKeys(doc.totals, a.totals, 'totals');
  doc.lines.forEach((l, i) => checkKeys(l, a.line, `lines[${i}]`));
  (doc.socials ?? []).forEach((l, i) => checkKeys(l, a.social, `socials[${i}]`));
}

/** Nombre de archivo sin datos sensibles: sólo el número de presupuesto. */
export function publicFileName(doc: Pick<PublicQuoteDocument, 'number'>, ext: 'pdf' | 'txt' = 'pdf'): string {
  const safe = doc.number.replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '') || 'borrador';
  return `Presupuesto-${safe}.${ext}`;
}
