export type QualityLevel = 'excellent' | 'good' | 'risky' | 'poor';
export type ErrorCorrectionLevel = 'L' | 'M' | 'Q' | 'H';
export type ErrorCorrectionMode = 'auto' | 'manual';

export type QualityIssue = {
  severity: 'info' | 'warning' | 'danger';
  title: string;
  message: string;
  recommendation?: string;
};

export type QrQualityReport = {
  score: number;
  level: QualityLevel;
  contrastScore: number;
  quietZoneScore: number;
  logoRiskScore: number;
  densityScore: number;
  printScore: number;
  currentErrorCorrection: ErrorCorrectionLevel;
  recommendedErrorCorrection: ErrorCorrectionLevel;
  errorCorrectionMode: 'Auto' | 'Manual';
  issues: QualityIssue[];
};

export interface QrQualityInput {
  payload: string;
  foregroundColors: string[];
  backgroundColor: string;
  hasGradient: boolean;
  logoSizePercent: number;
  hasLogo: boolean;
  errorCorrectionLevel: ErrorCorrectionLevel;
  errorCorrectionMode: ErrorCorrectionMode;
  mainShape: string;
  isStyled: boolean;
  hasOverlayFrame: boolean;
  hasCenterOverlay: boolean;
  isPrintUse: boolean;
  hasQuietZone: boolean;
  quietZoneMode?: string;
}

function channel(hex: string, start: number) {
  return parseInt(hex.substring(start, start + 2), 16);
}

function relativeLuminance(hex: string) {
  const r = channel(hex, 1);
  const g = channel(hex, 3);
  const b = channel(hex, 5);
  const a = [r, g, b].map((v) => {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return a[0] * 0.2126 + a[1] * 0.7152 + a[2] * 0.0722;
}

function contrastRatio(foreground: string, background: string) {
  const fg = relativeLuminance(foreground);
  const bg = relativeLuminance(background);
  const light = Math.max(fg, bg);
  const dark = Math.min(fg, bg);
  return (light + 0.05) / (dark + 0.05);
}

export function recommendErrorCorrection(input: Pick<QrQualityInput,
  'payload' | 'hasGradient' | 'logoSizePercent' | 'hasLogo' | 'mainShape' | 'isStyled' |
  'hasOverlayFrame' | 'hasCenterOverlay' | 'isPrintUse'
>): ErrorCorrectionLevel {
  const len = input.payload.trim().length;
  const isEncrypted = input.payload.trim().startsWith('QRU1:');
  const lightStyling = input.hasGradient || input.isStyled || input.mainShape !== 'square';
  const heavyStyling = input.hasGradient && input.mainShape !== 'square';

  if (input.hasLogo || input.hasCenterOverlay || input.hasOverlayFrame || input.isPrintUse || heavyStyling) {
    return 'H';
  }

  if (len > 300 || isEncrypted) {
    return 'Q';
  }

  if (lightStyling || input.logoSizePercent > 0) {
    return 'Q';
  }

  return 'M';
}

const eccRank: Record<ErrorCorrectionLevel, number> = { L: 0, M: 1, Q: 2, H: 3 };

export function generateQrQualityReport(input: QrQualityInput): QrQualityReport {
  const issues: QualityIssue[] = [];
  let score = 100;

  // 1. Contrast
  let minContrast = 21;
  for (const fg of input.foregroundColors) {
    minContrast = Math.min(minContrast, contrastRatio(fg, input.backgroundColor));
  }
  
  let contrastScore = Math.min(100, (minContrast / 7) * 100);
  if (minContrast < 3) {
    score -= 30;
    issues.push({
      severity: 'danger',
      title: 'Very Low Contrast',
      message: 'The QR code may be unreadable because the colors are too similar.',
      recommendation: 'Use a darker foreground or a lighter background.'
    });
  } else if (minContrast < 4.5) {
    score -= 15;
    issues.push({
      severity: 'warning',
      title: 'Low Contrast',
      message: 'Contrast is below recommended levels for all lighting conditions.',
      recommendation: 'Increase contrast for better reliability.'
    });
  }
  
  if (input.hasGradient && minContrast < 6) {
    score -= 5;
    issues.push({
      severity: 'info',
      title: 'Gradient Risk',
      message: 'Gradients can sometimes reduce readability on budget scanners.',
      recommendation: 'Ensure all gradient colors have high contrast with the background.'
    });
  }

  // 2. Quiet Zone
  let quietZoneScore = 100;
  const qz = input.quietZoneMode || 'standard';
  
  if (qz === 'compact') {
    quietZoneScore = 70;
    issues.push({
      severity: 'info',
      title: 'Compact Quiet Zone',
      message: 'A 2-module quiet zone is generally safe for digital screens but risky for distance scanning.',
      recommendation: 'Use Standard or Print-safe for printed marketing materials.'
    });
  } else if (!input.hasQuietZone) {
    quietZoneScore = 30;
    score -= 20;
    issues.push({
      severity: 'danger',
      title: 'No Quiet Zone',
      message: 'QR codes require a blank border (Quiet Zone) to be recognized.',
      recommendation: 'Add at least 4 modules of padding around the QR code.'
    });
  }

  // 3. Logo Risk
  let logoRiskScore = 100;
  if (input.hasLogo) {
    logoRiskScore = Math.max(0, 100 - (input.logoSizePercent * 2));
    if (input.logoSizePercent > 30) {
      score -= 25;
      issues.push({
        severity: 'danger',
        title: 'Logo Too Large',
        message: 'The center logo covers too much data.',
        recommendation: 'Reduce logo size below 25% or use Error Correction H.'
      });
    } else if (input.logoSizePercent > 20) {
      score -= 10;
      issues.push({
        severity: 'warning',
        title: 'Large Logo',
        message: 'Logo is safe but reduces the margin for error.',
        recommendation: 'Ensure Error Correction is set to Q or H.'
      });
    }
  }

  // 4. Data Density
  const len = input.payload.length;
  let densityScore = 100;
  if (len > 500) {
    densityScore = 40;
    score -= 20;
    issues.push({
      severity: 'warning',
      title: 'High Data Density',
      message: 'The QR code contains a lot of data, making it harder to scan at small sizes.',
      recommendation: 'Use a shorter URL or simplify the content if possible.'
    });
  } else if (len > 200) {
    densityScore = 70;
    score -= 10;
    issues.push({
      severity: 'info',
      title: 'Moderate Density',
      message: 'Density is fine for medium to large prints.',
      recommendation: 'Avoid printing this code very small (below 2cm).'
    });
  }

  // 5. Recommended ECC
  const recommendedECC = recommendErrorCorrection(input);
  
  if (input.errorCorrectionMode === 'manual' && input.errorCorrectionLevel === 'H' && recommendedECC !== 'H') {
    issues.push({
      severity: 'warning',
      title: 'Manual H May Be Too Dense',
      message: 'Manual H increases QR density. Use it only when logo, damage tolerance, or print risk needs it.',
      recommendation: `Use Auto or Manual: ${recommendedECC} for this design.`
    });
  }

  if (
    input.errorCorrectionMode === 'manual' &&
    (input.errorCorrectionLevel === 'L' || input.errorCorrectionLevel === 'M') &&
    eccRank[input.errorCorrectionLevel] < eccRank[recommendedECC] &&
    recommendedECC === 'H'
  ) {
    issues.push({
      severity: 'warning',
      title: 'ECC Too Low For Logo/Overlay',
      message: 'ECC may be too low for this logo, overlay, or print risk.',
      recommendation: `Switch to Level H for maximum durability.`
    });
  }

  // 6. Print Readiness
  let printScore = 100;
  if (len > 400) {
    printScore = 60;
    issues.push({
      severity: 'info',
      title: 'Print Advice',
      message: 'High density QR requires high resolution printing.',
      recommendation: 'Print at 300+ DPI and at least 3cm wide.'
    });
  }

  // 7. Styling
  if (input.isStyled) {
    score -= 5;
    if (input.mainShape !== 'square') {
      issues.push({
        severity: 'info',
        title: 'Styling Complexity',
        message: 'Non-square modules are aesthetically pleasing but slightly less standard.',
        recommendation: 'Test with multiple scanner apps to ensure compatibility.'
      });
    }
  }

  score = Math.max(0, Math.min(100, score));
  let level: QualityLevel = 'excellent';
  if (score < 40) level = 'poor';
  else if (score < 60) level = 'risky';
  else if (score < 85) level = 'good';

  return {
    score,
    level,
    contrastScore,
    quietZoneScore,
    logoRiskScore,
    densityScore,
    printScore,
    currentErrorCorrection: input.errorCorrectionLevel,
    recommendedErrorCorrection: recommendedECC,
    errorCorrectionMode: input.errorCorrectionMode === 'auto' ? 'Auto' : 'Manual',
    issues
  };
}
