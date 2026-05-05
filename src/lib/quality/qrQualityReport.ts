export type QualityLevel = 'excellent' | 'good' | 'risky' | 'poor';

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
  recommendedErrorCorrection: 'L' | 'M' | 'Q' | 'H';
  issues: QualityIssue[];
};

export interface QrQualityInput {
  payload: string;
  foregroundColors: string[];
  backgroundColor: string;
  hasGradient: boolean;
  logoSizePercent: number;
  hasLogo: boolean;
  errorCorrectionLevel: 'L' | 'M' | 'Q' | 'H';
  mainShape: string;
  isStyled: boolean;
  hasQuietZone: boolean;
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
  let quietZoneScore = input.hasQuietZone ? 100 : 30;
  if (!input.hasQuietZone) {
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
  let recommendedECC: 'L' | 'M' | 'Q' | 'H' = 'M';
  if (input.hasLogo || input.isStyled || len > 300) {
    recommendedECC = 'H';
  } else if (len > 100) {
    recommendedECC = 'Q';
  }
  
  if (input.errorCorrectionLevel !== recommendedECC && recommendedECC === 'H' && input.errorCorrectionLevel !== 'Q') {
    issues.push({
      severity: 'warning',
      title: 'ECC Recommendation',
      message: `Current styling/logo suggests Level H error correction.`,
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
    recommendedErrorCorrection: recommendedECC,
    issues
  };
}
