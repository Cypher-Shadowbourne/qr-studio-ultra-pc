import { invoke } from '@tauri-apps/api/core';
import type { ScannerDevice, ScanOptions } from './types';

export async function listScannerDevices(): Promise<ScannerDevice[]> {
  try {
    return await invoke<ScannerDevice[]>('list_scanner_devices');
  } catch (e) {
    console.error('Failed to list scanner devices:', e);
    throw e;
  }
}

export async function scanFromDevice(options: ScanOptions): Promise<string> {
  try {
    return await invoke<string>('scan_from_device', { 
      deviceId: options.deviceId, 
      options: {
        device_id: options.deviceId,
        driver: options.driver,
        source: options.source,
        resolution: options.resolution,
        color_mode: options.colorMode
      }
    });
  } catch (e) {
    console.error('Failed to scan from device:', e);
    throw e;
  }
}
