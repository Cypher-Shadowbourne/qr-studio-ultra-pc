<script lang="ts">
  import { onMount, onDestroy, createEventDispatcher, tick } from 'svelte';
  import { save } from '@tauri-apps/plugin-dialog';
  import { fade, scale } from 'svelte/transition';
  import { BrowserMultiFormatReader } from '@zxing/library';
  import { scannerColorModes, scannerResolutions, scannerSources } from '$lib/data/scannerProviders';
  import { zxingDecoder } from './zxingDecoder';
  import { decodeImageFile } from './fileScanner';
  import { decodeScannedImageFile, listScannerDevices, loadScannedImageDataUrl, saveScannedImage, scanFromDevice } from './scannerDeviceClient';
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
    driver: 'wia'
  };
  let scannerLoading: boolean = false;
  let scannerStatus: string = '';
  let scannerError: string = '';
  let scannedImagePath: string = '';
  let scannedImageUrl: string = '';
  let scannedImageDimensions: string = '';
  let decodeAttemptsTried: string[] = [];
  let decodeSucceededAttempt: string = '';
  let scanPreviewOpen: boolean = false;
  let scanResult: ScanResult | null = null;
  let scanError: string = '';
  let scanStatus: string = '';

  async function setScannedImage(path: string) {
    scannedImagePath = path;
    scannedImageUrl = await loadScannedImageDataUrl(path);
    scannedImageDimensions = '';
    decodeAttemptsTried = [];
    decodeSucceededAttempt = '';
    try {
      const image = await loadImageElement(scannedImageUrl);
      scannedImageDimensions = `${image.naturalWidth || image.width} x ${image.naturalHeight || image.height}px`;
    } catch {
      // Decode will surface the load error if the user asks to process the page.
    }
  }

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
    scannedImagePath = '';
    scannedImageUrl = '';
    scannedImageDimensions = '';
    decodeAttemptsTried = [];
    decodeSucceededAttempt = '';
    scanPreviewOpen = false;
    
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
        const preferredDevice = scannerDevices.find(d => d.driver === 'wia') ?? scannerDevices[0];
        if (!selectedDeviceId || !scannerDevices.find(d => d.id === selectedDeviceId)) {
          selectedDeviceId = preferredDevice.id;
          scannerOptions.driver = preferredDevice.driver || 'wia';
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
      scannerOptions.driver = device.driver || 'wia';
    }
  }

  type DecodeRect = {
    x: number;
    y: number;
    width: number;
    height: number;
  };

  type DecodeMode = 'original' | 'grayscale' | 'threshold';

  type DecodeAttempt = {
    label: string;
    rect?: DecodeRect;
    mode: DecodeMode;
    scale?: number;
    rotation?: number;
  };

  type DecodeSuccess = {
    text: string;
    format: string;
    attempt: string;
  };

  const SCANNER_DECODE_FAILURE_MESSAGE = `No QR or barcode was found after multiple decode attempts.

Try 300 DPI.
Use grayscale or color.
Make sure QR is flat and not blurred.
Make sure QR is not too small.
Try Preview to inspect the scanned image.`;

  function loadImageElement(url: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Could not load the scanned page for decoding.'));
      image.src = url;
    });
  }

  function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
    return new Promise((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error('Could not prepare the scanned page for decoding.'));
        }
      }, 'image/png');
    });
  }

  function clampRect(rect: DecodeRect, maxWidth: number, maxHeight: number): DecodeRect {
    const x = Math.max(0, Math.min(maxWidth - 1, Math.round(rect.x)));
    const y = Math.max(0, Math.min(maxHeight - 1, Math.round(rect.y)));
    const right = Math.max(x + 1, Math.min(maxWidth, Math.round(rect.x + rect.width)));
    const bottom = Math.max(y + 1, Math.min(maxHeight, Math.round(rect.y + rect.height)));
    return {
      x,
      y,
      width: right - x,
      height: bottom - y
    };
  }

  function padRect(rect: DecodeRect, padding: number, maxWidth: number, maxHeight: number): DecodeRect {
    return clampRect({
      x: rect.x - padding,
      y: rect.y - padding,
      width: rect.width + padding * 2,
      height: rect.height + padding * 2
    }, maxWidth, maxHeight);
  }

  function imageToCanvas(image: HTMLImageElement) {
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth || image.width;
    canvas.height = image.naturalHeight || image.height;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('Could not prepare the scanned page for decoding.');
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas;
  }

  function findNonWhiteBounds(imageData: ImageData, threshold = 245): DecodeRect | null {
    const { data, width, height } = imageData;
    let minX = width;
    let minY = height;
    let maxX = -1;
    let maxY = -1;

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const index = (y * width + x) * 4;
        const r = data[index];
        const g = data[index + 1];
        const b = data[index + 2];
        const alpha = data[index + 3];
        const max = Math.max(r, g, b);
        const min = Math.min(r, g, b);
        const saturation = max - min;
        const isInk = alpha > 20 && (r < threshold || g < threshold || b < threshold || saturation > 18);

        if (isInk) {
          minX = Math.min(minX, x);
          minY = Math.min(minY, y);
          maxX = Math.max(maxX, x);
          maxY = Math.max(maxY, y);
        }
      }
    }

    if (maxX < minX || maxY < minY) return null;

    return {
      x: minX,
      y: minY,
      width: maxX - minX + 1,
      height: maxY - minY + 1
    };
  }

  function findQrCandidateBounds(imageData: ImageData): DecodeRect | null {
    const { data, width, height } = imageData;
    const cellsX = 16;
    const cellsY = 20;
    const cellWidth = width / cellsX;
    const cellHeight = height / cellsY;
    const denseCells = new Set<string>();

    for (let cy = 0; cy < cellsY; cy++) {
      for (let cx = 0; cx < cellsX; cx++) {
        const xStart = Math.floor(cx * cellWidth);
        const xEnd = Math.min(width, Math.ceil((cx + 1) * cellWidth));
        const yStart = Math.floor(cy * cellHeight);
        const yEnd = Math.min(height, Math.ceil((cy + 1) * cellHeight));
        let ink = 0;
        let total = 0;

        for (let y = yStart; y < yEnd; y += 2) {
          for (let x = xStart; x < xEnd; x += 2) {
            const index = (y * width + x) * 4;
            const r = data[index];
            const g = data[index + 1];
            const b = data[index + 2];
            const max = Math.max(r, g, b);
            const min = Math.min(r, g, b);
            const luminance = 0.299 * r + 0.587 * g + 0.114 * b;
            if (luminance < 218 || max - min > 25) ink++;
            total++;
          }
        }

        const density = total ? ink / total : 0;
        if (density > 0.08 && density < 0.72) {
          denseCells.add(`${cx},${cy}`);
        }
      }
    }

    const visited = new Set<string>();
    let best: { minX: number; minY: number; maxX: number; maxY: number; count: number } | null = null;

    for (const key of denseCells) {
      if (visited.has(key)) continue;
      const [startX, startY] = key.split(',').map(Number);
      const stack = [[startX, startY]];
      const cluster = { minX: startX, minY: startY, maxX: startX, maxY: startY, count: 0 };
      visited.add(key);

      while (stack.length) {
        const [cx, cy] = stack.pop()!;
        cluster.count++;
        cluster.minX = Math.min(cluster.minX, cx);
        cluster.minY = Math.min(cluster.minY, cy);
        cluster.maxX = Math.max(cluster.maxX, cx);
        cluster.maxY = Math.max(cluster.maxY, cy);

        for (const [nx, ny] of [[cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]]) {
          const neighbor = `${nx},${ny}`;
          if (nx < 0 || ny < 0 || nx >= cellsX || ny >= cellsY || visited.has(neighbor) || !denseCells.has(neighbor)) continue;
          visited.add(neighbor);
          stack.push([nx, ny]);
        }
      }

      const clusterWidth = cluster.maxX - cluster.minX + 1;
      const clusterHeight = cluster.maxY - cluster.minY + 1;
      const shapeOk = cluster.count >= 4 && clusterWidth >= 2 && clusterHeight >= 2 && clusterWidth / clusterHeight < 2.6 && clusterHeight / clusterWidth < 2.6;
      if (shapeOk && (!best || cluster.count > best.count)) best = cluster;
    }

    if (!best) return null;
    return padRect({
      x: best.minX * cellWidth,
      y: best.minY * cellHeight,
      width: (best.maxX - best.minX + 1) * cellWidth,
      height: (best.maxY - best.minY + 1) * cellHeight
    }, Math.round(Math.min(width, height) * 0.08), width, height);
  }

  function buildAttemptCanvas(source: HTMLCanvasElement, attempt: DecodeAttempt) {
    const rect = clampRect(attempt.rect ?? { x: 0, y: 0, width: source.width, height: source.height }, source.width, source.height);
    const scale = attempt.scale ?? 1;
    const rotation = attempt.rotation ?? 0;
    const targetWidth = Math.max(1, Math.round(rect.width * scale));
    const targetHeight = Math.max(1, Math.round(rect.height * scale));
    const rotated = rotation % 180 !== 0;
    const canvas = document.createElement('canvas');
    canvas.width = rotated ? targetHeight : targetWidth;
    canvas.height = rotated ? targetWidth : targetHeight;

    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('Could not prepare the scanned page for decoding.');

    context.save();
    if (rotation === 90) {
      context.translate(canvas.width, 0);
      context.rotate(Math.PI / 2);
    } else if (rotation === 180) {
      context.translate(canvas.width, canvas.height);
      context.rotate(Math.PI);
    } else if (rotation === 270) {
      context.translate(0, canvas.height);
      context.rotate((3 * Math.PI) / 2);
    }
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    context.drawImage(source, rect.x, rect.y, rect.width, rect.height, 0, 0, targetWidth, targetHeight);
    context.restore();

    if (attempt.mode !== 'original') {
      const imageData = context.getImageData(0, 0, canvas.width, canvas.height);
      const pixels = imageData.data;
      for (let i = 0; i < pixels.length; i += 4) {
        const r = pixels[i];
        const g = pixels[i + 1];
        const b = pixels[i + 2];
        const max = Math.max(r, g, b);
        const min = Math.min(r, g, b);
        const saturation = max - min;
        const luminance = 0.299 * r + 0.587 * g + 0.114 * b;

        if (attempt.mode === 'grayscale') {
          pixels[i] = luminance;
          pixels[i + 1] = luminance;
          pixels[i + 2] = luminance;
        } else {
          const foreground = luminance < 210 || (saturation > 28 && luminance < 246);
          const value = foreground ? 0 : 255;
          pixels[i] = value;
          pixels[i + 1] = value;
          pixels[i + 2] = value;
        }
      }
      context.putImageData(imageData, 0, 0);
    }

    return canvas;
  }

  async function decodeCanvas(canvas: HTMLCanvasElement, label: string) {
    const blob = await canvasToBlob(canvas);
    const file = new File([blob], `${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`, { type: 'image/png' });
    return await decodeImageFile(file);
  }

  function describeAttempt(attempt: DecodeAttempt) {
    const rotation = attempt.rotation ? `, ${attempt.rotation} deg` : '';
    const scale = attempt.scale && attempt.scale !== 1 ? `, ${attempt.scale}x` : '';
    return `${attempt.label} (${attempt.mode}${rotation}${scale})`;
  }

  function buildScannerDecodeAttempts(sourceCanvas: HTMLCanvasElement): DecodeAttempt[] {
    const full = { x: 0, y: 0, width: sourceCanvas.width, height: sourceCanvas.height };
    const context = sourceCanvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('Could not prepare the scanned page for decoding.');
    const imageData = context.getImageData(0, 0, sourceCanvas.width, sourceCanvas.height);
    const contentBounds = findNonWhiteBounds(imageData);
    const contentRect = contentBounds
      ? padRect(contentBounds, Math.round(Math.min(sourceCanvas.width, sourceCanvas.height) * 0.035), sourceCanvas.width, sourceCanvas.height)
      : null;
    const candidateRect = findQrCandidateBounds(imageData);
    const upperMiddleRect = clampRect({
      x: sourceCanvas.width * 0.2,
      y: sourceCanvas.height * 0.1,
      width: sourceCanvas.width * 0.6,
      height: sourceCanvas.height * 0.45
    }, sourceCanvas.width, sourceCanvas.height);
    const attempts: DecodeAttempt[] = [
      { label: 'Original', rect: full, mode: 'original' },
      { label: 'Grayscale', rect: full, mode: 'grayscale' },
      { label: 'Threshold', rect: full, mode: 'threshold' }
    ];

    if (contentRect) {
      attempts.push(
        { label: 'Content crop', rect: contentRect, mode: 'original' },
        { label: 'Content crop grayscale', rect: contentRect, mode: 'grayscale' },
        { label: 'Content crop threshold', rect: contentRect, mode: 'threshold' }
      );
    }

    if (candidateRect) {
      attempts.push(
        { label: 'QR candidate region', rect: candidateRect, mode: 'original', scale: 2 },
        { label: 'QR candidate threshold', rect: candidateRect, mode: 'threshold', scale: 2 }
      );
    }

    attempts.push(
      { label: 'Upper-middle crop', rect: upperMiddleRect, mode: 'original', scale: 1.5 },
      { label: 'Upper-middle grayscale', rect: upperMiddleRect, mode: 'grayscale', scale: 1.5 },
      { label: 'Upper-middle threshold', rect: upperMiddleRect, mode: 'threshold', scale: 1.5 },
      { label: 'Scaled crop', rect: upperMiddleRect, mode: 'threshold', scale: 2.5 }
    );

    const rotationAttempts: DecodeAttempt[] = [];
    for (const attempt of attempts) {
      rotationAttempts.push(attempt);
      if (attempt.rect !== full) {
        rotationAttempts.push({ ...attempt, label: `${attempt.label} rotated`, rotation: 180 });
      }
    }

    return rotationAttempts;
  }

  async function decodeScannedImage(url: string): Promise<DecodeSuccess> {
    const image = await loadImageElement(url);
    const sourceCanvas = imageToCanvas(image);
    scannedImageDimensions = `${sourceCanvas.width} x ${sourceCanvas.height}px`;
    decodeAttemptsTried = [];
    decodeSucceededAttempt = '';
    const attempts = buildScannerDecodeAttempts(sourceCanvas);
    let lastError: unknown;

    for (const attempt of attempts) {
      const label = describeAttempt(attempt);
      decodeAttemptsTried = [...decodeAttemptsTried, label];
      scanStatus = `Decoding: ${label}`;
      try {
        const canvas = buildAttemptCanvas(sourceCanvas, attempt);
        const decoded = await decodeCanvas(canvas, attempt.label);
        decodeSucceededAttempt = label;
        return { ...decoded, attempt: label };
      } catch (e) {
        lastError = e;
      }
    }

    if (scannedImagePath) {
      const label = 'Native scanner fallback';
      decodeAttemptsTried = [...decodeAttemptsTried, label];
      scanStatus = `Decoding: ${label}`;
      try {
        const decoded = await decodeScannedImageFile(scannedImagePath);
        decodeSucceededAttempt = decoded.attempt || label;
        if (!decodeAttemptsTried.includes(decodeSucceededAttempt)) {
          decodeAttemptsTried = [...decodeAttemptsTried, decodeSucceededAttempt];
        }
        return { ...decoded, attempt: decodeSucceededAttempt };
      } catch (e) {
        lastError = e;
      }
    }

    console.debug('Scanner decode failed after attempts:', decodeAttemptsTried, lastError);
    throw new Error(SCANNER_DECODE_FAILURE_MESSAGE);
  }

  async function decodeScannedPage() {
    if (!scannedImageUrl) return;
    scannerLoading = true;
    scanStatus = 'Decoding scanned page...';
    scanError = '';

    try {
      const decoded = await decodeScannedImage(scannedImageUrl);
      scanResult = {
        text: decoded.text,
        format: decoded.format,
        source: 'scanner',
        imagePath: scannedImagePath,
        timestamp: Date.now()
      };
      scanStatus = `Decoded with ${decoded.attempt}.`;
    } catch (e: any) {
      scanError = e?.message || e?.toString() || 'Could not decode this scanned page.';
      scanStatus = '';
    } finally {
      scannerLoading = false;
    }
  }

  async function chooseScanSavePath() {
    return await save({
      defaultPath: `qr-studio-ultra-scan-${new Date().toISOString().slice(0, 10)}.png`,
      filters: [{ name: 'PNG image', extensions: ['png'] }]
    });
  }

  async function saveCurrentScan() {
    if (!scannedImagePath) return;
    const outputPath = await chooseScanSavePath();
    if (!outputPath) return;

    scannerLoading = true;
    scanStatus = 'Saving scanned image...';
    scanError = '';

    try {
      const message = await saveScannedImage(scannedImagePath, outputPath);
      await setScannedImage(outputPath);
      scanStatus = message;
    } catch (e: any) {
      scanError = e?.toString() || 'Could not save scanned image.';
      scanStatus = '';
    } finally {
      scannerLoading = false;
    }
  }

  async function startDeviceScan(decodeAfter = false, saveFirst = false) {
    if (!selectedDeviceId) return;
    scannerLoading = true;
    scanStatus = 'Connecting to scanner...';
    scanError = '';
    scanResult = null;
    scannedImagePath = '';
    scannedImageUrl = '';
    scannedImageDimensions = '';
    decodeAttemptsTried = [];
    decodeSucceededAttempt = '';
    scanPreviewOpen = false;
    
    try {
      let outputPath: string | undefined;
      if (saveFirst) {
        const selectedPath = await chooseScanSavePath();
        if (!selectedPath) {
          scannerLoading = false;
          scanStatus = '';
          return;
        }
        outputPath = selectedPath;
      }

      const imagePath = await scanFromDevice({
        ...scannerOptions,
        deviceId: selectedDeviceId
      }, outputPath);
      await setScannedImage(imagePath);
      scanError = '';
      scanStatus = saveFirst ? 'Scanned image saved.' : 'Page scanned.';
      if (decodeAfter) {
        await decodeScannedPage();
      }
    } catch (e: any) {
      scanError = e.toString();
    } finally {
      scannerLoading = false;
      if (scanStatus === 'Connecting to scanner...') scanStatus = '';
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
    scannedImagePath = '';
    scannedImageUrl = '';
    scannedImageDimensions = '';
    decodeAttemptsTried = [];
    decodeSucceededAttempt = '';
    scanPreviewOpen = false;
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

<div class="modal-overlay" on:click|self={() => dispatch('close')} on:keydown={(e) => e.key === 'Escape' && dispatch('close')} role="button" tabindex="-1" transition:fade={{ duration: 150 }}>
  <div class="scan-hub-modal" transition:scale={{ duration: 200, start: 0.95 }} role="dialog" aria-modal="true" aria-label="Scan QR / Barcode">
    <div class="modal-header">
      <div class="header-main">
        <h3>Scan QR / Barcode</h3>
        <button class="close-icon-btn" type="button" on:click={() => dispatch('close')} aria-label="Close">&times;</button>
      </div>
      
      <div class="tab-bar" role="tablist" aria-label="Scanner sources">
        <button class="tab-btn" class:active={activeTab === 'camera'} type="button" on:click={() => switchTab('camera')} role="tab" aria-selected={activeTab === 'camera'}>Camera</button>
        <button class="tab-btn" class:active={activeTab === 'file'} type="button" on:click={() => switchTab('file')} role="tab" aria-selected={activeTab === 'file'}>Image File</button>
        <button class="tab-btn" class:active={activeTab === 'scanner'} type="button" on:click={() => switchTab('scanner')} role="tab" aria-selected={activeTab === 'scanner'}>Scanner Device</button>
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

          {#if scannedImageUrl}
            <div class="scanned-page-panel compact">
              <div class="result-meta-top">
                <span class="source-tag">SCANNED PAGE</span>
                <span class="format-tag">{scannerOptions.resolution} DPI</span>
                {#if scannedImageDimensions}
                  <span class="format-tag">{scannedImageDimensions}</span>
                {/if}
                {#if decodeSucceededAttempt}
                  <span class="format-tag">Decoded: {decodeSucceededAttempt}</span>
                {/if}
              </div>
              <button class="preview-thumb-btn" on:click={() => scanPreviewOpen = true} type="button">
                <img src={scannedImageUrl} alt="Scanned page preview" class="scanned-page-preview compact" />
              </button>
            </div>
          {/if}
          
          {#if scanStatus}
            <div class="status-toast">{scanStatus}</div>
          {/if}

          <div class="result-actions-grid">
            <button class="action-btn primary" type="button" on:click={() => useAsData(res.text)}>Use as QR Data</button>
            <button class="action-btn" class:emphasize={looksEncryptedPayload(res.text)} type="button" on:click={() => sendToDecrypt(res.text)}>Send to Decrypt</button>
            <button class="action-btn" type="button" on:click={() => copyResult(res.text)}>Copy Result</button>
            <button class="action-btn" type="button" on:click={saveToHistoryAction}>Save to History</button>
            <button class="action-btn secondary" type="button" on:click={scanAgain}>Scan Again</button>
            <button class="action-btn secondary" type="button" on:click={() => dispatch('close')}>Close</button>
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
                <label for="camera-select">Select Camera</label>
                <select id="camera-select" bind:value={selectedCameraId} on:change={startScanning} disabled={cameras.length <= 1}>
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
              <div class="file-dropzone-wrapper">
                <label class="file-dropzone">
                  <input type="file" accept="image/*" on:change={handleFileChange} />
                  <div class="dropzone-content">
                    <span class="upload-icon" aria-hidden="true">📁</span>
                    <strong>Select an image file</strong>
                    <p>PNG, JPG, WEBP, BMP</p>
                  </div>
                </label>
              </div>
            {:else}
              <div class="file-preview-area">
                {#if filePreviewUrl}
                  <img src={filePreviewUrl} alt="File preview" class="image-preview" />
                {/if}
                {#if scanError}
                  <div class="error-msg">{scanError}</div>
                  <button class="retry-btn" type="button" on:click={scanAgain}>Try another file</button>
                {/if}
              </div>
            {/if}
          </div>
        {:else if activeTab === 'scanner'}
          <div class="scanner-container">
            <div class="scanner-config">
              <div class="config-row">
                <label for="scanner-device-select">Device</label>
                <div class="input-with-action">
                  <select id="scanner-device-select" bind:value={selectedDeviceId} disabled={scannerLoading} on:change={handleDeviceChange}>
                    {#if scannerDevices.length === 0}
                      <option value="">No scanners found</option>
                    {:else}
                      {#each scannerDevices as device}
                        <option value={device.id}>{device.name} {device.driver ? `— ${device.driver.toUpperCase()}` : ''}</option>
                      {/each}
                    {/if}
                  </select>
                  <button class="refresh-btn" type="button" on:click={refreshScannerDevices} disabled={scannerLoading} title="Refresh Devices" aria-label="Refresh Devices">↻</button>
                </div>
              </div>

              {#if scannerDevices.length === 0 && !scannerLoading}
                <div class="diagnostic-box">
                  <h4>No scanner device was found by QR Studio Ultra</h4>
                  <p>Windows can see your scanner through WIA, so QR Studio Ultra will try the Windows-native scanner path first and TWAIN after that.</p>
                  <strong>Try:</strong>
                  <ul>
                    <li>Click <strong>Refresh Devices</strong>.</li>
                    <li>Make sure <strong>Epson Scan 2</strong> is closed.</li>
                    <li>Make sure the scanner is not busy.</li>
                    <li>Restart the <strong>Windows Image Acquisition</strong> service if Windows scanner access fails.</li>
                    <li>Install full Epson scanner driver if only print driver is installed.</li>
                  </ul>
                </div>
              {/if}

              <div class="config-grid">
                <div class="config-row">
                  <label for="scanner-source-select">Source</label>
                  <select id="scanner-source-select" bind:value={scannerOptions.source} disabled={scannerLoading || scannerDevices.length === 0}>
                    {#each scannerSources as source}
                      <option value={source.id}>{source.label}</option>
                    {/each}
                  </select>
                </div>
                <div class="config-row">
                  <label for="scanner-resolution-select">Resolution</label>
                  <select id="scanner-resolution-select" bind:value={scannerOptions.resolution} disabled={scannerLoading || scannerDevices.length === 0}>
                    {#each scannerResolutions as resolution}
                      <option value={resolution}>{resolution} DPI</option>
                    {/each}
                  </select>
                </div>
                <div class="config-row">
                  <label for="scanner-color-select">Color Mode</label>
                  <select id="scanner-color-select" bind:value={scannerOptions.colorMode} disabled={scannerLoading || scannerDevices.length === 0}>
                    {#each scannerColorModes as mode}
                      <option value={mode.id}>{mode.label}</option>
                    {/each}
                  </select>
                </div>
              </div>

              {#if scannedImageUrl}
                <div class="scanned-page-panel">
                  <div class="result-meta-top">
                    <span class="source-tag">SCANNED PAGE</span>
                    <span class="format-tag">{scannerOptions.resolution} DPI</span>
                    {#if scannedImageDimensions}
                      <span class="format-tag">{scannedImageDimensions}</span>
                    {/if}
                    {#if decodeSucceededAttempt}
                      <span class="format-tag">Decoded: {decodeSucceededAttempt}</span>
                    {/if}
                  </div>
                  <button class="preview-thumb-btn" on:click={() => scanPreviewOpen = true} type="button">
                    <img src={scannedImageUrl} alt="Scanned page preview" class="scanned-page-preview" />
                  </button>
                  {#if decodeAttemptsTried.length}
                    <div class="decode-diagnostics">
                      <strong>Decode attempts</strong>
                      <span>{decodeAttemptsTried.length} tried{decodeSucceededAttempt ? `, succeeded with ${decodeSucceededAttempt}` : ''}</span>
                      <details>
                        <summary>View attempts</summary>
                        <ol>
                          {#each decodeAttemptsTried as attempt}
                            <li class:success={attempt === decodeSucceededAttempt}>{attempt}</li>
                          {/each}
                        </ol>
                      </details>
                    </div>
                  {/if}
                  <div class="scanner-action-grid">
                    <button class="action-btn primary" type="button" on:click={decodeScannedPage} disabled={scannerLoading}>Decode Page</button>
                    <button class="action-btn" type="button" on:click={() => scanPreviewOpen = true} disabled={scannerLoading}>Preview</button>
                    <button class="action-btn" type="button" on:click={saveCurrentScan} disabled={scannerLoading}>Save As</button>
                    <button class="action-btn secondary" type="button" on:click={() => startDeviceScan(false, false)} disabled={!selectedDeviceId || scannerLoading}>Scan Again</button>
                    <button class="action-btn secondary" type="button" on:click={() => startDeviceScan(true, false)} disabled={!selectedDeviceId || scannerLoading}>Scan + Decode</button>
                  </div>
                </div>
              {:else}
                <div class="scanner-action-grid">
                  <button class="scan-btn primary" type="button" on:click={() => startDeviceScan(false, false)} disabled={!selectedDeviceId || scannerLoading}>
                    {scannerLoading ? 'Scanning...' : 'Scan Page'}
                  </button>
                  <button class="scan-btn" type="button" on:click={() => startDeviceScan(true, false)} disabled={!selectedDeviceId || scannerLoading}>
                    Scan + Decode
                  </button>
                  <button class="scan-btn" type="button" on:click={() => startDeviceScan(false, true)} disabled={!selectedDeviceId || scannerLoading}>
                    Scan to File
                  </button>
                </div>
              {/if}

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
      <button class="cancel-btn" type="button" on:click={() => dispatch('close')}>Cancel</button>
    </div>
  </div>

  {#if scanPreviewOpen && scannedImageUrl}
    <div class="scan-preview-backdrop" on:click|self={() => scanPreviewOpen = false} on:keydown={(e) => e.key === 'Escape' && (scanPreviewOpen = false)} role="button" tabindex="-1" transition:fade={{ duration: 120 }}>
      <div class="scan-preview-dialog" role="dialog" aria-modal="true" aria-label="Scanned page preview">
        <div class="preview-header">
          <div>
            <h3>Scanned Page</h3>
            <p>{scannerOptions.resolution} DPI - {scannerOptions.colorMode}{scannedImageDimensions ? ` - ${scannedImageDimensions}` : ''}</p>
          </div>
          <button class="close-icon-btn" on:click={() => scanPreviewOpen = false} type="button" aria-label="Close">&times;</button>
        </div>
        <div class="preview-stage">
          <img src={scannedImageUrl} alt="Full scanned page preview" />
        </div>
        <div class="preview-actions">
          <button class="action-btn primary" type="button" on:click={decodeScannedPage} disabled={scannerLoading}>Decode Page</button>
          <button class="action-btn" type="button" on:click={saveCurrentScan} disabled={scannerLoading}>Save As</button>
          <button class="action-btn secondary" on:click={() => scanPreviewOpen = false} type="button">Close Preview</button>
        </div>
      </div>
    </div>
  {/if}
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
    border: 1px solid #2d3748;
    background: #2d3748;
    color: white;
  }

  .scan-btn.primary {
    background: #3182ce;
    border-color: #3182ce;
  }

  .scanner-action-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(130px, 1fr));
    gap: 10px;
    margin-top: 10px;
  }

  .scanned-page-panel {
    display: flex;
    flex-direction: column;
    gap: 10px;
    border: 1px solid #2d3748;
    border-radius: 8px;
    padding: 12px;
    background: #111827;
  }

  .scanned-page-panel.compact {
    padding: 10px;
  }

  .preview-thumb-btn {
    display: block;
    width: 100%;
    padding: 0;
    border: none;
    border-radius: 6px;
    background: transparent;
    cursor: zoom-in;
  }

  .scanned-page-preview {
    width: 100%;
    max-height: 260px;
    object-fit: contain;
    background: #0d1117;
    border: 1px solid #2d3748;
    border-radius: 6px;
  }

  .scanned-page-preview.compact {
    max-height: 170px;
  }

  .decode-diagnostics {
    display: grid;
    gap: 4px;
    padding: 10px;
    border: 1px solid #2d3748;
    border-radius: 6px;
    background: #0d1117;
    color: #cbd5e0;
    font-size: 0.78rem;
  }

  .decode-diagnostics strong {
    color: #f7fbff;
    font-size: 0.82rem;
  }

  .decode-diagnostics details {
    margin-top: 3px;
  }

  .decode-diagnostics summary {
    cursor: pointer;
    color: #93c5fd;
    font-weight: 700;
  }

  .decode-diagnostics ol {
    margin: 8px 0 0;
    padding-left: 18px;
  }

  .decode-diagnostics li {
    margin: 2px 0;
  }

  .decode-diagnostics li.success {
    color: #86efac;
    font-weight: 800;
  }

  .scan-preview-backdrop {
    position: fixed;
    inset: 0;
    z-index: 10001;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 18px;
    background: rgba(0, 0, 0, 0.82);
  }

  .scan-preview-dialog {
    width: min(920px, 96vw);
    max-height: 94vh;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    border: 1px solid #303a4b;
    border-radius: 10px;
    background: #111827;
    box-shadow: 0 24px 70px rgba(0, 0, 0, 0.58);
  }

  .preview-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    padding: 14px 16px;
    border-bottom: 1px solid #2d3748;
  }

  .preview-header h3 {
    margin: 0;
    font-size: 1rem;
    color: #f7fbff;
  }

  .preview-header p {
    margin: 3px 0 0;
    color: #94a3b8;
    font-size: 0.82rem;
  }

  .preview-stage {
    min-height: 0;
    flex: 1;
    overflow: auto;
    background: #0d1117;
    padding: 12px;
  }

  .preview-stage img {
    display: block;
    max-width: 100%;
    max-height: 72vh;
    margin: 0 auto;
    object-fit: contain;
    background: white;
  }

  .preview-actions {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
    gap: 10px;
    padding: 14px 16px;
    border-top: 1px solid #2d3748;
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
