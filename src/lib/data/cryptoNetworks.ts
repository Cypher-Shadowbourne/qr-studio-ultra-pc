export type CryptoNetwork = {
  id: string;
  label: string;
  ticker: string;
  uriScheme: string;
  implemented: boolean;
};

export const cryptoNetworks: CryptoNetwork[] = [
  { id: 'bitcoin',      label: 'Bitcoin (BTC)',      ticker: 'BTC',  uriScheme: 'bitcoin',      implemented: true },
  { id: 'ethereum',     label: 'Ethereum (ETH)',     ticker: 'ETH',  uriScheme: 'ethereum',     implemented: true },
  { id: 'litecoin',     label: 'Litecoin (LTC)',     ticker: 'LTC',  uriScheme: 'litecoin',     implemented: true },
  { id: 'dogecoin',     label: 'Dogecoin (DOGE)',    ticker: 'DOGE', uriScheme: 'dogecoin',     implemented: true },
  { id: 'solana',       label: 'Solana (SOL)',        ticker: 'SOL',  uriScheme: 'solana',       implemented: true },
  { id: 'bitcoin_cash', label: 'Bitcoin Cash (BCH)', ticker: 'BCH',  uriScheme: 'bitcoincash',  implemented: false },
  { id: 'monero',       label: 'Monero (XMR)',       ticker: 'XMR',  uriScheme: 'monero',       implemented: false },
  { id: 'ripple',       label: 'Ripple (XRP)',        ticker: 'XRP',  uriScheme: 'ripple',       implemented: false },
  { id: 'tron',         label: 'Tron (TRX)',          ticker: 'TRX',  uriScheme: 'tron',         implemented: false },
  { id: 'cardano',      label: 'Cardano (ADA)',       ticker: 'ADA',  uriScheme: 'cardano',      implemented: false },
  { id: 'polkadot',     label: 'Polkadot (DOT)',      ticker: 'DOT',  uriScheme: 'polkadot',     implemented: false },
  { id: 'stellar',      label: 'Stellar (XLM)',       ticker: 'XLM',  uriScheme: 'stellar',      implemented: false }
];

export const implementedCryptoNetworks = cryptoNetworks.filter((n) => n.implemented);
