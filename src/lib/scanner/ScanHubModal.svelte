<script lang="ts">
  import { onMount, onDestroy, createEventDispatcher, tick } from 'svelte';
  import { fade, scale } from 'svelte/transition';
  import { BrowserMultiFormatReader } from '@zxing/library';
  import { zxingDecoder } from './zxingDecoder';
  import { decodeImageFile } from './fileScanner';
  import { listScannerDevices, scanFromDevice } from './scannerDeviceClient';
  import type { ScanSource, ScanResult, ScannerDevice, ScanOptions } from './types';

  const dispatch = createEventDispatcher<{
    close: void;
    result: ScanResult;
  }>();

  let activeTab: ScanSource = 'camera';
  let videoElement: HTMLVideoElement;
  let scannerControls: any | undefined;
  let cameras: any[] = [];
  let selectedCameraId: string = '';
  let cameraError: string = '';
  let cameraLoading: boolean = false;

  let selectedFile: File | null = null;
  let filePreviewUrl: string | null = null;
  let fileResult: string | null = null;
  let fileError: string | null = null;

  let scannerDevices: ScannerDevice[] = [];
  let selectedDeviceId: string = '';
  let scannerOptions: ScanOptions = {
    deviceId: '',
    source: 'Flatbed',
    resolution: 200,
    colorMode: 'Color',
    driver: 'twain'
  };
  let scannerLoading: boolean = false;
  let scannerStatus: string = '';
  let scannerError: string = '';
  let scanResult: ScanResult | null = null;
  let scanError: string = '';
  let scanStatus: string = '';

  onMount(async () => {
    if (activeTab === 'camera') {
      await initCamera();
    }
  });

  onDestroy(() => {
    stopCamera();
    if (filePreviewUrl) URL.revokeObjectURL(filePreviewUrl);
  });

  async function switchTab(tab: ScanSource) {
    if (activeTab === tab) return;
    
    // Cleanup old tab
    if (activeTab === 'camera') stopCamera();
    
    activeTab = tab;
    scanResult = null;
    scanError = '';
    scanStatus = '';
    
    // Init new tab
    if (activeTab === 'camera') {
      await tick();
      await initCamera();
    } else if (activeTab === 'scanner') {
      await refreshScannerDevices();
    }
  }

  // --- CAMERA LOGIC ---
  async function initCamera() {
    cameraError = '';
    cameraLoading = true;
    try {
      const reader = new BrowserMultiFormatReader();
      cameras = await reader.listVideoInputDevices();
      
      if (cameras.length === 0) {
        cameraError = "No cameras found.";
        return;
      }

      if (!selectedCameraId && cameras.length > 0) {
        selectedCameraId = cameras[0].deviceId;
      }

      await startScanning();
    } catch (e: any) {
      console.error(e);
      cameraError = "Could not access camera: " + (e.message || e);
    } finally {
      cameraLoading = false;
    }
  }

  async function startScanning() {
    stopCamera();
    cameraError = '';
    try {
      scannerControls = await zxingDecoder.decodeFromVideoElement(videoElement, selectedCameraId, (result) => {
        handleScanSuccess(result.text, result.format, 'camera');
      });
    } catch (e: any) {
      cameraError = "Failed to start camera stream: " + (e.message || e);
    }
  }

  function stopCamera() {
    if (scannerControls) {
      scannerControls.stop();
      scannerControls = undefined;
    }
    zxingDecoder.stopContinuousDecode();
  }

  function handleScanSuccess(text: string, format: string | undefined, source: ScanSource) {
    if (source === 'camera') {
      stopCamera();
    }
    
    scanResult = {
      text,
      format,
      source,
      timestamp: Date.now()
    };
    
    scanError = '';
    scanStatus = '';
  }

  // --- FILE LOGIC ---
  async function handleFileChange(event: Event) {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files[0]) {
      selectedFile = input.files[0];
      scanError = '';
      scanResult = null;
      
      if (filePreviewUrl) URL.revokeObjectURL(filePreviewUrl);
      filePreviewUrl = URL.createObjectURL(selectedFile);
      
      try {
        const result = await decodeImageFile(selectedFile);
        handleScanSuccess(result.text, result.format, 'file');
      } catch (e: any) {
        scanError = "No QR or barcode found in this image.";
      }
    }
  }

  // --- SCANNER DEVICE LOGIC ---
  async function refreshScannerDevices() {
    scannerLoading = true;
    scanError = '';
    try {
      scannerDevices = await listScannerDevices();
      if (scannerDevices.length > 0) {
        if (!selectedDeviceId || !scannerDevices.find(d => d.id === selectedDeviceId)) {
          selectedDeviceId = scannerDevices[0].id;
          scannerOptions.driver = scannerDevices[0].driver || 'twain';
        }
      }
    } catch (e: any) {
      scanError = "Failed to list scanners: " + e.toString();
    } finally {
      scannerLoading = false;
    }
  }

  function handleDeviceChange() {
    const device = scannerDevices.find(d => d.id === selectedDeviceId);
    if (device) {
      scannerOptions.driver = device.driver || 'twain';
    }
  }

  async function startDeviceScan() {
    if (!selectedDeviceId) return;
    scannerLoading = true;
    scanStatus = 'Connecting to scanner...';
    scanError = '';
    scanResult = null;
    
    try {
      const result = await scanFromDevice({
        ...scannerOptions,
        deviceId: selectedDeviceId
      });
      handleScanSuccess(result, 'SCANNER', 'scanner');
    } catch (e: any) {
      scanError = e.toString();
    } finally {
      scannerLoading = false;
      scanStatus = '';
    }
  }

  // --- ACTIONS ---
  function useAsData(text: string) {
    if (!scanResult) return;
    dispatch('result', { ...scanResult, saveToHistory: false });
  }

  function sendToDecrypt(text: string) {
    if (!scanResult) return;
    dispatch('result', { ...scanResult, imagePath: 'DECRYPT_TARGET', saveToHistory: false });
  }

  function saveToHistoryAction() {
    if (!scanResult) return;
    dispatch('result', { ...scanResult, saveToHistory: true });
    // Keep modal open but maybe show a "Saved" indicator
    scanStatus = "Result saved to history.";
  }

  function copyResult(text: string) {
    navigator.clipboard.writeText(text);
    scanStatus = "Copied to clipboard.";
    setTimeout(() => { if (scanStatus === "Copied to clipboard.") scanStatus = ""; }, 2000);
  }

  function scanAgain() {
    scanResult = null;
    scanError = '';
    scanStatus = '';
    selectedFile = null;
    if (filePreviewUrl) URL.revokeObjectURL(filePreviewUrl);
    filePreviewUrl = null;
    
    if (activeTab === 'camera') {
      startScanning();
    }
  }

  function looksEncryptedPayload(text: string): boolean {
    return text.trim().startsWith('QRU1:');
  }
</script>

<div class="modal-overlay" on:click|self={() => dispatch('close')} transition:fade={{ duration: 150 }}>
  <div class="scan-hub-modal" transition:scale={{ duration: 200, start: 0.95 }}>
    <div class="modal-header">
      <div class="header-main">
        <h3>Scan QR / Barcode</h3>
        <button class="close-icon-btn" on:click={() => dispatch('close')}>&times;</button>
      </div>
      
      <div class="tab-bar">
        <button class="tab-btn" class:active={activeTab === 'camera'} on:click={() => switchTab('camera')}>Camera</button>
        <button class="tab-btn" class:active={activeTab === 'file'} on:click={() => switchTab('file')}>Image File</button>
        <button class="tab-btn" class:active={activeTab === 'scanner'} on:click={() => switchTab('scanner')}>Scanner Device</button>
      </div>
    </div>

    <div class="modal-body">
      {#if scanResult}
        {@const res = scanResult}
        <div class="result-area" in:fade>
          <div class="result-meta-top">
            <span class="source-tag">{res.source.toUpperCase()}</span>
            {#if res.format}
              <span class="format-tag">{res.format}</span>
            {/if}
          </div>

          <h3>Decoded Result</h3>
          
          {#if looksEncryptedPayload(res.text)}
            <div class="encrypted-banner">
              <span class="lock-icon">🔒</span>
              Encrypted payload detected
            </div>
          {/if}

          <textarea readonly class="result-textarea">{res.text}</textarea>
          
          {#if scanStatus}
            <div class="status-toast">{scanStatus}</div>
          {/if}

          <div class="result-actions-grid">
            <button class="action-btn primary" on:click={() => useAsData(res.text)}>Use as QR Data</button>
            <button class="action-btn" class:emphasize={looksEncryptedPayload(res.text)} on:click={() => sendToDecrypt(res.text)}>Send to Decrypt</button>
            <button class="action-btn" on:click={() => copyResult(res.text)}>Copy Result</button>
            <button class="action-btn" on:click={saveToHistoryAction}>Save to History</button>
            <button class="action-btn secondary" on:click={scanAgain}>Scan Again</button>
            <button class="action-btn secondary" on:click={() => dispatch('close')}>Close</button>
          </div>
        </div>
      {:else}
        {#if activeTab === 'camera'}
          <div class="camera-container">
            <div class="video-wrapper">
              <video bind:this={videoElement} aria-label="Camera preview"></video>
              <div class="scan-frame">
                <div class="corner tl"></div>
                <div class="corner tr"></div>
                <div class="corner bl"></div>
                <div class="corner br"></div>
              </div>
              {#if cameraLoading}
                <div class="camera-status-overlay">Initializing camera...</div>
              {/if}
            </div>
            
            <div class="camera-controls">
              <div class="config-row">
                <label>Select Camera</label>
                <select bind:value={selectedCameraId} on:change={startScanning} disabled={cameras.length <= 1}>
                  {#each cameras as camera}
                    <option value={camera.deviceId}>{camera.label || `Camera ${camera.deviceId}`}</option>
                  {/each}
                </select>
              </div>
              {#if cameraError}
                <div class="error-msg">{cameraError}</div>
              {/if}
            </div>
          </div>
        {:else if activeTab === 'file'}
          <div class="file-container">
            {#if !selectedFile}
              <label class="file-dropzone">
                <input type="file" accept="image/*" on:change={handleFileChange} />
                <div class="dropzone-content">
                  <span class="upload-icon">📁</span>
                  <strong>Select an image file</strong>
                  <p>PNG, JPG, WEBP, BMP</p>
                </div>
              </label>
            {:else}
              <div class="file-preview-area">
                {#if filePreviewUrl}
                  <img src={filePreviewUrl} alt="Preview" class="image-preview" />
                {/if}
                {#if scanError}
                  <div class="error-msg">{scanError}</div>
                  <button class="retry-btn" on:click={scanAgain}>Try another file</button>
                {/if}
              </div>
            {/if}
          </div>
        {:else if activeTab === 'scanner'}
          <div class="scanner-container">
            <div class="scanner-config">
              <div class="config-row">
                <label>Device</label>
                <div class="input-with-action">
                  <select bind:value={selectedDeviceId} disabled={scannerLoading} on:change={handleDeviceChange}>
                    {#if scannerDevices.length === 0}
                      <option value="">No scanners found</option>
                    {:else}
                      {#each scannerDevices as device}
                        <option value={device.id}>{device.name} {device.driver ? `— ${device.driver.toUpperCase()}` : ''}</option>
                      {/each}
                    {/if}
                  </select>
                  <button class="refresh-btn" on:click={refreshScannerDevices} disabled={scannerLoading} title="Refresh Devices">↻</button>
                </div>
              </div>

              {#if scannerDevices.length === 0 && !scannerLoading}
                <div class="diagnostic-box">
                  <h4>No scanner device was found by QR Studio Ultra</h4>
                  <p>Epson Scan 2 can see your scanner, so the scanner driver works. QR Studio Ultra needs TWAIN/WIA scanner backend support enabled.</p>
                  <strong>Try:</strong>
                  <ul>
                    <li>Click <strong>Refresh Devices</strong>.</li>
                    <li>Make sure <strong>Epson Scan 2</strong> is closed.</li>
                    <li>Make sure the scanner is not busy.</li>
                    <li>Try USB connection for testing.</li>
                    <li>Install full Epson scanner driver if only print driver is installed.</li>
                  </ul>
                </div>
              {/if}

              <div class="config-grid">
                <div class="config-row">
                  <label>Source</label>
                  <select bind:value={scannerOptions.source} disabled={scannerLoading || scannerDevices.length === 0}>
                    <option value="Flatbed">Flatbed</option>
                    <option value="Feeder">Feeder</option>
                  </select>
                </div>
                <div class="config-row">
                  <label>Resolution</label>
                  <select bind:value={scannerOptions.resolution} disabled={scannerLoading || scannerDevices.length === 0}>
                    <option value={150}>150 DPI</option>
                    <option value={200}>200 DPI</option>
                    <option value={300}>300 DPI</option>
                    <option value={600}>600 DPI</option>
                  </select>
                </div>
                <div class="config-row">
                  <label>Color Mode</label>
                  <select bind:value={scannerOptions.colorMode} disabled={scannerLoading || scannerDevices.length === 0}>
                    <option value="Color">Color</option>
                    <option value="Grayscale">Grayscale</option>
                    <option value="BlackAndWhite">B&W</option>
                  </select>
                </div>
              </div>

              <button class="scan-btn primary" on:click={startDeviceScan} disabled={!selectedDeviceId || scannerLoading}>
                {scannerLoading ? 'Scanning...' : 'Scan Page'}
              </button>

              {#if scanStatus}
                <div class="scanner-status-msg">{scanStatus}</div>
              {/if}
              {#if scanError}
                <div class="error-msg">{scanError}</div>
              {/if}
            </div>
          </div>
        {/if}
      {/if}
    </div>

    <div class="modal-footer">
      <button class="cancel-btn" on:click={() => dispatch('close')}>Cancel</button>
    </div>
  </div>
</div>

<style>
  .modal-overlay {
    position: fixed;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    background: rgba(0, 0, 0, 0.75);
    backdrop-filter: blur(4px);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 10000;
  }

  .scan-hub-modal {
    background: #1a1e26;
    border: 1px solid #303a4b;
    border-radius: 12px;
    width: 500px;
    max-width: 95vw;
    max-height: 90vh;
    display: flex;
    flex-direction: column;
    box-shadow: 0 20px 50px rgba(0, 0, 0, 0.5);
    color: #e2e8f0;
    overflow: hidden;
  }

  .modal-header {
    padding: 16px 20px 0;
    border-bottom: 1px solid #2d3748;
  }

  .header-main {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 12px;
  }

  .header-main h3 {
    margin: 0;
    font-size: 1.2rem;
    font-weight: 700;
    color: #f7fbff;
  }

  .close-icon-btn {
    background: transparent;
    border: none;
    color: #94a3b8;
    font-size: 1.5rem;
    cursor: pointer;
    line-height: 1;
  }

  .tab-bar {
    display: flex;
    gap: 8px;
  }

  .tab-btn {
    background: transparent;
    border: none;
    padding: 8px 16px;
    color: #94a3b8;
    font-size: 0.9rem;
    font-weight: 600;
    cursor: pointer;
    border-bottom: 2px solid transparent;
    transition: all 0.2s;
  }

  .tab-btn.active {
    color: #3b82f6;
    border-bottom-color: #3b82f6;
  }

  .modal-body {
    padding: 20px;
    overflow-y: auto;
    flex: 1;
  }

  /* Camera Styles */
  .camera-container {
    display: flex;
    flex-direction: column;
    gap: 15px;
  }

  .video-wrapper {
    position: relative;
    width: 100%;
    aspect-ratio: 4/3;
    background: #000;
    border-radius: 8px;
    overflow: hidden;
  }

  video {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .scan-frame {
    position: absolute;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    width: 200px;
    height: 200px;
    pointer-events: none;
  }

  .corner {
    position: absolute;
    width: 20px;
    height: 20px;
    border: 3px solid #3b82f6;
  }

  .tl { top: 0; left: 0; border-right: none; border-bottom: none; }
  .tr { top: 0; right: 0; border-left: none; border-bottom: none; }
  .bl { bottom: 0; left: 0; border-right: none; border-top: none; }
  .br { bottom: 0; right: 0; border-left: none; border-top: none; }

  .camera-status-overlay {
    position: absolute;
    inset: 0;
    background: rgba(0,0,0,0.5);
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 0.9rem;
  }

  /* File Styles */
  .file-dropzone {
    display: block;
    border: 2px dashed #4a5568;
    border-radius: 8px;
    padding: 40px 20px;
    text-align: center;
    cursor: pointer;
    transition: border-color 0.2s;
  }

  .file-dropzone:hover {
    border-color: #3b82f6;
  }

  .file-dropzone input {
    display: none;
  }

  .dropzone-content {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
  }

  .upload-icon {
    font-size: 2rem;
  }

  .file-preview-area {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 15px;
  }

  .image-preview {
    max-width: 100%;
    max-height: 200px;
    border-radius: 4px;
    border: 1px solid #303a4b;
  }

  /* Scanner Styles */
  .scanner-config {
    display: flex;
    flex-direction: column;
    gap: 15px;
  }

  .config-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
    gap: 12px;
  }

  .config-row {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .config-row label {
    font-size: 0.75rem;
    font-weight: 700;
    text-transform: uppercase;
    color: #94a3b8;
    letter-spacing: 0.05em;
  }

  select {
    background: #111115;
    border: 1px solid #2d3748;
    border-radius: 6px;
    padding: 8px 10px;
    color: #e2e8f0;
    font-size: 0.9rem;
    width: 100%;
  }

  .input-with-action {
    display: flex;
    gap: 8px;
  }

  .refresh-btn {
    background: #2d3748;
    border: none;
    border-radius: 6px;
    color: white;
    padding: 0 12px;
    cursor: pointer;
  }

  .scan-btn {
    padding: 12px;
    font-weight: 700;
    border-radius: 6px;
    cursor: pointer;
    border: none;
    margin-top: 10px;
  }

  .scanner-status-msg {
    text-align: center;
    font-size: 0.85rem;
    color: #3b82f6;
  }

  /* Result Area */
  .result-area {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .result-meta-top {
    display: flex;
    gap: 8px;
  }

  .source-tag, .format-tag {
    font-size: 0.7rem;
    font-weight: 800;
    padding: 2px 6px;
    border-radius: 4px;
    background: #2d3748;
    color: #cbd5e0;
  }

  .source-tag {
    background: #3182ce;
    color: white;
  }

  .result-area h3 {
    margin: 0;
    font-size: 1.1rem;
    color: #f7fbff;
  }

  .encrypted-banner {
    display: flex;
    align-items: center;
    gap: 8px;
    background: rgba(246, 173, 85, 0.15);
    border: 1px solid #f6ad55;
    color: #f6ad55;
    padding: 8px 12px;
    border-radius: 6px;
    font-weight: 700;
    font-size: 0.9rem;
  }

  .result-textarea {
    width: 100%;
    height: 120px;
    background: #0d1117;
    border: 1px solid #2d3748;
    border-radius: 6px;
    padding: 12px;
    color: #e2e8f0;
    font-family: monospace;
    font-size: 0.9rem;
    resize: none;
    outline: none;
  }

  .result-actions-grid {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 10px;
  }

  .status-toast {
    background: rgba(56, 161, 105, 0.2);
    border: 1px solid #38a169;
    color: #38a169;
    padding: 6px 12px;
    border-radius: 4px;
    font-size: 0.85rem;
    text-align: center;
  }

  .diagnostic-box {
    background: #22272e;
    border: 1px solid #444c56;
    border-radius: 8px;
    padding: 15px;
    margin-bottom: 10px;
  }

  .diagnostic-box h4 {
    margin: 0 0 10px 0;
    color: #f6ad55;
    font-size: 0.95rem;
  }

  .diagnostic-box p {
    font-size: 0.85rem;
    margin: 0 0 10px 0;
    line-height: 1.4;
  }

  .diagnostic-box ul {
    margin: 0;
    padding-left: 20px;
    font-size: 0.85rem;
  }

  .diagnostic-box li {
    margin-bottom: 4px;
  }

  .retry-btn {
    background: #2d3748;
    border: 1px solid #4a5568;
    color: white;
    padding: 6px 12px;
    border-radius: 6px;
    cursor: pointer;
    font-size: 0.85rem;
  }

  .honest-status {
    margin-top: 10px;
    font-weight: 700;
    color: #3b82f6;
    text-align: center;
    font-size: 0.9rem;
  }

  .action-btn {
    padding: 8px;
    border-radius: 6px;
    border: 1px solid #2d3748;
    background: #2d3748;
    color: white;
    font-size: 0.85rem;
    font-weight: 600;
    cursor: pointer;
    transition: background 0.2s;
  }

  .action-btn:hover {
    background: #4a5568;
  }

  .action-btn.primary {
    background: #3182ce;
    border-color: #3182ce;
  }

  .action-btn.primary:hover {
    background: #2b6cb0;
  }

  .action-btn.emphasize {
    border-color: #f6ad55;
    color: #f6ad55;
    background: rgba(246, 173, 85, 0.1);
  }

  .modal-footer {
    padding: 16px 20px;
    border-top: 1px solid #2d3748;
    display: flex;
    justify-content: flex-end;
  }

  .cancel-btn {
    background: transparent;
    border: 1px solid #4a5568;
    color: #e2e8f0;
    padding: 8px 20px;
    border-radius: 6px;
    font-weight: 600;
    cursor: pointer;
  }

  .error-msg {
    color: #fc8181;
    font-size: 0.85rem;
    margin-top: 8px;
  }
</style>
