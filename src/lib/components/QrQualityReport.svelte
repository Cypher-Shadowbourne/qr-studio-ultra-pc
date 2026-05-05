<script lang="ts">
  import type { QrQualityReport, QualityIssue } from "../quality/qrQualityReport";
  import { slide } from "svelte/transition";

  export let report: QrQualityReport;
  
  let showDetails = false;

  const levelColors = {
    excellent: "#10b981",
    good: "#3b82f6",
    risky: "#f59e0b",
    poor: "#ef4444"
  };

  const severityColors = {
    info: "#3b82f6",
    warning: "#f59e0b",
    danger: "#ef4444"
  };

  const severityIcons = {
    info: "ℹ️",
    warning: "⚠️",
    danger: "🚫"
  };
</script>

<div class="quality-report-card">
  <div class="report-header" on:click={() => showDetails = !showDetails} role="button" tabindex="0" on:keydown={(e) => e.key === 'Enter' && (showDetails = !showDetails)}>
    <div class="score-circle" style="border-color: {levelColors[report.level]}">
      <span class="score-value">{report.score}</span>
    </div>
    <div class="report-title-area">
      <div class="report-label">Quality: <span style="color: {levelColors[report.level]}; font-weight: bold;">{report.level.toUpperCase()}</span></div>
      <div class="ecc-recommendation">Recommended ECC: <strong>{report.recommendedErrorCorrection}</strong></div>
    </div>
    <div class="expand-icon">{showDetails ? '−' : '+'}</div>
  </div>

  {#if report.issues.length > 0}
    <div class="top-issues">
      {#each report.issues.slice(0, 2) as issue}
        <div class="compact-issue" style="border-left-color: {severityColors[issue.severity]}">
          <span class="issue-icon">{severityIcons[issue.severity]}</span>
          <span class="issue-text">{issue.title}</span>
        </div>
      {/each}
      {#if report.issues.length > 2 && !showDetails}
        <div class="more-issues-hint">+{report.issues.length - 2} more issues. Click to expand.</div>
      {/if}
    </div>
  {/if}

  {#if showDetails}
    <div class="report-details" transition:slide>
      <div class="detail-grid">
        <div class="detail-item">
          <span class="detail-label">Contrast</span>
          <div class="detail-bar"><span style="width: {report.contrastScore}%; background: {report.contrastScore > 70 ? '#10b981' : '#f59e0b'}"></span></div>
        </div>
        <div class="detail-item">
          <span class="detail-label">Logo Risk</span>
          <div class="detail-bar"><span style="width: {report.logoRiskScore}%; background: {report.logoRiskScore > 70 ? '#10b981' : '#f59e0b'}"></span></div>
        </div>
        <div class="detail-item">
          <span class="detail-label">Density</span>
          <div class="detail-bar"><span style="width: {report.densityScore}%; background: {report.densityScore > 70 ? '#10b981' : '#f59e0b'}"></span></div>
        </div>
      </div>

      <div class="all-issues">
        {#each report.issues as issue}
          <div class="full-issue" style="border-left-color: {severityColors[issue.severity]}">
            <div class="issue-head">
              <strong>{issue.title}</strong>
            </div>
            <p class="issue-msg">{issue.message}</p>
            {#if issue.recommendation}
              <p class="issue-rec">💡 {issue.recommendation}</p>
            {/if}
          </div>
        {/each}
      </div>
    </div>
  {/if}
</div>

<style>
  .quality-report-card {
    background: white;
    border-radius: 8px;
    padding: 12px;
    box-shadow: 0 2px 4px rgba(0,0,0,0.05);
    margin-top: 10px;
    border: 1px solid #e5e7eb;
    font-size: 0.85rem;
  }

  .report-header {
    display: flex;
    align-items: center;
    gap: 12px;
    cursor: pointer;
    user-select: none;
  }

  .score-circle {
    width: 40px;
    height: 40px;
    border-radius: 50%;
    border: 3px solid;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }

  .score-value {
    font-weight: 800;
    font-size: 1.1rem;
  }

  .report-title-area {
    flex-grow: 1;
  }

  .report-label {
    font-size: 0.9rem;
    margin-bottom: 2px;
  }

  .ecc-recommendation {
    font-size: 0.75rem;
    color: #6b7280;
  }

  .expand-icon {
    font-size: 1.2rem;
    color: #9ca3af;
    font-weight: bold;
    width: 20px;
    text-align: center;
  }

  .top-issues {
    margin-top: 10px;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .compact-issue {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 4px 8px;
    background: #f9fafb;
    border-left: 3px solid;
    border-radius: 0 4px 4px 0;
  }

  .issue-icon {
    font-size: 0.9rem;
  }

  .issue-text {
    font-weight: 500;
    color: #374151;
  }

  .more-issues-hint {
    font-size: 0.75rem;
    color: #6b7280;
    text-align: center;
    padding-top: 4px;
  }

  .report-details {
    margin-top: 15px;
    padding-top: 15px;
    border-top: 1px dashed #e5e7eb;
  }

  .detail-grid {
    display: grid;
    grid-template-columns: 1fr 1fr 1fr;
    gap: 10px;
    margin-bottom: 15px;
  }

  .detail-item {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .detail-label {
    font-size: 0.7rem;
    color: #6b7280;
    text-transform: uppercase;
    font-weight: 600;
  }

  .detail-bar {
    height: 4px;
    background: #e5e7eb;
    border-radius: 2px;
    overflow: hidden;
  }

  .detail-bar span {
    display: block;
    height: 100%;
    border-radius: 2px;
  }

  .all-issues {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .full-issue {
    padding: 8px 12px;
    background: #f9fafb;
    border-left: 4px solid;
    border-radius: 0 6px 6px 0;
  }

  .issue-msg {
    margin: 4px 0;
    color: #4b5563;
    line-height: 1.4;
  }

  .issue-rec {
    margin: 4px 0 0;
    font-size: 0.8rem;
    color: #111827;
    font-weight: 600;
  }
</style>
