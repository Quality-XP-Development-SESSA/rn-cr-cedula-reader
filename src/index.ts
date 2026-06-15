/**
 * rn-cr-cedula-reader — main entry point (no React Native UI dependencies)
 *
 * Safe to import from any context. Contains the async resolver and
 * low-level decoder utilities only.
 *
 * For the drop-in camera component and hook, import from the /camera subpath:
 *   import { CedulaCamera, useCedulaScanner } from 'rn-cr-cedula-reader/camera'
 */

// High-level async resolver
export {resolveId} from './CedulaResolver';
export type {CedulaData} from './CedulaResolver';

// Low-level decoder utilities (useful for custom integrations / testing)
export {
  decodeScan,
  decryptPDF417Payload,
  parseCedulaFields,
  hexStringToBytes,
} from './CedulaDecoder';
export type {ScanResult, CedulaFields, BarcodeType} from './CedulaDecoder';
