<script lang="ts">
  import type { QrQualityReport } from "../quality/qrQualityReport";
  import { fade, fly } from "svelte/transition";

  export let open = false;
  export let qrImageDataUrl: string;
  export let payload: string;
  export let qualityReport: QrQualityReport | null = null;
  export let currentTitle = "";
  
  // Design settings passed for frame/title rendering in preview
  export let designSettings = {
    showTitle: true,
    showPayload: true,
    showFrame: true,
    frameColor: "#000000"
  };

  export let onClose: () => void;
  export let onPrint: (printSettings: any) => void;

  let printQrSize = 50;
  let printUnit: 'mm' | 'in' = 'mm';
  let printLayoutMode: 'single' | 'stickers' | 'cards' | 'labels' = 'single';

  const sizePresets = [
    { label: "Small Label", value: 25, unit: 'mm' },
    { label: "Product Label", value: 40, unit: 'mm' },
    { label: "Standard", value: 50, unit: 'mm' },
    { label: "Poster/Flyer", value: 100, unit: 'mm' }
  ];

  const layoutModes = [
    { id: 'single', label: 'Single QR' },
    { id: 'stickers', label: 'Sticker Sheet' },
    { id: 'cards', label: 'Business Card' },
    { id: 'labels', label: 'Product Labels' }
  ];

  function applyPreset(preset: typeof sizePresets[0]) {
    printQrSize = preset.value;
    printUnit = preset.unit as any;
  }

  function handleKeydown(e: KeyboardEvent) {
    if (e.key === "Escape") {
      onClose();
    }
  }

  $: recommendedSize = qualityReport && qualityReport.densityScore < 70 ? 30 : 20;
  $: sizeWarning = printUnit === 'mm' ? printQrSize < recommendedSize : (printQrSize * 25.4) < recommendedSize;

  function handlePrint() {
    onPrint({
      size: printQrSize,
      unit: printUnit,
      layoutMode: printLayoutMode,
      title: currentTitle,
      showTitle: designSettings.showTitle,
      showPayload: designSettings.showPayload,
      showFrame: designSettings.showFrame
    });
  }
</script>

<svelte:window on:keydown={handleKeydown} />

{#if open}
  <div class="print-modal-backdrop" in:fade={{ duration: 200 }} out:fade={{ duration: 150 }}>
    <div 
      class="print-modal" 
      role="dialog" 
      aria-modal="true" 
      aria-labelledby="print-modal-title"
      in:fly={{ y: 30, duration: 400 }}
    >
      <div class="modal-header">
        <h2 id="print-modal-title">Print Production</h2>
        <button class="close-btn" type="button" on:click={onClose} aria-label="Close modal">×</button>
      </div>

      <div class="modal-content">
        <!-- Left: Preview -->
        <div class="preview-section">
          <div class="print-card-wrapper" style="background: #e5e7eb; padding: 40px; border-radius: 8px; display: flex; justify-content: center;">
             <div class="print-preview-card" id="printable-area">
                {#if designSettings.showTitle && currentTitle}
                  <h3 class="preview-title">{currentTitle}</h3>
                {/if}
                
                <div class="qr-container" style="width: {printQrSize}{printUnit}; height: {printQrSize}{printUnit};">
                  <img src={qrImageDataUrl} alt="QR Code Preview" style="width: 100%; height: 100%;" />
                  <div class="quiet-zone-guide"></div>
                </div>

                {#if designSettings.showPayload && payload}
                  <p class="preview-payload">{payload}</p>
                {/if}

                {#if designSettings.showFrame}
                  <div class="preview-frame" style="border-color: {designSettings.frameColor}"></div>
                {/if}
             </div>
          </div>
          <div class="preview-meta">
            <span>Mode: {layoutModes.find(m => m.id === printLayoutMode)?.label}</span>
            <span>Size: {printQrSize}{printUnit}</span>
          </div>
        </div>

        <!-- Right: Controls -->
        <div class="controls-section">
          <div class="control-group">
            <label class="section-label" for="print-size-input">Physical Size</label>
            <div class="size-input-row">
              <input id="print-size-input" type="number" bind:value={printQrSize} min="10" max="500" step="1" />
              <select bind:value={printUnit} aria-label="Size unit">
                <option value="mm">mm</option>
                <option value="in">in</option>
              </select>
            </div>
            <div class="presets-grid">
              {#each sizePresets as preset}
                <button 
                  type="button" 
                  class="preset-btn" 
                  on:click={() => applyPreset(preset)}
                >
                  {preset.label} ({preset.value}{preset.unit})
                </button>
              {/each}
            </div>
          </div>

          <div class="control-group">
            <label class="section-label" for="layout-mode-select">Layout Mode</label>
            <select id="layout-mode-select" bind:value={printLayoutMode} class="full-width-select">
              {#each layoutModes as mode}
                <option value={mode.id}>{mode.label}</option>
              {/each}
            </select>
          </div>

          <div class="control-group quality-guidance">
            <span class="section-label">Print Quality & Guidance</span>
            {#if qualityReport}
              <div class="quality-mini-stat">
                <span class="stat-label">Quality Score:</span>
                <span class="stat-value" style="color: {qualityReport.score > 80 ? '#10b981' : '#f59e0b'}">
                  {qualityReport.score}/100 ({qualityReport.level.toUpperCase()})
                </span>
              </div>
              
              <div class="guidance-box">
                <div class="guidance-item">
                  <strong>DPI:</strong> 300+ Recommended
                </div>
                <div class="guidance-item">
                  <strong>Min Size:</strong> {recommendedSize}mm
                </div>
                
                {#if sizeWarning}
                  <div class="warning-alert">
                    ⚠️ QR may be too dense for this size.
                  </div>
                {/if}

                {#each qualityReport.issues.filter(i => i.severity === 'danger' || i.severity === 'warning').slice(0, 2) as issue}
                  <div class="warning-alert">
                    ⚠️ {issue.title}
                  </div>
                {/each}
              </div>
            {:else}
              <p class="sub-note">No quality data available.</p>
            {/if}
          </div>

          <div class="modal-footer">
            <button class="footer-btn cancel" type="button" on:click={onClose}>Cancel</button>
            <button class="footer-btn print" type="button" on:click={handlePrint}>Print Now</button>
          </div>
        </div>
      </div>
    </div>
  </div>
{/if}

<style>
  .print-modal-backdrop {
    position: fixed;
    top: 0;
    left: 0;
    width: 100vw;
    height: 100vh;
    background: rgba(0, 0, 0, 0.7);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 2000;
    backdrop-filter: blur(4px);
  }

  .print-modal {
    background: #1f2937;
    width: 900px;
    max-width: 95vw;
    max-height: 90vh;
    border-radius: 12px;
    box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.5);
    display: flex;
    flex-direction: column;
    color: white;
    overflow: hidden;
  }

  .modal-header {
    padding: 16px 24px;
    border-bottom: 1px solid #374151;
    display: flex;
    justify-content: space-between;
    align-items: center;
  }

  .modal-header h2 {
    margin: 0;
    font-size: 1.25rem;
    font-weight: 600;
  }

  .close-btn {
    background: none;
    border: none;
    color: #9ca3af;
    font-size: 1.5rem;
    cursor: pointer;
    padding: 4px;
  }

  .modal-content {
    display: grid;
    grid-template-columns: 1fr 340px;
    flex-grow: 1;
    overflow: hidden;
  }

  .preview-section {
    background: #111827;
    padding: 24px;
    display: flex;
    flex-direction: column;
    align-items: center;
    overflow-y: auto;
  }

  .print-preview-card {
    background: white;
    color: black;
    padding: 30px;
    box-shadow: 0 10px 15px -3px rgba(0, 0, 0, 0.1);
    display: flex;
    flex-direction: column;
    align-items: center;
    position: relative;
    min-width: 200px;
  }

  .preview-title {
    margin: 0 0 15px 0;
    font-size: 1.2rem;
    text-align: center;
    font-family: sans-serif;
  }

  .preview-payload {
    margin: 15px 0 0 0;
    font-size: 0.8rem;
    color: #4b5563;
    text-align: center;
    max-width: 250px;
    word-break: break-all;
  }

  .qr-container {
    position: relative;
    background: white;
  }

  .quiet-zone-guide {
    position: absolute;
    top: -4px;
    left: -4px;
    right: -4px;
    bottom: -4px;
    border: 1px dashed #ccc;
    pointer-events: none;
  }

  .preview-meta {
    margin-top: 16px;
    display: flex;
    gap: 16px;
    font-size: 0.85rem;
    color: #9ca3af;
  }

  .controls-section {
    padding: 24px;
    border-left: 1px solid #374151;
    display: flex;
    flex-direction: column;
    gap: 24px;
    overflow-y: auto;
  }

  .control-group {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .section-label {
    font-size: 0.75rem;
    font-weight: 700;
    text-transform: uppercase;
    color: #9ca3af;
    letter-spacing: 0.05em;
  }

  .size-input-row {
    display: flex;
    gap: 8px;
  }

  .size-input-row input {
    flex-grow: 1;
    background: #374151;
    border: 1px solid #4b5563;
    color: white;
    padding: 8px;
    border-radius: 6px;
  }

  .size-input-row select {
    background: #374151;
    border: 1px solid #4b5563;
    color: white;
    padding: 8px;
    border-radius: 6px;
  }

  .full-width-select {
    background: #374151;
    border: 1px solid #4b5563;
    color: white;
    padding: 8px;
    border-radius: 6px;
  }

  .presets-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
  }

  .preset-btn {
    background: #374151;
    border: 1px solid transparent;
    color: #d1d5db;
    padding: 6px 8px;
    border-radius: 4px;
    font-size: 0.75rem;
    cursor: pointer;
    text-align: left;
    transition: all 0.2s;
  }

  .preset-btn:hover {
    background: #4b5563;
    color: white;
  }

  .quality-mini-stat {
    display: flex;
    justify-content: space-between;
    font-size: 0.85rem;
    padding: 8px;
    background: #111827;
    border-radius: 6px;
  }

  .guidance-box {
    background: #111827;
    border-radius: 6px;
    padding: 12px;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .guidance-item {
    font-size: 0.8rem;
    color: #d1d5db;
  }

  .warning-alert {
    font-size: 0.75rem;
    color: #f59e0b;
    background: rgba(245, 158, 11, 0.1);
    padding: 6px;
    border-radius: 4px;
    border-left: 3px solid #f59e0b;
  }

  .modal-footer {
    margin-top: auto;
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 12px;
    padding-top: 16px;
  }

  .footer-btn {
    padding: 10px;
    border-radius: 6px;
    font-weight: 600;
    cursor: pointer;
    border: none;
    transition: background 0.2s;
  }

  .footer-btn.cancel {
    background: #374151;
    color: white;
  }

  .footer-btn.cancel:hover {
    background: #4b5563;
  }

  .footer-btn.print {
    background: #3b82f6;
    color: white;
  }

  .footer-btn.print:hover {
    background: #2563eb;
  }

  @media print {
    :global(body > *:not(#printable-area)) {
      display: none !important;
    }
    #printable-area {
      position: absolute;
      top: 0;
      left: 0;
      margin: 0;
      padding: 0;
      box-shadow: none;
    }
  }
</style>
