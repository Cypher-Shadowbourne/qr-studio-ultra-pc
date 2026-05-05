<script lang="ts">
  import { createEventDispatcher } from 'svelte';
  import { fade, fly } from 'svelte/transition';
  import { normalizeBrandKit, type BrandKit } from '$lib/data/defaultBrandKits';

  export let open = false;
  export let currentDesign: Partial<BrandKit> = {};

  const dispatch = createEventDispatcher();

  let brandName = "";
  let brandNotes = "";
  let includeLogo = true;
  let wasOpen = false;

  $: if (open && !wasOpen) {
    brandName = "";
    brandNotes = "";
    includeLogo = !!currentDesign.logoDataUrl;
  }
  $: wasOpen = open;

  function handleSave() {
    if (!brandName.trim()) return;

    const snapshot = currentDesign.designSnapshot && typeof currentDesign.designSnapshot === 'object'
      ? { ...(currentDesign.designSnapshot as Record<string, any>) }
      : undefined;
    if (snapshot && !includeLogo) {
      snapshot.logoBase64 = "";
      snapshot.logoName = "";
      snapshot.logoTrimmedWidth = 200;
      snapshot.logoTrimmedHeight = 200;
      snapshot.centerOverlayMode = "none";
    }

    const newKit: BrandKit = normalizeBrandKit({
      id: crypto.randomUUID(),
      name: brandName,
      category: 'Premium',
      description: brandNotes || 'Custom saved Brand Kit',
      notes: brandNotes,
      primaryColor: currentDesign.primaryColor || "#000000",
      secondaryColor: currentDesign.secondaryColor || "#000000",
      accentColor: currentDesign.accentColor || "#000000",
      fourthColor: currentDesign.fourthColor,
      backgroundColor: currentDesign.backgroundColor || "#ffffff",
      gradientPresetId: currentDesign.gradientPresetId,
      fillMode: currentDesign.fillMode,
      mainShape: currentDesign.mainShape,
      bgShape: currentDesign.bgShape,
      eyeShape: currentDesign.eyeShape,
      eyeOuterColor: currentDesign.eyeOuterColor,
      eyeInnerColor: currentDesign.eyeInnerColor,
      ringStyle: currentDesign.ringStyle,
      ringGlowMode: currentDesign.ringGlowMode,
      ringGlowColorSource: currentDesign.ringGlowColorSource,
      centerOverlayStyle: currentDesign.centerOverlayStyle,
      centerOverlayColorMode: currentDesign.centerOverlayColorMode,
      frameEnabled: currentDesign.frameEnabled,
      frameTextTop: currentDesign.frameTextTop,
      frameTextBottom: currentDesign.frameTextBottom,
      frameTextMode: currentDesign.frameTextMode,
      eccMode: currentDesign.eccMode,
      manualEccLevel: currentDesign.manualEccLevel,
      errorCorrection: currentDesign.errorCorrection,
      exportFormat: currentDesign.exportFormat,
      printSizeMm: currentDesign.printSizeMm,
      logoDataUrl: includeLogo ? currentDesign.logoDataUrl : undefined,
      centerLogoDataUrl: includeLogo ? currentDesign.logoDataUrl : undefined,
      designSnapshot: snapshot,
      scannabilityRisk: 'low',
      recommendedUse: 'Custom saved Brand Kit',
      tags: ['Custom'],
      builtIn: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });

    dispatch('save', newKit);
    close();
  }

  function close() {
    dispatch('close');
  }

  function handleKeydown(e: KeyboardEvent) {
    if (e.key === 'Escape') close();
  }
</script>

{#if open}
  <div
    class="modal-overlay"
    on:click|self={close}
    on:keydown={handleKeydown}
    role="button"
    tabindex="-1"
    transition:fade={{ duration: 200 }}
  >
    <div
      class="modal-content"
      role="dialog"
      aria-modal="true"
      aria-labelledby="save-brand-kit-title"
      transition:fly={{ y: 20, duration: 300 }}
    >
      <div class="modal-header">
        <h2 id="save-brand-kit-title">Save Brand Kit</h2>
        <button type="button" class="close-btn" on:click={close} aria-label="Close">
          &times;
        </button>
      </div>

      <div class="modal-body">
        <div class="form-group">
          <label for="brand-name">Brand Name</label>
          <input
            id="brand-name"
            type="text"
            bind:value={brandName}
            placeholder="e.g. My Business"
            maxlength="50"
          />
        </div>

        <div class="form-group">
          <label for="brand-notes">Notes (Optional)</label>
          <textarea
            id="brand-notes"
            bind:value={brandNotes}
            placeholder="Style guide notes..."
            rows="3"
          ></textarea>
        </div>

        <div class="preview-strip">
          <div class="color-box" style:background-color={currentDesign.primaryColor} title="Primary"></div>
          <div class="color-box" style:background-color={currentDesign.secondaryColor} title="Secondary"></div>
          <div class="color-box" style:background-color={currentDesign.accentColor} title="Accent"></div>
          <div class="color-box" style:background-color={currentDesign.backgroundColor} title="Background" style:border="1px solid #ddd"></div>
        </div>

        {#if currentDesign.logoDataUrl}
          <div class="checkbox-group">
            <input type="checkbox" id="include-logo" bind:checked={includeLogo} />
            <label for="include-logo">Include current logo in Brand Kit</label>
          </div>
        {/if}
      </div>

      <div class="modal-footer">
        <button type="button" class="btn-secondary" on:click={close}>Cancel</button>
        <button
          type="button"
          class="btn-primary"
          on:click={handleSave}
          disabled={!brandName.trim()}
        >
          Save Brand Kit
        </button>
      </div>
    </div>
  </div>
{/if}

<style>
  .modal-overlay {
    position: fixed;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    background: rgba(0, 0, 0, 0.7);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 2000;
  }

  .modal-content {
    background: #1f2937;
    color: white;
    width: 90%;
    max-width: 450px;
    border-radius: 12px;
    box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.5);
    overflow: hidden;
  }

  .modal-header {
    padding: 1.25rem;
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
    background: transparent;
    border: none;
    color: #9ca3af;
    font-size: 1.5rem;
    cursor: pointer;
  }

  .modal-body {
    padding: 1.5rem;
  }

  .form-group {
    margin-bottom: 1.25rem;
  }

  .form-group label {
    display: block;
    margin-bottom: 0.5rem;
    font-size: 0.875rem;
    font-weight: 500;
    color: #d1d5db;
  }

  .form-group input, .form-group textarea {
    width: 100%;
    padding: 0.625rem;
    background: #111827;
    border: 1px solid #374151;
    border-radius: 6px;
    color: white;
    font-size: 0.875rem;
  }

  .form-group input:focus, .form-group textarea:focus {
    outline: none;
    border-color: #6366f1;
    box-shadow: 0 0 0 2px rgba(99, 102, 241, 0.2);
  }

  .preview-strip {
    display: flex;
    gap: 0.5rem;
    margin-bottom: 1.25rem;
  }

  .color-box {
    width: 32px;
    height: 32px;
    border-radius: 6px;
  }

  .checkbox-group {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    font-size: 0.875rem;
    color: #d1d5db;
  }

  .checkbox-group input {
    width: auto;
  }

  .modal-footer {
    padding: 1.25rem;
    background: #111827;
    display: flex;
    justify-content: flex-end;
    gap: 0.75rem;
  }

  .btn-primary {
    background: #6366f1;
    color: white;
    border: none;
    padding: 0.625rem 1.25rem;
    border-radius: 6px;
    font-weight: 600;
    cursor: pointer;
    transition: background 0.2s;
  }

  .btn-primary:hover:not(:disabled) {
    background: #4f46e5;
  }

  .btn-primary:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  .btn-secondary {
    background: #374151;
    color: #d1d5db;
    border: none;
    padding: 0.625rem 1.25rem;
    border-radius: 6px;
    font-weight: 600;
    cursor: pointer;
  }

  .btn-secondary:hover {
    background: #4b5563;
  }
</style>
