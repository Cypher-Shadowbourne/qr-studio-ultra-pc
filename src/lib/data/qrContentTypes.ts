export type QrContentCategory = 'Basic' | 'Contact' | 'Business' | 'Location' | 'Payment' | 'Security' | 'Developer' | 'File/Link';

export type QrContentType = {
  id: string;
  label: string;
  description: string;
  category: QrContentCategory;
  fields: string[];
  payloadBuilder: string;
  validationRules: string[];
  icon: string;
  supportsEncryption: boolean;
  supportsBatch: boolean;
  implemented: boolean;
  legacyIds?: string[];
};

export const qrContentTypes: QrContentType[] = [
  { id: 'Text', label: 'Plain Text', description: 'Freeform text payload.', category: 'Basic', fields: ['text'], payloadBuilder: 'buildTextPayload', validationRules: ['text required'], icon: 'Type', supportsEncryption: true, supportsBatch: true, implemented: true },
  { id: 'URL', label: 'Website URL', description: 'Website or deep link URL.', category: 'File/Link', fields: ['url'], payloadBuilder: 'buildUrlPayload', validationRules: ['url required'], icon: 'Link', supportsEncryption: true, supportsBatch: true, implemented: true },
  { id: 'Email', label: 'Email', description: 'Mailto link with optional subject and body.', category: 'Basic', fields: ['to', 'subject', 'body'], payloadBuilder: 'buildEmailPayload', validationRules: ['recipient recommended'], icon: 'Mail', supportsEncryption: true, supportsBatch: true, implemented: true },
  { id: 'Phone', label: 'Phone', description: 'Telephone dial link.', category: 'Basic', fields: ['phone'], payloadBuilder: 'buildPhonePayload', validationRules: ['phone required'], icon: 'Phone', supportsEncryption: false, supportsBatch: true, implemented: true },
  { id: 'SMS', label: 'SMS', description: 'SMS link with optional message.', category: 'Basic', fields: ['phone', 'message'], payloadBuilder: 'buildSmsPayload', validationRules: ['phone required'], icon: 'MessageSquare', supportsEncryption: false, supportsBatch: true, implemented: true },
  { id: 'WiFi', label: 'Wi-Fi Login', description: 'Wi-Fi network credentials.', category: 'Basic', fields: ['ssid', 'password', 'security'], payloadBuilder: 'buildWifiPayload', validationRules: ['ssid required'], icon: 'Wifi', supportsEncryption: false, supportsBatch: true, implemented: true, legacyIds: ['Wi-Fi'] },
  { id: 'vCard', label: 'vCard Contact', description: 'Standard contact card.', category: 'Contact', fields: ['firstName', 'lastName', 'organization', 'phone', 'email'], payloadBuilder: 'buildVcardPayload', validationRules: ['name or organization recommended'], icon: 'Contact', supportsEncryption: true, supportsBatch: true, implemented: true },
  { id: 'MeCard', label: 'MeCard Contact', description: 'Compact contact-card format for mobile scanners.', category: 'Contact', fields: ['name', 'phone', 'email', 'url'], payloadBuilder: 'buildMecardPayload', validationRules: ['name recommended'], icon: 'IdCard', supportsEncryption: true, supportsBatch: true, implemented: false },
  { id: 'Event', label: 'Calendar Event', description: 'iCalendar event payload.', category: 'Business', fields: ['title', 'start', 'end', 'location'], payloadBuilder: 'buildCalendarPayload', validationRules: ['title required', 'start/end recommended'], icon: 'Calendar', supportsEncryption: true, supportsBatch: true, implemented: true },
  { id: 'Geo', label: 'Location / Maps', description: 'Geographic coordinates or map target.', category: 'Location', fields: ['latitude', 'longitude'], payloadBuilder: 'buildGeoPayload', validationRules: ['latitude and longitude required'], icon: 'MapPin', supportsEncryption: false, supportsBatch: true, implemented: true, legacyIds: ['Maps'] },
  { id: 'WhatsApp', label: 'WhatsApp Message', description: 'WhatsApp click-to-chat link.', category: 'Business', fields: ['phone', 'message'], payloadBuilder: 'buildWhatsAppPayload', validationRules: ['phone required'], icon: 'MessageCircle', supportsEncryption: false, supportsBatch: true, implemented: true },
  { id: 'AppStore', label: 'App Store Link', description: 'Apple App Store product link.', category: 'File/Link', fields: ['url', 'appId'], payloadBuilder: 'buildAppStorePayload', validationRules: ['url or app id required'], icon: 'Apple', supportsEncryption: false, supportsBatch: true, implemented: false },
  { id: 'PlayStore', label: 'Play Store Link', description: 'Google Play product link.', category: 'File/Link', fields: ['url', 'packageName'], payloadBuilder: 'buildPlayStorePayload', validationRules: ['url or package required'], icon: 'Play', supportsEncryption: false, supportsBatch: true, implemented: false },
  { id: 'Social', label: 'Social Profile', description: 'Social platform profile URL.', category: 'Business', fields: ['platform', 'username'], payloadBuilder: 'buildSocialPayload', validationRules: ['platform and username required'], icon: 'AtSign', supportsEncryption: false, supportsBatch: true, implemented: true },
  { id: 'BusinessCard', label: 'Business Card', description: 'Business identity card payload.', category: 'Business', fields: ['name', 'company', 'title', 'phone', 'email', 'url'], payloadBuilder: 'buildBusinessCardPayload', validationRules: ['name or company required'], icon: 'Briefcase', supportsEncryption: true, supportsBatch: true, implemented: false },
  { id: 'Coupon', label: 'Coupon / Promo Code', description: 'Offer code or promotion landing link.', category: 'Business', fields: ['code', 'url', 'expires'], payloadBuilder: 'buildCouponPayload', validationRules: ['code or url required'], icon: 'BadgePercent', supportsEncryption: false, supportsBatch: true, implemented: false },
  { id: 'Crypto', label: 'Crypto Wallet Address', description: 'Crypto wallet payment URI.', category: 'Payment', fields: ['network', 'address', 'amount', 'label', 'message'], payloadBuilder: 'buildCryptoPayload', validationRules: ['address required'], icon: 'Wallet', supportsEncryption: true, supportsBatch: true, implemented: true },
  { id: 'PaymentLink', label: 'Payment Link', description: 'Payment checkout URL.', category: 'Payment', fields: ['url', 'amount', 'currency'], payloadBuilder: 'buildPaymentLinkPayload', validationRules: ['url required'], icon: 'CreditCard', supportsEncryption: false, supportsBatch: true, implemented: false },
  { id: 'FileLink', label: 'PDF / File Link', description: 'Document or file download link.', category: 'File/Link', fields: ['url', 'title'], payloadBuilder: 'buildFileLinkPayload', validationRules: ['url required'], icon: 'FileText', supportsEncryption: true, supportsBatch: true, implemented: false },
  { id: 'SecureNote', label: 'Secure Note', description: 'Encrypted private note payload.', category: 'Security', fields: ['note', 'passphrase'], payloadBuilder: 'buildSecureNotePayload', validationRules: ['note required', 'encryption required'], icon: 'LockKeyhole', supportsEncryption: true, supportsBatch: false, implemented: false },
  { id: 'EncryptedPayload', label: 'Encrypted Payload', description: 'QR Studio Ultra encrypted envelope.', category: 'Security', fields: ['payload', 'passphrase'], payloadBuilder: 'buildEncryptedPayload', validationRules: ['payload required', 'passphrase required'], icon: 'Shield', supportsEncryption: true, supportsBatch: true, implemented: false },
  { id: 'SignedPayload', label: 'Signed Payload', description: 'Payload with verifiable signature.', category: 'Security', fields: ['payload', 'keyId', 'signature'], payloadBuilder: 'buildSignedPayload', validationRules: ['payload and signature required'], icon: 'BadgeCheck', supportsEncryption: false, supportsBatch: true, implemented: false },
  { id: 'Raw', label: 'Custom Raw Payload', description: 'Raw scanner-ready payload.', category: 'Developer', fields: ['payload'], payloadBuilder: 'buildRawPayload', validationRules: ['payload required'], icon: 'Code', supportsEncryption: true, supportsBatch: true, implemented: false },
  { id: 'DogTag', label: 'Dog Tag (Irish Law)', description: 'Pet microchip tag with owner contact info (Irish Dog Breeding Establishment Act).', category: 'Business', fields: ['petName', 'microchipNum', 'ownerName', 'ownerPhone', 'ownerAddr'], payloadBuilder: 'buildDogTagPayload', validationRules: ['microchip number recommended'], icon: 'Tag', supportsEncryption: false, supportsBatch: false, implemented: true },
  { id: 'LinkedIn', label: 'LinkedIn Profile', description: 'LinkedIn public profile URL.', category: 'Business', fields: ['username'], payloadBuilder: 'buildLinkedInPayload', validationRules: ['username required'], icon: 'Linkedin', supportsEncryption: false, supportsBatch: true, implemented: true },
  { id: 'YouTube', label: 'YouTube Channel', description: 'YouTube channel or @handle URL.', category: 'Business', fields: ['handle'], payloadBuilder: 'buildYouTubePayload', validationRules: ['channel name or handle required'], icon: 'Youtube', supportsEncryption: false, supportsBatch: true, implemented: true },
  { id: 'TikTok', label: 'TikTok Handle', description: 'TikTok profile URL.', category: 'Business', fields: ['username'], payloadBuilder: 'buildTikTokPayload', validationRules: ['username required'], icon: 'Music', supportsEncryption: false, supportsBatch: true, implemented: true },
  { id: 'Zoom', label: 'Zoom Meeting', description: 'Zoom meeting join link with optional passcode.', category: 'Business', fields: ['meetingId', 'passcode'], payloadBuilder: 'buildZoomPayload', validationRules: ['meeting ID required'], icon: 'Video', supportsEncryption: false, supportsBatch: false, implemented: true }
];

export const implementedQrContentTypes = qrContentTypes.filter((type) => type.implemented);
