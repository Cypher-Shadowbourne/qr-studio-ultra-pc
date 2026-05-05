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

export async function scanFromDevice(options: ScanOptions, outputPath?: string): Promise<string> {
  try {
    return await invoke<string>('scan_from_device', { 
      deviceId: options.deviceId, 
      options: {
        device_id: options.deviceId,
        driver: options.driver,
        source: options.source,
        resolution: options.resolution,
        color_mode: options.colorMode
      },
      outputPath
    });
  } catch (e) {
    console.error('Failed to scan from device:', e);
    throw e;
  }
}

export async function saveScannedImage(imagePath: string, outputPath: string): Promise<string> {
  try {
    return await invoke<string>('copy_scanned_image', { imagePath, outputPath });
  } catch (e) {
    console.error('Failed to save scanned image:', e);
    throw e;
  }
}

export async function loadScannedImageDataUrl(imagePath: string): Promise<string> {
  try {
    return await invoke<string>('read_scanned_image_data_url', { imagePath });
  } catch (e) {
    console.error('Failed to load scanned image:', e);
    throw e;
  }
}

export async function decodeScannedImageFile(imagePath: string): Promise<{ text: string; format: string; attempt: string }> {
  try {
    return await invoke<{ text: string; format: string; attempt: string }>('decode_scanned_image_file', { imagePath });
  } catch (e) {
    console.error('Failed to decode scanned image natively:', e);
    throw e;
  }
}
