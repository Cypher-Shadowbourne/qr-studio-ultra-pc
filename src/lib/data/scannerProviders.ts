export type ScannerProvider = {
  id: string;
  label: string;
  platform: 'all' | 'windows' | 'macos' | 'linux';
  priority: number;
  canListDevices: boolean;
  canScan: boolean;
  canBatch: boolean;
  status: 'detected' | 'available' | 'planned' | 'fallback';
  implementationStatus: 'implemented' | 'partial' | 'planned';
  notes: string;
};

export const scannerProviders: ScannerProvider[] = [
  { id: 'wia', label: 'Windows WIA Scanner', platform: 'windows', priority: 1, canListDevices: true, canScan: true, canBatch: false, status: 'detected', implementationStatus: 'implemented', notes: 'Primary Windows route for this Epson WF-3720 machine.' },
  { id: 'twain', label: 'TWAIN Scanner', platform: 'windows', priority: 2, canListDevices: true, canScan: true, canBatch: true, status: 'detected', implementationStatus: 'partial', notes: 'Fallback path detected at C:\\Windows\\twain_32\\escndv; NAPS2 SDK is a strong long-term bridge.' },
  { id: 'escl', label: 'eSCL Network Scanner', platform: 'all', priority: 3, canListDevices: true, canScan: true, canBatch: true, status: 'planned', implementationStatus: 'planned', notes: 'Network scanner protocol for AirScan-compatible devices.' },
  { id: 'camera', label: 'Camera', platform: 'all', priority: 4, canListDevices: true, canScan: true, canBatch: false, status: 'available', implementationStatus: 'implemented', notes: 'Browser/OS camera barcode scanning.' },
  { id: 'file', label: 'Image File', platform: 'all', priority: 5, canListDevices: false, canScan: true, canBatch: false, status: 'available', implementationStatus: 'implemented', notes: 'Decode saved images without physical hardware.' },
  { id: 'clipboard', label: 'Clipboard Image', platform: 'all', priority: 6, canListDevices: false, canScan: true, canBatch: false, status: 'planned', implementationStatus: 'planned', notes: 'Useful for screen captures and copied scanner output.' },
  { id: 'folder_batch', label: 'Folder Batch Scan', platform: 'all', priority: 7, canListDevices: false, canScan: true, canBatch: true, status: 'planned', implementationStatus: 'planned', notes: 'Batch decode image folders.' },
  { id: 'sane', label: 'Future: SANE for Linux', platform: 'linux', priority: 8, canListDevices: true, canScan: true, canBatch: true, status: 'planned', implementationStatus: 'planned', notes: 'Linux scanner backend.' },
  { id: 'image_capture_core', label: 'Future: ImageCaptureCore for macOS', platform: 'macos', priority: 9, canListDevices: true, canScan: true, canBatch: true, status: 'planned', implementationStatus: 'planned', notes: 'Native macOS scanner framework.' }
];

export const scannerSources = [
  { id: 'Flatbed', label: 'Flatbed' },
  { id: 'Feeder', label: 'Feeder' }
];

export const scannerResolutions = [75, 100, 150, 200, 300, 400, 600, 1200];

export const scannerColorModes = [
  { id: 'Color', label: 'Color' },
  { id: 'Grayscale', label: 'Grayscale' },
  { id: 'BlackAndWhite', label: 'B&W' }
];
