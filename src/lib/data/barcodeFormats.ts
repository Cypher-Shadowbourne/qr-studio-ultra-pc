export type BarcodeFamily = '1D' | '2D';

export type BarcodeFormatDefinition = {
  id: string;
  label: string;
  family: BarcodeFamily;
  canGenerate: boolean;
  canScan: boolean;
  validationRules: string[];
  examplePayload: string;
  notes: string;
};

export const barcodeFormats: BarcodeFormatDefinition[] = [
  { id: 'code_128', label: 'Code 128', family: '1D', canGenerate: false, canScan: true, validationRules: ['ASCII/full charset supported by encoder'], examplePayload: 'ABC-123456', notes: 'ZXing scan baseline.' },
  { id: 'code_39', label: 'Code 39', family: '1D', canGenerate: false, canScan: true, validationRules: ['Uppercase letters, numbers, and limited symbols'], examplePayload: 'ABC123', notes: 'Common industrial barcode.' },
  { id: 'code_93', label: 'Code 93', family: '1D', canGenerate: false, canScan: true, validationRules: ['Code 93 charset'], examplePayload: 'ABC123', notes: 'ZXing-supported scan format.' },
  { id: 'ean_13', label: 'EAN-13', family: '1D', canGenerate: false, canScan: true, validationRules: ['12 or 13 digits with checksum'], examplePayload: '5901234123457', notes: 'Retail product format.' },
  { id: 'ean_8', label: 'EAN-8', family: '1D', canGenerate: false, canScan: true, validationRules: ['7 or 8 digits with checksum'], examplePayload: '96385074', notes: 'Compact retail format.' },
  { id: 'upc_a', label: 'UPC-A', family: '1D', canGenerate: false, canScan: true, validationRules: ['11 or 12 digits with checksum'], examplePayload: '036000291452', notes: 'North American retail.' },
  { id: 'upc_e', label: 'UPC-E', family: '1D', canGenerate: false, canScan: true, validationRules: ['6 to 8 digits'], examplePayload: '01234565', notes: 'Compressed UPC.' },
  { id: 'itf', label: 'ITF', family: '1D', canGenerate: false, canScan: true, validationRules: ['Even number of digits'], examplePayload: '12345670', notes: 'Interleaved 2 of 5.' },
  { id: 'codabar', label: 'Codabar', family: '1D', canGenerate: false, canScan: true, validationRules: ['A/B/C/D start-stop characters'], examplePayload: 'A123456A', notes: 'Libraries, blood banks, logistics.' },
  { id: 'rss_14', label: 'RSS-14', family: '1D', canGenerate: false, canScan: true, validationRules: ['GS1 DataBar payload'], examplePayload: '0101234567890128', notes: 'Also known as GS1 DataBar Omnidirectional.' },
  { id: 'rss_expanded', label: 'RSS Expanded', family: '1D', canGenerate: false, canScan: true, validationRules: ['GS1 AI syntax'], examplePayload: '010123456789012817250101', notes: 'Expanded GS1 DataBar.' },
  { id: 'qr_code', label: 'QR Code', family: '2D', canGenerate: true, canScan: true, validationRules: ['QR capacity and error correction limits'], examplePayload: 'https://example.com', notes: 'Primary generator format.' },
  { id: 'data_matrix', label: 'Data Matrix', family: '2D', canGenerate: false, canScan: true, validationRules: ['Data Matrix capacity limits'], examplePayload: 'ABC123', notes: 'ZXing-supported scan format.' },
  { id: 'pdf_417', label: 'PDF417', family: '2D', canGenerate: false, canScan: true, validationRules: ['PDF417 capacity limits'], examplePayload: 'ID:ABC123', notes: 'Used on IDs and transport labels.' },
  { id: 'aztec', label: 'Aztec', family: '2D', canGenerate: false, canScan: true, validationRules: ['Aztec capacity limits'], examplePayload: 'TICKET-12345', notes: 'Travel ticket format.' },
  { id: 'maxicode', label: 'MaxiCode', family: '2D', canGenerate: false, canScan: true, validationRules: ['Carrier-specific payload shape'], examplePayload: 'SHIP123456', notes: 'ZXing can decode, generation is not implemented here.' },
  { id: 'micro_qr', label: 'Micro QR', family: '2D', canGenerate: false, canScan: false, validationRules: ['Very small QR capacity'], examplePayload: 'ABC', notes: 'Experimental; do not expose as supported until library support is confirmed.' }
];
