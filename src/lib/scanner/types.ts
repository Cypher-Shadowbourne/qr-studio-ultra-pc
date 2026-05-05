export type ScanSource = 'camera' | 'file' | 'scanner';

export type ScanResult = {
  text: string;
  format?: string;
  source: ScanSource;
  imagePath?: string;
  timestamp: number;
  saveToHistory?: boolean;
};

export type ScannerDevice = {
  id: string;
  name: string;
  driver?: string;
};

export type ScanOptions = {
  deviceId: string;
  driver?: string;
  source: 'Flatbed' | 'Feeder';
  resolution: number;
  colorMode: 'Color' | 'Grayscale' | 'BlackAndWhite';
};
