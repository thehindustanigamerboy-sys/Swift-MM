export type CoinId =
  | 'USDT_BEP20'
  | 'USDT_POLYGON'
  | 'SOL'
  | 'BTC'
  | 'ETH'
  | 'LTC';

export interface CoinConfig {
  id: CoinId;
  symbol: string;
  name: string;
  network: string;
  address: string;
  decimals: number;
  explorerTxUrl: string;
  explorerAddressUrl: string;
  txHashHint: string;
  minConfirmations: number;
}

export const SUPPORTED_COINS: Record<CoinId, CoinConfig> = {
  USDT_BEP20: {
    id: 'USDT_BEP20',
    symbol: 'USDT',
    name: 'Tether USDT',
    network: 'BNB Smart Chain (BEP20)',
    address: '0xeCee277bB7763B4e801492b3aF5E13FDb40822Fa',
    decimals: 18,
    explorerTxUrl: 'https://bscscan.com/tx/',
    explorerAddressUrl: 'https://bscscan.com/address/',
    txHashHint: '0x... (66-char BSC transaction hash)',
    minConfirmations: 3,
  },
  USDT_POLYGON: {
    id: 'USDT_POLYGON',
    symbol: 'USDT',
    name: 'Tether USDT',
    network: 'Polygon (PoS)',
    address: '0xeCee277bB7763B4e801492b3aF5E13FDb40822Fa',
    decimals: 6,
    explorerTxUrl: 'https://polygonscan.com/tx/',
    explorerAddressUrl: 'https://polygonscan.com/address/',
    txHashHint: '0x... (66-char Polygon transaction hash)',
    minConfirmations: 5,
  },
  SOL: {
    id: 'SOL',
    symbol: 'SOL',
    name: 'Solana',
    network: 'Solana Mainnet',
    address: 'GdEtD1GnudjQrEHGogVUxaG2763vk2qKBCmgdfm6ANhb',
    decimals: 9,
    explorerTxUrl: 'https://solscan.io/tx/',
    explorerAddressUrl: 'https://solscan.io/account/',
    txHashHint: 'Base58 Solana transaction signature',
    minConfirmations: 1,
  },
  BTC: {
    id: 'BTC',
    symbol: 'BTC',
    name: 'Bitcoin',
    network: 'Bitcoin Mainnet (SegWit)',
    address: 'bc1qwkwkfgs9dsp5edacynu39pw294fl8r9lj5xnze',
    decimals: 8,
    explorerTxUrl: 'https://mempool.space/tx/',
    explorerAddressUrl: 'https://mempool.space/address/',
    txHashHint: '64-char Bitcoin TXID',
    minConfirmations: 1,
  },
  ETH: {
    id: 'ETH',
    symbol: 'ETH',
    name: 'Ethereum',
    network: 'Ethereum Mainnet (ERC20)',
    address: '0xeCee277bB7763B4e801492b3aF5E13FDb40822Fa',
    decimals: 18,
    explorerTxUrl: 'https://etherscan.io/tx/',
    explorerAddressUrl: 'https://etherscan.io/address/',
    txHashHint: '0x... (66-char Ethereum transaction hash)',
    minConfirmations: 1,
  },
  LTC: {
    id: 'LTC',
    symbol: 'LTC',
    name: 'Litecoin',
    network: 'Litecoin Network (SegWit)',
    address: 'ltc1q540ayuj2g0cq2fwzmv8gqt9duus0tncuy8hkjz',
    decimals: 8,
    explorerTxUrl: 'https://litecoinspace.org/tx/',
    explorerAddressUrl: 'https://litecoinspace.org/address/',
    txHashHint: '64-char Litecoin TXID',
    minConfirmations: 1,
  },
};

export const COIN_QR_IMAGES: Partial<Record<CoinId, string>> = {
  USDT_POLYGON: '/assets/aistudio/qr_usdt_polygon.png',
  USDT_BEP20: '/assets/aistudio/qr_usdt_bep20.png',
  SOL: '/assets/aistudio/qr_sol.png',
  BTC: '/assets/aistudio/qr_btc.png',
  ETH: '/assets/aistudio/qr_eth.png',
  LTC: '/assets/aistudio/qr_ltc.png',
};

export const COIN_USD_PRICES: Record<CoinId, number> = {
  BTC: 90000,
  ETH: 3500,
  SOL: 200,
  LTC: 100,
  USDT_BEP20: 1,
  USDT_POLYGON: 1,
};

const priceListeners = new Set<() => void>();

export function updateLiveCoinPrices(
  next: Partial<Record<CoinId, number>>
): Record<CoinId, number> {
  let changed = false;
  (Object.keys(next) as CoinId[]).forEach((coin) => {
    const val = Number(next[coin]);
    if (Number.isFinite(val) && val > 0 && COIN_USD_PRICES[coin] !== val) {
      COIN_USD_PRICES[coin] = val;
      changed = true;
    }
  });
  if (changed) {
    priceListeners.forEach((fn) => fn());
  }
  return { ...COIN_USD_PRICES };
}

export function subscribeLiveCoinPrices(listener: () => void): () => void {
  priceListeners.add(listener);
  return () => {
    priceListeners.delete(listener);
  };
}

export function formatDealAmountDisplay(amount: number, coin: CoinId): string {
  const price = COIN_USD_PRICES[coin] || 1;
  const usdVal = (Number(amount) || 0) * price;
  const sym = SUPPORTED_COINS[coin]?.symbol || coin;
  return `$${usdVal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} (${amount} ${sym})`;
}

export const COIN_LIST: CoinConfig[] = [
  SUPPORTED_COINS.USDT_BEP20,
  SUPPORTED_COINS.USDT_POLYGON,
  SUPPORTED_COINS.SOL,
  SUPPORTED_COINS.BTC,
  SUPPORTED_COINS.ETH,
  SUPPORTED_COINS.LTC,
];

export function isValidCoinId(value: string): value is CoinId {
  return value in SUPPORTED_COINS;
}

export const PLATFORM_FEE_RATE = 0.005; // 0.5% flat fee on every deal

export const DEAL_DETAIL_CATEGORIES = [
  'Roblox Limiteds',
  'CSGO Skins',
  'Ingame Items',
  'Currency Exchange',
  'Robux',
  'Other',
] as const;

function round8(val: number): number {
  return Number(val.toFixed(8));
}

export function calculateDealFeeBreakdown(
  amount: number,
  feePayer: 'sender' | 'receiver' | 'split' | null | undefined
) {
  const baseAmount = Math.max(0, Number(amount) || 0);
  const totalFee = round8(baseAmount * PLATFORM_FEE_RATE);
  const senderFee =
    feePayer === 'sender'
      ? totalFee
      : feePayer === 'split'
        ? round8(totalFee / 2)
        : 0;
  const receiverFee =
    feePayer === 'receiver'
      ? totalFee
      : feePayer === 'split'
        ? round8(totalFee - senderFee)
        : 0;
  const senderFundsRequired = round8(baseAmount + senderFee);
  const sellerReceives = Math.max(0, round8(baseAmount - receiverFee));
  return {
    baseAmount,
    totalFee,
    senderFee,
    receiverFee,
    senderFundsRequired,
    sellerReceives,
  };
}
