<script lang="ts">
  import type { QrQualityReport } from "../quality/qrQualityReport";
  import { slide } from "svelte/transition";

  export let report: QrQualityReport;
  export let scannability: { score: number; label: string } = { score: 0, label: "—" };
  export let eccSelection = "auto";
  export let onEccChange: (value: string) => void = () => {};

  let showDetails = true;

  // ── Gauge geometry ──────────────────────────────────────────────────────────
  const CX = 120, CY = 125, R = 90, SW = 18, NR = 78;

  function gpt(deg: number): [number, number] {
    const rad = (deg * Math.PI) / 180;
    return [CX + R * Math.cos(rad), CY - R * Math.sin(rad)];
  }

  // Zone boundary points (standard math angles: 0=right, 90=up, 180=left)
  const [ax180, ay180] = gpt(180); // score  0  → left
  const [ax135, ay135] = gpt(135); // score 25
  const [ax90,  ay90]  = gpt(90);  // score 50  → top
  const [ax45,  ay45]  = gpt(45);  // score 75
  const [ax0,   ay0]   = gpt(0);   // score 100 → right

  // Arc paths (sweep-flag=1 = clockwise in SVG = goes through the top)
  const arcBg   = `M ${ax180} ${ay180} A ${R} ${R} 0 0 1 ${ax0}   ${ay0}`;
  const arcPoor = `M ${ax180} ${ay180} A ${R} ${R} 0 0 1 ${ax135} ${ay135}`;
  const arcRisk = `M ${ax135} ${ay135} A ${R} ${R} 0 0 1 ${ax90}  ${ay90}`;
  const arcGood = `M ${ax90}  ${ay90}  A ${R} ${R} 0 0 1 ${ax45}  ${ay45}`;
  const arcExc  = `M ${ax45}  ${ay45}  A ${R} ${R} 0 0 1 ${ax0}   ${ay0}`;

  // Tick marks (at every 10 score points, major every 25)
  const ticks = [0, 10, 20, 25, 30, 40, 50, 60, 70, 75, 80, 90, 100].map(s => {
    const deg = 180 - s * 1.8;
    const r   = (deg * Math.PI) / 180;
    const major = s % 25 === 0;
    const ir = R - (major ? 11 : 6);
    const or = R + (major ? 7  : 3);
    return {
      x1: CX + ir * Math.cos(r), y1: CY - ir * Math.sin(r),
      x2: CX + or * Math.cos(r), y2: CY - or * Math.sin(r),
      major
    };
  });

  // ── Reactive needle ─────────────────────────────────────────────────────────
  $: cScore  = Math.max(0, Math.min(100, report.score));
  $: nDeg    = 180 - (cScore / 100) * 180;
  $: nRad    = (nDeg * Math.PI) / 180;
  $: nTipX   = CX + NR * Math.cos(nRad);
  $: nTipY   = CY - NR * Math.sin(nRad);
  $: nTailX  = CX - 14 * Math.cos(nRad);
  $: nTailY  = CY + 14 * Math.sin(nRad);

  // ── Colors ──────────────────────────────────────────────────────────────────
  $: levelColor =
    report.level === "excellent" ? "#22c55e" :
    report.level === "good"      ? "#facc15" :
    report.level === "risky"     ? "#fb923c" : "#ef4444";

  $: scanColor =
    scannability.score >= 86 ? "#22c55e" :
    scannability.score >= 70 ? "#facc15" :
    scannability.score >= 52 ? "#fb923c" : "#ef4444";

  const sevColor: Record<string, string> = {
    info: "#38bdf8", warning: "#fb923c", danger: "#ef4444"
  };
</script>

<div class="qqr-panel" aria-label="QR quality diagnostics">
  <!-- Header -->
  <div class="qqr-head">
    <span class="qqr-title">QR QUALITY</span>
    <button
      class="qqr-toggle"
      type="button"
      aria-expanded={showDetails}
      aria-label={showDetails ? "Collapse quality details" : "Expand quality details"}
      on:click={() => (showDetails = !showDetails)}
    >{showDetails ? "−" : "+"}</button>
  </div>

  <div class="qqr-main">
    <!-- Half-circle speedometer gauge -->
    <div
      class="qqr-gauge"
      role="img"
      aria-label="QR quality score {report.score} out of 100, {report.level}"
    >
      <svg viewBox="0 0 240 155" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">
        <defs>
          <filter id="qqr-glow-needle" x="-60%" y="-60%" width="220%" height="220%">
            <feGaussianBlur stdDeviation="3" result="blur" />
            <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
          </filter>
          <filter id="qqr-glow-hub" x="-150%" y="-150%" width="400%" height="400%">
            <feGaussianBlur stdDeviation="4" result="blur" />
            <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
          </filter>
        </defs>

        <path d={arcBg} fill="none"
          stroke="rgba(255,255,255,0.06)" stroke-width={SW} stroke-linecap="round" />
        <path d={arcPoor} fill="none" stroke="#ef4444" stroke-width={SW} stroke-linecap="butt" opacity="0.78" />
        <path d={arcRisk} fill="none" stroke="#fb923c" stroke-width={SW} stroke-linecap="butt" opacity="0.78" />
        <path d={arcGood} fill="none" stroke="#facc15" stroke-width={SW} stroke-linecap="butt" opacity="0.78" />
        <path d={arcExc}  fill="none" stroke="#22c55e" stroke-width={SW} stroke-linecap="butt" opacity="0.78" />

        {#each ticks as t}
          <line
            x1={t.x1} y1={t.y1} x2={t.x2} y2={t.y2}
            stroke={t.major ? "rgba(255,255,255,0.42)" : "rgba(255,255,255,0.16)"}
            stroke-width={t.major ? 1.8 : 1}
          />
        {/each}

        <line
          x1={nTailX} y1={nTailY} x2={nTipX} y2={nTipY}
          stroke={levelColor} stroke-width="6" stroke-linecap="round"
          opacity="0.3" filter="url(#qqr-glow-needle)"
        />
        <line
          x1={nTailX} y1={nTailY} x2={nTipX} y2={nTipY}
          stroke="rgba(255,255,255,0.90)" stroke-width="2" stroke-linecap="round"
        />

        <circle cx={CX} cy={CY} r="9" fill={levelColor} opacity="0.5" filter="url(#qqr-glow-hub)" />
        <circle cx={CX} cy={CY} r="7" fill="#0b0c14" />
        <circle cx={CX} cy={CY} r="3.5" fill={levelColor} />

        <text
          x={CX} y={CY - 28}
          text-anchor="middle"
          fill="white"
          font-size="33"
          font-weight="800"
          letter-spacing="-1"
          style="font-family: inherit;"
        >{report.score}</text>

        <text
          x={CX} y={CY - 10}
          text-anchor="middle"
          fill={levelColor}
          font-size="10"
          font-weight="700"
          letter-spacing="2.5"
          style="font-family: inherit; text-transform: uppercase;"
        >{report.level}</text>
      </svg>
    </div>

    <div class="qqr-summary">
      <label class="qqr-ecc-field">
        <span>Error Correction</span>
        <select
          class="outline-select"
          value={eccSelection}
          on:change={(event) => onEccChange((event.currentTarget as HTMLSelectElement).value)}
        >
          <option value="auto">Auto (Recommended)</option>
          <option value="L">Manual: L - Low</option>
          <option value="M">Manual: M - Medium</option>
          <option value="Q">Manual: Q - Quartile</option>
          <option value="H">Manual: H - High</option>
        </select>
      </label>

      <!-- Stats row: Scannability · ECC -->
      <div class="qqr-stats">
        <div class="qqr-stat">
          <span class="qqr-stat-label">Scannability</span>
          <span class="qqr-stat-val" style="color:{scanColor}">{scannability.score}%</span>
        </div>
        <div class="qqr-stat">
          <span class="qqr-stat-label">ECC Mode</span>
          <span class="qqr-stat-val">{report.errorCorrectionMode}</span>
        </div>
        <div class="qqr-stat">
          <span class="qqr-stat-label">Current ECC</span>
          <span class="qqr-stat-val">{report.currentErrorCorrection}</span>
        </div>
        <div class="qqr-stat">
          <span class="qqr-stat-label">Recommended</span>
          <span class="qqr-stat-val">{report.recommendedErrorCorrection}</span>
        </div>
      </div>
    </div>
  </div>

  <!-- Top issues (inline, always visible) -->
  {#if report.issues.length > 0}
    <div class="qqr-issues" aria-label="Quality issues">
      {#each report.issues.slice(0, 2) as issue}
        <div class="qqr-issue" style="border-left-color:{sevColor[issue.severity]}">
          <span class="qqr-issue-dot" style="background:{sevColor[issue.severity]}" aria-hidden="true"></span>
          <span class="qqr-issue-text">{issue.title}</span>
        </div>
      {/each}
      {#if report.issues.length > 2 && !showDetails}
        <button
          type="button"
          class="qqr-more-hint"
          on:click={() => (showDetails = true)}
        >+{report.issues.length - 2} more — expand details</button>
      {/if}
    </div>
  {/if}

  <!-- Expanded details panel -->
  {#if showDetails}
    <div class="qqr-details" transition:slide={{ duration: 220 }}>
      <!-- Sub-score bars -->
      <div class="qqr-bars">
        <div class="qqr-bar-row">
          <span class="qqr-bar-label">Contrast</span>
          <div class="qqr-bar-track" role="progressbar" aria-valuenow={report.contrastScore} aria-valuemin={0} aria-valuemax={100}>
            <div class="qqr-bar-fill" style="width:{report.contrastScore}%; background:{report.contrastScore > 70 ? '#22c55e' : report.contrastScore > 40 ? '#fb923c' : '#ef4444'}"></div>
          </div>
          <span class="qqr-bar-pct">{report.contrastScore}</span>
        </div>
        <div class="qqr-bar-row">
          <span class="qqr-bar-label">Logo Risk</span>
          <div class="qqr-bar-track" role="progressbar" aria-valuenow={report.logoRiskScore} aria-valuemin={0} aria-valuemax={100}>
            <div class="qqr-bar-fill" style="width:{report.logoRiskScore}%; background:{report.logoRiskScore > 70 ? '#22c55e' : report.logoRiskScore > 40 ? '#fb923c' : '#ef4444'}"></div>
          </div>
          <span class="qqr-bar-pct">{report.logoRiskScore}</span>
        </div>
        <div class="qqr-bar-row">
          <span class="qqr-bar-label">Density</span>
          <div class="qqr-bar-track" role="progressbar" aria-valuenow={report.densityScore} aria-valuemin={0} aria-valuemax={100}>
            <div class="qqr-bar-fill" style="width:{report.densityScore}%; background:{report.densityScore > 70 ? '#22c55e' : report.densityScore > 40 ? '#fb923c' : '#ef4444'}"></div>
          </div>
          <span class="qqr-bar-pct">{report.densityScore}</span>
        </div>
      </div>

      <!-- Full issue list -->
      {#if report.issues.length > 0}
        <div class="qqr-all-issues">
          {#each report.issues as issue}
            <div class="qqr-full-issue" style="border-left-color:{sevColor[issue.severity]}">
              <strong class="qqr-issue-title">{issue.title}</strong>
              <p class="qqr-issue-msg">{issue.message}</p>
              {#if issue.recommendation}
                <p class="qqr-issue-rec">💡 {issue.recommendation}</p>
              {/if}
            </div>
          {/each}
        </div>
      {/if}
    </div>
  {/if}
</div>

<style>
  /* ── Panel shell ─────────────────────────────────────────────────────────── */
  .qqr-panel {
    width: 100%;
    max-width: none;
    box-sizing: border-box;
    align-self: stretch;
    background: linear-gradient(160deg, rgba(13,14,24,0.96) 0%, rgba(9,10,19,0.94) 100%);
    border: 1px solid rgba(0, 224, 255, 0.15);
    border-radius: 12px;
    padding: 14px 14px 12px;
    margin-top: 10px;
    font-size: 0.85rem;
    box-shadow:
      0 6px 28px rgba(0,0,0,0.40),
      inset 0 1px 0 rgba(255,255,255,0.04),
      0 0 0 1px rgba(107,0,255,0.08);
  }

  .qqr-main {
    display: grid;
    grid-template-columns: minmax(180px, 0.95fr) minmax(220px, 1.05fr);
    align-items: center;
    gap: 14px;
  }

  /* ── Header ─────────────────────────────────────────────────────────────── */
  .qqr-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 4px;
  }

  .qqr-title {
    font-size: 0.68rem;
    font-weight: 900;
    letter-spacing: 0.16em;
    color: rgba(0, 224, 255, 0.6);
    text-transform: uppercase;
  }

  .qqr-toggle {
    background: rgba(255,255,255,0.05);
    border: 1px solid rgba(255,255,255,0.10);
    color: #94a3b8;
    width: 24px;
    height: 24px;
    border-radius: 6px;
    font-size: 1rem;
    font-weight: 700;
    line-height: 1;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    transition: background 0.18s ease, border-color 0.18s ease, color 0.18s ease;
    padding: 0;
  }
  .qqr-toggle:hover {
    background: rgba(0,224,255,0.10);
    border-color: rgba(0,224,255,0.28);
    color: #e0f8ff;
  }

  /* ── SVG gauge container ─────────────────────────────────────────────────── */
  .qqr-gauge {
    width: 100%;
    min-width: 0;
    margin: -4px 0 0;
  }
  .qqr-gauge svg {
    width: 100%;
    height: auto;
    display: block;
  }

  .qqr-summary {
    display: flex;
    min-width: 0;
    flex-direction: column;
    gap: 10px;
  }

  .qqr-ecc-field {
    display: flex;
    min-width: 0;
    flex-direction: column;
    gap: 6px;
    color: #9aa7b7;
    font-size: 0.7rem;
    font-weight: 800;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }

  .qqr-ecc-field select {
    width: 100%;
    min-width: 0;
    height: 38px;
    margin-bottom: 0;
    text-transform: none;
    letter-spacing: 0;
    font-size: 0.92rem;
    font-weight: 600;
  }

  .outline-select {
    background:
      linear-gradient(#18181f, #18181f) padding-box,
      linear-gradient(135deg, #6B00FF 0%, #00E0FF 50%, #FF00AA 100%) border-box;
    border: 1px dashed transparent;
    color: #00e0ff;
    font-weight: bold;
  }

  .outline-select option {
    background: #151821;
    color: #f8fbff;
  }

  /* ── Stats row ───────────────────────────────────────────────────────────── */
  .qqr-stats {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
    padding: 10px 0 0;
    border-top: 1px solid rgba(255,255,255,0.06);
  }
  .qqr-stat {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 3px;
    min-width: 0;
  }
  .qqr-stat-label {
    font-size: 0.58rem;
    color: #4a6880;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    font-weight: 700;
    overflow-wrap: anywhere;
  }
  .qqr-stat-val {
    font-size: 0.94rem;
    font-weight: 800;
    color: #d8eaf8;
    letter-spacing: 0.02em;
  }

  /* ── Inline issues ───────────────────────────────────────────────────────── */
  .qqr-issues {
    margin-top: 8px;
    display: flex;
    flex-direction: column;
    gap: 5px;
  }
  .qqr-issue {
    display: flex;
    align-items: center;
    gap: 7px;
    padding: 5px 9px;
    background: rgba(0,0,0,0.22);
    border-left: 3px solid;
    border-radius: 0 5px 5px 0;
  }
  .qqr-issue-dot {
    width: 5px;
    height: 5px;
    border-radius: 50%;
    flex-shrink: 0;
  }
  .qqr-issue-text {
    font-size: 0.77rem;
    color: #c0cdd8;
    line-height: 1.3;
  }
  .qqr-more-hint {
    background: none;
    border: none;
    padding: 3px 1px;
    font-size: 0.72rem;
    color: rgba(0,224,255,0.45);
    cursor: pointer;
    text-align: left;
    font-family: inherit;
    transition: color 0.15s;
  }
  .qqr-more-hint:hover {
    color: rgba(0,224,255,0.8);
  }

  /* ── Expanded details ────────────────────────────────────────────────────── */
  .qqr-details {
    margin-top: 10px;
    padding-top: 10px;
    border-top: 1px solid rgba(255,255,255,0.07);
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .qqr-bars {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .qqr-bar-row {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .qqr-bar-label {
    font-size: 0.66rem;
    color: #4a6880;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    font-weight: 700;
    width: 54px;
    flex-shrink: 0;
  }
  .qqr-bar-track {
    flex: 1;
    height: 4px;
    background: rgba(255,255,255,0.07);
    border-radius: 2px;
    overflow: hidden;
  }
  .qqr-bar-fill {
    height: 100%;
    border-radius: 2px;
    transition: width 300ms ease;
  }
  .qqr-bar-pct {
    font-size: 0.68rem;
    font-weight: 700;
    color: #4a6880;
    width: 26px;
    text-align: right;
    flex-shrink: 0;
  }

  .qqr-all-issues {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .qqr-full-issue {
    padding: 8px 10px;
    background: rgba(0,0,0,0.22);
    border-left: 3px solid;
    border-radius: 0 6px 6px 0;
  }
  .qqr-issue-title {
    font-size: 0.8rem;
    color: #cddae8;
    font-weight: 700;
    display: block;
    margin-bottom: 3px;
  }
  .qqr-issue-msg {
    margin: 0 0 4px;
    font-size: 0.75rem;
    color: #5a7898;
    line-height: 1.4;
  }
  .qqr-issue-rec {
    margin: 0;
    font-size: 0.72rem;
    color: #7ea8c0;
    font-weight: 600;
  }

  @media (max-width: 720px) {
    .qqr-main {
      grid-template-columns: 1fr;
    }

    .qqr-stats {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
</style>
