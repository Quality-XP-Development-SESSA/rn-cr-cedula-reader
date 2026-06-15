# Changelog

All notable changes to `rn-cr-cedula-reader` are documented here.

This project adheres to [Semantic Versioning](https://semver.org/).

---

## [1.0.0] - 2026-06-15

### Added

#### Async resolver (main entry — no native deps)
- `resolveId(raw, type): Promise<CedulaData>` — unified async entry point
  - `PDF417` → XOR-decrypts the binary payload locally; no network required
  - `QR_CODE` → validates the TSE signed URL, fetches `consulta.tse.go.cr`, parses the Bootstrap HTML table
- `CedulaData` interface — single return type for both strategies:
  `{ cedula, nombres, primerApellido, segundoApellido?, fechaNacimiento?, sexo?, conocidoComo?, fechaExpiracion?, source }`

#### Camera components (`rn-cr-cedula-reader/camera` subpath)
- `CedulaCamera` — drop-in full-screen camera component; handles permissions, viewfinder overlay, and resolving spinner; calls `onResult(data: CedulaData)` on success
- `useCedulaScanner` — composable hook; wires `useCodeScanner` (VisionCamera v4) to the async resolver; state machine: `idle → requesting_permission → scanning → resolving → success | error`; returns `{ status, data, device, codeScanner, reset }`

#### Low-level decoder utilities (main entry)
- `decryptPDF417Payload(bytes)` — 17-byte rotating XOR decryption; preserves printable ASCII (0x20–0x7E) and Latin-1 extended (0xA0–0xFF) so accented letters (Á É Í Ó Ú Ñ) in names are retained
- `parseCedulaFields(decrypted)` — tokenises the decrypted string; uses `\p{L}` Unicode letter class; separately tracks `primerApellido` and `segundoApellido`; also accepts hyphenated cédula format (`X-XXXX-XXXX`)
- `decodeScan(rawValue, type): ScanResult` — low-level router for custom integrations
- `hexStringToBytes(hex)` — accepts space-separated or continuous hex strings
- Full TypeScript type exports: `CedulaData`, `ScanResult`, `CedulaFields`, `BarcodeType`, `ScannerStatus`, `UseCedulaScannerOptions`, `UseCedulaScannerReturn`
- Dual CJS + ESM build outputs

### Architecture

Two entry points to prevent unnecessary native dependencies being pulled in:

| Entry | Contents | Native deps |
|-------|----------|-------------|
| `rn-cr-cedula-reader` | `resolveId`, decoder utilities | None |
| `rn-cr-cedula-reader/camera` | `CedulaCamera`, `useCedulaScanner` | `react-native-vision-camera ≥ 4` |

### Peer dependencies

- `react ≥ 18.0.0`
- `react-native ≥ 0.73.0`
- `react-native-vision-camera ≥ 4.0.0` (camera subpath only)

### Decryption key

XOR key sourced from:
> [lateraluz/Python-Datos-Cedula-Costa-Rica](https://github.com/lateraluz/Python-Datos-Cedula-Costa-Rica)

`[0x27, 0x30, 0x04, 0xA0, 0x00, 0x0F, 0x93, 0x12, 0xA0, 0xD1, 0x22, 0xE0, 0x03, 0xD0, 0x00, 0xDF, 0x00]`
