export interface RareQrOptions {
    versionLock: string; // 'auto' | '1' .. '40'
    quietZone: string;   // 'auto' | 'compact' | 'standard' | 'print-safe'
    maskPattern: string; // 'auto' | '0' .. '7' (hidden if not supported)
}

export const versionOptions = [
    { value: 'auto', label: 'Auto (Recommended)' },
    ...Array.from({ length: 40 }, (_, i) => ({
        value: (i + 1).toString(),
        label: `Version ${i + 1} (${21 + i * 4}x${21 + i * 4})`
    }))
];

export const quietZoneOptions = [
    { value: 'auto', label: 'Auto', description: 'Let studio decide' },
    { value: 'compact', label: 'Compact', description: '2-module margin' },
    { value: 'standard', label: 'Standard', description: '4-module margin' },
    { value: 'print-safe', label: 'Print-safe', description: '6-module margin' }
];

export const maskOptions = [
    { value: 'auto', label: 'Auto' },
    ...Array.from({ length: 8 }, (_, i) => ({
        value: i.toString(),
        label: `Pattern ${i}`
    }))
];
