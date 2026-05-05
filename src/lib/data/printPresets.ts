export const printPresets = [
  { id: 'single_qr', label: 'Single QR', pageSize: 'A4', orientation: 'portrait', margins: '12mm', rows: 1, columns: 1, qrPhysicalSize: '120mm', showTitle: true, showPayload: false, showFrame: true, dpiRecommendation: 300 },
  { id: 'sticker_sheet', label: 'Sticker Sheet', pageSize: 'A4', orientation: 'portrait', margins: '8mm', rows: 5, columns: 4, qrPhysicalSize: '38mm', showTitle: false, showPayload: false, showFrame: true, dpiRecommendation: 300 },
  { id: 'avery_labels', label: 'Avery-style Labels', pageSize: 'Letter', orientation: 'portrait', margins: '0.5in', rows: 10, columns: 3, qrPhysicalSize: '24mm', showTitle: true, showPayload: false, showFrame: false, dpiRecommendation: 300 },
  { id: 'business_card_sheet', label: 'Business Card Sheet', pageSize: 'A4', orientation: 'portrait', margins: '10mm', rows: 5, columns: 2, qrPhysicalSize: '28mm', showTitle: true, showPayload: false, showFrame: false, dpiRecommendation: 300 },
  { id: 'product_labels', label: 'Product Labels', pageSize: 'A4', orientation: 'portrait', margins: '8mm', rows: 6, columns: 3, qrPhysicalSize: '30mm', showTitle: true, showPayload: false, showFrame: true, dpiRecommendation: 300 },
  { id: 'event_badges', label: 'Event Badges', pageSize: 'A4', orientation: 'portrait', margins: '8mm', rows: 4, columns: 2, qrPhysicalSize: '40mm', showTitle: true, showPayload: false, showFrame: true, dpiRecommendation: 300 },
  { id: 'flyer_insert', label: 'Flyer Insert', pageSize: 'A5', orientation: 'portrait', margins: '10mm', rows: 1, columns: 1, qrPhysicalSize: '70mm', showTitle: true, showPayload: true, showFrame: true, dpiRecommendation: 300 },
  { id: 'poster_qr', label: 'Poster QR', pageSize: 'A3', orientation: 'portrait', margins: '18mm', rows: 1, columns: 1, qrPhysicalSize: '190mm', showTitle: true, showPayload: false, showFrame: true, dpiRecommendation: 300 },
  { id: 'custom_paper', label: 'Custom Paper', pageSize: 'custom', orientation: 'portrait', margins: '10mm', rows: 1, columns: 1, qrPhysicalSize: '80mm', showTitle: true, showPayload: false, showFrame: true, dpiRecommendation: 300 }
];
