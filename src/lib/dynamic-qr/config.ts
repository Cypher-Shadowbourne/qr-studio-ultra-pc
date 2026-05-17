export const DEFAULT_DYNAMIC_QR_BASE_URL = 'http://localhost/qru-dynamic';

export function normalizeDynamicQrBaseUrl(value: string) {
    const trimmed = (value ?? '').trim().replace(/\/+$/, '');
    return trimmed || DEFAULT_DYNAMIC_QR_BASE_URL;
}

export function buildDynamicQrUrl(baseUrl: string, path: string, query?: Record<string, string | number | boolean | null | undefined>) {
    const normalizedBaseUrl = normalizeDynamicQrBaseUrl(baseUrl);
    const cleanPath = String(path ?? '').replace(/^\/+/, '');
    const url = new URL(cleanPath, normalizedBaseUrl.endsWith('/') ? normalizedBaseUrl : `${normalizedBaseUrl}/`);

    if (query) {
        for (const [key, value] of Object.entries(query)) {
            if (value === undefined || value === null) continue;
            url.searchParams.set(key, String(value));
        }
    }

    return url.toString();
}
