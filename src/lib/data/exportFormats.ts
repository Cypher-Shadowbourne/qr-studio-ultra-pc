export type ExportFormat = {
  id: string;
  label: string;
  extension: string;
  mimeType: string;
  supportsTransparency: boolean;
  supportsVector: boolean;
  supportsBatch: boolean;
  recommendedUse: string;
  warnings: string[];
  implemented: boolean;
  legacyIds?: string[];
};

export const exportFormats: ExportFormat[] = [
  { id: 'png', label: 'PNG', extension: 'png', mimeType: 'image/png', supportsTransparency: false, supportsVector: false, supportsBatch: true, recommendedUse: 'General image export and sharing.', warnings: [], implemented: true },
  { id: 'transparent_png', label: 'Transparent PNG', extension: 'png', mimeType: 'image/png', supportsTransparency: true, supportsVector: false, supportsBatch: true, recommendedUse: 'Overlaying QR art on existing layouts.', warnings: ['Requires transparent renderer support.'], implemented: false },
  { id: 'svg', label: 'SVG', extension: 'svg', mimeType: 'image/svg+xml', supportsTransparency: true, supportsVector: true, supportsBatch: true, recommendedUse: 'Vector design workflows and print prep.', warnings: ['Highly styled QR effects may rasterize differently outside the app.'], implemented: true },
  { id: 'pdf', label: 'PDF', extension: 'pdf', mimeType: 'application/pdf', supportsTransparency: false, supportsVector: true, supportsBatch: true, recommendedUse: 'Document sharing.', warnings: ['Needs PDF export pipeline.'], implemented: false },
  { id: 'print_pdf', label: 'Print-ready PDF', extension: 'pdf', mimeType: 'application/pdf', supportsTransparency: false, supportsVector: true, supportsBatch: true, recommendedUse: 'Commercial print handoff.', warnings: ['Use 300 DPI or higher source artwork.'], implemented: false },
  { id: 'webp', label: 'WebP', extension: 'webp', mimeType: 'image/webp', supportsTransparency: true, supportsVector: false, supportsBatch: true, recommendedUse: 'Modern web delivery.', warnings: ['Some print tools do not accept WebP.'], implemented: false },
  { id: 'jpg', label: 'JPEG', extension: 'jpg', mimeType: 'image/jpeg', supportsTransparency: false, supportsVector: false, supportsBatch: true, recommendedUse: 'Legacy compatibility.', warnings: ['Lossy compression can reduce scannability.'], implemented: true, legacyIds: ['jpeg'] },
  { id: 'zip_batch', label: 'ZIP batch export', extension: 'zip', mimeType: 'application/zip', supportsTransparency: false, supportsVector: false, supportsBatch: true, recommendedUse: 'Batch QR delivery.', warnings: ['Requires batch export packaging.'], implemented: false },
  { id: 'csv_scan_results', label: 'CSV scan results', extension: 'csv', mimeType: 'text/csv', supportsTransparency: false, supportsVector: false, supportsBatch: true, recommendedUse: 'Spreadsheet scan logs.', warnings: [], implemented: false },
  { id: 'json_scan_results', label: 'JSON scan results', extension: 'json', mimeType: 'application/json', supportsTransparency: false, supportsVector: false, supportsBatch: true, recommendedUse: 'Structured scan-result integration.', warnings: [], implemented: false }
];

export const implementedExportFormats = exportFormats.filter((format) => format.implemented);
