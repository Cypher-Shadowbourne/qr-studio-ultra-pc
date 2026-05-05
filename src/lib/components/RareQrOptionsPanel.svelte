<script lang="ts">
  import { versionOptions, quietZoneOptions } from "$lib/data/rareQrOptions";

  let {
    versionLock = $bindable("auto"),
    quietZone = $bindable("auto"),
    density = "Low",
    versionWarning = ""
  } = $props();
</script>

<div class="rare-options-panel glass-panel">
  <div class="panel-header">
    <span class="panel-title">Advanced Encoding</span>
    <div class="density-badge" class:high={density === 'High' || density === 'Extreme'}>
      Density: {density}
    </div>
  </div>

  <div class="options-grid">
    <div class="option-field">
      <label for="version-lock">QR Version Lock</label>
      <select id="version-lock" bind:value={versionLock} class="cyber-select">
        {#each versionOptions as option}
          <option value={option.value}>{option.label}</option>
        {/each}
      </select>
      {#if versionWarning}
        <div class="warning-text">{versionWarning}</div>
      {/if}
    </div>

    <div class="option-field">
      <label for="quiet-zone">Quiet Zone</label>
      <select id="quiet-zone" bind:value={quietZone} class="cyber-select">
        {#each quietZoneOptions as option}
          <option value={option.value}>{option.label}</option>
        {/each}
      </select>
      <div class="helper-text">
        {quietZoneOptions.find(o => o.value === quietZone)?.description || ""}
      </div>
    </div>
  </div>
</div>

<style>
  .rare-options-panel {
    padding: 0.75rem;
    border-radius: 8px;
    background: rgba(15, 15, 25, 0.4);
    border: 1px solid rgba(0, 224, 255, 0.15);
    margin-top: 0.5rem;
  }

  .panel-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 0.75rem;
  }

  .panel-title {
    font-size: 0.75rem;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: rgba(0, 224, 255, 0.8);
  }

  .density-badge {
    font-size: 0.7rem;
    padding: 2px 6px;
    border-radius: 4px;
    background: rgba(0, 224, 255, 0.1);
    color: #00e0ff;
    border: 1px solid rgba(0, 224, 255, 0.3);
  }

  .density-badge.high {
    color: #ff00aa;
    border-color: rgba(255, 0, 170, 0.3);
    background: rgba(255, 0, 170, 0.1);
  }

  .options-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.75rem;
  }

  .option-field {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
  }

  label {
    font-size: 0.7rem;
    color: rgba(255, 255, 255, 0.6);
  }

  .cyber-select {
    background: rgba(0, 0, 0, 0.3);
    border: 1px solid rgba(0, 224, 255, 0.2);
    color: #fff;
    font-size: 0.75rem;
    padding: 4px 8px;
    border-radius: 4px;
    outline: none;
    cursor: pointer;
    height: 32px;
  }

  .cyber-select:focus {
    border-color: #00e0ff;
    box-shadow: 0 0 8px rgba(0, 224, 255, 0.2);
  }

  .helper-text {
    font-size: 0.65rem;
    color: rgba(255, 255, 255, 0.4);
    margin-top: 2px;
  }

  .warning-text {
    font-size: 0.65rem;
    color: #ffaa00;
    margin-top: 2px;
  }
</style>
