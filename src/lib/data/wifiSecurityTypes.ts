export type WifiSecurityType = {
  id: string;
  label: string;
  // Value written to the T: field in the WIFI: QR payload spec
  wifiTag: string;
  requiresPassword: boolean;
};

export const wifiSecurityTypes: WifiSecurityType[] = [
  { id: 'WPA',    label: 'WPA / WPA2',        wifiTag: 'WPA',    requiresPassword: true },
  { id: 'WPA3',   label: 'WPA3',              wifiTag: 'WPA3',   requiresPassword: true },
  { id: 'WEP',    label: 'WEP (Legacy)',       wifiTag: 'WEP',    requiresPassword: true },
  { id: 'nopass', label: 'No Password (Open)', wifiTag: 'nopass', requiresPassword: false }
];
