<script lang="ts">
  import { onMount } from 'svelte';
  import { fade, fly, scale } from 'svelte/transition';
  import { invoke } from '@tauri-apps/api/core';
  import { settingsStore } from '$lib/settingsStore.svelte';
  import { DEFAULT_DYNAMIC_QR_BASE_URL, buildDynamicQrUrl, normalizeDynamicQrBaseUrl } from '$lib/dynamic-qr/config';
  import {
    getDeploymentMetadataList,
    getQrList,
    getStatsModel,
    testConnection,
    toDynamicQrPayloadKey
  } from '$lib/dynamic-qr/client';
  import type {
    DeploymentMetadata,
    DynamicQrConnectionStatus,
    DynamicQrRecord,
    DynamicQrTestResult,
    StatsModel
  } from '$lib/dynamic-qr/types';

  let { onBack } = $props<{ onBack: () => void }>();

  const tabs = [
    { id: 'overview', label: 'Overview' },
    { id: 'records', label: 'QR Records' },
    { id: 'intelligence', label: 'Campaign Intelligence' },
    { id: 'metadata', label: 'Deployment Metadata' },
    { id: 'reports', label: 'Reports' },
    { id: 'server', label: 'Server Settings' }
  ] as const;

  const reportLinks = [
    { id: 'dashboard', label: 'Dashboard', purpose: 'Operational scan overview', tag: 'Core', path: 'dashboard.php' },
    { id: 'command-centre', label: 'Command Centre', purpose: 'Campaign command layer', tag: 'Operations', path: 'command-centre.php' },
    { id: 'operations-board', label: 'Operations Board', purpose: 'Rolling performance watch', tag: 'Operations', path: 'operations-board.php' },
    { id: 'decision-report', label: 'Decision Matrix', purpose: 'Prioritised action framing', tag: 'Intelligence', path: 'decision-report.php' },
    { id: 'target-report', label: 'Target & Pace', purpose: 'Target progression and pace', tag: 'Intelligence', path: 'target-report.php' },
    { id: 'deployment-report', label: 'Deployment Metadata', purpose: 'Campaign and placement context', tag: 'Metadata', path: 'deployment-report.php' },
    { id: 'deployment-intel', label: 'Deployment Intelligence', purpose: 'Placement-level intelligence', tag: 'Intelligence', path: 'deployment-intelligence-report.php' },
    { id: 'report-hub', label: 'Report Hub', purpose: 'All specialist report entry points', tag: 'Core', path: 'report-hub.php' }
  ] as const;

  let activeTab = $state<(typeof tabs)[number]['id']>('overview');
  let baseUrlDraft = $state(settingsStore.dynamicQrServerBaseUrl || DEFAULT_DYNAMIC_QR_BASE_URL);
  let apiKeyDraft = $state(settingsStore.dynamicQrApiKey || '');
  let revealApiKey = $state(false);
  let isLoading = $state(false);
  let isRefreshingStats = $state(false);
  let statusMessage = $state('');
  let statusTone = $state<'idle' | 'success' | 'warning' | 'error'>('idle');
  let records = $state<DynamicQrRecord[]>([]);
  let metadataRecords = $state<DeploymentMetadata[]>([]);
  let selectedStatsKey = $state('');
  let selectedStatsModel = $state<StatsModel | null>(null);
  let selectedStatsError = $state('');
  let selectedStatsLoading = $state(false);
  let searchQuery = $state('');
  let metadataPresenceFilter = $state<'all' | 'present' | 'missing'>('all');
  let lifecycleFilter = $state<'all' | 'active' | 'planned' | 'ended'>('all');
  let listError = $state('');
  let statsByKey = $state(new Map<string, StatsModel>());
  let connectionSnapshot = $state<DynamicQrTestResult | null>({
    ok: true,
    status: settingsStore.dynamicQrLastConnectionStatus,
    message: settingsStore.dynamicQrLastConnectionMessage || '',
    checkedAt: settingsStore.dynamicQrLastConnectionAt || '',
  });

  const normalizedBaseUrl = $derived(normalizeDynamicQrBaseUrl(baseUrlDraft));
  const config = $derived({ baseUrl: normalizedBaseUrl, apiKey: apiKeyDraft.trim() });
  const metadataByKey = $derived(new Map(metadataRecords.map((record) => [record.qr_key, record])));
  const filteredRecords = $derived(records.filter((record) => {
    const metadata = metadataForRecord(record);
    const searchable = [
      record.name,
      record.title ?? '',
      record.slug,
      record.id,
      record.statsKey,
      metadata?.campaign_name ?? '',
      metadata?.placement_type ?? '',
      metadata?.city ?? '',
      metadata?.country ?? ''
    ].join(' ').toLowerCase();

    const query = searchQuery.trim().toLowerCase();
    const matchesSearch = !query || searchable.includes(query);
    const hasMetadata = Boolean(metadata);
    const matchesMetadata = metadataPresenceFilter === 'all'
      || (metadataPresenceFilter === 'present' && hasMetadata)
      || (metadataPresenceFilter === 'missing' && !hasMetadata);
    const lifecycle = campaignLifecycle(metadata);
    const matchesLifecycle = lifecycleFilter === 'all' || lifecycle === lifecycleFilter;

    return matchesSearch && matchesMetadata && matchesLifecycle;
  }));

  const topRecord = $derived([...records]
    .map((record) => ({ record, scans: totalScansForRecord(record) }))
    .sort((left, right) => right.scans - left.scans)[0]?.record ?? null);
  const topRecordScans = $derived(topRecord ? totalScansForRecord(topRecord) : 0);
  const totalDynamicQrCount = $derived(records.length);
  const totalScans = $derived(records.reduce((sum, record) => sum + totalScansForRecord(record), 0));
  const metadataCoverageCount = $derived(records.filter((record) => Boolean(metadataForRecord(record))).length);
  const metadataCoveragePercent = $derived(totalDynamicQrCount > 0 ? Math.round((metadataCoverageCount / totalDynamicQrCount) * 100) : 0);
  const activeCampaignCount = $derived(records.filter((record) => campaignLifecycle(metadataForRecord(record)) === 'active').length);
  const plannedCampaignCount = $derived(records.filter((record) => campaignLifecycle(metadataForRecord(record)) === 'planned').length);
  const zeroScanCount = $derived(records.filter((record) => totalScansForRecord(record) === 0).length);
  const underTargetCount = $derived(records.filter((record) => isUnderTarget(record)).length);
  const endingSoonCount = $derived(records.filter((record) => isEndingSoon(record)).length);
  const qrsMissingMetadata = $derived(records.filter((record) => !metadataForRecord(record)));
  const topCountries = $derived(selectedStatsModel?.rankings.countries.slice(0, 5) ?? []);
  const topDevices = $derived(selectedStatsModel?.rankings.devices.slice(0, 5) ?? []);
  const topBrowsers = $derived(selectedStatsModel?.rankings.browsers.slice(0, 5) ?? []);
  const topOperatingSystems = $derived(selectedStatsModel?.rankings.operatingSystems.slice(0, 5) ?? []);
  const selectedStatsRecord = $derived(records.find((record) => toDynamicQrPayloadKey(record) === selectedStatsKey) ?? null);
  const selectedMetadata = $derived(selectedStatsRecord ? metadataForRecord(selectedStatsRecord) : null);
  const connectionStatus = $derived(connectionSnapshot?.status ?? settingsStore.dynamicQrLastConnectionStatus);
  const connectionStatusMessage = $derived(connectionSnapshot?.message ?? settingsStore.dynamicQrLastConnectionMessage);
  const connectionCheckedAt = $derived(connectionSnapshot?.checkedAt ?? settingsStore.dynamicQrLastConnectionAt);
  const serverConfigured = $derived(Boolean(normalizedBaseUrl.trim()));
  const quickLinkTargets = $derived([
    { label: 'Open Dynamic Dashboard', href: buildDynamicQrUrl(normalizedBaseUrl, 'dashboard.php') },
    { label: 'Open Command Centre', href: buildDynamicQrUrl(normalizedBaseUrl, 'command-centre.php') },
    { label: 'Open Report Hub', href: buildDynamicQrUrl(normalizedBaseUrl, 'report-hub.php') },
    { label: 'Open Deployment Metadata', href: buildDynamicQrUrl(normalizedBaseUrl, 'deployment-report.php') },
    { label: 'Open Operations Board', href: buildDynamicQrUrl(normalizedBaseUrl, 'operations-board.php') }
  ]);

  function metadataForRecord(record: DynamicQrRecord) {
    return metadataByKey.get(record.statsKey) ?? metadataByKey.get(record.slug) ?? metadataByKey.get(record.id) ?? null;
  }

  function totalScansForRecord(record: DynamicQrRecord) {
    const stats = statsByKey.get(record.statsKey) ?? statsByKey.get(record.slug) ?? statsByKey.get(record.id);
    if (stats?.totals?.scans !== undefined && stats.totals.scans !== null) {
      return stats.totals.scans;
    }

    return record.scanCountStored ?? 0;
  }

  function campaignLifecycle(metadata: DeploymentMetadata | null): 'active' | 'planned' | 'ended' | 'unknown' {
    if (!metadata) return 'unknown';
    const status = (metadata.status ?? '').trim().toLowerCase();
    if (status === 'planned' || status === 'scheduled' || status === 'upcoming') return 'planned';
    if (status === 'ended' || status === 'complete' || status === 'completed' || status === 'paused' || status === 'archived') return 'ended';
    if (status === 'active' || status === 'live' || status === 'running') return 'active';

    const endDate = parseIsoDate(metadata.end_date);
    const now = new Date();
    if (endDate && endDate.getTime() < now.getTime()) return 'ended';

    const startDate = parseIsoDate(metadata.start_date);
    if (startDate && startDate.getTime() > now.getTime()) return 'planned';

    return 'active';
  }

  function isEndingSoon(record: DynamicQrRecord) {
    const metadata = metadataForRecord(record);
    if (!metadata) return false;
    const endDate = parseIsoDate(metadata.end_date);
    if (!endDate) return false;
    const now = new Date();
    const diffDays = (endDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24);
    return diffDays >= 0 && diffDays <= 14 && campaignLifecycle(metadata) !== 'ended';
  }

  function isUnderTarget(record: DynamicQrRecord) {
    const metadata = metadataForRecord(record);
    if (!metadata?.expected_scan_volume) return false;
    return totalScansForRecord(record) < metadata.expected_scan_volume;
  }

  function formatNumber(value: number) {
    return new Intl.NumberFormat('en-US').format(value);
  }

  function formatPercent(value: number) {
    return `${value.toFixed(0)}%`;
  }

  function parseIsoDate(value: string | null | undefined) {
    if (!value) return null;
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  function formatDisplayDate(value: string | null | undefined) {
    const parsed = parseIsoDate(value);
    if (!parsed) return '—';
    return parsed.toLocaleDateString('en-GB');
  }

  function formatRelativeDate(value: string | null | undefined) {
    const parsed = parseIsoDate(value);
    if (!parsed) return '—';
    return parsed.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  function statusToneClass(status: DynamicQrConnectionStatus | 'active' | 'planned' | 'ended' | 'missing') {
    if (status === 'connected' || status === 'active') return 'success';
    if (status === 'warning' || status === 'planned') return 'warning';
    if (status === 'error' || status === 'ended' || status === 'missing') return 'error';
    return 'idle';
  }

  function recordStatusLabel(record: DynamicQrRecord) {
    const metadata = metadataForRecord(record);
    if (!metadata) return 'Missing metadata';
    const lifecycle = campaignLifecycle(metadata);
    return lifecycle === 'unknown' ? 'Metadata linked' : lifecycle.charAt(0).toUpperCase() + lifecycle.slice(1);
  }

  function recordSummary(record: DynamicQrRecord) {
    const metadata = metadataForRecord(record);
    const scans = totalScansForRecord(record);
    const target = metadata?.expected_scan_volume ?? null;
    const targetProgress = target && target > 0 ? Math.min(100, Math.round((scans / target) * 100)) : null;
    return {
      scans,
      target,
      targetProgress
    };
  }

  async function openExternal(url: string) {
    const target = url.trim();
    if (!target) return;

    try {
      await invoke('open_external_link', { url: target });
    } catch {
      if (typeof window !== 'undefined') {
        window.open(target, '_blank', 'noopener,noreferrer');
      }
    }
  }

  async function loadWorkspace() {
    isLoading = true;
    listError = '';
    try {
      const [qrList, metadataList] = await Promise.all([
        getQrList(config),
        getDeploymentMetadataList(config)
      ]);

      records = qrList.records;
      metadataRecords = metadataList;

      const hasSelectedRecord = selectedStatsKey && records.some((record) => toDynamicQrPayloadKey(record) === selectedStatsKey);
      if ((!selectedStatsKey || !hasSelectedRecord) && records[0]) {
        selectedStatsKey = toDynamicQrPayloadKey(records[0]);
      }

      if (selectedStatsKey) {
        await loadStats(selectedStatsKey);
      }
    } catch (error) {
      listError = humanizeError(error);
    } finally {
      isLoading = false;
    }
  }

  async function loadStats(qrKey: string) {
    if (!qrKey) return;
    selectedStatsLoading = true;
    selectedStatsError = '';
    try {
      const stats = await getStatsModel(qrKey, config);
      const nextMap = new Map(statsByKey);
      nextMap.set(qrKey, stats);
      statsByKey = nextMap;
      selectedStatsModel = stats;
      selectedStatsKey = qrKey;
    } catch (error) {
      selectedStatsError = humanizeError(error);
      selectedStatsModel = null;
    } finally {
      selectedStatsLoading = false;
    }
  }

  async function refreshSelectedStats() {
    if (!selectedStatsKey) return;
    isRefreshingStats = true;
    try {
      await loadStats(selectedStatsKey);
    } finally {
      isRefreshingStats = false;
    }
  }

  async function runConnectionTest() {
    isLoading = true;
    statusMessage = 'Testing Dynamic QR connection...';
    statusTone = 'idle';
    try {
      const result = await testConnection(config);
      connectionSnapshot = result;
      settingsStore.setDynamicQrConnectionState(result.status, result.message, result.checkedAt);
      statusMessage = result.message;
      statusTone = result.status === 'warning' ? 'warning' : 'success';
      await loadWorkspace();
    } catch (error) {
      const message = humanizeError(error);
      connectionSnapshot = {
        ok: false,
        status: 'error',
        message,
        checkedAt: new Date().toISOString()
      };
      settingsStore.setDynamicQrConnectionState('error', message, connectionSnapshot.checkedAt);
      statusMessage = message;
      statusTone = 'error';
    } finally {
      isLoading = false;
    }
  }

  function saveServerSettings() {
    settingsStore.updateDynamicQrSettings({
      serverBaseUrl: normalizedBaseUrl,
      apiKey: apiKeyDraft
    });
    connectionSnapshot = {
      ok: true,
      status: settingsStore.dynamicQrLastConnectionStatus,
      message: settingsStore.dynamicQrLastConnectionMessage,
      checkedAt: settingsStore.dynamicQrLastConnectionAt
    };
    statusMessage = 'Server settings saved locally.';
    statusTone = 'success';
  }

  function clearApiKey() {
    apiKeyDraft = '';
    settingsStore.clearDynamicQrApiKey();
    statusMessage = 'Dynamic QR API key cleared from local storage.';
    statusTone = 'success';
  }

  function copyQrKey(record: DynamicQrRecord) {
    const key = toDynamicQrPayloadKey(record);
    if (!key) return;
    const copyFallback = () => {
      const textarea = document.createElement('textarea');
      textarea.value = key;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.left = '-9999px';
      document.body.appendChild(textarea);
      textarea.select();
      try {
        document.execCommand('copy');
        statusMessage = `Copied ${key} to clipboard.`;
        statusTone = 'success';
      } finally {
        document.body.removeChild(textarea);
      }
    };

    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(key)
        .then(() => {
          statusMessage = `Copied ${key} to clipboard.`;
          statusTone = 'success';
        })
        .catch(copyFallback);
      return;
    }

    copyFallback();
  }

  function launchRecordStats(record: DynamicQrRecord) {
    selectedStatsKey = toDynamicQrPayloadKey(record);
    void loadStats(selectedStatsKey);
  }

  function openReport(path: string, record?: DynamicQrRecord, edit = false) {
    const params: Record<string, string> = {};
    if (record) {
      params.qr = toDynamicQrPayloadKey(record);
    }
    if (edit) {
      params.mode = 'edit';
    }
    void openExternal(buildDynamicQrUrl(normalizedBaseUrl, path, params));
  }

  function openMetadataStudio(record: DynamicQrRecord, edit = false) {
    openReport('deployment-report.php', record, edit);
  }

  function openSpecialistReport(path: string) {
    void openExternal(buildDynamicQrUrl(normalizedBaseUrl, path));
  }

  function humanizeError(error: unknown) {
    if (error instanceof Error) {
      return error.message;
    }
    if (typeof error === 'string') {
      return error;
    }
    return 'Could not reach the configured Dynamic QR server.';
  }

  function openRecordWorkspace(record: DynamicQrRecord, path: string) {
    void openExternal(buildDynamicQrUrl(normalizedBaseUrl, path, { qr: toDynamicQrPayloadKey(record) }));
  }

  onMount(() => {
    void loadWorkspace();
  });
</script>

<div class="dynamic-qr-page" in:fly={{ y: 20, duration: 320 }} out:fade>
  <header class="hero-shell">
    <div class="hero-copy">
      <button class="back-btn" type="button" onclick={onBack}>← Back to Studio</button>
      <div class="eyebrow">Dynamic QR</div>
      <h2>Private campaign intelligence for self-hosted Dynamic QR assets</h2>
      <p>
        Connect QR Studio Ultra to your own Dynamic QR backend and keep campaign analytics, deployment metadata,
        and specialist reports on your configured server.
      </p>
      <div class="privacy-note">
        Your Dynamic QR intelligence stays on your configured server. QR Studio Ultra reads from your self-hosted
        endpoint and does not send campaign analytics to third-party services.
      </div>
    </div>

    <div class="hero-metrics">
      <div class="metric-card gradient">
        <span>Connection</span>
        <strong class={statusToneClass(connectionStatus)}>{connectionStatus}</strong>
        <small>{connectionStatusMessage || 'Ready for a test connection.'}</small>
      </div>
      <div class="metric-card">
        <span>Dynamic QRs</span>
        <strong>{formatNumber(totalDynamicQrCount)}</strong>
        <small>From your self-hosted record list</small>
      </div>
      <div class="metric-card">
        <span>Total scans</span>
        <strong>{formatNumber(totalScans)}</strong>
        <small>Loaded from scan intelligence where available</small>
      </div>
      <div class="metric-card">
        <span>Metadata coverage</span>
        <strong>{formatPercent(metadataCoveragePercent)}</strong>
        <small>{formatNumber(metadataCoverageCount)} of {formatNumber(totalDynamicQrCount)} linked</small>
      </div>
    </div>
  </header>

  <nav class="tab-row" aria-label="Dynamic QR sections">
    {#each tabs as tab}
      <button
        type="button"
        class:active={activeTab === tab.id}
        class="tab-btn"
        onclick={() => activeTab = tab.id}
      >
        {tab.label}
      </button>
    {/each}
  </nav>

  {#if statusMessage}
    <div class={`status-banner ${statusTone}`} transition:fade>
      <span class="status-dot"></span>
      <span>{statusMessage}</span>
      {#if connectionCheckedAt}
        <small>Checked {formatRelativeDate(connectionCheckedAt)}</small>
      {/if}
    </div>
  {/if}

  {#if !serverConfigured}
    <section class="empty-state" transition:scale>
      <h3>Connect your self-hosted Dynamic QR server to unlock private campaign intelligence.</h3>
      <p>Set the base URL and API key in Server Settings, then test the connection to load records and reports.</p>
    </section>
  {/if}

  {#if listError}
    <section class="error-state" transition:fade>
      <h3>Could not reach the configured Dynamic QR server.</h3>
      <p>Check the base URL, local server, and admin key.</p>
      <div class="error-detail">{listError}</div>
    </section>
  {/if}

  {#if activeTab === 'overview'}
    <section class="section-grid">
      <article class="panel spotlight">
        <div class="panel-head">
          <div>
            <p class="kicker">Operational pulse</p>
            <h3>Server and campaign health</h3>
          </div>
          <button class="secondary-btn" type="button" onclick={runConnectionTest} disabled={isLoading}>Test connection</button>
        </div>
        <div class="spotlight-grid">
          <div>
            <span>Top scanned QR</span>
            <strong>{topRecord ? topRecord.name : 'No records loaded'}</strong>
            <small>{topRecord ? `${formatNumber(topRecordScans)} scans` : 'Create a Dynamic QR in the backend to begin.'}</small>
          </div>
          <div>
            <span>Missing metadata</span>
            <strong>{formatNumber(qrsMissingMetadata.length)}</strong>
            <small>Deployment context still needs to be attached.</small>
          </div>
          <div>
            <span>Campaigns active</span>
            <strong>{formatNumber(activeCampaignCount)}</strong>
            <small>{formatNumber(plannedCampaignCount)} planned, {formatNumber(endingSoonCount)} ending soon</small>
          </div>
          <div>
            <span>Under target</span>
            <strong>{formatNumber(underTargetCount)}</strong>
            <small>{formatNumber(zeroScanCount)} with zero scans so far</small>
          </div>
        </div>
      </article>

      <article class="panel quick-links">
        <div class="panel-head">
          <div>
            <p class="kicker">Quick links</p>
            <h3>Open the specialist web studio</h3>
          </div>
        </div>
        <div class="link-grid">
          {#each quickLinkTargets as link}
            <button type="button" class="link-card" onclick={() => void openExternal(link.href)}>
              <span>{link.label}</span>
              <small>{link.href}</small>
            </button>
          {/each}
        </div>
      </article>
    </section>
  {/if}

  {#if activeTab === 'records'}
    <section class="panel section-panel">
      <div class="panel-head">
        <div>
          <p class="kicker">QR records</p>
          <h3>Search and manage Dynamic QR assets</h3>
        </div>
        <div class="record-controls">
          <input class="search-input" type="search" bind:value={searchQuery} placeholder="Search name, slug, id, campaign, placement, city, country" />
          <select bind:value={metadataPresenceFilter}>
            <option value="all">All metadata</option>
            <option value="present">With metadata</option>
            <option value="missing">Missing metadata</option>
          </select>
          <select bind:value={lifecycleFilter}>
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="planned">Planned</option>
            <option value="ended">Ended</option>
          </select>
        </div>
      </div>

      {#if isLoading && !records.length}
        <div class="loading-state">Loading Dynamic QR records...</div>
      {:else if !filteredRecords.length}
        <div class="empty-card">
          <h4>No Dynamic QRs were returned by this server.</h4>
          <p>Create one in the Dynamic Dashboard or check the configured server.</p>
        </div>
      {:else}
        <div class="record-grid">
          {#each filteredRecords as record (record.statsKey)}
            {@const metadata = metadataForRecord(record)}
            {@const summary = recordSummary(record)}
            <article class="record-card">
              <div class="record-card-head">
                <div>
                  <h4>{record.name}</h4>
                  <p>{record.slug || record.id || record.statsKey}</p>
                </div>
                <span class={`pill ${statusToneClass(metadata ? campaignLifecycle(metadata) : 'missing')}`}>{recordStatusLabel(record)}</span>
              </div>

              <div class="record-stats">
                <div>
                  <span>Scans</span>
                  <strong>{formatNumber(summary.scans)}</strong>
                </div>
                <div>
                  <span>Campaign</span>
                  <strong>{metadata?.campaign_name ?? 'No metadata yet'}</strong>
                </div>
                <div>
                  <span>Placement</span>
                  <strong>{metadata?.placement_type ?? 'Unspecified'}</strong>
                </div>
                <div>
                  <span>Target progress</span>
                  <strong>{summary.target ? `${summary.targetProgress ?? 0}% of ${formatNumber(summary.target)}` : 'No target set'}</strong>
                </div>
              </div>

              <div class="record-meta">
                <span>{metadata?.city ?? 'No city'}</span>
                <span>{metadata?.country ?? 'No country'}</span>
                <span>{metadata?.status ?? 'No status'}</span>
              </div>

              <div class="card-actions">
                <button type="button" class="action-btn primary" onclick={() => openRecordWorkspace(record, 'dashboard.php')}>Open stats/dashboard</button>
                <button type="button" class="action-btn" onclick={() => openRecordWorkspace(record, 'individual-report.php')}>Open individual report</button>
                <button type="button" class="action-btn" onclick={() => openMetadataStudio(record, false)}>Open metadata</button>
                <button type="button" class="action-btn" onclick={() => openRecordWorkspace(record, 'command-centre.php')}>Command Centre</button>
                <button type="button" class="action-btn" onclick={() => openRecordWorkspace(record, 'report-hub.php')}>Report Hub</button>
                <button type="button" class="action-btn" onclick={() => copyQrKey(record)}>Copy QR key</button>
                <button type="button" class="action-btn" onclick={() => launchRecordStats(record)} disabled={selectedStatsLoading && selectedStatsKey === record.statsKey}>Refresh stats</button>
              </div>
            </article>
          {/each}
        </div>
      {/if}
    </section>
  {/if}

  {#if activeTab === 'intelligence'}
    <section class="section-grid intelligence-grid">
      <article class="panel section-panel">
        <div class="panel-head">
          <div>
            <p class="kicker">Campaign intelligence</p>
            <h3>Focused scan diagnostics from the live stats model</h3>
          </div>
          <div class="focus-row">
            <select bind:value={selectedStatsKey} onchange={() => void loadStats(selectedStatsKey)}>
              {#each records as record}
                <option value={toDynamicQrPayloadKey(record)}>{record.name}</option>
              {/each}
            </select>
            <button class="secondary-btn" type="button" onclick={refreshSelectedStats} disabled={selectedStatsLoading}>
              {isRefreshingStats || selectedStatsLoading ? 'Refreshing...' : 'Refresh stats'}
            </button>
          </div>
        </div>

        {#if selectedStatsLoading}
          <div class="loading-state">Loading campaign intelligence...</div>
        {:else if selectedStatsError}
          <div class="empty-card">
            <h4>Stats model unavailable for this QR.</h4>
            <p>{selectedStatsError}</p>
          </div>
        {:else if selectedStatsModel}
          <div class="intelligence-grid-inner">
            <div class="intel-card">
              <span>Top QR by scans</span>
              <strong>{selectedStatsModel.qr?.name ?? selectedStatsRecord?.name ?? 'Unknown'}</strong>
              <small>{formatNumber(selectedStatsModel.totals.scans)} scans</small>
            </div>
            <div class="intel-card">
              <span>Metadata coverage</span>
              <strong>{formatPercent(metadataCoveragePercent)}</strong>
              <small>{formatNumber(metadataCoverageCount)} linked records</small>
            </div>
            <div class="intel-card">
              <span>QRs missing metadata</span>
              <strong>{formatNumber(qrsMissingMetadata.length)}</strong>
              <small>Deployment context still missing</small>
            </div>
            <div class="intel-card">
              <span>Campaigns ending soon</span>
              <strong>{formatNumber(endingSoonCount)}</strong>
              <small>Within the next 14 days</small>
            </div>
            <div class="intel-card">
              <span>Under target</span>
              <strong>{formatNumber(underTargetCount)}</strong>
              <small>Below expected scan volume</small>
            </div>
            <div class="intel-card">
              <span>Zero scans</span>
              <strong>{formatNumber(zeroScanCount)}</strong>
              <small>Assets that need attention</small>
            </div>
          </div>

          <div class="rank-grid">
            <div class="rank-panel">
              <h4>Top countries</h4>
              {#if topCountries.length}
                {#each topCountries as item}
                  <div class="rank-row">
                    <span>{item.label}</span>
                    <strong>{formatNumber(item.scans)}</strong>
                  </div>
                {/each}
              {:else}
                <p class="subtle">No country rankings were returned.</p>
              {/if}
            </div>
            <div class="rank-panel">
              <h4>Top locations</h4>
              {#if selectedStatsModel.rankings.cities.length}
                {#each selectedStatsModel.rankings.cities.slice(0, 5) as item}
                  <div class="rank-row">
                    <span>{item.label}</span>
                    <strong>{formatNumber(item.scans)}</strong>
                  </div>
                {/each}
              {:else}
                <p class="subtle">No city rankings were returned.</p>
              {/if}
            </div>
            <div class="rank-panel">
              <h4>Top devices</h4>
              {#if topDevices.length}
                {#each topDevices as item}
                  <div class="rank-row">
                    <span>{item.label}</span>
                    <strong>{formatNumber(item.scans)}</strong>
                  </div>
                {/each}
              {:else}
                <p class="subtle">No device diagnostics were returned.</p>
              {/if}
            </div>
            <div class="rank-panel">
              <h4>Top browsers</h4>
              {#if topBrowsers.length}
                {#each topBrowsers as item}
                  <div class="rank-row">
                    <span>{item.label}</span>
                    <strong>{formatNumber(item.scans)}</strong>
                  </div>
                {/each}
              {:else}
                <p class="subtle">No browser diagnostics were returned.</p>
              {/if}
            </div>
            <div class="rank-panel">
              <h4>Top operating systems</h4>
              {#if topOperatingSystems.length}
                {#each topOperatingSystems as item}
                  <div class="rank-row">
                    <span>{item.label}</span>
                    <strong>{formatNumber(item.scans)}</strong>
                  </div>
                {/each}
              {:else}
                <p class="subtle">No operating system diagnostics were returned.</p>
              {/if}
            </div>
          </div>
        {/if}
      </article>

      <article class="panel section-panel">
        <div class="panel-head">
          <div>
            <p class="kicker">Campaign posture</p>
            <h3>Records that need attention</h3>
          </div>
        </div>
        <div class="alert-stack">
          <div class="alert-card">
            <span>Missing metadata</span>
            <strong>{formatNumber(qrsMissingMetadata.length)}</strong>
          </div>
          <div class="alert-card">
            <span>Planned campaigns</span>
            <strong>{formatNumber(plannedCampaignCount)}</strong>
          </div>
          <div class="alert-card">
            <span>Ending soon</span>
            <strong>{formatNumber(endingSoonCount)}</strong>
          </div>
          <div class="alert-card">
            <span>Zero scans</span>
            <strong>{formatNumber(zeroScanCount)}</strong>
          </div>
        </div>
      </article>
    </section>
  {/if}

  {#if activeTab === 'metadata'}
    <section class="panel section-panel">
      <div class="panel-head">
        <div>
          <p class="kicker">Deployment metadata</p>
          <h3>Connect records to campaign context</h3>
        </div>
        <button class="secondary-btn" type="button" onclick={() => openSpecialistReport('deployment-report.php')}>
          Open metadata studio
        </button>
      </div>

      {#if !metadataRecords.length}
        <div class="empty-card">
          <h4>Deployment metadata is what turns scan counts into campaign intelligence.</h4>
          <p>Add campaign, placement, target, and date context in the backend studio.</p>
        </div>
      {:else}
        <div class="metadata-grid">
          {#each records as record (record.statsKey)}
            {@const metadata = metadataForRecord(record)}
            <article class="metadata-card">
              <div class="record-card-head">
                <div>
                  <h4>{record.name}</h4>
                  <p>{record.statsKey}</p>
                </div>
                <span class={`pill ${metadata ? 'success' : 'error'}`}>{metadata ? 'Linked' : 'Missing'}</span>
              </div>

              {#if metadata}
                <dl class="metadata-list">
                  <div><dt>Campaign</dt><dd>{metadata.campaign_name ?? '—'}</dd></div>
                  <div><dt>Placement</dt><dd>{metadata.placement_type ?? '—'}</dd></div>
                  <div><dt>Location</dt><dd>{metadata.physical_location ?? '—'}</dd></div>
                  <div><dt>Region</dt><dd>{metadata.region ?? '—'}</dd></div>
                  <div><dt>Country</dt><dd>{metadata.country ?? '—'}</dd></div>
                  <div><dt>Channel</dt><dd>{metadata.channel ?? '—'}</dd></div>
                  <div><dt>Medium</dt><dd>{metadata.medium ?? '—'}</dd></div>
                  <div><dt>Audience</dt><dd>{metadata.audience_segment ?? '—'}</dd></div>
                  <div><dt>Expected scans</dt><dd>{metadata.expected_scan_volume ?? '—'}</dd></div>
                  <div><dt>Dates</dt><dd>{formatDisplayDate(metadata.start_date)} to {formatDisplayDate(metadata.end_date)}</dd></div>
                  <div><dt>Status</dt><dd>{metadata.status ?? '—'}</dd></div>
                  <div><dt>Notes</dt><dd>{metadata.notes ?? '—'}</dd></div>
                </dl>
              {:else}
                <div class="empty-inline">
                  <p>Deployment metadata is missing for this QR.</p>
                </div>
              {/if}

              <div class="card-actions">
                <button type="button" class="action-btn primary" onclick={() => openMetadataStudio(record)}>Open Metadata Studio</button>
                <button type="button" class="action-btn" onclick={() => openMetadataStudio(record, true)}>Edit Metadata</button>
              </div>
            </article>
          {/each}
        </div>
      {/if}
    </section>
  {/if}

  {#if activeTab === 'reports'}
    <section class="panel section-panel">
      <div class="panel-head">
        <div>
          <p class="kicker">Reports</p>
          <h3>Specialist destinations with clear hierarchy</h3>
        </div>
      </div>
      <div class="report-grid">
        {#each reportLinks as report}
          <article class="report-card">
            <span class={`report-tag ${report.tag.toLowerCase()}`}>{report.tag}</span>
            <h4>{report.label}</h4>
            <p>{report.purpose}</p>
            <button class="action-btn primary" type="button" onclick={() => openSpecialistReport(report.path)}>Open</button>
          </article>
        {/each}
      </div>
    </section>
  {/if}

  {#if activeTab === 'server'}
    <section class="panel section-panel">
      <div class="panel-head">
        <div>
          <p class="kicker">Server settings</p>
          <h3>Configure the self-hosted Dynamic QR endpoint</h3>
        </div>
      <button class="secondary-btn" type="button" onclick={() => void openExternal(buildDynamicQrUrl(normalizedBaseUrl, 'dashboard.php'))}>
          Open dashboard
        </button>
      </div>

      <div class="settings-grid">
        <label class="field">
          <span>Server base URL</span>
          <input type="url" bind:value={baseUrlDraft} placeholder={DEFAULT_DYNAMIC_QR_BASE_URL} />
          <small>Trailing slashes are trimmed internally.</small>
        </label>

        <label class="field">
          <span>Admin / API key</span>
          <div class="key-row">
            <input type={revealApiKey ? 'text' : 'password'} bind:value={apiKeyDraft} placeholder="Stored locally only" autocomplete="off" />
            <button class="mini-btn" type="button" onclick={() => revealApiKey = !revealApiKey}>{revealApiKey ? 'Hide' : 'Reveal'}</button>
          </div>
          <small>The key is only sent to your configured server.</small>
        </label>
      </div>

      <div class="settings-actions">
        <button class="action-btn primary" type="button" onclick={saveServerSettings}>Save settings</button>
        <button class="action-btn" type="button" onclick={clearApiKey} disabled={!apiKeyDraft.trim()}>Clear key</button>
        <button class="action-btn" type="button" onclick={runConnectionTest} disabled={isLoading}>Test connection</button>
      </div>

      <div class="server-links">
        <button type="button" class="link-chip" onclick={() => void openExternal(buildDynamicQrUrl(normalizedBaseUrl, 'dashboard.php'))}>Dashboard</button>
        <button type="button" class="link-chip" onclick={() => void openExternal(buildDynamicQrUrl(normalizedBaseUrl, 'command-centre.php'))}>Command Centre</button>
      </div>

      <div class="server-status-grid">
        <div class="status-card">
          <span>Last status</span>
          <strong class={statusToneClass(connectionStatus)}>{connectionStatus}</strong>
        </div>
        <div class="status-card">
          <span>Last checked</span>
          <strong>{connectionCheckedAt ? formatRelativeDate(connectionCheckedAt) : 'Never'}</strong>
        </div>
        <div class="status-card">
          <span>Saved URL</span>
          <strong>{normalizedBaseUrl}</strong>
        </div>
        <div class="status-card">
          <span>API key</span>
          <strong>{apiKeyDraft.trim() ? 'Saved locally' : 'Not set'}</strong>
        </div>
      </div>
    </section>
  {/if}
</div>

<style>
  .dynamic-qr-page {
    min-height: 100vh;
    background:
      radial-gradient(circle at top left, rgba(0, 224, 255, 0.16), transparent 32%),
      radial-gradient(circle at top right, rgba(255, 0, 170, 0.12), transparent 28%),
      linear-gradient(180deg, #05070b 0%, #091017 36%, #070a10 100%);
    color: #ecf7ff;
    padding: 20px;
    box-sizing: border-box;
  }

  .hero-shell,
  .section-grid,
  .section-panel {
    max-width: 1440px;
    margin: 0 auto;
  }

  .hero-shell {
    display: grid;
    grid-template-columns: minmax(0, 1.1fr) minmax(380px, 0.9fr);
    gap: 18px;
    align-items: stretch;
  }

  .hero-copy,
  .metric-card,
  .panel,
  .record-card,
  .metadata-card,
  .report-card,
  .status-banner,
  .empty-state,
  .error-state {
    border-radius: 16px;
    border: 1px solid rgba(125, 231, 255, 0.12);
    background: linear-gradient(180deg, rgba(12, 18, 28, 0.92), rgba(8, 12, 18, 0.9));
    backdrop-filter: blur(20px);
    box-shadow: 0 20px 40px rgba(0, 0, 0, 0.28);
  }

  .hero-copy {
    padding: 24px;
    display: flex;
    flex-direction: column;
    gap: 14px;
    border-radius: 18px;
  }

  .back-btn,
  .tab-btn,
  .secondary-btn,
  .action-btn,
  .mini-btn,
  .link-chip {
    border: 1px solid rgba(255, 255, 255, 0.12);
    background: rgba(255, 255, 255, 0.05);
    color: #f3fbff;
    cursor: pointer;
    transition: transform 0.16s ease, border-color 0.16s ease, background 0.16s ease, box-shadow 0.16s ease;
  }

  .back-btn,
  .secondary-btn,
  .action-btn,
  .mini-btn,
  .link-chip {
    border-radius: 10px;
    padding: 10px 14px;
    font-weight: 800;
  }

  .back-btn:hover,
  .tab-btn:hover,
  .secondary-btn:hover,
  .action-btn:hover,
  .mini-btn:hover,
  .link-chip:hover,
  .link-card:hover {
    transform: translateY(-1px);
    border-color: rgba(0, 224, 255, 0.3);
    background: rgba(0, 224, 255, 0.08);
  }

  .eyebrow,
  .kicker {
    margin: 0;
    text-transform: uppercase;
    letter-spacing: 0.16em;
    font-size: 0.72rem;
    color: #86e7ff;
    font-weight: 900;
  }

  .hero-copy h2,
  .panel-head h3,
  .empty-state h3,
  .error-state h3 {
    margin: 0;
    line-height: 1.08;
  }

  .hero-copy h2 {
    font-size: clamp(1.8rem, 3vw, 3rem);
    max-width: 14ch;
  }

  .hero-copy p,
  .empty-state p,
  .error-state p,
  .report-card p {
    margin: 0;
    color: #b1c4d9;
    line-height: 1.55;
  }

  .privacy-note {
    padding: 14px 16px;
    border-radius: 14px;
    background: linear-gradient(135deg, rgba(0, 224, 255, 0.12), rgba(255, 0, 170, 0.08));
    border: 1px solid rgba(0, 224, 255, 0.18);
    color: #dbfbff;
  }

  .hero-metrics {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
  }

  .metric-card {
    padding: 18px;
    display: grid;
    gap: 8px;
  }

  .metric-card.gradient {
    background: linear-gradient(135deg, rgba(28, 15, 56, 0.95), rgba(10, 18, 32, 0.95));
    border-color: rgba(255, 0, 170, 0.15);
  }

  .metric-card span,
  .spotlight-grid span,
  .record-stats span,
  .metadata-list dt,
  .status-card span,
  .intel-card span,
  .alert-card span,
  .record-meta span {
    color: #88a1b7;
    font-size: 0.76rem;
    text-transform: uppercase;
    letter-spacing: 0.12em;
    font-weight: 800;
  }

  .metric-card strong,
  .spotlight-grid strong,
  .status-card strong,
  .intel-card strong,
  .alert-card strong {
    font-size: 1.25rem;
    color: #f6fbff;
  }

  .metric-card small,
  .spotlight-grid small {
    color: #8ea0b8;
  }

  .status-banner {
    max-width: 1440px;
    margin: 14px auto 0;
    padding: 12px 16px;
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
  }

  .status-banner.success { border-color: rgba(34, 197, 94, 0.25); }
  .status-banner.warning { border-color: rgba(249, 115, 22, 0.28); }
  .status-banner.error { border-color: rgba(248, 113, 113, 0.28); }

  .status-dot {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: linear-gradient(135deg, #00e0ff, #ff00aa);
    box-shadow: 0 0 14px rgba(0, 224, 255, 0.45);
  }

  .status-banner small {
    color: #92a8bd;
    margin-left: auto;
  }

  .empty-state,
  .error-state {
    max-width: 1440px;
    margin: 14px auto 0;
    padding: 18px;
  }

  .empty-state {
    border-color: rgba(0, 224, 255, 0.18);
  }

  .error-state {
    border-color: rgba(248, 113, 113, 0.24);
  }

  .error-detail {
    margin-top: 12px;
    padding: 12px;
    border-radius: 12px;
    background: rgba(248, 113, 113, 0.06);
    color: #ffd6d6;
  }

  .tab-row {
    max-width: 1440px;
    margin: 16px auto 0;
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
  }

  .tab-btn {
    border-radius: 999px;
    padding: 9px 14px;
    font-size: 0.82rem;
  }

  .tab-btn.active {
    background: linear-gradient(135deg, rgba(0, 224, 255, 0.18), rgba(255, 0, 170, 0.16));
    border-color: rgba(0, 224, 255, 0.3);
    color: #f7fdff;
    box-shadow: 0 0 0 1px rgba(0, 224, 255, 0.08), 0 12px 26px rgba(0, 0, 0, 0.2);
  }

  .section-grid {
    margin-top: 16px;
    display: grid;
    grid-template-columns: 1.25fr 0.75fr;
    gap: 16px;
  }

  .panel {
    padding: 18px;
  }

  .section-panel {
    margin-top: 16px;
  }

  .panel-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 14px;
    flex-wrap: wrap;
  }

  .spotlight-grid,
  .record-grid,
  .metadata-grid,
  .report-grid,
  .settings-grid,
  .server-status-grid,
  .intelligence-grid-inner,
  .rank-grid,
  .alert-stack {
    display: grid;
    gap: 12px;
  }

  .spotlight-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .spotlight-grid > div,
  .intel-card,
  .alert-card,
  .status-card,
  .rank-panel,
  .record-card,
  .metadata-card,
  .report-card,
  .link-card {
    border-radius: 14px;
    border: 1px solid rgba(255, 255, 255, 0.08);
    background: rgba(255, 255, 255, 0.035);
  }

  .spotlight-grid > div {
    padding: 14px;
    display: grid;
    gap: 6px;
  }

  .link-grid {
    display: grid;
    gap: 10px;
  }

  .link-card {
    padding: 14px;
    text-align: left;
    display: grid;
    gap: 4px;
  }

  .link-card small {
    color: #8ea0b8;
    word-break: break-all;
  }

  .record-controls {
    display: grid;
    grid-template-columns: minmax(260px, 1fr) repeat(2, minmax(120px, 180px));
    gap: 10px;
  }

  .record-controls input,
  .record-controls select,
  .focus-row select,
  .field input {
    width: 100%;
    box-sizing: border-box;
    min-height: 42px;
    border-radius: 12px;
    border: 1px solid rgba(255, 255, 255, 0.1);
    background: rgba(4, 8, 14, 0.76);
    color: #eff8ff;
    padding: 10px 12px;
  }

  .record-grid {
    grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
  }

  .record-card,
  .metadata-card,
  .report-card {
    padding: 16px;
  }

  .record-card-head,
  .metadata-card .record-card-head {
    display: flex;
    justify-content: space-between;
    gap: 10px;
    align-items: flex-start;
  }

  .record-card h4,
  .metadata-card h4,
  .report-card h4 {
    margin: 0;
    font-size: 1.02rem;
  }

  .record-card p,
  .metadata-card p {
    margin: 4px 0 0;
    color: #8ea0b8;
    word-break: break-all;
  }

  .pill,
  .report-tag {
    padding: 5px 10px;
    border-radius: 999px;
    font-size: 0.72rem;
    font-weight: 900;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }

  .pill.success,
  .report-tag.core {
    background: rgba(34, 197, 94, 0.12);
    color: #86efac;
    border: 1px solid rgba(34, 197, 94, 0.18);
  }

  .pill.warning,
  .report-tag.operations {
    background: rgba(249, 115, 22, 0.12);
    color: #fdba74;
    border: 1px solid rgba(249, 115, 22, 0.18);
  }

  .pill.error,
  .report-tag.metadata {
    background: rgba(248, 113, 113, 0.12);
    color: #fda4af;
    border: 1px solid rgba(248, 113, 113, 0.18);
  }

  .report-tag.intelligence {
    background: rgba(167, 139, 250, 0.12);
    color: #d8b4fe;
    border: 1px solid rgba(167, 139, 250, 0.2);
  }

  .record-stats {
    margin-top: 14px;
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
  }

  .record-stats > div {
    padding: 10px 12px;
    border-radius: 12px;
    background: rgba(255, 255, 255, 0.03);
    border: 1px solid rgba(255, 255, 255, 0.06);
    display: grid;
    gap: 5px;
  }

  .record-stats strong {
    color: #f7fbff;
    font-size: 0.96rem;
  }

  .record-meta {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    margin-top: 12px;
  }

  .record-meta span {
    padding: 5px 8px;
    border-radius: 999px;
    border: 1px solid rgba(255, 255, 255, 0.06);
    background: rgba(255, 255, 255, 0.03);
  }

  .card-actions,
  .settings-actions,
  .server-links {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    margin-top: 14px;
  }

  .action-btn.primary {
    background: linear-gradient(135deg, rgba(0, 224, 255, 0.14), rgba(255, 0, 170, 0.14));
    border-color: rgba(0, 224, 255, 0.24);
  }

  .empty-card,
  .loading-state,
  .empty-inline {
    padding: 14px;
    border-radius: 14px;
    background: rgba(255, 255, 255, 0.03);
    border: 1px dashed rgba(255, 255, 255, 0.08);
    color: #b7c7d9;
  }

  .intelligence-grid {
    grid-template-columns: 1.1fr 0.7fr;
  }

  .intelligence-grid-inner {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .intel-card,
  .alert-card,
  .status-card {
    padding: 14px;
    display: grid;
    gap: 6px;
  }

  .rank-grid {
    grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
    margin-top: 14px;
  }

  .rank-panel {
    padding: 14px;
  }

  .rank-panel h4 {
    margin: 0 0 10px;
  }

  .rank-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 8px 0;
    border-bottom: 1px solid rgba(255, 255, 255, 0.06);
  }

  .rank-row:last-child {
    border-bottom: 0;
  }

  .rank-row span {
    color: #dbeafe;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .focus-row {
    display: flex;
    gap: 10px;
    align-items: center;
    flex-wrap: wrap;
  }

  .focus-row select {
    min-width: 220px;
  }

  .metadata-grid {
    grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
  }

  .metadata-list {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
    margin: 14px 0 0;
  }

  .metadata-list div {
    padding: 10px 12px;
    border-radius: 12px;
    background: rgba(255, 255, 255, 0.03);
    border: 1px solid rgba(255, 255, 255, 0.06);
  }

  .metadata-list dt {
    margin-bottom: 4px;
  }

  .metadata-list dd {
    margin: 0;
    color: #f5faff;
    word-break: break-word;
  }

  .report-grid {
    grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  }

  .report-card {
    display: grid;
    gap: 10px;
  }

  .settings-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    margin-top: 6px;
  }

  .field {
    display: grid;
    gap: 8px;
  }

  .field span {
    font-weight: 800;
    color: #f1f7fb;
  }

  .field small {
    color: #8ea0b8;
  }

  .key-row {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 10px;
    align-items: center;
  }

  .server-status-grid {
    grid-template-columns: repeat(4, minmax(0, 1fr));
    margin-top: 16px;
  }

  .status-card strong.success {
    color: #86efac;
  }

  .status-card strong.warning {
    color: #fdba74;
  }

  .status-card strong.error {
    color: #fda4af;
  }

  .subtle {
    color: #8ea0b8;
  }

  @media (max-width: 1120px) {
    .hero-shell,
    .section-grid,
    .intelligence-grid,
    .settings-grid,
    .server-status-grid {
      grid-template-columns: 1fr;
    }

    .hero-metrics {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  @media (max-width: 720px) {
    .dynamic-qr-page {
      padding: 14px;
    }

    .hero-metrics,
    .spotlight-grid,
    .record-stats,
    .metadata-list,
    .intelligence-grid-inner,
    .server-status-grid,
    .record-controls {
      grid-template-columns: 1fr;
    }

    .tab-row,
    .card-actions,
    .settings-actions,
    .server-links {
      flex-direction: column;
      align-items: stretch;
    }
  }
</style>

