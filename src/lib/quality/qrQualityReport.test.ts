import { describe, expect, it } from 'vitest';
import { generateQrQualityReport, recommendErrorCorrection, type QrQualityInput } from './qrQualityReport';

function baseInput(overrides: Partial<QrQualityInput> = {}): QrQualityInput {
  return {
    payload: 'hello',
    foregroundColors: ['#000000'],
    backgroundColor: '#ffffff',
    hasGradient: false,
    logoSizePercent: 0,
    hasLogo: false,
    errorCorrectionLevel: 'M',
    errorCorrectionMode: 'auto',
    mainShape: 'square',
    isStyled: false,
    hasOverlayFrame: false,
    hasCenterOverlay: false,
    isPrintUse: false,
    hasQuietZone: true,
    ...overrides
  };
}

describe('QR quality ECC handling', () => {
  it('uses M for a simple low-density QR in Auto', () => {
    expect(recommendErrorCorrection(baseInput())).toBe('M');
  });

  it('uses H when a center logo is present', () => {
    expect(recommendErrorCorrection(baseInput({ hasLogo: true, logoSizePercent: 22 }))).toBe('H');
  });

  it('uses Q for long encrypted payloads without logo or overlay', () => {
    expect(recommendErrorCorrection(baseInput({ payload: `QRU1:${'x'.repeat(360)}` }))).toBe('Q');
  });

  it('reports manual H as current while warning when it is unnecessarily dense', () => {
    const report = generateQrQualityReport(baseInput({
      errorCorrectionLevel: 'H',
      errorCorrectionMode: 'manual'
    }));

    expect(report.currentErrorCorrection).toBe('H');
    expect(report.recommendedErrorCorrection).toBe('M');
    expect(report.errorCorrectionMode).toBe('Manual');
    expect(report.issues.some((issue) => issue.title === 'Manual H May Be Too Dense')).toBe(true);
  });

  it('warns when manual ECC is too low for logo or overlay conditions', () => {
    const report = generateQrQualityReport(baseInput({
      hasLogo: true,
      logoSizePercent: 22,
      errorCorrectionLevel: 'M',
      errorCorrectionMode: 'manual'
    }));

    expect(report.recommendedErrorCorrection).toBe('H');
    expect(report.issues.some((issue) => issue.title === 'ECC Too Low For Logo/Overlay')).toBe(true);
  });
});
