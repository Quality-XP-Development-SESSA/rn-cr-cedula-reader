/**
 * useCedulaScanner.ts
 *
 * React Native hook that wires together:
 *   - react-native-vision-camera v4  (camera feed + built-in code scanner)
 *   - CedulaResolver                 (async PDF417 decrypt or QR/TSE fetch)
 *
 * State machine:
 *   idle → requesting_permission → scanning → resolving → success | error
 *                                             ↗ (scan detected)
 */

import {useCallback, useEffect, useRef, useState} from 'react';
import {
  useCameraDevice,
  useCameraPermission,
  useCodeScanner,
} from 'react-native-vision-camera';
import type {Code} from 'react-native-vision-camera';
import {resolveId} from './CedulaResolver';
import type {CedulaData} from './CedulaResolver';
import type {BarcodeType} from './CedulaDecoder';

// ─── Types ────────────────────────────────────────────────────────────────────

export type ScannerStatus =
  | 'idle'
  | 'requesting_permission'
  | 'permission_denied'
  | 'scanning'
  | 'resolving'
  | 'success'
  | 'error';

export interface UseCedulaScannerOptions {
  /**
   * Milliseconds before another scan is accepted after a success. Default 2000.
   */
  rescanDelay?: number;
  /**
   * Called with the fully resolved identity data after each successful scan.
   */
  onResult?: (data: CedulaData) => void;
}

export interface UseCedulaScannerReturn {
  status: ScannerStatus;
  /** Fully resolved identity data, available when status === 'success' */
  data: CedulaData | null;
  error: string | null;
  device: ReturnType<typeof useCameraDevice>;
  /** Pass to <Camera codeScanner={...} /> */
  codeScanner: ReturnType<typeof useCodeScanner>;
  reset: () => void;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function toDecoderType(codeType: Code['type']): BarcodeType {
  if (codeType === 'qr') return 'QR_CODE';
  if (codeType === 'pdf-417') return 'PDF417';
  return 'UNKNOWN';
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

export function useCedulaScanner(
  options: UseCedulaScannerOptions = {},
): UseCedulaScannerReturn {
  const {rescanDelay = 2000, onResult} = options;

  const {hasPermission, requestPermission} = useCameraPermission();
  const device = useCameraDevice('back');

  const [status, setStatus] = useState<ScannerStatus>('idle');
  const [data, setData] = useState<CedulaData | null>(null);
  const [error, setError] = useState<string | null>(null);

  const cooldownRef = useRef(false);

  // Request permission on mount
  useEffect(() => {
    if (hasPermission) {
      setStatus('scanning');
      return;
    }
    setStatus('requesting_permission');
    requestPermission().then((granted: boolean) => {
      setStatus(granted ? 'scanning' : 'permission_denied');
    });
  }, [hasPermission, requestPermission]);

  const handleCodesScanned = useCallback(
    (codes: Code[]) => {
      if (cooldownRef.current || codes.length === 0) return;
      cooldownRef.current = true;

      const code = codes[0];
      const rawValue = code.value ?? '';
      const type = toDecoderType(code.type);

      setStatus('resolving');

      resolveId(rawValue, type)
        .then(resolved => {
          setData(resolved);
          setError(null);
          setStatus('success');
          onResult?.(resolved);
        })
        .catch((err: unknown) => {
          const msg = err instanceof Error ? err.message : 'Scan failed';
          setError(msg);
          setStatus('error');
        })
        .finally(() => {
          setTimeout(() => {
            cooldownRef.current = false;
          }, rescanDelay);
        });
    },
    [onResult, rescanDelay],
  );

  const codeScanner = useCodeScanner({
    codeTypes: ['qr', 'pdf-417'],
    onCodeScanned: handleCodesScanned,
  });

  const reset = useCallback(() => {
    setData(null);
    setError(null);
    setStatus('scanning');
    cooldownRef.current = false;
  }, []);

  return {status, data, error, device, codeScanner, reset};
}
