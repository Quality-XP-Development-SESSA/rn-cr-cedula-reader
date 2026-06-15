/**
 * CedulaCamera.tsx
 *
 * Drop-in camera screen component for scanning Costa Rica Cédulas de Identidad.
 * Handles permission flow, scanning UI, async resolution (QR→TSE or PDF417→XOR),
 * and result display.
 *
 * Usage:
 *   <CedulaCamera
 *     onResult={(data) => console.log(data)}
 *     onCancel={() => navigation.goBack()}
 *   />
 */

import React, {useCallback} from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  type ViewStyle,
} from 'react-native';
import {Camera} from 'react-native-vision-camera';
import {useCedulaScanner} from './useCedulaScanner';
import type {CedulaData} from './CedulaResolver';

// ─── Props ────────────────────────────────────────────────────────────────────

interface CedulaCameraProps {
  onResult: (data: CedulaData) => void;
  onCancel?: () => void;
  style?: ViewStyle;
  /** Overlay hint shown while scanning. Defaults to bilingual prompt. */
  hintText?: string;
  /**
   * When true the component calls onResult immediately on each scan and resets.
   * When false (default) it shows a confirmation screen first.
   */
  autoReset?: boolean;
}

// ─── Component ────────────────────────────────────────────────────────────────

export function CedulaCamera({
  onResult,
  onCancel,
  style,
  hintText = 'Apunte al código / Point at the barcode',
  autoReset = false,
}: CedulaCameraProps) {
  const handleResult = useCallback(
    (resolved: CedulaData) => {
      onResult(resolved);
    },
    [onResult],
  );

  const {status, data, error, device, codeScanner, reset} = useCedulaScanner({
    onResult: autoReset ? handleResult : undefined,
  });

  // --- Permission denied ---
  if (status === 'permission_denied') {
    return (
      <View style={[styles.center, style]}>
        <Text style={styles.errorText}>
          Camera permission is required to scan cédulas.
        </Text>
        {onCancel && (
          <TouchableOpacity style={styles.button} onPress={onCancel}>
            <Text style={styles.buttonText}>Go Back</Text>
          </TouchableOpacity>
        )}
      </View>
    );
  }

  // --- Initializing / no device yet ---
  if (status === 'requesting_permission' || status === 'idle' || !device) {
    return (
      <View style={[styles.center, style]}>
        <ActivityIndicator size="large" color="#007AFF" />
        <Text style={styles.hint}>Initializing camera…</Text>
      </View>
    );
  }

  // --- Resolving (network fetch or decode in progress) ---
  if (status === 'resolving') {
    return (
      <View style={[styles.center, style]}>
        <ActivityIndicator size="large" color="#007AFF" />
        <Text style={styles.hint}>Reading ID data…</Text>
      </View>
    );
  }

  // --- Error state ---
  if (status === 'error') {
    return (
      <View style={[styles.center, style]}>
        <Text style={styles.errorText}>{error ?? 'Unknown error'}</Text>
        <TouchableOpacity style={styles.button} onPress={reset}>
          <Text style={styles.buttonText}>Try again</Text>
        </TouchableOpacity>
        {onCancel && (
          <TouchableOpacity onPress={onCancel}>
            <Text style={styles.cancelText}>Cancel</Text>
          </TouchableOpacity>
        )}
      </View>
    );
  }

  // --- Success: manual-confirm mode ---
  if (!autoReset && status === 'success' && data) {
    return (
      <View style={[styles.center, style]}>
        <Text style={styles.successBadge}>
          {data.source === 'PDF417' ? 'PDF417' : 'QR · TSE'}
        </Text>

        <View style={styles.resultCard}>
          <ResultRow label="Cédula" value={data.cedula} />
          <ResultRow label="Nombre" value={data.nombres} />
          <ResultRow label="Primer Apellido" value={data.primerApellido} />
          <ResultRow label="Segundo Apellido" value={data.segundoApellido} />
          <ResultRow label="Nacimiento" value={data.fechaNacimiento} />
          <ResultRow label="Sexo" value={data.sexo} />
          <ResultRow label="Conocido Como" value={data.conocidoComo} />
          <ResultRow label="Vencimiento" value={data.fechaExpiracion} />
        </View>

        <View style={styles.row}>
          <TouchableOpacity style={styles.button} onPress={() => onResult(data)}>
            <Text style={styles.buttonText}>Use this result</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.button, styles.secondaryButton]}
            onPress={reset}>
            <Text style={[styles.buttonText, styles.secondaryButtonText]}>
              Scan again
            </Text>
          </TouchableOpacity>
        </View>

        {onCancel && (
          <TouchableOpacity onPress={onCancel}>
            <Text style={styles.cancelText}>Cancel</Text>
          </TouchableOpacity>
        )}
      </View>
    );
  }

  // --- Active scanning ---
  return (
    <View style={[styles.container, style]}>
      <Camera
        style={StyleSheet.absoluteFill}
        device={device}
        isActive={status === 'scanning'}
        codeScanner={codeScanner}
      />

      <View style={styles.overlay} pointerEvents="box-none">
        <View style={styles.topOverlay} />
        <View style={styles.middleRow}>
          <View style={styles.sideOverlay} />
          <View style={styles.viewfinder}>
            <View style={[styles.corner, styles.topLeft]} />
            <View style={[styles.corner, styles.topRight]} />
            <View style={[styles.corner, styles.bottomLeft]} />
            <View style={[styles.corner, styles.bottomRight]} />
          </View>
          <View style={styles.sideOverlay} />
        </View>
        <View style={styles.bottomOverlay}>
          <Text style={styles.hint}>{hintText}</Text>
          {onCancel && (
            <TouchableOpacity onPress={onCancel}>
              <Text style={styles.cancelText}>Cancel</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    </View>
  );
}

// ─── ResultRow ────────────────────────────────────────────────────────────────

function ResultRow({label, value}: {label: string; value?: string}) {
  if (!value) return null;
  return (
    <View style={styles.resultRow}>
      <Text style={styles.resultLabel}>{label}</Text>
      <Text style={styles.resultValue}>{value}</Text>
    </View>
  );
}

// ─── Styles ──────────────────────────────────────────────────────────────────

const VIEWFINDER_SIZE = 280;
const CORNER_SIZE = 24;
const CORNER_THICKNESS = 3;

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: '#000'},
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: '#fff',
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    flexDirection: 'column',
  },
  topOverlay: {flex: 1, backgroundColor: 'rgba(0,0,0,0.55)'},
  middleRow: {flexDirection: 'row', height: VIEWFINDER_SIZE},
  sideOverlay: {flex: 1, backgroundColor: 'rgba(0,0,0,0.55)'},
  viewfinder: {width: VIEWFINDER_SIZE, height: VIEWFINDER_SIZE},
  bottomOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingTop: 16,
    gap: 12,
  },
  hint: {color: '#fff', fontSize: 14, textAlign: 'center', paddingHorizontal: 16},
  cancelText: {
    color: '#fff',
    fontSize: 16,
    marginTop: 8,
    opacity: 0.85,
    textDecorationLine: 'underline',
  },
  corner: {position: 'absolute', width: CORNER_SIZE, height: CORNER_SIZE, borderColor: '#007AFF'},
  topLeft: {top: 0, left: 0, borderTopWidth: CORNER_THICKNESS, borderLeftWidth: CORNER_THICKNESS},
  topRight: {top: 0, right: 0, borderTopWidth: CORNER_THICKNESS, borderRightWidth: CORNER_THICKNESS},
  bottomLeft: {bottom: 0, left: 0, borderBottomWidth: CORNER_THICKNESS, borderLeftWidth: CORNER_THICKNESS},
  bottomRight: {bottom: 0, right: 0, borderBottomWidth: CORNER_THICKNESS, borderRightWidth: CORNER_THICKNESS},
  successBadge: {fontSize: 18, fontWeight: '600', marginBottom: 12, color: '#1c1c1e'},
  resultCard: {
    width: '100%',
    backgroundColor: '#f2f2f7',
    borderRadius: 12,
    padding: 16,
    marginBottom: 20,
    gap: 8,
  },
  resultRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#c6c6c8',
    paddingBottom: 6,
  },
  resultLabel: {color: '#8e8e93', fontSize: 13, fontWeight: '500'},
  resultValue: {
    color: '#1c1c1e',
    fontSize: 13,
    fontWeight: '400',
    flexShrink: 1,
    textAlign: 'right',
    marginLeft: 8,
  },
  row: {flexDirection: 'row', gap: 12, marginBottom: 12},
  button: {backgroundColor: '#007AFF', paddingHorizontal: 20, paddingVertical: 12, borderRadius: 10},
  buttonText: {color: '#fff', fontSize: 15, fontWeight: '600'},
  secondaryButton: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: '#007AFF',
  },
  secondaryButtonText: {color: '#007AFF'},
  errorText: {color: '#ff3b30', fontSize: 15, textAlign: 'center', marginBottom: 20},
});
