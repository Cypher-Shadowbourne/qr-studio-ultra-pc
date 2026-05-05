import { browser } from '$app/environment';
import { implementedAiProviders } from '$lib/data/aiProviders';
import { normalizeBrandKit, type BrandKit } from '$lib/data/defaultBrandKits';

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
const defaultProvider: AiProvider = 'groq';
const providers = implementedAiProviders.map((provider) => provider.id) as AiProvider[];

function readStorage(key: string) {
    return browser ? localStorage.getItem(key) || '' : '';
}

function normalizeProvider(value: string | null): AiProvider {
    return providers.includes(value as AiProvider) ? value as AiProvider : defaultProvider;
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

    return {
        get preferredAiProvider() { return preferredAiProvider; },
        get aiApiKeys() { return apiKeys; },
        get groqApiKey() { return apiKeys.groq; },
        getProviderKey(provider: AiProvider) {
            return apiKeys[provider];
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
