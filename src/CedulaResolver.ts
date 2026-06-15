/**
 * CedulaResolver.ts
 *
 * Async resolver: converts a raw barcode scan into a structured CedulaData
 * object regardless of format.
 *
 *   PDF417 -> XOR-decrypt locally, parse fields, return immediately
 *   QR_CODE -> detect TSE signed URL, fetch HTML, parse response table
 */

import {
  decryptPDF417Payload,
  hexStringToBytes,
  parseCedulaFields,
} from './CedulaDecoder';
import type {BarcodeType} from './CedulaDecoder';

// ─── Unified output type ──────────────────────────────────────────────────────

export interface CedulaData {
  /** National ID number */
  cedula: string;
  /** Given name(s) */
  nombres: string;
  /** First surname */
  primerApellido: string;
  /** Second surname — may be undefined when parsed from PDF417 combined field */
  segundoApellido?: string;
  /** Date of birth — DD/MM/YYYY (TSE) or YYYY-MM-DD (PDF417) */
  fechaNacimiento?: string;
  /** Sex — M or F, provided by PDF417 only */
  sexo?: string;
  /** Nickname / known-as, provided by TSE response only */
  conocidoComo?: string;
  /** Expiry date — DD/MM/YYYY (TSE) or YYYY-MM-DD (PDF417) */
  fechaExpiracion?: string;
  /** Which scan format resolved this record */
  source: 'QR_TSE' | 'PDF417';
}

// ─── TSE HTML parser ──────────────────────────────────────────────────────────

function parseTseHtml(html: string, cedula: string): CedulaData {
  const fields: Record<string, string> = {};
  // Each data row: <th>Label</th><td class="...">Value</td>
  const rowRegex = /<th\b[^>]*>([^<]+)<\/th>\s*<td\b[^>]*>([\s\S]*?)<\/td>/g;
  let match: RegExpExecArray | null;
  while ((match = rowRegex.exec(html)) !== null) {
    const label = match[1].trim();
    // Strip inner tags (e.g. <span> wrapping empty "Conocido Como")
    const value = match[2].replace(/<[^>]+>/g, '').trim();
    fields[label] = value;
  }
  return {
    cedula,
    nombres: fields['Nombre'] ?? '',
    primerApellido: fields['Primer Apellido'] ?? '',
    segundoApellido: fields['Segundo Apellido'] || undefined,
    fechaNacimiento: fields['Fecha de Nacimiento'] || undefined,
    conocidoComo: fields['Conocido Como'] || undefined,
    fechaExpiracion: fields['Fecha de Vencimiento'] || undefined,
    source: 'QR_TSE',
  };
}

// ─── QR resolver — network fetch to TSE ──────────────────────────────────────

async function resolveQr(raw: string): Promise<CedulaData> {
  let urlObj: URL;
  try {
    urlObj = new URL(raw);
  } catch {
    throw new Error('QR payload is not a valid URL');
  }

  if (!urlObj.hostname.includes('tse.go.cr')) {
    throw new Error('QR URL is not a recognised TSE endpoint');
  }

  const cedula = urlObj.searchParams.get('cedula');
  if (!cedula) {
    throw new Error('No cedula parameter found in TSE URL');
  }

  const response = await fetch(raw);
  if (!response.ok) {
    throw new Error(`TSE server returned HTTP ${response.status}`);
  }

  const html = await response.text();
  return parseTseHtml(html, cedula);
}

// ─── PDF417 resolver — local XOR decrypt ─────────────────────────────────────

function resolvePdf417(raw: string): CedulaData {
  // VisionCamera returns PDF417 binary data as a string where each character
  // encodes one payload byte (Latin-1 / ISO-8859-1 mapping).
  // charCodeAt gives the byte value; & 0xFF ensures it stays in [0, 255].
  const dataBytes = Array.from(raw).map(c => c.charCodeAt(0) & 0xff);

  const decrypted = decryptPDF417Payload(dataBytes);

  // Uncomment while debugging to inspect the raw decrypted payload:
  // console.log('[PDF417] raw bytes:', dataBytes.slice(0, 32));
  // console.log('[PDF417] decrypted:', JSON.stringify(decrypted));

  const fields = parseCedulaFields(decrypted);

  return {
    cedula: fields.cedula,
    nombres: fields.nombre,
    primerApellido: fields.primerApellido,
    segundoApellido: fields.segundoApellido || undefined,
    fechaNacimiento: fields.fechaNacimiento || undefined,
    sexo: fields.sexo || undefined,
    fechaExpiracion: fields.fechaVencimiento || undefined,
    source: 'PDF417',
  };
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Resolves a raw barcode scan to structured identity fields.
 *
 * QR codes hit the TSE API over the network.
 * PDF417 codes are decrypted locally — no network required.
 *
 * Throws on network errors, unsupported barcode types, or malformed payloads.
 */
export async function resolveId(
  raw: string,
  type: BarcodeType,
): Promise<CedulaData> {
  switch (type) {
    case 'QR_CODE':
      return resolveQr(raw);
    case 'PDF417':
      return resolvePdf417(raw);
    default:
      throw new Error(`Unsupported barcode type: ${type}`);
  }
}
