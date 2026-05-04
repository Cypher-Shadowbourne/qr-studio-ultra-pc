import { zxingDecoder } from './zxingDecoder';

export async function decodeImageFile(file: File): Promise<{ text: string; format: string }> {
  const url = URL.createObjectURL(file);
  try {
    const result = await zxingDecoder.decodeFromImageUrl(url);
    return result;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function decodeImageUrl(url: string): Promise<{ text: string; format: string }> {
  return await zxingDecoder.decodeFromImageUrl(url);
}
