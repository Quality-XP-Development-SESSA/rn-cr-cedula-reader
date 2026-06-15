/**
 * CedulaDecoder.ts
 *
 * Implements the Costa Rica Cédula de Identidad decoding strategy
 * as documented in: https://github.com/lateraluz/Python-Datos-Cedula-Costa-Rica
 *
 * PDF417 payload: XOR-encrypted binary content decoded against a
 * 17-byte rotating key. Fields extracted: cédula, nombre, apellido,
 * sexo, fecha de nacimiento, fecha de vencimiento.
 *
 * QR payload: plain UTF-8 string, returned as-is.
 */

export type BarcodeType = 'PDF417' | 'QR_CODE' | 'UNKNOWN';

export interface CedulaFields {
  cedula: string;
  nombre: string;
  /** First surname */
  primerApellido: string;
  /** Second surname */
  segundoApellido: string;
  /** Combined "primerApellido segundoApellido" for backward compatibility */
  apellido: string;
  sexo: string;
  fechaNacimiento: string;
  fechaVencimiento: string;
}

export interface ScanResult {
  type: BarcodeType;
  raw: string;
  cedula?: CedulaFields;
  error?: string;
}

/**
 * The 17-byte rotating XOR key used to encrypt CR cédula PDF417 payloads.
 * Source: lateraluz/Python-Datos-Cedula-Costa-Rica
 */
const XOR_KEY: number[] = [
  0x27, 0x30, 0x04, 0xa0, 0x00, 0x0f, 0x93, 0x12,
  0xa0, 0xd1, 0x22, 0xe0, 0x03, 0xd0, 0x00, 0xdf, 0x00,
];

/**
 * Converts a hex string (space-separated or continuous) into a byte array.
 * Accepts both "27 30 04..." and "273004..." formats.
 */
export function hexStringToBytes(hex: string): number[] {
  const cleaned = hex.replace(/\s+/g, '');
  if (cleaned.length % 2 !== 0) {
    throw new Error('Invalid hex string: odd length');
  }
  const bytes: number[] = [];
  for (let i = 0; i < cleaned.length; i += 2) {
    bytes.push(parseInt(cleaned.substring(i, 2 + i), 16));
  }
  return bytes;
}

/**
 * Decrypts the PDF417 binary payload using the rotating 17-byte XOR key.
 *
 * Preserves all printable characters: standard ASCII (0x20–0x7E) and
 * Latin-1 extended printable (0xA0–0xFF, which covers accented letters
 * like Á É Í Ó Ú Ñ common in Costa Rica names). C0/C1 control bytes
 * and DEL are collapsed to a single space so the field tokeniser can
 * treat them as whitespace.
 */
export function decryptPDF417Payload(dataBytes: number[]): string {
  return dataBytes
    .map((byte, i) => {
      const d = byte ^ XOR_KEY[i % 17];
      // Keep standard printable ASCII and Latin-1 extended printable
      if ((d >= 0x20 && d <= 0x7E) || d >= 0xA0) {
        return String.fromCharCode(d);
      }
      return ' ';
    })
    .join('');
}

/**
 * Parses the decrypted PDF417 string into structured CedulaFields.
 *
 * After XOR decryption the payload is a space-delimited ASCII/Latin-1 text.
 * Field layout for CR cédulas (documented by community reverse engineering):
 *   [cedula 9-digits] [APELLIDO1] [APELLIDO2] [NOMBRE(S)] [M|F] [YYYYMMDD] [YYYYMMDD]
 *
 * Fields are extracted heuristically by type:
 *   • 9 digits         → cédula number
 *   • X-XXXX-XXXX      → cédula number (hyphenated form)
 *   • 8 digits         → date (YYYYMMDD), first = nacimiento, second = vencimiento
 *   • single M or F    → sexo
 *   • Unicode letters ≥ 2 chars → name tokens; first two = apellidos, rest = nombre
 */
export function parseCedulaFields(decrypted: string): CedulaFields {
  // Normalise runs of whitespace (control chars were already collapsed to space)
  const tokens = decrypted
    .split(/\s+/)
    .map(t => t.trim())
    .filter(t => t.length > 0);

  // Dates: 8 consecutive digits (YYYYMMDD)
  const dateLike = tokens.filter(t => /^\d{8}$/.test(t));
  const fechaNacimiento = dateLike[0] ? formatDate(dateLike[0]) : '';
  const fechaVencimiento = dateLike[1] ? formatDate(dateLike[1]) : '';

  // Cédula: 9-digit run, or the hyphenated X-XXXX-XXXX format
  const cedulaToken =
    tokens.find(t => /^\d{9}$/.test(t)) ??
    tokens.find(t => /^\d-\d{4}-\d{4}$/.test(t))?.replace(/-/g, '') ??
    '';

  // Sexo: single uppercase M or F
  const sexoToken =
    tokens.find(t => /^[MF]$/.test(t)) ??
    tokens.find(t => /^[mf]$/.test(t))?.toUpperCase() ??
    '';

  // Name tokens: only Unicode letters, length ≥ 2, not the sexo token
  // \p{L} covers the full Latin-1 extended range including Á É Í Ó Ú Ñ etc.
  const nameTokens = tokens.filter(
    t => /^\p{L}+$/u.test(t) && t !== sexoToken && t.length > 1,
  );

  // CR format: [APELLIDO1] [APELLIDO2] [NOMBRE(S)]
  const primerApellido = nameTokens[0] ?? '';
  const segundoApellido = nameTokens[1] ?? '';
  const nombre = nameTokens.slice(2).join(' ');

  const apellido = [primerApellido, segundoApellido].filter(Boolean).join(' ');

  return {
    cedula: cedulaToken,
    nombre,
    primerApellido,
    segundoApellido,
    apellido,
    sexo: sexoToken,
    fechaNacimiento,
    fechaVencimiento,
  };
}

function formatDate(raw: string): string {
  // YYYYMMDD -> YYYY-MM-DD
  if (raw.length !== 8) return raw;
  return `${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}`;
}

/**
 * Top-level decode function. Accepts the raw scan output from the camera
 * module and the detected barcode type, then routes to the correct strategy.
 *
 * @param rawValue  - Raw string returned by the barcode scanner
 * @param type      - Detected barcode type ('PDF417' | 'QR_CODE')
 * @returns ScanResult with decoded fields (PDF417) or raw string (QR)
 */
export function decodeScan(rawValue: string, type: BarcodeType): ScanResult {
  if (type === 'QR_CODE') {
    return {
      type: 'QR_CODE',
      raw: rawValue,
      // QR on CR cédulas (front face) typically encodes a plain URL or
      // structured string; return as-is for the consumer to interpret.
    };
  }

  if (type === 'PDF417') {
    try {
      // The scanner library may return the PDF417 payload as:
      //   a) a hex string  ("27 30 04 A0 ...")
      //   b) raw binary bytes coerced to a JS string
      // We attempt hex parsing first, then fall back to charCode extraction.
      let dataBytes: number[];

      if (/^[\da-fA-F\s]+$/.test(rawValue.trim())) {
        dataBytes = hexStringToBytes(rawValue);
      } else {
        // Treat as raw binary string
        dataBytes = Array.from(rawValue).map(c => c.charCodeAt(0) & 0xff);
      }

      const decrypted = decryptPDF417Payload(dataBytes);
      const cedula = parseCedulaFields(decrypted);

      return {
        type: 'PDF417',
        raw: rawValue,
        cedula,
      };
    } catch (err) {
      return {
        type: 'PDF417',
        raw: rawValue,
        error: err instanceof Error ? err.message : 'Decode failed',
      };
    }
  }

  return {
    type: 'UNKNOWN',
    raw: rawValue,
    error: 'Unsupported barcode type',
  };
}
