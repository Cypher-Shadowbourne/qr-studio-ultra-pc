export type EncryptionSecurityLevel = 'high';

export type EncryptionAlgorithm = {
  id: 'chacha20-poly1305' | 'aes-256-gcm';
  label: string;
  default: boolean;
  description: string;
  securityLevel: EncryptionSecurityLevel;
  recommended: boolean;
  implemented: boolean;
};

export const encryptionAlgorithms: EncryptionAlgorithm[] = [
  {
    id: 'chacha20-poly1305',
    label: 'ChaCha20-Poly1305',
    default: true,
    description: 'Modern high-performance authenticated encryption, recommended default.',
    securityLevel: 'high',
    recommended: true,
    implemented: true
  },
  {
    id: 'aes-256-gcm',
    label: 'AES-256-GCM',
    default: false,
    description: 'Widely supported authenticated encryption standard.',
    securityLevel: 'high',
    recommended: true,
    implemented: true
  }
];

export const implementedEncryptionAlgorithms = encryptionAlgorithms.filter((algorithm) => algorithm.implemented);

export const defaultEncryptionAlgorithm =
  encryptionAlgorithms.find((algorithm) => algorithm.default)?.id ?? 'chacha20-poly1305';

export function normalizeEncryptionAlgorithm(value: string | undefined | null) {
  return implementedEncryptionAlgorithms.some((algorithm) => algorithm.id === value)
    ? value as EncryptionAlgorithm['id']
    : defaultEncryptionAlgorithm;
}
