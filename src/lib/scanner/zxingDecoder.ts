import { BrowserMultiFormatReader, BarcodeFormat } from '@zxing/library';

export class ZxingDecoder {
  private reader: BrowserMultiFormatReader;

  constructor() {
    const hints = new Map();
    // Support common formats
    const formats = [
      BarcodeFormat.QR_CODE,
      BarcodeFormat.DATA_MATRIX,
      BarcodeFormat.CODE_128,
      BarcodeFormat.CODE_39,
      BarcodeFormat.CODE_93,
      BarcodeFormat.CODABAR,
      BarcodeFormat.EAN_13,
      BarcodeFormat.EAN_8,
      BarcodeFormat.UPC_A,
      BarcodeFormat.UPC_E,
      BarcodeFormat.ITF,
      BarcodeFormat.PDF_417,
      BarcodeFormat.AZTEC,
      BarcodeFormat.MAXICODE,
      BarcodeFormat.RSS_14,
      BarcodeFormat.RSS_EXPANDED
    ];
    hints.set(2, formats); // 2 is DecodeHintType.POSSIBLE_FORMATS
    this.reader = new BrowserMultiFormatReader(hints);
  }

  async decodeFromImageUrl(url: string): Promise<{ text: string; format: string }> {
    const result = await this.reader.decodeFromImageUrl(url);
    return {
      text: result.getText(),
      format: result.getBarcodeFormat().toString()
    };
  }

  async decodeFromVideoElement(videoElement: HTMLVideoElement, deviceId: string | undefined, callback: (result: { text: string; format: string }) => void) {
    return this.reader.decodeFromVideoDevice(deviceId || null, videoElement, (result, error) => {
      if (result) {
        callback({
          text: result.getText(),
          format: result.getBarcodeFormat().toString()
        });
      }
    });
  }

  stopContinuousDecode() {
    this.reader.reset();
  }
}

export const zxingDecoder = new ZxingDecoder();
