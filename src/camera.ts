/**
 * rn-cr-cedula-reader/camera
 *
 * React Native camera component and hook. Requires react-native-vision-camera
 * to be installed in the host application.
 *
 * Import from the /camera subpath to keep the VisionCamera dependency out of
 * bundles that only need the resolver:
 *   import { CedulaCamera, useCedulaScanner } from 'rn-cr-cedula-reader/camera'
 */

export {CedulaCamera} from './CedulaCamera';
export {useCedulaScanner} from './useCedulaScanner';
export type {
  UseCedulaScannerOptions,
  UseCedulaScannerReturn,
  ScannerStatus,
} from './useCedulaScanner';
