import { browser } from '$app/environment';
import { implementedAiProviders } from '$lib/data/aiProviders';
import { normalizeBrandKit, type BrandKit } from '$lib/data/defaultBrandKits';
import { normalizeDynamicQrBaseUrl } from '$lib/dynamic-qr/config';

export type DynamicQrConnectionStatus = 'unknown' | 'connected' | 'warning' | 'error';

export type DynamicQrSettings = {
    serverBaseUrl: string;
    apiKey: string;
    lastConnectionStatus: DynamicQrConnectionStatus;
    lastConnectionMessage: string;
    lastConnectionAt: string;
};

export type AiProvider = 'groq' | 'gemini' | 'deepseek' | 'openrouter' | 'openai';

export type AiProviderKeys = Record<AiProvider, string>;

const providerKeys: Record<AiProvider, string> = {
    groq: 'groq_api_key',
    gemini: 'gemini_api_key',
    deepseek: 'deepseek_api_key',
    openrouter: 'openrouter_api_key',
    openai: 'openai_api_key'
};

const providerStorageKey = 'qr_studio_ai_provider';
const brandKitsStorageKey = 'qr_studio_brand_kits';
const dynamicQrStorageKey = 'qr_studio_dynamic_qr_settings';
const defaultProvider: AiProvider = 'groq';
const providers = implementedAiProviders.map((provider) => provider.id) as AiProvider[];

const defaultDynamicQrSettings: DynamicQrSettings = {
    serverBaseUrl: 'http://localhost/qru-dynamic',
    apiKey: '',
    lastConnectionStatus: 'unknown',
    lastConnectionMessage: '',
    lastConnectionAt: ''
};

function readStorage(key: string) {
    return browser ? localStorage.getItem(key) || '' : '';
}

function normalizeProvider(value: string | null): AiProvider {
    return providers.includes(value as AiProvider) ? value as AiProvider : defaultProvider;
}

function readDynamicQrSettings(): DynamicQrSettings {
    if (!browser) {
        return defaultDynamicQrSettings;
    }

    const stored = localStorage.getItem(dynamicQrStorageKey);
    if (!stored) {
        return defaultDynamicQrSettings;
    }

    try {
        const parsed = JSON.parse(stored) as Partial<DynamicQrSettings>;
        return {
            serverBaseUrl: normalizeDynamicQrBaseUrl(parsed.serverBaseUrl ?? defaultDynamicQrSettings.serverBaseUrl),
            apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey : '',
            lastConnectionStatus: parsed.lastConnectionStatus === 'connected' || parsed.lastConnectionStatus === 'warning' || parsed.lastConnectionStatus === 'error'
                ? parsed.lastConnectionStatus
                : 'unknown',
            lastConnectionMessage: typeof parsed.lastConnectionMessage === 'string' ? parsed.lastConnectionMessage : '',
            lastConnectionAt: typeof parsed.lastConnectionAt === 'string' ? parsed.lastConnectionAt : ''
        };
    } catch (e) {
        console.error('Failed to parse Dynamic QR settings', e);
        return defaultDynamicQrSettings;
    }
}

function createSettingsStore() {
    let preferredAiProvider = $state<AiProvider>(normalizeProvider(readStorage(providerStorageKey)));
    let apiKeys = $state<AiProviderKeys>({
        groq: readStorage(providerKeys.groq),
        gemini: readStorage(providerKeys.gemini),
        deepseek: readStorage(providerKeys.deepseek),
        openrouter: readStorage(providerKeys.openrouter),
        openai: readStorage(providerKeys.openai)
    });

    let customBrandKits = $state<BrandKit[]>([]);
    let dynamicQrSettings = $state<DynamicQrSettings>(readDynamicQrSettings());
    if (browser) {
        const stored = localStorage.getItem(brandKitsStorageKey);
        if (stored) {
            try {
                customBrandKits = JSON.parse(stored).map(normalizeBrandKit);
            } catch (e) {
                console.error("Failed to parse brand kits", e);
            }
        }
    }

    function saveBrandKits() {
        if (browser) {
            localStorage.setItem(brandKitsStorageKey, JSON.stringify(customBrandKits));
        }
    }

    function saveDynamicQrSettings() {
        if (browser) {
            localStorage.setItem(dynamicQrStorageKey, JSON.stringify(dynamicQrSettings));
        }
    }

    return {
        get preferredAiProvider() { return preferredAiProvider; },
        get aiApiKeys() { return apiKeys; },
        get groqApiKey() { return apiKeys.groq; },
        get dynamicQrServerBaseUrl() { return dynamicQrSettings.serverBaseUrl; },
        get dynamicQrApiKey() { return dynamicQrSettings.apiKey; },
        get dynamicQrLastConnectionStatus() { return dynamicQrSettings.lastConnectionStatus; },
        get dynamicQrLastConnectionMessage() { return dynamicQrSettings.lastConnectionMessage; },
        get dynamicQrLastConnectionAt() { return dynamicQrSettings.lastConnectionAt; },
        getProviderKey(provider: AiProvider) {
            return apiKeys[provider];
        },
        getDynamicQrSettings() {
            return dynamicQrSettings;
        },
        setPreferredAiProvider(provider: AiProvider) {
            preferredAiProvider = provider;
            if (browser) {
                localStorage.setItem(providerStorageKey, provider);
            }
        },
        setProviderApiKey(provider: AiProvider, key: string) {
            apiKeys = { ...apiKeys, [provider]: key };
            if (browser) {
                const storageKey = providerKeys[provider];
                if (key.trim()) {
                    localStorage.setItem(storageKey, key);
                } else {
                    localStorage.removeItem(storageKey);
                }
            }
        },
        clearProviderApiKey(provider: AiProvider) {
            apiKeys = { ...apiKeys, [provider]: '' };
            if (browser) {
                localStorage.removeItem(providerKeys[provider]);
            }
        },
        setGroqApiKey(key: string) {
            this.setProviderApiKey('groq', key);
        },
        clearGroqApiKey() {
            this.clearProviderApiKey('groq');
        },
        setDynamicQrServerBaseUrl(baseUrl: string) {
            dynamicQrSettings = {
                ...dynamicQrSettings,
                serverBaseUrl: normalizeDynamicQrBaseUrl(baseUrl)
            };
            saveDynamicQrSettings();
        },
        setDynamicQrApiKey(key: string) {
            dynamicQrSettings = {
                ...dynamicQrSettings,
                apiKey: key
            };
            saveDynamicQrSettings();
        },
        clearDynamicQrApiKey() {
            dynamicQrSettings = {
                ...dynamicQrSettings,
                apiKey: ''
            };
            saveDynamicQrSettings();
        },
        setDynamicQrConnectionState(status: DynamicQrConnectionStatus, message: string, checkedAt = new Date().toISOString()) {
            dynamicQrSettings = {
                ...dynamicQrSettings,
                lastConnectionStatus: status,
                lastConnectionMessage: message,
                lastConnectionAt: checkedAt
            };
            saveDynamicQrSettings();
        },
        updateDynamicQrSettings(settings: Partial<DynamicQrSettings>) {
            dynamicQrSettings = {
                ...dynamicQrSettings,
                ...settings,
                serverBaseUrl: normalizeDynamicQrBaseUrl(settings.serverBaseUrl ?? dynamicQrSettings.serverBaseUrl)
            };
            saveDynamicQrSettings();
        },
        get customBrandKits() { return customBrandKits; },
        addBrandKit(kit: BrandKit) {
            customBrandKits.push(normalizeBrandKit(kit));
            saveBrandKits();
        },
        updateBrandKit(kit: BrandKit) {
            const index = customBrandKits.findIndex(k => k.id === kit.id);
            if (index !== -1) {
                customBrandKits[index] = normalizeBrandKit(kit);
                saveBrandKits();
            }
        },
        deleteBrandKit(id: string) {
            customBrandKits = customBrandKits.filter(k => k.id !== id);
            saveBrandKits();
        }
    };
}

export const settingsStore = createSettingsStore();
