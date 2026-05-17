import { buildDynamicQrUrl, normalizeDynamicQrBaseUrl } from './config';
import { invoke } from '@tauri-apps/api/core';
import type {
    DynamicQrCreatePayload,
    DynamicQrCreateResult,
    DeploymentMetadata,
    DynamicQrClientConfig,
    DynamicQrConnectionStatus,
    DynamicQrListResponse,
    DynamicQrRecord,
    DynamicQrSaveMetadataPayload,
    DynamicQrTestResult,
    RankingItem,
    StatsModel,
    StatsSeriesPoint
} from './types';

export class DynamicQrApiError extends Error {
    status: number;
    details: unknown;

    constructor(message: string, status = 0, details: unknown = null) {
        super(message);
        this.name = 'DynamicQrApiError';
        this.status = status;
        this.details = details;
    }
}

function textValue(value: unknown) {
    return typeof value === 'string' ? value.trim() : value == null ? '' : String(value).trim();
}

function numberValue(value: unknown) {
    const parsed = typeof value === 'number' ? value : Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
}

function nullableString(value: unknown) {
    const text = textValue(value);
    return text || null;
}

function coerceStatus(value: unknown) {
    const text = textValue(value).toLowerCase();
    return text || null;
}

function addAuthHeaders(headers: Headers, apiKey?: string) {
    const key = textValue(apiKey);
    if (!key) return;

    headers.set('X-QRU-API-Key', key);
    headers.set('X-QRU-Admin-Key', key);
    headers.set('Authorization', `Bearer ${key}`);
}

function withHostname(baseUrl: string, hostname: string) {
    try {
        const url = new URL(normalizeDynamicQrBaseUrl(baseUrl));
        url.hostname = hostname;
        return url.toString().replace(/\/+$/, '');
    } catch {
        return normalizeDynamicQrBaseUrl(baseUrl);
    }
}

function shouldRetryWithLoopback(baseUrl: string) {
    try {
        const url = new URL(normalizeDynamicQrBaseUrl(baseUrl));
        return url.hostname === 'localhost';
    } catch {
        return false;
    }
}

async function readPayload(response: Response) {
    const raw = await response.text();
    return parseRawPayload(raw);
}

function parseRawPayload(raw: string) {
    if (!raw.trim()) {
        return null;
    }

    try {
        return JSON.parse(raw);
    } catch {
        return raw;
    }
}

function canUseTauriProxy() {
    return typeof globalThis !== 'undefined' && Boolean((globalThis as Record<string, unknown>).__TAURI_INTERNALS__);
}

function plainHeadersObject(headers: Headers) {
    const out: Record<string, string> = {};
    for (const [key, value] of headers.entries()) {
        out[key] = value;
    }
    return out;
}

async function requestJson<T>(config: DynamicQrClientConfig, path: string, init: Omit<RequestInit, 'body'> & { body?: unknown } = {}): Promise<T> {
    const primaryBaseUrl = normalizeDynamicQrBaseUrl(config.baseUrl);
    const fallbackBaseUrl = shouldRetryWithLoopback(primaryBaseUrl) ? withHostname(primaryBaseUrl, '127.0.0.1') : null;
    const method = (init.method ?? 'GET').toUpperCase();
    const buildRequestParams = (baseUrl: string) => {
        const query = method === 'GET' ? { ts: Date.now() } : undefined;
        const url = buildDynamicQrUrl(baseUrl, path, query);
        const headers = new Headers(init.headers ?? {});
        headers.set('Accept', 'application/json');
        headers.set('Cache-Control', 'no-store');
        headers.set('Pragma', 'no-cache');
        addAuthHeaders(headers, config.apiKey);

        const hasBody = init.body !== undefined && init.body !== null;
        const rawBody = init.body;
        let body: BodyInit | null | undefined = rawBody as BodyInit | null | undefined;
        if (hasBody && typeof rawBody === 'object' && !(rawBody instanceof FormData) && !(rawBody instanceof URLSearchParams) && !(rawBody instanceof Blob)) {
            headers.set('Content-Type', 'application/json');
            body = JSON.stringify(rawBody);
        }

        return { url, headers, body };
    };

    const doFetch = async (baseUrl: string) => {
        const { url, headers, body } = buildRequestParams(baseUrl);

        return fetch(url, {
            ...init,
            method,
            body,
            headers,
            cache: 'no-store',
            credentials: 'omit'
        });
    };

    const doProxy = async (baseUrl: string) => {
        if (!canUseTauriProxy()) {
            throw new Error('Tauri proxy unavailable.');
        }

        const { url, headers, body } = buildRequestParams(baseUrl);
        const proxyResponse = await invoke<{ status: number; body: string }>('dynamic_qr_http_proxy', {
            url,
            method,
            headers: plainHeadersObject(headers),
            body: typeof body === 'string' ? body : null
        });

        return {
            status: proxyResponse.status,
            ok: proxyResponse.status >= 200 && proxyResponse.status < 300,
            payload: parseRawPayload(proxyResponse.body)
        };
    };

    let status = 0;
    let ok = false;
    let payload: unknown = null;

    try {
        const response = await doFetch(primaryBaseUrl);
        status = response.status;
        ok = response.ok;
        payload = await readPayload(response);
    } catch {
        let proxied: { status: number; ok: boolean; payload: unknown } | null = null;

        try {
            proxied = await doProxy(primaryBaseUrl);
        } catch {
            if (fallbackBaseUrl && fallbackBaseUrl !== primaryBaseUrl) {
                try {
                    proxied = await doProxy(fallbackBaseUrl);
                } catch {
                    const response = await doFetch(fallbackBaseUrl);
                    status = response.status;
                    ok = response.ok;
                    payload = await readPayload(response);
                }
            } else {
                throw new DynamicQrApiError('Could not reach the configured Dynamic QR server.');
            }
        }

        if (proxied) {
            status = proxied.status;
            ok = proxied.ok;
            payload = proxied.payload;
        }
    }

    if (!ok) {
        const message = typeof payload === 'object' && payload && 'error' in payload
            ? textValue((payload as { error?: unknown }).error)
            : textValue(payload) || `Dynamic QR request failed (${status})`;
        throw new DynamicQrApiError(message, status, payload);
    }

    if (payload === null) {
        throw new DynamicQrApiError('Dynamic QR server returned an empty response.', status, payload);
    }

    if (typeof payload !== 'object') {
        throw new DynamicQrApiError('Dynamic QR server returned a non-JSON response.', status, payload);
    }

    return payload as T;
}

function normalizeRecord(raw: Record<string, unknown>): DynamicQrRecord {
    const id = textValue(raw.id ?? raw.record_id ?? raw.qr_id);
    const slug = textValue(raw.slug ?? raw.short_code ?? raw.code ?? raw.token);
    const name = textValue(raw.name ?? raw.title ?? raw.label) || slug || id || 'Untitled QR';
    const statsKey = textValue(raw.statsKey ?? raw.stats_key ?? raw.key ?? raw.public_id) || id || slug;
    const storedScanCount = raw.scanCountStored ?? raw.scan_count_stored ?? raw.scan_count ?? raw.scans ?? raw.total_scans;

    return {
        id,
        slug,
        name,
        title: textValue(raw.title ?? raw.name) || undefined,
        targetUrl: textValue(raw.targetUrl ?? raw.target_url ?? raw.destination_url ?? raw.destination ?? raw.url) || undefined,
        statsKey,
        createdAt: textValue(raw.createdAt ?? raw.created_at ?? raw.created) || undefined,
        updatedAt: textValue(raw.updatedAt ?? raw.updated_at ?? raw.updated) || undefined,
        status: coerceStatus(raw.status) || undefined,
        scanCountStored: storedScanCount === undefined || storedScanCount === null || textValue(storedScanCount) === ''
            ? null
            : numberValue(storedScanCount)
    };
}

function normalizeRankingList(raw: unknown): RankingItem[] {
    if (!Array.isArray(raw)) return [];

    return raw.map((row) => {
        const item = (row && typeof row === 'object') ? row as Record<string, unknown> : {};
        return {
            label: textValue(item.label ?? item.name ?? item.value ?? item.code) || 'Unknown',
            scans: numberValue(item.scans ?? item.count ?? item.total ?? item.hits ?? item.value),
            percentage: item.percentage === undefined || item.percentage === null ? undefined : numberValue(item.percentage),
            code: textValue(item.code) || undefined
        };
    });
}

function normalizeSeries(raw: unknown): StatsSeriesPoint[] {
    if (!Array.isArray(raw)) return [];

    return raw.map((row) => {
        const item = (row && typeof row === 'object') ? row as Record<string, unknown> : {};
        return {
            hour: item.hour === undefined || item.hour === null ? undefined : numberValue(item.hour),
            label: textValue(item.label) || undefined,
            date: textValue(item.date) || undefined,
            scans: numberValue(item.scans ?? item.count ?? item.total ?? item.hits ?? item.value),
            week: textValue(item.week) || undefined
        };
    });
}

function normalizeDeploymentMetadata(raw: Record<string, unknown>): DeploymentMetadata {
    return {
        qr_key: textValue(raw.qr_key ?? raw.qrKey ?? raw.key ?? raw.qr),
        campaign_name: nullableString(raw.campaign_name ?? raw.campaignName),
        campaign_group: nullableString(raw.campaign_group ?? raw.campaignGroup),
        placement_type: nullableString(raw.placement_type ?? raw.placementType),
        physical_location: nullableString(raw.physical_location ?? raw.physicalLocation),
        city: nullableString(raw.city),
        region: nullableString(raw.region),
        country: nullableString(raw.country),
        channel: nullableString(raw.channel),
        medium: nullableString(raw.medium),
        audience_segment: nullableString(raw.audience_segment ?? raw.audienceSegment),
        print_batch: nullableString(raw.print_batch ?? raw.printBatch),
        asset_variant: nullableString(raw.asset_variant ?? raw.assetVariant),
        objective: nullableString(raw.objective),
        expected_scan_volume: raw.expected_scan_volume === undefined || raw.expected_scan_volume === null || textValue(raw.expected_scan_volume) === ''
            ? null
            : numberValue(raw.expected_scan_volume),
        start_date: nullableString(raw.start_date ?? raw.startDate),
        end_date: nullableString(raw.end_date ?? raw.endDate),
        status: nullableString(raw.status),
        notes: nullableString(raw.notes),
        id: raw.id === undefined || raw.id === null ? undefined : raw.id as number | string,
        created_at: nullableString(raw.created_at ?? raw.createdAt),
        updated_at: nullableString(raw.updated_at ?? raw.updatedAt)
    };
}

function normalizeStatsModel(raw: Record<string, unknown>): StatsModel {
    const qr = raw.qr && typeof raw.qr === 'object' ? raw.qr as Record<string, unknown> : null;

    return {
        ok: typeof raw.ok === 'boolean' ? raw.ok : undefined,
        version: raw.version === undefined || raw.version === null ? undefined : numberValue(raw.version),
        generatedAt: textValue(raw.generatedAt ?? raw.generated_at) || undefined,
        request: raw.request && typeof raw.request === 'object'
            ? {
                qr: textValue((raw.request as Record<string, unknown>).qr),
                filtered: Boolean((raw.request as Record<string, unknown>).filtered)
            }
            : undefined,
        schema: raw.schema && typeof raw.schema === 'object' ? raw.schema as Record<string, unknown> : undefined,
        qr: qr ? {
            id: textValue(qr.id) || undefined,
            slug: textValue(qr.slug) || undefined,
            name: textValue(qr.name) || undefined,
            destination: textValue(qr.destination ?? qr.targetUrl ?? qr.target_url) || undefined,
            scanCountStored: qr.scanCountStored === undefined || qr.scanCountStored === null ? null : numberValue(qr.scanCountStored),
            createdAt: textValue(qr.createdAt ?? qr.created_at) || undefined
        } : null,
        totals: {
            scans: numberValue(raw.totals && typeof raw.totals === 'object' ? (raw.totals as Record<string, unknown>).scans : raw.scans),
            uniqueCountries: numberValue(raw.totals && typeof raw.totals === 'object' ? (raw.totals as Record<string, unknown>).uniqueCountries : raw.uniqueCountries),
            uniqueCities: numberValue(raw.totals && typeof raw.totals === 'object' ? (raw.totals as Record<string, unknown>).uniqueCities : raw.uniqueCities)
        },
        series: {
            hourly: normalizeSeries(raw.series && typeof raw.series === 'object' ? (raw.series as Record<string, unknown>).hourly : raw.hourly),
            daily: normalizeSeries(raw.series && typeof raw.series === 'object' ? (raw.series as Record<string, unknown>).daily : raw.daily),
            weekly: normalizeSeries(raw.series && typeof raw.series === 'object' ? (raw.series as Record<string, unknown>).weekly : raw.weekly)
        },
        rankings: {
            countries: normalizeRankingList(raw.rankings && typeof raw.rankings === 'object' ? (raw.rankings as Record<string, unknown>).countries : raw.countries),
            regions: normalizeRankingList(raw.rankings && typeof raw.rankings === 'object' ? (raw.rankings as Record<string, unknown>).regions : raw.regions),
            cities: normalizeRankingList(raw.rankings && typeof raw.rankings === 'object' ? (raw.rankings as Record<string, unknown>).cities : raw.cities),
            timezones: normalizeRankingList(raw.rankings && typeof raw.rankings === 'object' ? (raw.rankings as Record<string, unknown>).timezones : raw.timezones),
            sources: normalizeRankingList(raw.rankings && typeof raw.rankings === 'object' ? (raw.rankings as Record<string, unknown>).sources : raw.sources),
            devices: normalizeRankingList(raw.rankings && typeof raw.rankings === 'object' ? (raw.rankings as Record<string, unknown>).devices : raw.devices),
            browsers: normalizeRankingList(raw.rankings && typeof raw.rankings === 'object' ? (raw.rankings as Record<string, unknown>).browsers : raw.browsers),
            operatingSystems: normalizeRankingList(raw.rankings && typeof raw.rankings === 'object' ? (raw.rankings as Record<string, unknown>).operatingSystems : raw.operatingSystems)
        },
        privacy: raw.privacy && typeof raw.privacy === 'object'
            ? {
                note: textValue((raw.privacy as Record<string, unknown>).note) || undefined,
                ipStorage: textValue((raw.privacy as Record<string, unknown>).ipStorage) || undefined
            }
            : undefined
    };
}

export function toDynamicQrPayloadKey(record: Pick<DynamicQrRecord, 'statsKey' | 'slug' | 'id'>) {
    return record.statsKey || record.slug || record.id;
}

export async function getQrList(config: DynamicQrClientConfig): Promise<DynamicQrListResponse> {
    const payload = await requestJson<Record<string, unknown>>(config, 'api/qr-list.php');
    const records = Array.isArray(payload.records)
        ? payload.records.map((record) => normalizeRecord((record && typeof record === 'object' ? record : {}) as Record<string, unknown>))
        : [];

    return {
        ok: typeof payload.ok === 'boolean' ? payload.ok : true,
        count: typeof payload.count === 'number' ? payload.count : records.length,
        generatedAt: textValue(payload.generatedAt ?? payload.generated_at) || undefined,
        records,
        schema: payload.schema && typeof payload.schema === 'object' ? payload.schema as Record<string, unknown> : undefined
    };
}

export async function getStatsModel(qrKey: string, config: DynamicQrClientConfig): Promise<StatsModel> {
    const payload = await requestJson<Record<string, unknown>>(config, `api/stats-model.php?qr=${encodeURIComponent(qrKey)}`, { method: 'GET' });
    if (!payload) {
        throw new DynamicQrApiError('Dynamic QR stats model returned no data.');
    }

    return normalizeStatsModel(payload);
}

export async function getDeploymentMetadataList(config: DynamicQrClientConfig): Promise<DeploymentMetadata[]> {
    const payload = await requestJson<Record<string, unknown>>(config, 'api/deployment-metadata.php', {
        method: 'GET'
    });

    const records = Array.isArray(payload.records)
        ? payload.records.map((record) => normalizeDeploymentMetadata((record && typeof record === 'object' ? record : {}) as Record<string, unknown>))
        : [];

    return records.filter((record) => Boolean(record.qr_key));
}

export async function getDeploymentMetadata(qrKey: string, config: DynamicQrClientConfig): Promise<DeploymentMetadata | null> {
    const payload = await requestJson<Record<string, unknown>>(config, `api/deployment-metadata.php?action=get&qr=${encodeURIComponent(qrKey)}`, {
        method: 'GET'
    });

    const record = payload.record && typeof payload.record === 'object'
        ? normalizeDeploymentMetadata(payload.record as Record<string, unknown>)
        : null;

    return record && (record.qr_key || textValue(qrKey)) ? record : null;
}

export async function saveDeploymentMetadata(payload: DynamicQrSaveMetadataPayload, config: DynamicQrClientConfig): Promise<DeploymentMetadata> {
    const response = await requestJson<Record<string, unknown>>(config, 'api/deployment-metadata.php?action=save', {
        method: 'POST',
        body: payload
    });

    if (!response.record || typeof response.record !== 'object') {
        throw new DynamicQrApiError('Deployment metadata save completed without a record payload.');
    }

    return normalizeDeploymentMetadata(response.record as Record<string, unknown>);
}

export async function testConnection(config: DynamicQrClientConfig): Promise<DynamicQrTestResult> {
    const checkedAt = new Date().toISOString();
    const qrList = await getQrList(config);
    const metadataList = await getDeploymentMetadataList(config);
    const topRecord = qrList.records[0];
    const warnings: string[] = [];
    let statsModelLoaded = false;

    if (topRecord) {
        try {
            await getStatsModel(toDynamicQrPayloadKey(topRecord), config);
            statsModelLoaded = true;
        } catch (error) {
            warnings.push(error instanceof Error ? error.message : 'Stats model request failed.');
        }
    }

    const status: DynamicQrConnectionStatus = warnings.length ? 'warning' : 'connected';

    return {
        ok: true,
        status,
        message: warnings.length
            ? `Connected to ${normalizeDynamicQrBaseUrl(config.baseUrl)}, but stats model check returned a warning.`
            : `Connected to ${normalizeDynamicQrBaseUrl(config.baseUrl)}.`,
        checkedAt,
        qrCount: qrList.count,
        metadataCount: metadataList.length,
        statsModelLoaded,
        topRecordKey: topRecord ? toDynamicQrPayloadKey(topRecord) : undefined,
        warnings
    };
}

export async function createDynamicQrRecord(payload: DynamicQrCreatePayload, config: DynamicQrClientConfig): Promise<DynamicQrCreateResult> {
    const response = await requestJson<Record<string, unknown>>(config, 'api/v1/dynamic-qr', {
        method: 'POST',
        body: payload
    });

    const rawRecordCandidate = response.record && typeof response.record === 'object'
        ? response.record as Record<string, unknown>
        : response.data && typeof response.data === 'object'
            ? response.data as Record<string, unknown>
            : response.dynamicQr && typeof response.dynamicQr === 'object'
                ? response.dynamicQr as Record<string, unknown>
                : response;

    const record = normalizeRecord(rawRecordCandidate);
    if (!record.id && !record.slug && !record.statsKey) {
        throw new DynamicQrApiError('Dynamic QR create completed without a usable record.');
    }

    const dynamicUrl = textValue(
        response.dynamicUrl
        ?? response.redirectUrl
        ?? response.shortUrl
        ?? response.url
        ?? rawRecordCandidate.dynamicUrl
        ?? rawRecordCandidate.redirectUrl
        ?? rawRecordCandidate.shortUrl
        ?? rawRecordCandidate.url
    ) || undefined;

    const shortCode = textValue(
        response.shortCode
        ?? response.short_code
        ?? response.slug
        ?? rawRecordCandidate.shortCode
        ?? rawRecordCandidate.short_code
        ?? rawRecordCandidate.slug
    ) || undefined;

    return {
        record,
        dynamicUrl,
        shortCode,
        raw: response
    };
}
