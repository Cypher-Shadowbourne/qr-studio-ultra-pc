export const securityPayloadTypes = [
  { id: 'plain', label: 'Plain Payload', detectionPrefix: '', canDecrypt: false, canVerify: false, warningLevel: 'none', routingAction: 'display' },
  { id: 'encrypted', label: 'Encrypted Payload', detectionPrefix: 'QRU1:', canDecrypt: true, canVerify: false, warningLevel: 'medium', routingAction: 'decrypt' },
  { id: 'signed', label: 'Signed Payload', detectionPrefix: 'QRUSIG:', canDecrypt: false, canVerify: true, warningLevel: 'medium', routingAction: 'verify' },
  { id: 'encrypted_signed', label: 'Encrypted + Signed Payload', detectionPrefix: 'QRUES:', canDecrypt: true, canVerify: true, warningLevel: 'high', routingAction: 'decrypt_then_verify' },
  { id: 'secure_note', label: 'Secure Note', detectionPrefix: 'QRUNOTE:', canDecrypt: true, canVerify: false, warningLevel: 'high', routingAction: 'decrypt_note' },
  { id: 'recovery_phrase_warning', label: 'Recovery Phrase Warning Payload', detectionPrefix: 'QRUSEED:', canDecrypt: true, canVerify: false, warningLevel: 'critical', routingAction: 'show_recovery_warning' },
  { id: 'license_certificate', label: 'License / Certificate Payload', detectionPrefix: 'QRUCERT:', canDecrypt: false, canVerify: true, warningLevel: 'medium', routingAction: 'verify_certificate' }
];
