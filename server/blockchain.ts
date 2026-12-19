import { SUPPORTED_COINS, type CoinId } from '../src/shared/coins.ts';

export interface VerificationResult {
  verified: boolean;
  txHash: string;
  coin: CoinId;
  amount: number;
  confirmations: number;
  recipient: string;
  sender: string | null;
  error?: string;
}

const BSC_USDT_CONTRACT = '0x55d398326f99059ff775485246999027b3197955';
const POLYGON_USDT_CONTRACT = '0xc2132d05d31c914a87c6611c10748aeb04b58e8f';
const ERC20_TRANSFER_TOPIC =
  '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';

const RPC_ENDPOINTS: Record<'ETH' | 'BSC' | 'POLYGON' | 'SOL', string[]> = {
  ETH: [
    ...(process.env.ETH_RPC_URL?.trim() ? [process.env.ETH_RPC_URL.trim()] : []),
    'https://ethereum-rpc.publicnode.com',
    'https://eth.llamarpc.com',
    'https://cloudflare-eth.com',
  ],
  BSC: [
    ...(process.env.BSC_RPC_URL?.trim() ? [process.env.BSC_RPC_URL.trim()] : []),
    'https://bsc-rpc.publicnode.com',
    'https://bsc-dataseed.binance.org',
    'https://bsc-dataseed1.defibit.io',
  ],
  POLYGON: [
    ...(process.env.POLYGON_RPC_URL?.trim() ? [process.env.POLYGON_RPC_URL.trim()] : []),
    'https://polygon-bor-rpc.publicnode.com',
    'https://polygon-rpc.com',
  ],
  SOL: [
    ...(process.env.SOL_RPC_URL?.trim() ? [process.env.SOL_RPC_URL.trim()] : []),
    'https://api.mainnet-beta.solana.com',
  ],
};

async function fetchJsonWithTimeout(
  url: string,
  options: RequestInit = {},
  timeoutMs = 10000
): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    if (!res.ok) {
      let hostLabel = 'blockchain node';
      try {
        hostLabel = new URL(url).hostname;
      } catch {
        hostLabel = 'blockchain node';
      }
      throw new Error(`HTTP ${res.status} from ${hostLabel}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function rpcCall(
  chain: 'ETH' | 'BSC' | 'POLYGON' | 'SOL',
  method: string,
  params: unknown[]
): Promise<unknown> {
  const endpoints = RPC_ENDPOINTS[chain];
  let lastError: unknown = null;
  for (const url of endpoints) {
    try {
      const data = (await fetchJsonWithTimeout(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
      })) as { result?: unknown; error?: { message?: string } };
      if (data.error) {
        lastError = new Error(data.error.message || 'RPC error');
        continue;
      }
      return data.result;
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError instanceof Error
    ? lastError
    : new Error(`All ${chain} RPC endpoints failed`);
}

function normalizeEvmAddress(addr: string): string {
  return addr.trim().toLowerCase();
}

function topicToAddress(topic: string): string {
  const clean = topic.toLowerCase().replace(/^0x/, '');
  return `0x${clean.slice(-40)}`;
}

function hexToScaledAmount(hexValue: string, decimals: number): number {
  const clean = hexValue.startsWith('0x') ? hexValue : `0x${hexValue}`;
  const big = BigInt(clean);
  const divisor = 10n ** BigInt(decimals);
  const whole = big / divisor;
  const frac = big % divisor;
  const fracStr = frac.toString().padStart(decimals, '0').slice(0, 8);
  return parseFloat(`${whole.toString()}.${fracStr}`);
}

interface EvmReceiptLog {
  address?: string;
  topics?: string[];
  data?: string;
}

interface EvmReceipt {
  status?: string;
  blockNumber?: string;
  to?: string | null;
  from?: string;
  logs?: EvmReceiptLog[];
}

interface EvmTx {
  to?: string | null;
  from?: string;
  value?: string;
  blockNumber?: string | null;
}

async function verifyEvmNative(
  chain: 'ETH' | 'BSC' | 'POLYGON',
  coin: CoinId,
  txHash: string,
  expectedAddress: string,
  decimals: number
): Promise<VerificationResult> {
  if (!/^0x[a-fA-F0-9]{64}$/.test(txHash)) {
    return {
      verified: false,
      txHash,
      coin,
      amount: 0,
      confirmations: 0,
      recipient: expectedAddress,
      sender: null,
      error: 'Invalid EVM transaction hash format (expected 0x + 64 hex characters).',
    };
  }

  const [tx, receipt, latestBlockHex] = await Promise.all([
    rpcCall(chain, 'eth_getTransactionByHash', [txHash]) as Promise<EvmTx | null>,
    rpcCall(chain, 'eth_getTransactionReceipt', [txHash]) as Promise<EvmReceipt | null>,
    rpcCall(chain, 'eth_blockNumber', []) as Promise<string>,
  ]);

  if (!tx || !receipt) {
    return {
      verified: false,
      txHash,
      coin,
      amount: 0,
      confirmations: 0,
      recipient: expectedAddress,
      sender: null,
      error: 'Transaction not found or still pending on-chain.',
    };
  }

  if (receipt.status !== '0x1') {
    return {
      verified: false,
      txHash,
      coin,
      amount: 0,
      confirmations: 0,
      recipient: expectedAddress,
      sender: tx.from ?? null,
      error: 'Transaction reverted or failed on-chain.',
    };
  }

  const target = normalizeEvmAddress(expectedAddress);
  if (!tx.to || normalizeEvmAddress(tx.to) !== target) {
    return {
      verified: false,
      txHash,
      coin,
      amount: 0,
      confirmations: 0,
      recipient: expectedAddress,
      sender: tx.from ?? null,
      error: `Transaction recipient (${tx.to || 'none'}) does not match Swift MM escrow address.`,
    };
  }

  const amount = hexToScaledAmount(tx.value || '0x0', decimals);
  const latestBlock = parseInt(latestBlockHex, 16);
  const txBlock = receipt.blockNumber ? parseInt(receipt.blockNumber, 16) : latestBlock;
  const confirmations = Math.max(1, latestBlock - txBlock + 1);

  return {
    verified: amount > 0,
    txHash,
    coin,
    amount,
    confirmations,
    recipient: expectedAddress,
    sender: tx.from ?? null,
    error: amount > 0 ? undefined : 'Transaction transferred 0 value.',
  };
}

async function verifyEvmToken(
  chain: 'ETH' | 'BSC' | 'POLYGON',
  coin: CoinId,
  txHash: string,
  expectedAddress: string,
  tokenContract: string,
  decimals: number
): Promise<VerificationResult> {
  if (!/^0x[a-fA-F0-9]{64}$/.test(txHash)) {
    return {
      verified: false,
      txHash,
      coin,
      amount: 0,
      confirmations: 0,
      recipient: expectedAddress,
      sender: null,
      error: 'Invalid transaction hash format (expected 0x + 64 hex characters).',
    };
  }

  const [receipt, latestBlockHex] = await Promise.all([
    rpcCall(chain, 'eth_getTransactionReceipt', [txHash]) as Promise<EvmReceipt | null>,
    rpcCall(chain, 'eth_blockNumber', []) as Promise<string>,
  ]);

  if (!receipt) {
    return {
      verified: false,
      txHash,
      coin,
      amount: 0,
      confirmations: 0,
      recipient: expectedAddress,
      sender: null,
      error: 'Transaction not found or not yet mined on-chain.',
    };
  }

  if (receipt.status !== '0x1') {
    return {
      verified: false,
      txHash,
      coin,
      amount: 0,
      confirmations: 0,
      recipient: expectedAddress,
      sender: receipt.from ?? null,
      error: 'Transaction failed on-chain.',
    };
  }

  const targetAddr = normalizeEvmAddress(expectedAddress);
  const targetContract = normalizeEvmAddress(tokenContract);
  let matchedAmount = 0;
  let sender: string | null = receipt.from ?? null;

  for (const log of receipt.logs ?? []) {
    if (!log.address || normalizeEvmAddress(log.address) !== targetContract) {
      continue;
    }
    const topics = log.topics ?? [];
    if (
      topics.length >= 3 &&
      topics[0].toLowerCase() === ERC20_TRANSFER_TOPIC &&
      topicToAddress(topics[2]) === targetAddr
    ) {
      matchedAmount += hexToScaledAmount(log.data || '0x0', decimals);
      sender = topicToAddress(topics[1]);
    }
  }

  if (matchedAmount <= 0) {
    return {
      verified: false,
      txHash,
      coin,
      amount: 0,
      confirmations: 0,
      recipient: expectedAddress,
      sender,
      error: `No ${SUPPORTED_COINS[coin].symbol} transfer to ${expectedAddress} found in this transaction.`,
    };
  }

  const latestBlock = parseInt(latestBlockHex, 16);
  const txBlock = receipt.blockNumber ? parseInt(receipt.blockNumber, 16) : latestBlock;
  const confirmations = Math.max(1, latestBlock - txBlock + 1);

  return {
    verified: true,
    txHash,
    coin,
    amount: matchedAmount,
    confirmations,
    recipient: expectedAddress,
    sender,
  };
}

interface BitcoinTxResponse {
  txid?: string;
  status?: {
    confirmed?: boolean;
    block_height?: number;
  };
  vout?: Array<{
    scriptpubkey_address?: string;
    value?: number;
  }>;
  vin?: Array<{
    prevout?: {
      scriptpubkey_address?: string;
    };
  }>;
}

async function verifyBitcoinTx(
  txHash: string,
  expectedAddress: string
): Promise<VerificationResult> {
  const cleanHash = txHash.trim();
  if (!/^[a-fA-F0-9]{64}$/.test(cleanHash)) {
    return {
      verified: false,
      txHash: cleanHash,
      coin: 'BTC',
      amount: 0,
      confirmations: 0,
      recipient: expectedAddress,
      sender: null,
      error: 'Invalid Bitcoin TXID format (expected 64 hex characters).',
    };
  }

  let txData: BitcoinTxResponse | null = null;
  let tipHeight: number | null = null;

  for (const baseUrl of ['https://mempool.space/api', 'https://blockstream.info/api']) {
    try {
      txData = (await fetchJsonWithTimeout(`${baseUrl}/tx/${cleanHash}`)) as BitcoinTxResponse;
      const tipText = await fetch(`${baseUrl}/blocks/tip/height`).then((r) =>
        r.ok ? r.text() : null
      );
      if (tipText) tipHeight = parseInt(tipText, 10);
      break;
    } catch {
      continue;
    }
  }

  if (!txData) {
    return {
      verified: false,
      txHash: cleanHash,
      coin: 'BTC',
      amount: 0,
      confirmations: 0,
      recipient: expectedAddress,
      sender: null,
      error: 'Bitcoin transaction not found on Mempool.space / Blockstream.',
    };
  }

  const totalSatoshis = (txData.vout ?? [])
    .filter((out) => out.scriptpubkey_address === expectedAddress)
    .reduce((sum, out) => sum + (out.value ?? 0), 0);

  if (totalSatoshis <= 0) {
    return {
      verified: false,
      txHash: cleanHash,
      coin: 'BTC',
      amount: 0,
      confirmations: 0,
      recipient: expectedAddress,
      sender: txData.vin?.[0]?.prevout?.scriptpubkey_address ?? null,
      error: `Transaction has no outputs paying to ${expectedAddress}.`,
    };
  }

  const confirmed = Boolean(txData.status?.confirmed);
  const blockHeight = txData.status?.block_height;
  const confirmations =
    confirmed && tipHeight && blockHeight
      ? Math.max(1, tipHeight - blockHeight + 1)
      : confirmed
        ? 1
        : 0;

  if (!confirmed) {
    return {
      verified: false,
      txHash: cleanHash,
      coin: 'BTC',
      amount: totalSatoshis / 1e8,
      confirmations: 0,
      recipient: expectedAddress,
      sender: txData.vin?.[0]?.prevout?.scriptpubkey_address ?? null,
      error: 'Bitcoin transaction detected in mempool, awaiting first block confirmation.',
    };
  }

  return {
    verified: true,
    txHash: cleanHash,
    coin: 'BTC',
    amount: totalSatoshis / 1e8,
    confirmations,
    recipient: expectedAddress,
    sender: txData.vin?.[0]?.prevout?.scriptpubkey_address ?? null,
  };
}

async function verifyLitecoinTx(
  txHash: string,
  expectedAddress: string
): Promise<VerificationResult> {
  const cleanHash = txHash.trim();
  if (!/^[a-fA-F0-9]{64}$/.test(cleanHash)) {
    return {
      verified: false,
      txHash: cleanHash,
      coin: 'LTC',
      amount: 0,
      confirmations: 0,
      recipient: expectedAddress,
      sender: null,
      error: 'Invalid Litecoin TXID format (expected 64 hex characters).',
    };
  }

  let txData: BitcoinTxResponse | null = null;
  let tipHeight: number | null = null;

  try {
    txData = (await fetchJsonWithTimeout(
      `https://litecoinspace.org/api/tx/${cleanHash}`
    )) as BitcoinTxResponse;
    const tipText = await fetch('https://litecoinspace.org/api/blocks/tip/height').then((r) =>
      r.ok ? r.text() : null
    );
    if (tipText) tipHeight = parseInt(tipText, 10);
  } catch {
    // Fallback to Blockchair Litecoin API
    try {
      const bc = (await fetchJsonWithTimeout(
        `https://api.blockchair.com/litecoin/dashboards/transaction/${cleanHash}`
      )) as {
        context?: { state?: number };
        data?: Record<
          string,
          {
            transaction?: { block_id?: number };
            inputs?: Array<{ recipient?: string }>;
            outputs?: Array<{ recipient?: string; value?: number }>;
          }
        >;
      };
      const entry = bc.data?.[cleanHash] ?? bc.data?.[cleanHash.toLowerCase()];
      if (entry) {
        const blockId = entry.transaction?.block_id ?? -1;
        txData = {
          txid: cleanHash,
          status: {
            confirmed: blockId > 0,
            block_height: blockId > 0 ? blockId : undefined,
          },
          vin: (entry.inputs ?? []).map((i) => ({
            prevout: { scriptpubkey_address: i.recipient },
          })),
          vout: (entry.outputs ?? []).map((o) => ({
            scriptpubkey_address: o.recipient,
            value: o.value,
          })),
        };
        if (bc.context?.state) tipHeight = bc.context.state;
      }
    } catch {
      txData = null;
    }
  }

  if (!txData) {
    return {
      verified: false,
      txHash: cleanHash,
      coin: 'LTC',
      amount: 0,
      confirmations: 0,
      recipient: expectedAddress,
      sender: null,
      error: 'Litecoin transaction not found on LitecoinSpace / Blockchair.',
    };
  }

  const targetLower = expectedAddress.trim().toLowerCase();
  const totalLitoshis = (txData.vout ?? [])
    .filter(
      (out) =>
        out.scriptpubkey_address &&
        out.scriptpubkey_address.trim().toLowerCase() === targetLower
    )
    .reduce((sum, out) => sum + (out.value ?? 0), 0);

  if (totalLitoshis <= 0) {
    return {
      verified: false,
      txHash: cleanHash,
      coin: 'LTC',
      amount: 0,
      confirmations: 0,
      recipient: expectedAddress,
      sender: txData.vin?.[0]?.prevout?.scriptpubkey_address ?? null,
      error: `Transaction has no outputs paying to ${expectedAddress}.`,
    };
  }

  const confirmed = Boolean(txData.status?.confirmed);
  const blockHeight = txData.status?.block_height;
  const confirmations =
    confirmed && tipHeight && blockHeight
      ? Math.max(1, tipHeight - blockHeight + 1)
      : confirmed
        ? 1
        : 0;

  if (!confirmed) {
    return {
      verified: false,
      txHash: cleanHash,
      coin: 'LTC',
      amount: totalLitoshis / 1e8,
      confirmations: 0,
      recipient: expectedAddress,
      sender: txData.vin?.[0]?.prevout?.scriptpubkey_address ?? null,
      error: 'Litecoin transaction detected in mempool, awaiting first block confirmation.',
    };
  }

  return {
    verified: true,
    txHash: cleanHash,
    coin: 'LTC',
    amount: totalLitoshis / 1e8,
    confirmations,
    recipient: expectedAddress,
    sender: txData.vin?.[0]?.prevout?.scriptpubkey_address ?? null,
  };
}

interface SolanaTransactionResult {
  slot?: number;
  meta?: {
    err: unknown;
    preBalances?: number[];
    postBalances?: number[];
  };
  transaction?: {
    message?: {
      accountKeys?: Array<string | { pubkey: string }>;
    };
  };
}

async function verifySolanaTx(
  signature: string,
  expectedAddress: string
): Promise<VerificationResult> {
  const cleanSig = signature.trim();
  if (!/^[1-9A-HJ-NP-Za-km-z]{64,96}$/.test(cleanSig)) {
    return {
      verified: false,
      txHash: cleanSig,
      coin: 'SOL',
      amount: 0,
      confirmations: 0,
      recipient: expectedAddress,
      sender: null,
      error: 'Invalid Solana transaction signature format.',
    };
  }

  const tx = (await rpcCall('SOL', 'getTransaction', [
    cleanSig,
    { encoding: 'jsonParsed', maxSupportedTransactionVersion: 0, commitment: 'confirmed' },
  ])) as SolanaTransactionResult | null;

  if (!tx || !tx.meta) {
    return {
      verified: false,
      txHash: cleanSig,
      coin: 'SOL',
      amount: 0,
      confirmations: 0,
      recipient: expectedAddress,
      sender: null,
      error: 'Solana transaction not found or not yet confirmed.',
    };
  }

  if (tx.meta.err !== null) {
    return {
      verified: false,
      txHash: cleanSig,
      coin: 'SOL',
      amount: 0,
      confirmations: 0,
      recipient: expectedAddress,
      sender: null,
      error: 'Solana transaction failed on-chain.',
    };
  }

  const rawKeys = tx.transaction?.message?.accountKeys ?? [];
  const keys = rawKeys.map((k) => (typeof k === 'string' ? k : k.pubkey));
  const idx = keys.findIndex((k) => k === expectedAddress);

  if (idx === -1) {
    return {
      verified: false,
      txHash: cleanSig,
      coin: 'SOL',
      amount: 0,
      confirmations: 0,
      recipient: expectedAddress,
      sender: keys[0] ?? null,
      error: `Escrow address ${expectedAddress} was not part of this Solana transaction.`,
    };
  }

  const pre = tx.meta.preBalances?.[idx] ?? 0;
  const post = tx.meta.postBalances?.[idx] ?? 0;
  const lamportsDelta = post - pre;

  if (lamportsDelta <= 0) {
    return {
      verified: false,
      txHash: cleanSig,
      coin: 'SOL',
      amount: 0,
      confirmations: 0,
      recipient: expectedAddress,
      sender: keys[0] ?? null,
      error: 'No net SOL credit received at the Swift MM Solana address in this transaction.',
    };
  }

  return {
    verified: true,
    txHash: cleanSig,
    coin: 'SOL',
    amount: lamportsDelta / 1e9,
    confirmations: 1,
    recipient: expectedAddress,
    sender: keys[0] ?? null,
  };
}

export async function verifyBlockchainDeposit(
  coin: CoinId,
  txHash: string
): Promise<VerificationResult> {
  const config = SUPPORTED_COINS[coin];
  const cleanHash = txHash.trim();

  try {
    switch (coin) {
      case 'ETH':
        return await verifyEvmNative('ETH', coin, cleanHash, config.address, 18);
      case 'USDT_BEP20':
        return await verifyEvmToken(
          'BSC',
          coin,
          cleanHash,
          config.address,
          BSC_USDT_CONTRACT,
          18
        );
      case 'USDT_POLYGON':
        return await verifyEvmToken(
          'POLYGON',
          coin,
          cleanHash,
          config.address,
          POLYGON_USDT_CONTRACT,
          6
        );
      case 'LTC':
        return await verifyLitecoinTx(cleanHash, config.address);
      case 'BTC':
        return await verifyBitcoinTx(cleanHash, config.address);
      case 'SOL':
        return await verifySolanaTx(cleanHash, config.address);
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Blockchain RPC lookup failed';
    return {
      verified: false,
      txHash: cleanHash,
      coin,
      amount: 0,
      confirmations: 0,
      recipient: config.address,
      sender: null,
      error: `Unable to verify transaction on ${config.network}: ${msg}`,
    };
  }
}

export interface RecentAddressTx {
  txHash: string;
  confirmed: boolean;
  amount: number | null;
}

export async function fetchRecentIncomingTransactions(
  coin: CoinId
): Promise<RecentAddressTx[]> {
  const config = SUPPORTED_COINS[coin];
  try {
    if (coin === 'BTC') {
      const txs = (await fetchJsonWithTimeout(
        `https://mempool.space/api/address/${config.address}/txs`
      )) as BitcoinTxResponse[];
      return (txs ?? []).slice(0, 10).map((tx) => {
        const sats = (tx.vout ?? [])
          .filter((v) => v.scriptpubkey_address === config.address)
          .reduce((s, v) => s + (v.value ?? 0), 0);
        return {
          txHash: tx.txid ?? '',
          confirmed: Boolean(tx.status?.confirmed),
          amount: sats > 0 ? sats / 1e8 : null,
        };
      });
    }
    if (coin === 'LTC') {
      const targetLower = config.address.trim().toLowerCase();
      const txs = (await fetchJsonWithTimeout(
        `https://litecoinspace.org/api/address/${config.address}/txs`
      )) as BitcoinTxResponse[];
      return (txs ?? []).slice(0, 10).map((tx) => {
        const lits = (tx.vout ?? [])
          .filter(
            (v) =>
              v.scriptpubkey_address &&
              v.scriptpubkey_address.trim().toLowerCase() === targetLower
          )
          .reduce((s, v) => s + (v.value ?? 0), 0);
        return {
          txHash: tx.txid ?? '',
          confirmed: Boolean(tx.status?.confirmed),
          amount: lits > 0 ? lits / 1e8 : null,
        };
      });
    }
    if (coin === 'SOL') {
      const sigs = (await rpcCall('SOL', 'getSignaturesForAddress', [
        config.address,
        { limit: 8 },
      ])) as Array<{ signature: string; confirmationStatus?: string; err: unknown }>;
      const validSigs = (sigs ?? []).filter((s) => s.err === null).slice(0, 6);
      const inspected = await Promise.all(
        validSigs.map(async (s) => {
          const confirmed =
            s.confirmationStatus === 'confirmed' ||
            s.confirmationStatus === 'finalized';
          let amount: number | null = null;
          try {
            const tx = (await rpcCall('SOL', 'getTransaction', [
              s.signature,
              {
                encoding: 'jsonParsed',
                maxSupportedTransactionVersion: 0,
                commitment: 'confirmed',
              },
            ])) as SolanaTransactionResult | null;
            if (tx?.meta && tx.meta.err === null) {
              const keys = (tx.transaction?.message?.accountKeys ?? []).map((k) =>
                typeof k === 'string' ? k : k.pubkey
              );
              const idx = keys.findIndex((k) => k === config.address);
              if (idx !== -1) {
                const pre = tx.meta.preBalances?.[idx] ?? 0;
                const post = tx.meta.postBalances?.[idx] ?? 0;
                const delta = post - pre;
                if (delta > 0) amount = delta / 1e9;
              }
            }
          } catch {
            amount = null;
          }
          return {
            txHash: s.signature,
            confirmed,
            amount,
          };
        })
      );
      return inspected.filter((item) => item.amount === null || item.amount > 0);
    }
    if (coin === 'ETH') {
      const targetLower = normalizeEvmAddress(config.address);
      const data = (await fetchJsonWithTimeout(
        `https://eth.blockscout.com/api/v2/addresses/${config.address}/transactions?filter=to`
      )) as {
        items?: Array<{
          hash?: string;
          to?: { hash?: string } | null;
          value?: string;
          result?: string;
          status?: string;
        }>;
      };
      return (data.items ?? [])
        .filter(
          (item) =>
            item.hash &&
            item.to?.hash &&
            normalizeEvmAddress(item.to.hash) === targetLower
        )
        .slice(0, 10)
        .map((item) => {
          const wei = BigInt(item.value || '0');
          const divisor = 10n ** 18n;
          const whole = wei / divisor;
          const frac = (wei % divisor).toString().padStart(18, '0').slice(0, 8);
          const amount = parseFloat(`${whole.toString()}.${frac}`);
          const confirmed =
            item.status === 'ok' || item.result === 'success';
          return {
            txHash: item.hash!,
            confirmed,
            amount: amount > 0 ? amount : null,
          };
        })
        .filter((item) => item.amount !== null && item.amount > 0);
    }
    if (coin === 'USDT_BEP20' || coin === 'USDT_POLYGON') {
      const chain = coin === 'USDT_BEP20' ? 'BSC' : 'POLYGON';
      const contract =
        coin === 'USDT_BEP20' ? BSC_USDT_CONTRACT : POLYGON_USDT_CONTRACT;
      const decimals = coin === 'USDT_BEP20' ? 18 : 6;
      const paddedRecipient = `0x${config.address
        .toLowerCase()
        .replace(/^0x/, '')
        .padStart(64, '0')}`;
      const latestHex = (await rpcCall(chain, 'eth_blockNumber', [])) as string;
      const latestBlock = parseInt(latestHex, 16);

      const fetchLogs = async (span: number) => {
        const fromBlock = Math.max(0, latestBlock - span);
        return (await rpcCall(chain, 'eth_getLogs', [
          {
            fromBlock: `0x${fromBlock.toString(16)}`,
            toBlock: 'latest',
            address: contract,
            topics: [ERC20_TRANSFER_TOPIC, null, paddedRecipient],
          },
        ])) as Array<{
          transactionHash?: string;
          data?: string;
        }>;
      };

      let logs: Array<{ transactionHash?: string; data?: string }> = [];
      try {
        logs = await fetchLogs(1200);
      } catch {
        logs = await fetchLogs(300);
      }

      const byHash = new Map<string, number>();
      for (const log of [...(logs ?? [])].reverse()) {
        if (!log.transactionHash) continue;
        const amt = hexToScaledAmount(log.data || '0x0', decimals);
        if (amt <= 0) continue;
        byHash.set(log.transactionHash, Number(((byHash.get(log.transactionHash) ?? 0) + amt).toFixed(8)));
        if (byHash.size >= 10) break;
      }

      return Array.from(byHash.entries()).map(([txHash, amount]) => ({
        txHash,
        confirmed: true,
        amount,
      }));
    }
    return [];
  } catch {
    return [];
  }
}
