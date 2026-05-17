export type DynamicQrConnectionStatus = 'unknown' | 'connected' | 'warning' | 'error';

export type DynamicQrRecord = {
    id: string;
    slug: string;
    name: string;
    title?: string;
    targetUrl?: string;
    statsKey: string;
    createdAt?: string;
    updatedAt?: string;
    status?: string;
    scanCountStored?: number | null;
};

export type DynamicQrListResponse = {
    ok: boolean;
    count: number;
    generatedAt?: string;
    records: DynamicQrRecord[];
    schema?: Record<string, unknown>;
};

export type RankingItem = {
    label: string;
    scans: number;
    percentage?: number;
    code?: string;
};

export type StatsSeriesPoint = {
    hour?: number;
    label?: string;
    date?: string;
    scans: number;
    week?: string;
};

export type StatsModel = {
    ok?: boolean;
    version?: number;
    generatedAt?: string;
    request?: {
        qr: string;
        filtered?: boolean;
    };
    schema?: Record<string, unknown>;
    qr: {
        id?: string;
        slug?: string;
        name?: string;
        destination?: string;
        scanCountStored?: number | null;
        createdAt?: string;
    } | null;
    totals: {
        scans: number;
        uniqueCountries: number;
        uniqueCities: number;
    };
    series: {
        hourly: StatsSeriesPoint[];
        daily: StatsSeriesPoint[];
        weekly: StatsSeriesPoint[];
    };
    rankings: {
        countries: RankingItem[];
        regions: RankingItem[];
        cities: RankingItem[];
        timezones: RankingItem[];
        sources: RankingItem[];
        devices: RankingItem[];
        browsers: RankingItem[];
        operatingSystems: RankingItem[];
    };
    privacy?: {
        note?: string;
        ipStorage?: string;
    };
};

export type DeploymentMetadata = {
    qr_key: string;
    campaign_name: string | null;
    campaign_group: string | null;
    placement_type: string | null;
    physical_location: string | null;
    city: string | null;
    region: string | null;
    country: string | null;
    channel: string | null;
    medium: string | null;
    audience_segment: string | null;
    print_batch: string | null;
    asset_variant: string | null;
    objective: string | null;
    expected_scan_volume: number | null;
    start_date: string | null;
    end_date: string | null;
    status: string | null;
    notes: string | null;
    id?: number | string;
    created_at?: string | null;
    updated_at?: string | null;
};

export type DynamicQrClientConfig = {
    baseUrl: string;
    apiKey?: string;
};

export type DynamicQrTestResult = {
    ok: boolean;
    status: DynamicQrConnectionStatus;
    message: string;
    checkedAt: string;
    qrCount?: number;
    metadataCount?: number;
    statsModelLoaded?: boolean;
    topRecordKey?: string;
    warnings?: string[];
};

export type DynamicQrSaveMetadataPayload = Partial<Omit<DeploymentMetadata, 'qr_key'>> & {
    qr_key: string;
};

export type DynamicQrCreatePayload = {
    title: string;
    targetUrl: string;
    statsEnabled?: boolean;
    projectSnapshot?: Record<string, unknown>;
};

export type DynamicQrCreateResult = {
    record: DynamicQrRecord;
    dynamicUrl?: string;
    shortCode?: string;
    raw?: Record<string, unknown>;
};
