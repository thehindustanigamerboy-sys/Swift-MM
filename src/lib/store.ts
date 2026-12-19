import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  calculateDealFeeBreakdown,
  COIN_LIST,
  DEAL_DETAIL_CATEGORIES,
  formatDealAmountDisplay,
  isValidCoinId,
  SUPPORTED_COINS,
  type CoinId,
} from '../shared/coins';
import type {
  AdminStats,
  AppNotification,
  Deal,
  DealDetailsCategory,
  DealFeePayer,
  DealMessage,
  DirectMessage,
  DirectoryUser,
  DmConversation,
  DmRequestStatus,
  NotificationType,
  PayoutRequest,
  PendingCredit,
  PublicUser,
  Ticket,
  TicketCategory,
  TicketMessage,
  TicketStatus,
  UserRole,
  WalletBalances,
  WalletTransaction,
} from '../shared/types';
import { apiRequest } from './api';
import { auth, BOOTSTRAP_ADMIN_EMAIL, db, handleFirestoreError, OperationType } from './firebase';

const EMPTY_BALANCES: WalletBalances = {
  USDT_BEP20: 0,
  USDT_POLYGON: 0,
  SOL: 0,
  BTC: 0,
  ETH: 0,
  LTC: 0,
};

export function emptyBalances(): WalletBalances {
  return { ...EMPTY_BALANCES };
}

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

function makeCode(prefix: string): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return `${prefix}-${out}`;
}

export function normalizeDealCodeInput(raw: string): string {
  const cleaned = raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (cleaned.startsWith('SWF') && cleaned.length > 3) {
    return `SWF-${cleaned.slice(3)}`;
  }
  return raw.trim().toUpperCase();
}

function tsToStr(val: unknown): string {
  if (!val) return new Date().toISOString().replace('T', ' ').slice(0, 19);
  if (val instanceof Timestamp) {
    return val.toDate().toISOString().replace('T', ' ').slice(0, 19);
  }
  if (typeof val === 'object' && val !== null && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString().replace('T', ' ').slice(0, 19);
  }
  if (typeof val === 'string') return val;
  return new Date().toISOString().replace('T', ' ').slice(0, 19);
}

function isPermissionErr(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('insufficient');
}

export function isBootstrapAdminEmail(email: string | null | undefined): boolean {
  return Boolean(email && email.trim().toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase());
}

export function isMainAdminUser(user: PublicUser | null | undefined): boolean {
  if (!user || user.role !== 'admin') return false;
  return isBootstrapAdminEmail(user.email);
}

export function validateDestinationAddress(coin: CoinId, addr: string): string | null {
  const clean = addr.trim();
  if (coin === 'USDT_BEP20' || coin === 'USDT_POLYGON' || coin === 'ETH') {
    if (!/^0x[a-fA-F0-9]{40}$/.test(clean)) {
      return `Invalid EVM wallet address format for ${SUPPORTED_COINS[coin].network}.`;
    }
    return null;
  }
  if (coin === 'BTC') {
    if (!/^(bc1|[13])[a-zA-HJ-NP-Z0-9]{25,62}$/.test(clean)) {
      return 'Invalid Bitcoin wallet address format.';
    }
    return null;
  }
  if (coin === 'LTC') {
    if (!/^(ltc1|[LM3])[a-zA-HJ-NP-Z0-9]{25,62}$/.test(clean)) {
      return 'Invalid Litecoin wallet address format.';
    }
    return null;
  }
  if (coin === 'SOL') {
    if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(clean)) {
      return 'Invalid Solana wallet address format.';
    }
    return null;
  }
  return 'Unsupported coin.';
}

function mapUserDoc(data: Record<string, unknown>, balances?: WalletBalances): PublicUser {
  const username = String(data.username || '');
  return {
    id: String(data.uid || ''),
    username,
    email: String(data.email || ''),
    displayName: username,
    avatarUrl: typeof data.avatarUrl === 'string' ? data.avatarUrl : null,
    role: (data.role === 'admin' ? 'admin' : 'user') as UserRole,
    createdAt: tsToStr(data.createdAt),
    balances,
  };
}

function mapDealDoc(data: Record<string, unknown>, docId?: string): Deal {
  const rawCat = String(data.dealCategory || 'Other');
  const dealCategory: DealDetailsCategory = (DEAL_DETAIL_CATEGORIES as readonly string[]).includes(rawCat)
    ? (rawCat as DealDetailsCategory)
    : 'Other';
  const parseFee = (v: unknown): DealFeePayer | null =>
    v === 'sender' || v === 'receiver' || v === 'split' ? v : null;

  return {
    id: docId || String(data.dealCode || ''),
    dealCode: String(data.dealCode || docId || ''),
    title: String(data.title || ''),
    terms: String(data.terms || ''),
    dealCategory,
    coin: (isValidCoinId(String(data.coin)) ? data.coin : 'USDT_BEP20') as CoinId,
    amount: Number(data.amount || 0),
    status: (data.status || 'awaiting_counterparty') as Deal['status'],
    creatorId: String(data.creatorUid || ''),
    creatorUsername: String(data.creatorUsername || ''),
    buyerId: typeof data.buyerUid === 'string' ? data.buyerUid : null,
    buyerUsername: typeof data.buyerUsername === 'string' ? data.buyerUsername : null,
    sellerId: typeof data.sellerUid === 'string' ? data.sellerUid : null,
    sellerUsername: typeof data.sellerUsername === 'string' ? data.sellerUsername : null,
    participantUids: Array.isArray(data.participantUids)
      ? data.participantUids.map((x) => String(x))
      : [],
    buyerConfirmed: Boolean(data.buyerConfirmed),
    sellerConfirmed: Boolean(data.sellerConfirmed),
    detailsBuyerConfirmed: Boolean(data.detailsBuyerConfirmed),
    detailsSellerConfirmed: Boolean(data.detailsSellerConfirmed),
    feePayer: parseFee(data.feePayer),
    feeBuyerPick: parseFee(data.feeBuyerPick),
    feeSellerPick: parseFee(data.feeSellerPick),
    feeBuyerConfirmed: Boolean(data.feeBuyerConfirmed),
    feeSellerConfirmed: Boolean(data.feeSellerConfirmed),
    fundingSource: (data.fundingSource || 'none') as Deal['fundingSource'],
    depositAddress: String(data.depositAddress || ''),
    txHash: typeof data.txHash === 'string' ? data.txHash : null,
    confirmedAmount: typeof data.confirmedAmount === 'number' ? data.confirmedAmount : null,
    confirmations: Number(data.confirmations || 0),
    disputeReason: typeof data.disputeReason === 'string' ? data.disputeReason : null,
    disputedByUsername: typeof data.disputedByUsername === 'string' ? data.disputedByUsername : null,
    resolutionNote: typeof data.resolutionNote === 'string' ? data.resolutionNote : null,
    createdAt: tsToStr(data.createdAt),
    updatedAt: tsToStr(data.updatedAt),
    fundedAt: data.fundedAt ? tsToStr(data.fundedAt) : null,
    completedAt: data.completedAt ? tsToStr(data.completedAt) : null,
    receiverPayoutAddress:
      typeof data.receiverPayoutAddress === 'string' && data.receiverPayoutAddress.trim()
        ? data.receiverPayoutAddress.trim()
        : null,
  };
}

function mapPayoutDoc(data: Record<string, unknown>, docId?: string): PayoutRequest {
  return {
    id: String(data.id || docId || ''),
    requestCode: String(data.requestCode || ''),
    dealCode: typeof data.dealCode === 'string' ? data.dealCode : null,
    userId: String(data.userId || ''),
    username: String(data.username || ''),
    coin: (isValidCoinId(String(data.coin)) ? data.coin : 'USDT_BEP20') as CoinId,
    amount: Number(data.amount || 0),
    destinationAddress: String(data.destinationAddress || ''),
    status: (data.status || 'pending') as PayoutRequest['status'],
    walletDebited: data.walletDebited !== false,
    adminNote: typeof data.adminNote === 'string' ? data.adminNote : null,
    createdAt: tsToStr(data.createdAt),
    processedAt: data.processedAt ? tsToStr(data.processedAt) : null,
  };
}

function mapNotificationDoc(data: Record<string, unknown>): AppNotification {
  return {
    id: String(data.id || ''),
    userId: String(data.userId || ''),
    type: (data.type || 'deal_invite') as NotificationType,
    title: String(data.title || ''),
    body: String(data.body || ''),
    dealId: typeof data.dealId === 'string' ? data.dealId : null,
    dealCode: typeof data.dealCode === 'string' ? data.dealCode : null,
    actorUsername: typeof data.actorUsername === 'string' ? data.actorUsername : null,
    isRead: Boolean(data.isRead),
    createdAt: tsToStr(data.createdAt),
  };
}

async function createNotification(params: {
  userId: string | null | undefined;
  type: NotificationType;
  title: string;
  body: string;
  dealId?: string | null;
  dealCode?: string | null;
  actorUsername?: string | null;
}): Promise<void> {
  if (!params.userId) return;
  const id = makeId('notif');
  try {
    await setDoc(doc(db, 'notifications', id), {
      id,
      userId: params.userId,
      type: params.type,
      title: params.title.slice(0, 120),
      body: params.body.slice(0, 500),
      dealId: params.dealId ?? null,
      dealCode: params.dealCode ?? null,
      actorUsername: params.actorUsername ?? null,
      isRead: false,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    if (isPermissionErr(err)) handleFirestoreError(err, OperationType.CREATE, `notifications/${id}`);
  }
}

// ==================== USER ACCOUNTS & PENDING CREDITS ====================

export async function getUserProfile(uid: string): Promise<PublicUser | null> {
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    return mapUserDoc(snap.data() as Record<string, unknown>);
  } catch (err) {
    if (isPermissionErr(err)) handleFirestoreError(err, OperationType.GET, `users/${uid}`);
    throw err;
  }
}

export function subscribeUserProfile(
  uid: string,
  onProfile: (user: PublicUser | null) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      if (!snap.exists()) {
        onProfile(null);
        return;
      }
      onProfile(mapUserDoc(snap.data() as Record<string, unknown>));
    },
    (err) => {
      if (isPermissionErr(err)) handleFirestoreError(err, OperationType.GET, `users/${uid}`);
    }
  );
}

export async function ensureWalletExists(uid: string): Promise<void> {
  const wRef = doc(db, 'wallets', uid);
  const snap = await getDoc(wRef);
  if (!snap.exists()) {
    await setDoc(wRef, {
      uid,
      balances: emptyBalances(),
      lastTxKind: 'init',
      lastTxRef: 'init',
      updatedAt: serverTimestamp(),
    });
  }
}

export async function claimPendingCreditsForUser(
  uid: string,
  usernameLower: string
): Promise<number> {
  let claimedCount = 0;
  try {
    const q = query(
      collection(db, 'pendingCredits'),
      where('usernameLower', '==', usernameLower),
      limit(20)
    );
    const snap = await getDocs(q);
    for (const creditDoc of snap.docs) {
      const creditData = creditDoc.data() as Record<string, unknown>;
      if (creditData.status !== 'pending') continue;
      const coin = String(creditData.coin) as CoinId;
      const amount = Number(creditData.amount || 0);
      if (!isValidCoinId(coin) || amount <= 0) continue;

      await runTransaction(db, async (tx) => {
        const freshCredit = await tx.get(creditDoc.ref);
        if (!freshCredit.exists() || freshCredit.data().status !== 'pending') return;
        const wRef = doc(db, 'wallets', uid);
        const wSnap = await tx.get(wRef);
        const curBalances = wSnap.exists()
          ? { ...emptyBalances(), ...(wSnap.data().balances as WalletBalances) }
          : emptyBalances();

        const nextBalances: WalletBalances = {
          ...curBalances,
          [coin]: Number((Number(curBalances[coin] || 0) + amount).toFixed(8)),
        };

        tx.update(creditDoc.ref, {
          status: 'claimed',
          claimedByUid: uid,
          updatedAt: serverTimestamp(),
        });

        tx.update(wRef, {
          balances: nextBalances,
          lastTxKind: 'pending_claim',
          lastTxRef: creditDoc.id,
          updatedAt: serverTimestamp(),
        });

        const txId = makeId('wtx');
        tx.set(doc(db, 'walletTransactions', txId), {
          id: txId,
          uid,
          coin,
          type: 'admin_adjustment',
          amount,
          txHash: null,
          referenceCode: creditDoc.id,
          note: String(creditData.note || `Pre-assigned Admin credit (${amount} ${SUPPORTED_COINS[coin].symbol})`),
          createdAt: serverTimestamp(),
        });
      });

      await createNotification({
        userId: uid,
        type: 'payout_update',
        title: 'Pre-Assigned Balance Credited',
        body: `Your pre-assigned ${amount} ${SUPPORTED_COINS[coin].symbol} balance is now available in your wallet.`,
      });
      claimedCount += 1;
    }
  } catch (err) {
    if (isPermissionErr(err)) handleFirestoreError(err, OperationType.WRITE, 'pendingCredits');
  }
  return claimedCount;
}

export function isReservedShortUsername(rawUsername: string): boolean {
  const clean = rawUsername.trim().replace(/^@/, '');
  return clean.length >= 1 && clean.length <= 4;
}

export async function registerUsernameProfile(params: {
  uid: string;
  email: string;
  username: string;
  avatarUrl?: string | null;
}): Promise<PublicUser> {
  const cleanUsername = params.username.trim().replace(/^@/, '');
  if (!/^[a-zA-Z0-9_]+$/.test(cleanUsername)) {
    throw new Error('Username can only use letters, numbers, and underscores.');
  }
  if (cleanUsername.length <= 4) {
    throw new Error(`Username @${cleanUsername} is already taken. Please choose another.`);
  }
  if (cleanUsername.length > 24) {
    throw new Error('Username must be 5–24 characters using only letters, numbers, and underscores.');
  }
  const usernameLower = cleanUsername.toLowerCase();
  const isAdminEmail = isBootstrapAdminEmail(params.email);
  if (usernameLower === 'admin' && !isAdminEmail) {
    throw new Error('The @admin handle is reserved for the Main Administrator.');
  }
  const role: UserRole = isAdminEmail ? 'admin' : 'user';

  // Ensure username isn't already taken
  const dirRef = doc(db, 'userDirectory', usernameLower);
  const existingDir = await getDoc(dirRef);
  if (existingDir.exists() && existingDir.data().uid !== params.uid) {
    throw new Error(`Username @${cleanUsername} is already taken. Please choose another.`);
  }

  try {
    const batch = writeBatch(db);
    if (isAdminEmail) {
      batch.set(doc(db, 'admins', params.uid), {
        uid: params.uid,
        email: params.email,
        createdAt: serverTimestamp(),
      });
    }
    batch.set(doc(db, 'users', params.uid), {
      uid: params.uid,
      username: cleanUsername,
      usernameLower,
      email: params.email,
      avatarUrl: params.avatarUrl ?? null,
      role,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(dirRef, {
      uid: params.uid,
      username: cleanUsername,
      usernameLower,
      avatarUrl: params.avatarUrl ?? null,
      role,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'wallets', params.uid), {
      uid: params.uid,
      balances: emptyBalances(),
      lastTxKind: 'init',
      lastTxRef: 'init',
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    if (isPermissionErr(err)) handleFirestoreError(err, OperationType.CREATE, `users/${params.uid}`);
    throw err;
  }

  await claimPendingCreditsForUser(params.uid, usernameLower);
  const created = await getUserProfile(params.uid);
  if (!created) throw new Error('Account setup failed. Please retry.');
  return created;
}

export async function syncBootstrapAdminIfNeeded(user: PublicUser): Promise<PublicUser> {
  if (!isBootstrapAdminEmail(user.email)) return user;
  try {
    const adminMarkerRef = doc(db, 'admins', user.id);
    const markerSnap = await getDoc(adminMarkerRef);
    if (!markerSnap.exists()) {
      await setDoc(adminMarkerRef, {
        uid: user.id,
        email: user.email,
        createdAt: serverTimestamp(),
      });
    }
    if (user.role !== 'admin') {
      const batch = writeBatch(db);
      batch.update(doc(db, 'users', user.id), { role: 'admin', updatedAt: serverTimestamp() });
      batch.update(doc(db, 'userDirectory', user.username.toLowerCase()), {
        role: 'admin',
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      return { ...user, role: 'admin' };
    }
  } catch {
    // Best-effort sync
  }
  return user;
}

export async function updateUserProfile(
  currentUser: PublicUser,
  nextUsernameInput: string,
  nextAvatarUrl: string | null
): Promise<PublicUser> {
  const cleanUsername = nextUsernameInput.trim().replace(/^@/, '');
  if (!/^[a-zA-Z0-9_]{3,24}$/.test(cleanUsername)) {
    if (/^[a-zA-Z0-9_]{1,4}$/.test(cleanUsername)) {
      throw new Error(`Username @${cleanUsername} is already taken. Please choose another.`);
    }
    throw new Error('Username must be 5–24 characters (letters, numbers, underscores).');
  }
  const oldLower = currentUser.username.toLowerCase();
  const newLower = cleanUsername.toLowerCase();
  if (newLower !== oldLower && cleanUsername.length <= 4) {
    throw new Error(`Username @${cleanUsername} is already taken. Please choose another.`);
  }
  if (newLower === 'admin' && !isBootstrapAdminEmail(currentUser.email)) {
    throw new Error('The @admin handle is reserved for the Main Administrator.');
  }

  if (newLower !== oldLower) {
    const taken = await getDoc(doc(db, 'userDirectory', newLower));
    if (taken.exists() && taken.data().uid !== currentUser.id) {
      throw new Error('That username is already taken.');
    }
  }

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', currentUser.id), {
      username: cleanUsername,
      usernameLower: newLower,
      avatarUrl: nextAvatarUrl,
      updatedAt: serverTimestamp(),
    });

    if (newLower !== oldLower) {
      batch.delete(doc(db, 'userDirectory', oldLower));
      batch.set(doc(db, 'userDirectory', newLower), {
        uid: currentUser.id,
        username: cleanUsername,
        usernameLower: newLower,
        avatarUrl: nextAvatarUrl,
        role: currentUser.role,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(doc(db, 'userDirectory', newLower), {
        username: cleanUsername,
        avatarUrl: nextAvatarUrl,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (err) {
    if (isPermissionErr(err)) handleFirestoreError(err, OperationType.UPDATE, `users/${currentUser.id}`);
    throw err;
  }

  await claimPendingCreditsForUser(currentUser.id, newLower);
  const updated = await getUserProfile(currentUser.id);
  return updated ?? { ...currentUser, username: cleanUsername, displayName: cleanUsername, avatarUrl: nextAvatarUrl };
}

export async function resolveUsernameToDirectory(rawUsername: string): Promise<DirectoryUser | null> {
  const clean = rawUsername.trim().replace(/^@/, '').toLowerCase();
  if (!/^[a-z0-9_]{1,24}$/.test(clean)) return null;
  try {
    const snap = await getDoc(doc(db, 'userDirectory', clean));
    if (snap.exists()) {
      const d = snap.data() as Record<string, unknown>;
      return {
        id: String(d.uid),
        username: String(d.username),
        usernameLower: String(d.usernameLower),
        avatarUrl: typeof d.avatarUrl === 'string' ? d.avatarUrl : null,
        role: (d.role === 'admin' ? 'admin' : 'user') as UserRole,
        createdAt: tsToStr(d.createdAt),
      };
    }
    if (clean.length >= 1 && clean.length <= 4) {
      return {
        id: `default_${clean}`,
        username: clean,
        usernameLower: clean,
        avatarUrl: null,
        role: 'user',
        createdAt: new Date().toISOString(),
      };
    }
    return null;
  } catch (err) {
    if (isPermissionErr(err)) handleFirestoreError(err, OperationType.GET, `userDirectory/${clean}`);
    throw err;
  }
}

export async function searchDirectoryUsers(
  searchStr: string,
  excludeUid?: string
): Promise<DirectoryUser[]> {
  const term = searchStr.trim().replace(/^@/, '').toLowerCase();
  if (!term) return [];
  try {
    const snap = await getDocs(
      query(
        collection(db, 'userDirectory'),
        where('role', 'in', ['user', 'admin']),
        limit(60)
      )
    );
    const list = snap.docs
      .map((docSnap) => {
        const d = docSnap.data() as Record<string, unknown>;
        return {
          id: String(d.uid),
          username: String(d.username),
          usernameLower: String(d.usernameLower),
          avatarUrl: typeof d.avatarUrl === 'string' ? d.avatarUrl : null,
          role: (d.role === 'admin' ? 'admin' : 'user') as UserRole,
          createdAt: tsToStr(d.createdAt),
        };
      })
      .filter((u) => !excludeUid || u.id !== excludeUid)
      .filter((u) => !term || u.usernameLower.includes(term));

    if (term.length >= 1 && term.length <= 4) {
      const exists = list.some((u) => u.usernameLower === term);
      if (!exists) {
        list.unshift({
          id: `default_${term}`,
          username: term,
          usernameLower: term,
          avatarUrl: null,
          role: 'user',
          createdAt: new Date().toISOString(),
        });
      }
    }

    return list.slice(0, 15);
  } catch {
    // Fallback to single-document lookup by exact @username (allowed by allow get rule)
    if (/^[a-z0-9_]{1,24}$/.test(term)) {
      try {
        const exact = await resolveUsernameToDirectory(term);
        if (exact && (!excludeUid || exact.id !== excludeUid)) {
          return [exact];
        }
      } catch {
        // Ignore non-existent or transient lookup failure
      }
    }
    return [];
  }
}

export async function fetchPublicPlatformStats(): Promise<{
  supportedCoins: number;
}> {
  return { supportedCoins: Object.keys(SUPPORTED_COINS).length };
}

// ==================== WALLET & PAYOUTS ====================

export function subscribeWalletData(
  uid: string,
  callbacks: {
    onBalances: (b: WalletBalances) => void;
    onTransactions: (txs: WalletTransaction[]) => void;
    onPayouts: (payouts: PayoutRequest[]) => void;
  }
): Unsubscribe {
  const unsubWallet = onSnapshot(
    doc(db, 'wallets', uid),
    (snap) => {
      if (snap.exists()) {
        callbacks.onBalances({ ...emptyBalances(), ...(snap.data().balances as WalletBalances) });
      } else {
        callbacks.onBalances(emptyBalances());
      }
    },
    (err) => handleFirestoreError(err, OperationType.GET, `wallets/${uid}`)
  );

  const unsubTxs = onSnapshot(
    query(collection(db, 'walletTransactions'), where('uid', '==', uid), limit(80)),
    (snap) => {
      const list: WalletTransaction[] = snap.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          id: d.id,
          userId: String(data.uid),
          coin: String(data.coin) as CoinId,
          type: String(data.type) as WalletTransaction['type'],
          amount: Number(data.amount || 0),
          txHash: typeof data.txHash === 'string' ? data.txHash : null,
          referenceCode: typeof data.referenceCode === 'string' ? data.referenceCode : null,
          note: String(data.note || ''),
          createdAt: tsToStr(data.createdAt),
        };
      });
      list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      callbacks.onTransactions(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'walletTransactions')
  );

  const unsubPayouts = onSnapshot(
    query(collection(db, 'payoutRequests'), where('userId', '==', uid), limit(60)),
    (snap) => {
      const list = snap.docs.map((d) => mapPayoutDoc(d.data() as Record<string, unknown>));
      list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      callbacks.onPayouts(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'payoutRequests')
  );

  return () => {
    unsubWallet();
    unsubTxs();
    unsubPayouts();
  };
}

export async function verifyAndCreditWalletDeposit(
  uid: string,
  coin: CoinId,
  txHashInput: string
): Promise<{ amount: number; confirmations: number }> {
  const cleanHash = txHashInput.trim();
  if (!cleanHash) throw new Error('Transaction hash is required.');

  const existingTx = await getDoc(doc(db, 'verifiedTransactions', cleanHash));
  if (existingTx.exists()) {
    throw new Error('This blockchain transaction hash has already been claimed.');
  }

  const verification = await apiRequest<{
    verified: boolean;
    txHash: string;
    amount: number;
    confirmations: number;
    recipient: string;
    error?: string;
  }>('/api/blockchain/verify-deposit', {
    method: 'POST',
    body: { coin, txHash: cleanHash },
  });

  if (!verification.verified) {
    throw new Error(verification.error || 'Blockchain transaction verification failed.');
  }

  try {
    await runTransaction(db, async (tx) => {
      const vtRef = doc(db, 'verifiedTransactions', verification.txHash);
      const vtSnap = await tx.get(vtRef);
      if (vtSnap.exists()) {
        throw new Error('This blockchain transaction hash has already been claimed.');
      }
      const wRef = doc(db, 'wallets', uid);
      const wSnap = await tx.get(wRef);
      const curBalances = wSnap.exists()
        ? { ...emptyBalances(), ...(wSnap.data().balances as WalletBalances) }
        : emptyBalances();

      const nextBalances: WalletBalances = {
        ...curBalances,
        [coin]: Number((Number(curBalances[coin] || 0) + verification.amount).toFixed(8)),
      };

      tx.set(vtRef, {
        txHash: verification.txHash,
        coin,
        amount: verification.amount,
        recipient: verification.recipient,
        purpose: 'wallet_deposit',
        referenceId: uid,
        verifiedByUid: uid,
        verifiedAt: serverTimestamp(),
      });

      tx.update(wRef, {
        balances: nextBalances,
        lastTxKind: 'wallet_deposit',
        lastTxRef: verification.txHash,
        updatedAt: serverTimestamp(),
      });

      const txId = makeId('wtx');
      tx.set(doc(db, 'walletTransactions', txId), {
        id: txId,
        uid,
        coin,
        type: 'deposit',
        amount: verification.amount,
        txHash: verification.txHash,
        referenceCode: null,
        note: `On-chain ${SUPPORTED_COINS[coin].symbol} deposit confirmed (${verification.confirmations} confs)`,
        createdAt: serverTimestamp(),
      });
    });
  } catch (err) {
    if (isPermissionErr(err)) handleFirestoreError(err, OperationType.WRITE, `wallets/${uid}`);
    throw err;
  }

  return { amount: verification.amount, confirmations: verification.confirmations };
}

export async function submitPayoutRequest(
  user: PublicUser,
  coin: CoinId,
  amount: number,
  destinationAddress: string
): Promise<void> {
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error('Enter a valid payout amount.');
  }
  const addrErr = validateDestinationAddress(coin, destinationAddress);
  if (addrErr) throw new Error(addrErr);

  const payoutId = makeId('pay');
  const requestCode = makeCode('PAY');

  try {
    await runTransaction(db, async (tx) => {
      const wRef = doc(db, 'wallets', user.id);
      const wSnap = await tx.get(wRef);
      const curBalances = wSnap.exists()
        ? { ...emptyBalances(), ...(wSnap.data().balances as WalletBalances) }
        : emptyBalances();
      const avail = Number(curBalances[coin] || 0);
      if (avail + 1e-12 < amount) {
        throw new Error('Insufficient wallet balance for this payout.');
      }

      const nextBalances: WalletBalances = {
        ...curBalances,
        [coin]: Math.max(0, Number((avail - amount).toFixed(8))),
      };

      tx.set(doc(db, 'payoutRequests', payoutId), {
        id: payoutId,
        requestCode,
        userId: user.id,
        username: user.username,
        coin,
        amount,
        destinationAddress: destinationAddress.trim(),
        status: 'pending',
        adminNote: null,
        createdAt: serverTimestamp(),
        processedAt: null,
      });

      tx.update(wRef, {
        balances: nextBalances,
        lastTxKind: 'payout_debit',
        lastTxRef: payoutId,
        updatedAt: serverTimestamp(),
      });

      const txId = makeId('wtx');
      tx.set(doc(db, 'walletTransactions', txId), {
        id: txId,
        uid: user.id,
        coin,
        type: 'payout_debit',
        amount: -amount,
        txHash: null,
        referenceCode: requestCode,
        note: `Payout request ${requestCode} to ${destinationAddress.trim()}`,
        createdAt: serverTimestamp(),
      });
    });
  } catch (err) {
    if (isPermissionErr(err)) handleFirestoreError(err, OperationType.WRITE, 'payoutRequests');
    throw err;
  }
}

// ==================== DEALS & ESCROW ====================

export function subscribeMyDeals(uid: string, onDeals: (deals: Deal[]) => void): Unsubscribe {
  const q = query(
    collection(db, 'deals'),
    where('participantUids', 'array-contains', uid),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => mapDealDoc(d.data() as Record<string, unknown>));
      list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      onDeals(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'deals')
  );
}

export function subscribeDealRoom(
  dealCode: string,
  callbacks: {
    onDeal: (deal: Deal | null) => void;
    onMessages: (msgs: DealMessage[]) => void;
  }
): Unsubscribe {
  const unsubDeal = onSnapshot(
    doc(db, 'deals', dealCode),
    (snap) => {
      if (!snap.exists()) {
        callbacks.onDeal(null);
        return;
      }
      callbacks.onDeal(mapDealDoc(snap.data() as Record<string, unknown>));
    },
    (err) => handleFirestoreError(err, OperationType.GET, `deals/${dealCode}`)
  );

  const unsubMsgs = onSnapshot(
    query(collection(db, 'deals', dealCode, 'messages'), limit(200)),
    (snap) => {
      const msgs: DealMessage[] = snap.docs.map((d) => {
        const m = d.data() as Record<string, unknown>;
        return {
          id: d.id,
          dealId: dealCode,
          senderId: String(m.senderUid || ''),
          senderUsername: String(m.senderUsername || ''),
          senderRole: (m.senderRole === 'admin' ? 'admin' : 'user') as UserRole,
          senderAvatar: typeof m.senderAvatar === 'string' ? m.senderAvatar : null,
          body: String(m.body || ''),
          isSystem: Boolean(m.isSystem),
          createdAt: tsToStr(m.createdAt),
        };
      });
      msgs.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      callbacks.onMessages(msgs);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, `deals/${dealCode}/messages`)
  );

  return () => {
    unsubDeal();
    unsubMsgs();
  };
}

export async function createDeal(params: {
  user: PublicUser;
  title: string;
  terms: string;
  coin: CoinId;
  amount: number;
  creatorRole: 'buyer' | 'seller';
  counterpartyUsername?: string;
}): Promise<Deal> {
  const title = params.title.trim();
  const terms = params.terms.trim().slice(0, 2000);
  if (title.length < 2 || title.length > 120) {
    throw new Error('Deal title must be 2–120 characters.');
  }
  if (!Number.isFinite(params.amount) || params.amount <= 0) {
    throw new Error('Enter a valid positive deal amount.');
  }

  let counterparty: DirectoryUser | null = null;
  if (params.counterpartyUsername?.trim()) {
    counterparty = await resolveUsernameToDirectory(params.counterpartyUsername);
    if (!counterparty) {
      throw new Error('User not found.');
    }
    if (counterparty.id === params.user.id) {
      throw new Error('You cannot invite yourself as the counterparty.');
    }
  }

  const dealCode = makeCode('SWF');
  const buyerUid =
    params.creatorRole === 'buyer' ? params.user.id : (counterparty?.id ?? null);
  const buyerUsername =
    params.creatorRole === 'buyer' ? params.user.username : (counterparty?.username ?? null);
  const sellerUid =
    params.creatorRole === 'seller' ? params.user.id : (counterparty?.id ?? null);
  const sellerUsername =
    params.creatorRole === 'seller' ? params.user.username : (counterparty?.username ?? null);
  const participantUids = counterparty ? [params.user.id, counterparty.id] : [params.user.id];
  const status: Deal['status'] = counterparty ? 'awaiting_deposit' : 'awaiting_counterparty';

  try {
    await setDoc(doc(db, 'deals', dealCode), {
      dealCode,
      title,
      terms,
      dealCategory: 'Other',
      coin: params.coin,
      amount: params.amount,
      status,
      creatorUid: params.user.id,
      creatorUsername: params.user.username,
      buyerUid,
      buyerUsername,
      sellerUid,
      sellerUsername,
      participantUids,
      buyerConfirmed: false,
      sellerConfirmed: false,
      detailsBuyerConfirmed: false,
      detailsSellerConfirmed: false,
      feePayer: null,
      feeBuyerPick: null,
      feeSellerPick: null,
      feeBuyerConfirmed: false,
      feeSellerConfirmed: false,
      fundingSource: 'none',
      depositAddress: SUPPORTED_COINS[params.coin].address,
      txHash: null,
      confirmedAmount: null,
      confirmations: 0,
      disputeReason: null,
      disputedByUsername: null,
      resolutionNote: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      fundedAt: null,
      completedAt: null,
    });
  } catch (err) {
    if (isPermissionErr(err)) handleFirestoreError(err, OperationType.CREATE, `deals/${dealCode}`);
    throw err;
  }

  if (counterparty) {
    await createNotification({
      userId: counterparty.id,
      type: 'deal_invite',
      title: 'New Escrow Deal Invite',
      body: `@${params.user.username} added you to "${title}" (${formatDealAmountDisplay(params.amount, params.coin)}).`,
      dealId: dealCode,
      dealCode,
      actorUsername: params.user.username,
    });
  }

  const created = await getDoc(doc(db, 'deals', dealCode));
  return mapDealDoc(created.data() as Record<string, unknown>);
}

export async function joinDealByCode(rawCode: string, user: PublicUser): Promise<Deal> {
  const code = normalizeDealCodeInput(rawCode);
  if (!/^SWF-[A-Z0-9]{4,16}$/.test(code)) {
    throw new Error('Enter a valid Swift MM deal code (e.g. SWF-123456).');
  }

  let creatorUid = '';
  try {
    await runTransaction(db, async (tx) => {
      const dRef = doc(db, 'deals', code);
      const snap = await tx.get(dRef);
      if (!snap.exists()) {
        throw new Error(`No deal found matching code "${code}".`);
      }
      const d = snap.data() as Record<string, unknown>;
      creatorUid = String(d.creatorUid);
      const pUids = Array.isArray(d.participantUids) ? d.participantUids.map(String) : [];
      if (pUids.includes(user.id)) {
        return; // Already a participant
      }
      if (d.status !== 'awaiting_counterparty') {
        throw new Error('This deal already has two participants or is closed.');
      }

      const buyerEmpty = !d.buyerUid;
      tx.update(dRef, {
        buyerUid: buyerEmpty ? user.id : d.buyerUid,
        buyerUsername: buyerEmpty ? user.username : d.buyerUsername,
        sellerUid: buyerEmpty ? d.sellerUid : user.id,
        sellerUsername: buyerEmpty ? d.sellerUsername : user.username,
        participantUids: [creatorUid, user.id],
        status: 'awaiting_deposit',
        updatedAt: serverTimestamp(),
      });
    });
  } catch (err) {
    if (isPermissionErr(err)) handleFirestoreError(err, OperationType.UPDATE, `deals/${code}`);
    throw err;
  }

  if (creatorUid && creatorUid !== user.id) {
    await createNotification({
      userId: creatorUid,
      type: 'deal_joined',
      title: 'Counterparty Joined Deal',
      body: `@${user.username} joined deal ${code}. Confirm roles to proceed with funding.`,
      dealId: code,
      dealCode: code,
      actorUsername: user.username,
    });
  }

  const snap = await getDoc(doc(db, 'deals', code));
  return mapDealDoc(snap.data() as Record<string, unknown>);
}

export async function inviteDealCounterparty(
  dealCode: string,
  targetUsername: string,
  actor: PublicUser
): Promise<void> {
  const target = await resolveUsernameToDirectory(targetUsername);
  if (!target) {
    throw new Error('User not found.');
  }
  if (target.id === actor.id) {
    throw new Error('You cannot invite yourself.');
  }

  try {
    await runTransaction(db, async (tx) => {
      const dRef = doc(db, 'deals', dealCode);
      const snap = await tx.get(dRef);
      if (!snap.exists()) throw new Error('Deal not found.');
      const d = snap.data() as Record<string, unknown>;
      if (d.status !== 'awaiting_counterparty') {
        throw new Error('This deal already has two participants.');
      }
      const buyerEmpty = !d.buyerUid;
      tx.update(dRef, {
        buyerUid: buyerEmpty ? target.id : d.buyerUid,
        buyerUsername: buyerEmpty ? target.username : d.buyerUsername,
        sellerUid: buyerEmpty ? d.sellerUid : target.id,
        sellerUsername: buyerEmpty ? d.sellerUsername : target.username,
        participantUids: [String(d.creatorUid), target.id],
        status: 'awaiting_deposit',
        updatedAt: serverTimestamp(),
      });
    });
  } catch (err) {
    if (isPermissionErr(err)) handleFirestoreError(err, OperationType.UPDATE, `deals/${dealCode}`);
    throw err;
  }

  await createNotification({
    userId: target.id,
    type: 'deal_invite',
    title: 'New Escrow Deal Invite',
    body: `@${actor.username} invited you to deal ${dealCode}.`,
    dealId: dealCode,
    dealCode,
    actorUsername: actor.username,
  });
}

export async function assignDealRoles(
  deal: Deal,
  nextBuyerId: string,
  nextSellerId: string,
  _actor: PublicUser
): Promise<void> {
  if (nextBuyerId === nextSellerId) {
    throw new Error('Buyer and Seller must be different users.');
  }
  const nextBuyerUsername = nextBuyerId === deal.buyerId ? deal.buyerUsername : deal.sellerUsername;
  const nextSellerUsername = nextSellerId === deal.sellerId ? deal.sellerUsername : deal.buyerUsername;

  try {
    await updateDoc(doc(db, 'deals', deal.dealCode), {
      buyerUid: nextBuyerId,
      buyerUsername: nextBuyerUsername,
      sellerUid: nextSellerId,
      sellerUsername: nextSellerUsername,
      buyerConfirmed: false,
      sellerConfirmed: false,
      detailsBuyerConfirmed: false,
      detailsSellerConfirmed: false,
      feePayer: null,
      feeBuyerPick: null,
      feeSellerPick: null,
      feeBuyerConfirmed: false,
      feeSellerConfirmed: false,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    if (isPermissionErr(err)) handleFirestoreError(err, OperationType.UPDATE, `deals/${deal.dealCode}`);
    throw err;
  }
}

export async function confirmDealRole(deal: Deal, actor: PublicUser): Promise<void> {
  const isBuyer = actor.id === deal.buyerId;
  const isSeller = actor.id === deal.sellerId;
  if (!isBuyer && !isSeller) {
    throw new Error('Only assigned Buyer or Seller can confirm their role.');
  }

  try {
    await updateDoc(doc(db, 'deals', deal.dealCode), {
      buyerConfirmed: isBuyer ? true : Boolean(deal.buyerConfirmed),
      sellerConfirmed: isSeller ? true : Boolean(deal.sellerConfirmed),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    if (isPermissionErr(err)) handleFirestoreError(err, OperationType.UPDATE, `deals/${deal.dealCode}`);
    throw err;
  }
}

export async function updateDealDetails(
  deal: Deal,
  actor: PublicUser,
  category: DealDetailsCategory,
  description: string
): Promise<void> {
  if (actor.id !== deal.creatorId) {
    throw new Error('Only the deal creator can edit deal details.');
  }
  const cleanTerms = description.slice(0, 2000);
  try {
    await updateDoc(doc(db, 'deals', deal.dealCode), {
      dealCategory: category,
      terms: cleanTerms,
      detailsBuyerConfirmed: false,
      detailsSellerConfirmed: false,
      feeBuyerConfirmed: false,
      feeSellerConfirmed: false,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    if (isPermissionErr(err)) handleFirestoreError(err, OperationType.UPDATE, `deals/${deal.dealCode}`);
    throw err;
  }
}

export async function confirmDealDetails(deal: Deal, actor: PublicUser): Promise<void> {
  const isBuyer = actor.id === deal.buyerId;
  const isSeller = actor.id === deal.sellerId;
  if (!isBuyer && !isSeller) {
    throw new Error('Only deal participants can confirm deal details.');
  }
  if (!deal.terms.trim()) {
    throw new Error('Creator must enter the deal description before confirming.');
  }

  try {
    await updateDoc(doc(db, 'deals', deal.dealCode), {
      detailsBuyerConfirmed: isBuyer ? true : Boolean(deal.detailsBuyerConfirmed),
      detailsSellerConfirmed: isSeller ? true : Boolean(deal.detailsSellerConfirmed),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    if (isPermissionErr(err)) handleFirestoreError(err, OperationType.UPDATE, `deals/${deal.dealCode}`);
    throw err;
  }
}

export async function selectDealFeePayer(
  deal: Deal,
  actor: PublicUser,
  option: DealFeePayer
): Promise<void> {
  const isBuyer = actor.id === deal.buyerId;
  const isSeller = actor.id === deal.sellerId;
  if (!isBuyer && !isSeller) {
    throw new Error('Only deal participants can select a fee option.');
  }
  const nextBuyerPick = isBuyer ? option : (deal.feeBuyerPick ?? null);
  const nextSellerPick = isSeller ? option : (deal.feeSellerPick ?? null);
  const nextFeePayer =
    nextBuyerPick && nextSellerPick && nextBuyerPick === nextSellerPick ? nextBuyerPick : null;

  try {
    await updateDoc(doc(db, 'deals', deal.dealCode), {
      feePayer: nextFeePayer,
      feeBuyerPick: nextBuyerPick,
      feeSellerPick: nextSellerPick,
      feeBuyerConfirmed: false,
      feeSellerConfirmed: false,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    if (isPermissionErr(err)) handleFirestoreError(err, OperationType.UPDATE, `deals/${deal.dealCode}`);
    throw err;
  }
}

export async function confirmDealFeePayer(deal: Deal, actor: PublicUser): Promise<void> {
  const isBuyer = actor.id === deal.buyerId;
  const isSeller = actor.id === deal.sellerId;
  if (!isBuyer && !isSeller) {
    throw new Error('Only deal participants can confirm the fee option.');
  }
  if (!deal.feeBuyerPick || !deal.feeSellerPick || deal.feeBuyerPick !== deal.feeSellerPick) {
    throw new Error('Both parties must choose the same fee option before confirming.');
  }

  try {
    await updateDoc(doc(db, 'deals', deal.dealCode), {
      feePayer: deal.feeBuyerPick,
      feeBuyerConfirmed: isBuyer ? true : Boolean(deal.feeBuyerConfirmed),
      feeSellerConfirmed: isSeller ? true : Boolean(deal.feeSellerConfirmed),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    if (isPermissionErr(err)) handleFirestoreError(err, OperationType.UPDATE, `deals/${deal.dealCode}`);
    throw err;
  }
}

export async function fundDealFromWallet(deal: Deal, buyer: PublicUser): Promise<void> {
  try {
    await runTransaction(db, async (tx) => {
      const dRef = doc(db, 'deals', deal.dealCode);
      const dSnap = await tx.get(dRef);
      if (!dSnap.exists()) throw new Error('Deal not found.');
      const d = dSnap.data() as Record<string, unknown>;

      if (d.status !== 'awaiting_deposit') {
        throw new Error(`Cannot fund a deal while status is ${String(d.status)}.`);
      }
      if (d.buyerUid !== buyer.id) {
        throw new Error('Only the assigned Buyer can fund this deal from wallet balance.');
      }
      if (!d.buyerConfirmed || !d.sellerConfirmed) {
        throw new Error('Both Buyer and Seller must confirm their roles before funding.');
      }

      const wRef = doc(db, 'wallets', buyer.id);
      const wSnap = await tx.get(wRef);
      const curBalances = wSnap.exists()
        ? { ...emptyBalances(), ...(wSnap.data().balances as WalletBalances) }
        : emptyBalances();

      const coin = String(d.coin) as CoinId;
      const feePayerRaw = d.feePayer;
      const feePayer: DealFeePayer | null =
        feePayerRaw === 'sender' || feePayerRaw === 'receiver' || feePayerRaw === 'split'
          ? feePayerRaw
          : null;
      const needed = calculateDealFeeBreakdown(Number(d.amount), feePayer).senderFundsRequired;
      const avail = Number(curBalances[coin] || 0);
      if (avail + 1e-12 < needed) {
        throw new Error(
          `Insufficient ${SUPPORTED_COINS[coin].symbol} wallet balance (${avail} available, ${needed} required).`
        );
      }

      const nextBalances: WalletBalances = {
        ...curBalances,
        [coin]: Math.max(0, Number((avail - needed).toFixed(8))),
      };

      tx.update(wRef, {
        balances: nextBalances,
        lastTxKind: 'deal_wallet_fund',
        lastTxRef: deal.dealCode,
        updatedAt: serverTimestamp(),
      });

      tx.update(dRef, {
        status: 'funded',
        fundingSource: 'wallet',
        txHash: `WALLET-FUND-${deal.dealCode}`,
        confirmedAmount: needed,
        confirmations: 1,
        fundedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const txId = makeId('wtx');
      tx.set(doc(db, 'walletTransactions', txId), {
        id: txId,
        uid: buyer.id,
        coin,
        type: 'deal_wallet_fund',
        amount: -needed,
        txHash: null,
        referenceCode: deal.dealCode,
        note: `Funded escrow deal ${deal.dealCode} from Swift MM wallet`,
        createdAt: serverTimestamp(),
      });
    });
  } catch (err) {
    if (isPermissionErr(err)) handleFirestoreError(err, OperationType.WRITE, `deals/${deal.dealCode}`);
    throw err;
  }

  if (deal.sellerId) {
    await createNotification({
      userId: deal.sellerId,
      type: 'deal_funded',
      title: 'Escrow Funded via Wallet',
      body: `@${buyer.username} locked ${formatDealAmountDisplay(deal.amount, deal.coin)} into deal ${deal.dealCode} from their escrow wallet.`,
      dealId: deal.dealCode,
      dealCode: deal.dealCode,
      actorUsername: buyer.username,
    });
  }
}

export async function isTxHashAlreadyClaimed(txHash: string): Promise<boolean> {
  const clean = txHash.trim();
  if (!clean) return false;
  try {
    const snap = await getDoc(doc(db, 'verifiedTransactions', clean));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function verifyDealOnChainDeposit(
  deal: Deal,
  txHashInput: string,
  actor: PublicUser
): Promise<void> {
  if (deal.status !== 'awaiting_deposit') {
    throw new Error(`Cannot verify deposit while deal is ${deal.status}.`);
  }
  if (actor.role !== 'admin' && (!deal.buyerConfirmed || !deal.sellerConfirmed)) {
    throw new Error('Both Buyer and Seller must confirm their roles before depositing.');
  }

  const cleanHash = txHashInput.trim();
  if (!cleanHash) throw new Error('Transaction hash is required.');

  const existingTx = await getDoc(doc(db, 'verifiedTransactions', cleanHash));
  if (existingTx.exists()) {
    throw new Error('This transaction hash has already been claimed by another escrow or deposit.');
  }

  const verification = await apiRequest<{
    verified: boolean;
    txHash: string;
    amount: number;
    confirmations: number;
    recipient: string;
    error?: string;
  }>('/api/blockchain/verify-deposit', {
    method: 'POST',
    body: { coin: deal.coin, txHash: cleanHash },
  });

  if (!verification.verified) {
    throw new Error(verification.error || 'On-chain deposit verification failed.');
  }
  const requiredFunding = calculateDealFeeBreakdown(deal.amount, deal.feePayer).senderFundsRequired;
  if (verification.amount + 1e-8 < requiredFunding) {
    throw new Error(
      `On-chain deposit of ${verification.amount} ${SUPPORTED_COINS[deal.coin].symbol} is less than the required ${requiredFunding} ${SUPPORTED_COINS[deal.coin].symbol}.`
    );
  }

  try {
    await runTransaction(db, async (tx) => {
      const vtRef = doc(db, 'verifiedTransactions', verification.txHash);
      if ((await tx.get(vtRef)).exists()) {
        throw new Error('This transaction hash has already been claimed.');
      }
      const dRef = doc(db, 'deals', deal.dealCode);
      const dSnap = await tx.get(dRef);
      if (!dSnap.exists() || dSnap.data().status !== 'awaiting_deposit') {
        throw new Error('Deal is no longer awaiting deposit.');
      }

      tx.set(vtRef, {
        txHash: verification.txHash,
        coin: deal.coin,
        amount: verification.amount,
        recipient: verification.recipient,
        purpose: 'deal_deposit',
        referenceId: deal.dealCode,
        verifiedByUid: actor.id,
        verifiedAt: serverTimestamp(),
      });

      tx.update(dRef, {
        status: 'funded',
        fundingSource: 'onchain',
        txHash: verification.txHash,
        confirmedAmount: verification.amount,
        confirmations: verification.confirmations,
        fundedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
  } catch (err) {
    if (isPermissionErr(err)) handleFirestoreError(err, OperationType.WRITE, `deals/${deal.dealCode}`);
    throw err;
  }

  for (const uid of deal.participantUids) {
    if (uid === actor.id) continue;
    await createNotification({
      userId: uid,
      type: 'deal_funded',
      title: 'Escrow Deposit Confirmed',
      body: `On-chain deposit of ${formatDealAmountDisplay(verification.amount, deal.coin)} confirmed on deal ${deal.dealCode}.`,
      dealId: deal.dealCode,
      dealCode: deal.dealCode,
      actorUsername: actor.username,
    });
  }
}

export async function sendDealMessage(dealCode: string, sender: PublicUser, body: string): Promise<void> {
  const clean = body.trim();
  if (!clean) return;
  const msgId = makeId('dmsg');
  try {
    await setDoc(doc(db, 'deals', dealCode, 'messages', msgId), {
      id: msgId,
      dealCode,
      senderUid: sender.id,
      senderUsername: sender.username,
      senderRole: sender.role,
      senderAvatar: sender.avatarUrl ?? null,
      body: clean.slice(0, 1500),
      isSystem: false,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    if (isPermissionErr(err)) handleFirestoreError(err, OperationType.CREATE, `deals/${dealCode}/messages/${msgId}`);
    throw err;
  }
}

export async function releaseDealFunds(deal: Deal, actor: PublicUser): Promise<void> {
  if (!deal.sellerId || !deal.sellerUsername) {
    throw new Error('Cannot release funds without an assigned Seller.');
  }
  const releaseAmount = deal.feePayer
    ? calculateDealFeeBreakdown(deal.amount, deal.feePayer).sellerReceives
    : (deal.confirmedAmount ?? deal.amount);
  const sellerUid = deal.sellerId;

  try {
    await runTransaction(db, async (tx) => {
      const dRef = doc(db, 'deals', deal.dealCode);
      const dSnap = await tx.get(dRef);
      if (!dSnap.exists()) throw new Error('Deal not found.');
      const d = dSnap.data() as Record<string, unknown>;
      if (['released', 'refunded', 'cancelled'].includes(String(d.status))) {
        throw new Error('This deal is already settled or closed.');
      }
      if (actor.role !== 'admin' && (d.buyerUid !== actor.id || d.status !== 'funded')) {
        throw new Error('Only the Buyer (on funded deals) or Admin can release escrow funds.');
      }

      const wRef = doc(db, 'wallets', sellerUid);
      const wSnap = await tx.get(wRef);
      const curBalances = wSnap.exists()
        ? { ...emptyBalances(), ...(wSnap.data().balances as WalletBalances) }
        : emptyBalances();

      const nextBalances: WalletBalances = {
        ...curBalances,
        [deal.coin]: Number((Number(curBalances[deal.coin] || 0) + releaseAmount).toFixed(8)),
      };

      tx.update(dRef, {
        status: 'released',
        completedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      tx.update(wRef, {
        balances: nextBalances,
        lastTxKind: 'deal_release',
        lastTxRef: deal.dealCode,
        updatedAt: serverTimestamp(),
      });

      const txId = makeId('wtx');
      tx.set(doc(db, 'walletTransactions', txId), {
        id: txId,
        uid: sellerUid,
        coin: deal.coin,
        type: 'deal_release',
        amount: releaseAmount,
        txHash: null,
        referenceCode: deal.dealCode,
        note: `Escrow funds released for deal ${deal.dealCode}`,
        createdAt: serverTimestamp(),
      });
    });
  } catch (err) {
    if (isPermissionErr(err)) handleFirestoreError(err, OperationType.WRITE, `deals/${deal.dealCode}`);
    throw err;
  }

  await createNotification({
    userId: sellerUid,
    type: 'deal_released',
    title: 'Escrow Funds Released',
    body: `${formatDealAmountDisplay(releaseAmount, deal.coin)} released to your wallet from deal ${deal.dealCode}.`,
    dealId: deal.dealCode,
    dealCode: deal.dealCode,
    actorUsername: actor.role === 'admin' ? null : actor.username,
  });
}

export async function submitReceiverPayoutAddress(
  deal: Deal,
  address: string,
  actor: PublicUser
): Promise<{ requestCode: string; address: string }> {
  const clean = address.trim();
  if (!clean) {
    throw new Error('Please paste your receiving wallet address.');
  }
  const addrErr = validateDestinationAddress(deal.coin, clean);
  if (addrErr) {
    throw new Error(addrErr);
  }

  const dealDocId = deal.id || deal.dealCode;
  const payoutId = makeId('pay');
  const requestCode = makeCode('PAY');

  let sellerUid = deal.sellerId || actor.id;
  let releaseAmount = deal.feePayer
    ? calculateDealFeeBreakdown(deal.amount, deal.feePayer).sellerReceives
    : (deal.confirmedAmount ?? deal.amount);

  try {
    await runTransaction(db, async (tx) => {
      const dRef = doc(db, 'deals', dealDocId);
      const dSnap = await tx.get(dRef);
      if (!dSnap.exists()) {
        throw new Error('Deal not found.');
      }
      const d = dSnap.data() as Record<string, unknown>;
      if (String(d.status) !== 'released') {
        throw new Error('Escrow funds must be released before requesting a withdrawal.');
      }
      const assignedSellerUid = typeof d.sellerUid === 'string' && d.sellerUid ? d.sellerUid : null;
      if (actor.role !== 'admin' && assignedSellerUid && assignedSellerUid !== actor.id) {
        throw new Error('Only the Receiver (seller) or an Admin can submit the payout address.');
      }
      if (typeof d.receiverPayoutAddress === 'string' && d.receiverPayoutAddress.trim()) {
        throw new Error('A withdrawal request has already been submitted for this deal.');
      }

      sellerUid = assignedSellerUid || deal.sellerId || actor.id;
      const sellerUsername =
        (typeof d.sellerUsername === 'string' && d.sellerUsername) ||
        deal.sellerUsername ||
        actor.username;
      const rawCoin = String(d.coin || deal.coin);
      const dealCoin: CoinId = isValidCoinId(rawCoin) ? rawCoin : deal.coin;
      const dealAmount = Number(d.amount || deal.amount || 0);
      const rawFeePayer = d.feePayer;
      const parsedFee: DealFeePayer | null =
        rawFeePayer === 'sender' || rawFeePayer === 'receiver' || rawFeePayer === 'split'
          ? rawFeePayer
          : deal.feePayer;
      releaseAmount = Number(
        (parsedFee
          ? calculateDealFeeBreakdown(dealAmount, parsedFee).sellerReceives
          : typeof d.confirmedAmount === 'number'
            ? d.confirmedAmount
            : dealAmount
        ).toFixed(8)
      );

      const wRef = doc(db, 'wallets', sellerUid);
      const wSnap = await tx.get(wRef);
      const curBalances = wSnap.exists()
        ? { ...emptyBalances(), ...(wSnap.data().balances as WalletBalances) }
        : emptyBalances();
      const avail = Number(curBalances[dealCoin] || 0);
      const canDebitWallet = wSnap.exists() && avail + 1e-12 >= releaseAmount;

      if (canDebitWallet) {
        const nextBalances: WalletBalances = {
          ...curBalances,
          [dealCoin]: Math.max(0, Number((avail - releaseAmount).toFixed(8))),
        };
        tx.update(wRef, {
          balances: nextBalances,
          lastTxKind: 'payout_debit',
          lastTxRef: payoutId,
          updatedAt: serverTimestamp(),
        });
        const txId = makeId('wtx');
        tx.set(doc(db, 'walletTransactions', txId), {
          id: txId,
          uid: sellerUid,
          coin: dealCoin,
          type: 'payout_debit',
          amount: -releaseAmount,
          txHash: null,
          referenceCode: requestCode,
          note: `Deal ${deal.dealCode} withdrawal ${requestCode} to ${clean}`,
          createdAt: serverTimestamp(),
        });
      }

      tx.set(doc(db, 'payoutRequests', payoutId), {
        id: payoutId,
        requestCode,
        dealCode: deal.dealCode,
        userId: sellerUid,
        username: sellerUsername,
        coin: dealCoin,
        amount: releaseAmount,
        destinationAddress: clean,
        status: 'pending',
        walletDebited: canDebitWallet,
        adminNote: null,
        createdAt: serverTimestamp(),
        processedAt: null,
      });

      tx.update(dRef, {
        receiverPayoutAddress: clean,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (err) {
    if (isPermissionErr(err)) handleFirestoreError(err, OperationType.WRITE, `deals/${dealDocId}`);
    throw err;
  }

  try {
    const msgId = makeId('msg');
    await setDoc(doc(db, 'deals', dealDocId, 'messages', msgId), {
      id: msgId,
      dealCode: deal.dealCode,
      senderUid: actor.id,
      senderUsername: actor.username,
      senderRole: actor.role,
      senderAvatar: null,
      body: `Withdraw sent (${requestCode}) — may take 10–15 mins to arrive.`,
      isSystem: true,
      createdAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal if system chat notice fails
  }

  await createNotification({
    userId: sellerUid,
    type: 'payout_update',
    title: 'Withdraw Sent',
    body: `Withdrawal ${requestCode} (${formatDealAmountDisplay(releaseAmount, deal.coin)}) for deal ${deal.dealCode} was sent to the payout queue. May take 10–15 mins to arrive.`,
    dealId: deal.dealCode,
    dealCode: deal.dealCode,
    actorUsername: null,
  });

  return { requestCode, address: clean };
}

export async function raiseDealDispute(deal: Deal, reason: string, actor: PublicUser): Promise<void> {
  const clean = reason.trim();
  if (clean.length < 3) throw new Error('Please describe the dispute reason.');

  try {
    await updateDoc(doc(db, 'deals', deal.dealCode), {
      status: 'disputed',
      disputeReason: clean.slice(0, 1000),
      disputedByUsername: actor.username,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    if (isPermissionErr(err)) handleFirestoreError(err, OperationType.UPDATE, `deals/${deal.dealCode}`);
    throw err;
  }

  for (const uid of deal.participantUids) {
    if (uid === actor.id) continue;
    await createNotification({
      userId: uid,
      type: 'deal_disputed',
      title: 'Deal Dispute Opened',
      body: `@${actor.username} raised a dispute on deal ${deal.dealCode}.`,
      dealId: deal.dealCode,
      dealCode: deal.dealCode,
      actorUsername: actor.username,
    });
  }
}

export async function cancelDeal(deal: Deal, _actor: PublicUser): Promise<void> {
  try {
    await updateDoc(doc(db, 'deals', deal.dealCode), {
      status: 'cancelled',
      completedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    if (isPermissionErr(err)) handleFirestoreError(err, OperationType.UPDATE, `deals/${deal.dealCode}`);
    throw err;
  }
}

// ==================== DISCORD-STYLE USERNAME DMs ====================

export function getDmThreadId(uidA: string, uidB: string): string {
  return uidA < uidB ? `${uidA}__${uidB}` : `${uidB}__${uidA}`;
}

export function subscribeDmConversations(
  currentUser: PublicUser,
  onConversations: (list: DmConversation[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'dmThreads'),
    where('participantUids', 'array-contains', currentUser.id),
    limit(60)
  );
  return onSnapshot(
    q,
    async (snap) => {
      const results: DmConversation[] = [];
      for (const tDoc of snap.docs) {
        const d = tDoc.data() as Record<string, unknown>;
        const pUids = Array.isArray(d.participantUids) ? d.participantUids.map(String) : [];
        const peerUid = pUids.find((id) => id !== currentUser.id) || '';
        const usernamesMap = (d.participantUsernames || {}) as Record<string, string>;
        const peerUsername = usernamesMap[peerUid] || 'trader';
        const peerDir = await resolveUsernameToDirectory(peerUsername).catch(() => null);

        results.push({
          id: peerUid,
          threadId: tDoc.id,
          username: peerDir?.username || peerUsername,
          displayName: peerDir?.username || peerUsername,
          avatarUrl: peerDir?.avatarUrl || null,
          role: peerDir?.role || 'user',
          createdAt: peerDir?.createdAt || tsToStr(d.createdAt),
          lastMessageAt: tsToStr(d.lastMessageAt),
          lastMessageBody: String(d.lastMessageBody || ''),
          requestStatus: (d.status || 'pending') as DmRequestStatus,
          requesterId: typeof d.requesterUid === 'string' ? d.requesterUid : null,
          recipientId: typeof d.recipientUid === 'string' ? d.recipientUid : null,
        });
      }
      results.sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt));
      onConversations(results);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'dmThreads')
  );
}

export function subscribeDmThreadMessages(
  threadId: string,
  onThread: (meta: {
    status: DmRequestStatus;
    requesterId: string | null;
    recipientId: string | null;
  }) => void,
  onMessages: (msgs: DirectMessage[]) => void
): Unsubscribe {
  const unsubMeta = onSnapshot(
    doc(db, 'dmThreads', threadId),
    (snap) => {
      if (!snap.exists()) {
        onThread({ status: 'none', requesterId: null, recipientId: null });
        return;
      }
      const d = snap.data() as Record<string, unknown>;
      onThread({
        status: (d.status || 'pending') as DmRequestStatus,
        requesterId: typeof d.requesterUid === 'string' ? d.requesterUid : null,
        recipientId: typeof d.recipientUid === 'string' ? d.recipientUid : null,
      });
    },
    (err) => handleFirestoreError(err, OperationType.GET, `dmThreads/${threadId}`)
  );

  const unsubMsgs = onSnapshot(
    query(collection(db, 'dmThreads', threadId, 'messages'), limit(150)),
    (snap) => {
      const list: DirectMessage[] = snap.docs.map((docSnap) => {
        const d = docSnap.data() as Record<string, unknown>;
        return {
          id: docSnap.id,
          threadId,
          senderId: String(d.senderUid || ''),
          senderUsername: String(d.senderUsername || ''),
          senderAvatar: null,
          recipientId: String(d.recipientUid || ''),
          recipientUsername: String(d.recipientUsername || ''),
          recipientAvatar: null,
          body: String(d.body || ''),
          createdAt: tsToStr(d.createdAt),
        };
      });
      list.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      onMessages(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, `dmThreads/${threadId}/messages`)
  );

  return () => {
    unsubMeta();
    unsubMsgs();
  };
}

export async function getPeerDealStats(peerUid: string): Promise<{
  totalDeals: number;
  completedDeals: number;
}> {
  try {
    const snap = await getDocs(
      query(collection(db, 'deals'), where('participantUids', 'array-contains', peerUid), limit(100))
    );
    const totalDeals = snap.size;
    const completedDeals = snap.docs.filter((d) => d.data().status === 'released').length;
    return { totalDeals, completedDeals };
  } catch {
    return { totalDeals: 0, completedDeals: 0 };
  }
}

export async function sendDirectMessage(
  sender: PublicUser,
  peer: { id: string; username: string },
  body: string
): Promise<void> {
  const clean = body.trim().slice(0, 1500);
  if (!clean) return;
  const threadId = getDmThreadId(sender.id, peer.id);
  const tRef = doc(db, 'dmThreads', threadId);
  const existing = await getDoc(tRef);
  const msgId = makeId('dm');
  let sentNewRequest = false;

  try {
    if (!existing.exists()) {
      sentNewRequest = true;
      const batch = writeBatch(db);
      batch.set(tRef, {
        threadId,
        participantUids: sender.id < peer.id ? [sender.id, peer.id] : [peer.id, sender.id],
        participantUsernames: {
          [sender.id]: sender.username,
          [peer.id]: peer.username,
        },
        requesterUid: sender.id,
        recipientUid: peer.id,
        status: 'pending',
        lastMessageBody: clean.slice(0, 500),
        lastMessageAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'dmThreads', threadId, 'messages', msgId), {
        id: msgId,
        threadId,
        senderUid: sender.id,
        senderUsername: sender.username,
        recipientUid: peer.id,
        recipientUsername: peer.username,
        body: clean,
        createdAt: serverTimestamp(),
      });
      await batch.commit();
    } else {
      const data = existing.data() as Record<string, unknown>;
      const status = String(data.status) as DmRequestStatus;
      if (status === 'pending' && data.recipientUid === sender.id) {
        throw new Error('Accept or decline this message request first before replying.');
      }
      if (status === 'pending' && data.requesterUid === sender.id) {
        throw new Error('Your message request is still pending acceptance.');
      }
      if (status === 'declined') {
        sentNewRequest = true;
        const batch = writeBatch(db);
        batch.update(tRef, {
          requesterUid: sender.id,
          recipientUid: peer.id,
          status: 'pending',
          lastMessageBody: clean.slice(0, 500),
          lastMessageAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'dmThreads', threadId, 'messages', msgId), {
          id: msgId,
          threadId,
          senderUid: sender.id,
          senderUsername: sender.username,
          recipientUid: peer.id,
          recipientUsername: peer.username,
          body: clean,
          createdAt: serverTimestamp(),
        });
        await batch.commit();
      } else {
        const batch = writeBatch(db);
        batch.update(tRef, {
          lastMessageBody: clean.slice(0, 500),
          lastMessageAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'dmThreads', threadId, 'messages', msgId), {
          id: msgId,
          threadId,
          senderUid: sender.id,
          senderUsername: sender.username,
          recipientUid: peer.id,
          recipientUsername: peer.username,
          body: clean,
          createdAt: serverTimestamp(),
        });
        await batch.commit();
      }
    }
  } catch (err) {
    if (isPermissionErr(err)) handleFirestoreError(err, OperationType.WRITE, `dmThreads/${threadId}`);
    throw err;
  }

  if (sentNewRequest) {
    await createNotification({
      userId: peer.id,
      type: 'dm_request',
      title: 'New Message Request',
      body: `@${sender.username} sent you a direct message request.`,
      actorUsername: sender.username,
    });
  }
}

export async function respondToDmRequest(
  threadId: string,
  action: 'accepted' | 'declined'
): Promise<void> {
  try {
    await updateDoc(doc(db, 'dmThreads', threadId), {
      status: action,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    if (isPermissionErr(err)) handleFirestoreError(err, OperationType.UPDATE, `dmThreads/${threadId}`);
    throw err;
  }
}

// ==================== SUPPORT TICKETS ====================

export function subscribeTickets(
  uid: string,
  isAdmin: boolean,
  onTickets: (tickets: Ticket[]) => void
): Unsubscribe {
  const q = isAdmin
    ? query(collection(db, 'tickets'), limit(100))
    : query(collection(db, 'tickets'), where('ownerUid', '==', uid), limit(60));
  return onSnapshot(
    q,
    (snap) => {
      const list: Ticket[] = snap.docs.map((docSnap) => {
        const d = docSnap.data() as Record<string, unknown>;
        return {
          id: docSnap.id,
          ticketCode: String(d.ticketCode || ''),
          userId: String(d.ownerUid || ''),
          username: String(d.ownerUsername || ''),
          subject: String(d.subject || ''),
          category: String(d.category || 'escrow_support') as TicketCategory,
          priority: (d.priority === 'urgent' ? 'urgent' : 'normal'),
          dealCode: typeof d.dealCode === 'string' ? d.dealCode : null,
          status: String(d.status || 'open') as TicketStatus,
          createdAt: tsToStr(d.createdAt),
          updatedAt: tsToStr(d.updatedAt),
        };
      });
      list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      onTickets(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'tickets')
  );
}

export function subscribeTicketMessages(
  ticketId: string,
  onMessages: (msgs: TicketMessage[]) => void
): Unsubscribe {
  return onSnapshot(
    query(collection(db, 'tickets', ticketId, 'messages'), limit(150)),
    (snap) => {
      const list: TicketMessage[] = snap.docs.map((docSnap) => {
        const d = docSnap.data() as Record<string, unknown>;
        return {
          id: docSnap.id,
          ticketId,
          senderId: String(d.senderUid || ''),
          senderUsername: String(d.senderUsername || ''),
          senderRole: (d.senderRole === 'admin' ? 'admin' : 'user') as UserRole,
          body: String(d.body || ''),
          createdAt: tsToStr(d.createdAt),
        };
      });
      list.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      onMessages(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, `tickets/${ticketId}/messages`)
  );
}

export async function createTicket(params: {
  user: PublicUser;
  subject: string;
  category: TicketCategory;
  priority: 'normal' | 'urgent';
  dealCode?: string;
  body: string;
}): Promise<string> {
  const ticketId = makeId('tkt');
  const ticketCode = makeCode('TKT');
  const msgId = makeId('tmsg');

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'tickets', ticketId), {
      id: ticketId,
      ticketCode,
      ownerUid: params.user.id,
      ownerUsername: params.user.username,
      subject: params.subject.trim().slice(0, 160),
      category: params.category,
      priority: params.priority,
      dealCode: params.dealCode?.trim() ? normalizeDealCodeInput(params.dealCode) : null,
      status: 'open',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'tickets', ticketId, 'messages', msgId), {
      id: msgId,
      ticketId,
      senderUid: params.user.id,
      senderUsername: params.user.username,
      senderRole: params.user.role,
      body: params.body.trim().slice(0, 1500),
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    if (isPermissionErr(err)) handleFirestoreError(err, OperationType.CREATE, `tickets/${ticketId}`);
    throw err;
  }
  return ticketId;
}

export async function replyToTicket(ticketId: string, sender: PublicUser, body: string): Promise<void> {
  const clean = body.trim().slice(0, 1500);
  if (!clean) return;
  const msgId = makeId('tmsg');
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'tickets', ticketId, 'messages', msgId), {
      id: msgId,
      ticketId,
      senderUid: sender.id,
      senderUsername: sender.username,
      senderRole: sender.role,
      body: clean,
      createdAt: serverTimestamp(),
    });
    batch.update(doc(db, 'tickets', ticketId), {
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    if (isPermissionErr(err)) handleFirestoreError(err, OperationType.WRITE, `tickets/${ticketId}`);
    throw err;
  }
}

export async function updateTicketStatus(ticketId: string, status: TicketStatus): Promise<void> {
  try {
    await updateDoc(doc(db, 'tickets', ticketId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    if (isPermissionErr(err)) handleFirestoreError(err, OperationType.UPDATE, `tickets/${ticketId}`);
    throw err;
  }
}

export async function deleteTicket(ticketId: string): Promise<void> {
  try {
    const ticketRef = doc(db, 'tickets', ticketId);
    await deleteDoc(ticketRef);
  } catch (err) {
    if (isPermissionErr(err)) handleFirestoreError(err, OperationType.DELETE, `tickets/${ticketId}`);
    throw err;
  }
}

// ==================== NOTIFICATIONS ====================

export function subscribeNotifications(
  uid: string,
  onData: (notifications: AppNotification[], unreadCount: number) => void
): Unsubscribe {
  return onSnapshot(
    query(collection(db, 'notifications'), where('userId', '==', uid), limit(40)),
    (snap) => {
      const list = snap.docs.map((d) => mapNotificationDoc(d.data() as Record<string, unknown>));
      list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      const unread = list.filter((n) => !n.isRead).length;
      onData(list, unread);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'notifications')
  );
}

export async function markNotificationRead(notifId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', notifId), { isRead: true });
  } catch {
    // Ignore benign read-state update failure
  }
}

export async function markAllNotificationsRead(notifs: AppNotification[]): Promise<void> {
  const unread = notifs.filter((n) => !n.isRead);
  if (unread.length === 0) return;
  try {
    const batch = writeBatch(db);
    for (const n of unread) {
      batch.update(doc(db, 'notifications', n.id), { isRead: true });
    }
    await batch.commit();
  } catch {
    // Ignore benign read-state batch failure
  }
}

// ==================== ADMIN CONSOLE OPERATIONS ====================

export function subscribeAllPayouts(onPayouts: (payouts: PayoutRequest[]) => void): Unsubscribe {
  const q = query(collection(db, 'payoutRequests'), limit(200));
  return onSnapshot(
    q,
    (snap) => {
      const payouts = snap.docs.map((d) => mapPayoutDoc(d.data() as Record<string, unknown>, d.id));
      payouts.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      onPayouts(payouts);
    },
    (err) => {
      if (isPermissionErr(err)) handleFirestoreError(err, OperationType.LIST, 'payoutRequests');
    }
  );
}

export async function fetchAdminOverview(): Promise<{
  stats: AdminStats;
  deals: Deal[];
  payouts: PayoutRequest[];
  tickets: Ticket[];
  users: PublicUser[];
  pendingCredits: PendingCredit[];
}> {
  try {
    const [usersSnap, walletsSnap, pendingSnap, dealsSnap, payoutsSnap, ticketsSnap] =
      await Promise.all([
        getDocs(query(collection(db, 'users'), limit(200))),
        getDocs(query(collection(db, 'wallets'), limit(200))),
        getDocs(query(collection(db, 'pendingCredits'), limit(100))),
        getDocs(query(collection(db, 'deals'), limit(200))),
        getDocs(query(collection(db, 'payoutRequests'), limit(200))),
        getDocs(query(collection(db, 'tickets'), limit(200))),
      ]);

    const walletMap = new Map<string, WalletBalances>();
    for (const w of walletsSnap.docs) {
      walletMap.set(w.id, { ...emptyBalances(), ...(w.data().balances as WalletBalances) });
    }

    const users = usersSnap.docs.map((d) =>
      mapUserDoc(d.data() as Record<string, unknown>, walletMap.get(d.id) || emptyBalances())
    );
    users.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const pendingCredits: PendingCredit[] = pendingSnap.docs
      .map((d) => {
        const p = d.data() as Record<string, unknown>;
        return {
          id: d.id,
          usernameLower: String(p.usernameLower || ''),
          coin: String(p.coin) as CoinId,
          amount: Number(p.amount || 0),
          note: String(p.note || ''),
          status: (p.status === 'claimed' ? 'claimed' : 'pending') as 'pending' | 'claimed',
          createdByUid: String(p.createdByUid || ''),
          claimedByUid: typeof p.claimedByUid === 'string' ? p.claimedByUid : null,
          createdAt: tsToStr(p.createdAt),
          updatedAt: tsToStr(p.updatedAt),
        };
      })
      .filter((p) => p.status === 'pending');

    const deals = dealsSnap.docs.map((d) => mapDealDoc(d.data() as Record<string, unknown>, d.id));
    deals.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

    const payouts = payoutsSnap.docs.map((d) => mapPayoutDoc(d.data() as Record<string, unknown>, d.id));
    payouts.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const tickets: Ticket[] = ticketsSnap.docs.map((docSnap) => {
      const d = docSnap.data() as Record<string, unknown>;
      return {
        id: docSnap.id,
        ticketCode: String(d.ticketCode || ''),
        userId: String(d.ownerUid || ''),
        username: String(d.ownerUsername || ''),
        subject: String(d.subject || ''),
        category: String(d.category || 'escrow_support') as TicketCategory,
        priority: d.priority === 'urgent' ? 'urgent' : 'normal',
        dealCode: typeof d.dealCode === 'string' ? d.dealCode : null,
        status: String(d.status || 'open') as TicketStatus,
        createdAt: tsToStr(d.createdAt),
        updatedAt: tsToStr(d.updatedAt),
      };
    });
    tickets.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

    const totalVolumeByCoin = emptyBalances();
    for (const d of deals) {
      if (d.status === 'funded' || d.status === 'disputed' || d.status === 'released') {
        totalVolumeByCoin[d.coin] = Number(
          (totalVolumeByCoin[d.coin] + (d.confirmedAmount ?? d.amount)).toFixed(8)
        );
      }
    }

    const stats: AdminStats = {
      totalUsers: users.length,
      totalDeals: deals.length,
      activeDeals: deals.filter((d) =>
        ['awaiting_counterparty', 'awaiting_deposit', 'funded', 'disputed'].includes(d.status)
      ).length,
      disputedDeals: deals.filter((d) => d.status === 'disputed').length,
      releasedDeals: deals.filter((d) => d.status === 'released').length,
      pendingPayouts: payouts.filter((p) => p.status === 'pending').length,
      openTickets: tickets.filter((t) => t.status === 'open' || t.status === 'in_progress').length,
      totalVolumeByCoin,
    };

    return { stats, deals, payouts, tickets, users, pendingCredits };
  } catch (err) {
    if (isPermissionErr(err)) handleFirestoreError(err, OperationType.LIST, 'admin/overview');
    throw err;
  }
}

export async function adminSetUserBalance(params: {
  adminUser: PublicUser;
  targetUsername: string;
  coin: CoinId;
  targetBalance: number;
  note?: string;
  allowPendingIfMissing?: boolean;
}): Promise<{
  mode: 'updated' | 'pending';
  username: string;
  coin: CoinId;
  balance: number;
}> {
  const cleanLower = params.targetUsername.trim().replace(/^@/, '').toLowerCase();
  if (!/^[a-z0-9_]{3,24}$/.test(cleanLower)) {
    throw new Error('Enter a valid username (3–24 letters, numbers, or underscores).');
  }
  if (!Number.isFinite(params.targetBalance) || params.targetBalance < 0 || params.targetBalance > 1_000_000_000) {
    throw new Error('Balance must be between 0 and 1,000,000,000.');
  }

  const dirUser = await resolveUsernameToDirectory(cleanLower);
  if (!dirUser) {
    if (!params.allowPendingIfMissing) {
      throw new Error(`No registered user @${cleanLower} found. Enable pre-assign to hold balance until signup.`);
    }
    if (params.targetBalance <= 0) {
      throw new Error('Pre-assigned pending balance must be greater than 0.');
    }

    const creditId = `${cleanLower}__${params.coin}`;
    const note = params.note?.trim() || `Pre-assigned by Admin @${params.adminUser.username}`;
    try {
      await setDoc(doc(db, 'pendingCredits', creditId), {
        id: creditId,
        usernameLower: cleanLower,
        coin: params.coin,
        amount: Number(params.targetBalance.toFixed(8)),
        note: note.slice(0, 300),
        status: 'pending',
        createdByUid: params.adminUser.id,
        claimedByUid: null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      if (isPermissionErr(err)) handleFirestoreError(err, OperationType.WRITE, `pendingCredits/${creditId}`);
      throw err;
    }

    return {
      mode: 'pending',
      username: cleanLower,
      coin: params.coin,
      balance: Number(params.targetBalance.toFixed(8)),
    };
  }

  try {
    await runTransaction(db, async (tx) => {
      const wRef = doc(db, 'wallets', dirUser.id);
      const wSnap = await tx.get(wRef);
      const curBalances = wSnap.exists()
        ? { ...emptyBalances(), ...(wSnap.data().balances as WalletBalances) }
        : emptyBalances();
      const prev = Number(curBalances[params.coin] || 0);
      const nextVal = Number(params.targetBalance.toFixed(8));
      const delta = Number((nextVal - prev).toFixed(8));

      const nextBalances: WalletBalances = {
        ...curBalances,
        [params.coin]: nextVal,
      };

      const txId = makeId('wtx');
      if (wSnap.exists()) {
        tx.update(wRef, {
          balances: nextBalances,
          lastTxKind: 'admin_set',
          lastTxRef: txId,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.set(wRef, {
          uid: dirUser.id,
          balances: nextBalances,
          lastTxKind: 'admin_set',
          lastTxRef: txId,
          updatedAt: serverTimestamp(),
        });
      }

      if (Math.abs(delta) > 1e-12) {
        tx.set(doc(db, 'walletTransactions', txId), {
          id: txId,
          uid: dirUser.id,
          coin: params.coin,
          type: 'admin_adjustment',
          amount: delta,
          txHash: null,
          referenceCode: null,
          note:
            params.note?.trim().slice(0, 350) ||
            `Admin @${params.adminUser.username} set ${SUPPORTED_COINS[params.coin].symbol} balance to ${nextVal}`,
          createdAt: serverTimestamp(),
        });
      }
    });
  } catch (err) {
    if (isPermissionErr(err)) handleFirestoreError(err, OperationType.WRITE, `wallets/${dirUser.id}`);
    throw err;
  }

  await createNotification({
    userId: dirUser.id,
    type: 'payout_update',
    title: 'Wallet Balance Updated',
    body: `Your ${SUPPORTED_COINS[params.coin].symbol} (${SUPPORTED_COINS[params.coin].network}) balance is now ${params.targetBalance}.`,
    actorUsername: params.adminUser.username,
  });

  return {
    mode: 'updated',
    username: dirUser.username,
    coin: params.coin,
    balance: Number(params.targetBalance.toFixed(8)),
  };
}

export async function adminDeletePendingCredit(creditId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'pendingCredits', creditId));
  } catch (err) {
    if (isPermissionErr(err)) handleFirestoreError(err, OperationType.DELETE, `pendingCredits/${creditId}`);
    throw err;
  }
}

export async function adminSetUserRole(params: {
  mainAdmin: PublicUser;
  targetUsername: string;
  nextRole: UserRole;
}): Promise<{ uid: string; username: string; role: UserRole }> {
  if (!isMainAdminUser(params.mainAdmin)) {
    throw new Error('Only the Main Admin (@admin) can grant or revoke admin access.');
  }

  const cleanLower = params.targetUsername.trim().replace(/^@/, '').toLowerCase();
  if (!/^[a-z0-9_]{3,24}$/.test(cleanLower)) {
    throw new Error('Enter a valid @username.');
  }

  const dirUser = await resolveUsernameToDirectory(cleanLower);
  if (!dirUser) {
    throw new Error(`No registered user @${cleanLower} found.`);
  }

  const targetProfile = await getUserProfile(dirUser.id);
  if (!targetProfile) {
    throw new Error(`User profile for @${cleanLower} could not be loaded.`);
  }

  if (targetProfile.id === params.mainAdmin.id || isBootstrapAdminEmail(targetProfile.email)) {
    throw new Error('Main Admin (@admin) privileges cannot be modified.');
  }

  try {
    const batch = writeBatch(db);
    if (params.nextRole === 'admin') {
      batch.set(doc(db, 'admins', targetProfile.id), {
        uid: targetProfile.id,
        email: targetProfile.email,
        createdAt: serverTimestamp(),
      });
    } else {
      batch.delete(doc(db, 'admins', targetProfile.id));
    }

    batch.update(doc(db, 'users', targetProfile.id), {
      role: params.nextRole,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'userDirectory', targetProfile.username.toLowerCase()), {
      role: params.nextRole,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    if (isPermissionErr(err)) handleFirestoreError(err, OperationType.WRITE, `admins/${targetProfile.id}`);
    throw err;
  }

  return {
    uid: targetProfile.id,
    username: targetProfile.username,
    role: params.nextRole,
  };
}

export async function adminMarkDealFunded(
  adminUser: PublicUser,
  deal: Deal,
  customAmount?: number,
  note?: string
): Promise<void> {
  if (['released', 'refunded', 'cancelled'].includes(deal.status)) {
    throw new Error(`Cannot mark a ${deal.status} deal as funded.`);
  }
  const amount = customAmount && customAmount > 0 ? customAmount : deal.confirmedAmount ?? deal.amount;
  const customNote = note?.trim().slice(0, 400) || null;

  try {
    await updateDoc(doc(db, 'deals', deal.dealCode), {
      status: 'funded',
      fundingSource: 'admin',
      txHash: deal.txHash || null,
      confirmedAmount: amount,
      confirmations: Math.max(1, deal.confirmations || 0),
      resolutionNote: customNote ?? deal.resolutionNote ?? null,
      fundedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    if (isPermissionErr(err)) handleFirestoreError(err, OperationType.UPDATE, `deals/${deal.dealCode}`);
    throw err;
  }

  for (const uid of deal.participantUids) {
    if (uid === adminUser.id) continue;
    await createNotification({
      userId: uid,
      type: 'deal_funded',
      title: 'Escrow Money Arrived',
      body: `Funds (${formatDealAmountDisplay(amount, deal.coin)}) confirmed as arrived on deal ${deal.dealCode}.`,
      dealId: deal.dealCode,
      dealCode: deal.dealCode,
      actorUsername: null,
    });
  }
}

export async function adminCloseDeal(
  adminUser: PublicUser,
  deal: Deal,
  resolutionNote?: string
): Promise<void> {
  if (['released', 'refunded', 'cancelled'].includes(deal.status)) {
    throw new Error(`Deal is already ${deal.status}.`);
  }
  const noteText = resolutionNote?.trim().slice(0, 400) || `Closed by Admin @${adminUser.username}`;

  try {
    await updateDoc(doc(db, 'deals', deal.dealCode), {
      status: 'cancelled',
      resolutionNote: noteText,
      completedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    if (isPermissionErr(err)) handleFirestoreError(err, OperationType.UPDATE, `deals/${deal.dealCode}`);
    throw err;
  }

  for (const uid of deal.participantUids) {
    if (uid === adminUser.id) continue;
    await createNotification({
      userId: uid,
      type: 'deal_closed',
      title: 'Deal Closed by Admin',
      body: `Deal ${deal.dealCode} was closed by Swift MM Admin.`,
      dealId: deal.dealCode,
      dealCode: deal.dealCode,
      actorUsername: adminUser.username,
    });
  }
}

export async function adminResolveDeal(
  adminUser: PublicUser,
  deal: Deal,
  params: {
    action: 'release_to_seller' | 'refund_to_buyer' | 'split';
    splitSellerPct?: number;
    resolutionNote?: string;
    recipientUsername?: string;
    amount?: number;
  }
): Promise<void> {
  if (['released', 'refunded', 'cancelled'].includes(deal.status)) {
    throw new Error(`Deal is already ${deal.status}.`);
  }

  const totalAmount =
    params.amount && params.amount > 0 ? params.amount : deal.confirmedAmount ?? deal.amount;
  const customNote = params.resolutionNote?.trim().slice(0, 400) || null;

  let overrideRecipient: DirectoryUser | null = null;
  if (params.recipientUsername?.trim()) {
    overrideRecipient = await resolveUsernameToDirectory(params.recipientUsername);
    if (!overrideRecipient) {
      throw new Error(`Recipient user "${params.recipientUsername.trim()}" not found.`);
    }
  }

  const targetSellerUid = overrideRecipient?.id ?? deal.sellerId;
  const targetBuyerUid = overrideRecipient?.id ?? deal.buyerId;

  if (params.action === 'release_to_seller' && !targetSellerUid) {
    throw new Error('No Seller on this deal. Enter a recipient @username.');
  }
  if (params.action === 'refund_to_buyer' && !targetBuyerUid) {
    throw new Error('No Buyer on this deal. Enter a recipient @username.');
  }
  if (params.action === 'split' && (!deal.buyerId || !deal.sellerId)) {
    throw new Error('Both Buyer and Seller must be in the deal to split funds.');
  }

  const creditedUids: string[] = [];

  try {
    await runTransaction(db, async (tx) => {
      const dRef = doc(db, 'deals', deal.dealCode);
      const dSnap = await tx.get(dRef);
      if (!dSnap.exists()) throw new Error('Deal not found.');

      if (params.action === 'release_to_seller' && targetSellerUid) {
        const wRef = doc(db, 'wallets', targetSellerUid);
        const wSnap = await tx.get(wRef);
        const curB = wSnap.exists()
          ? { ...emptyBalances(), ...(wSnap.data().balances as WalletBalances) }
          : emptyBalances();
        const nextB: WalletBalances = {
          ...curB,
          [deal.coin]: Number((Number(curB[deal.coin] || 0) + totalAmount).toFixed(8)),
        };

        tx.update(dRef, {
          status: 'released',
          txHash: deal.txHash || null,
          confirmedAmount: totalAmount,
          confirmations: Math.max(1, deal.confirmations || 0),
          resolutionNote: customNote,
          completedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        tx.update(wRef, {
          balances: nextB,
          lastTxKind: 'deal_release',
          lastTxRef: deal.dealCode,
          updatedAt: serverTimestamp(),
        });
        const txId = makeId('wtx');
        tx.set(doc(db, 'walletTransactions', txId), {
          id: txId,
          uid: targetSellerUid,
          coin: deal.coin,
          type: 'deal_release',
          amount: totalAmount,
          txHash: null,
          referenceCode: deal.dealCode,
          note: customNote
            ? `Escrow funds released for deal ${deal.dealCode} (${customNote})`
            : `Escrow funds released for deal ${deal.dealCode}`,
          createdAt: serverTimestamp(),
        });
        creditedUids.push(targetSellerUid);
      } else if (params.action === 'refund_to_buyer' && targetBuyerUid) {
        const wRef = doc(db, 'wallets', targetBuyerUid);
        const wSnap = await tx.get(wRef);
        const curB = wSnap.exists()
          ? { ...emptyBalances(), ...(wSnap.data().balances as WalletBalances) }
          : emptyBalances();
        const nextB: WalletBalances = {
          ...curB,
          [deal.coin]: Number((Number(curB[deal.coin] || 0) + totalAmount).toFixed(8)),
        };

        tx.update(dRef, {
          status: 'refunded',
          confirmedAmount: totalAmount,
          confirmations: Math.max(1, deal.confirmations || 0),
          resolutionNote: customNote,
          completedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        tx.update(wRef, {
          balances: nextB,
          lastTxKind: 'deal_refund',
          lastTxRef: deal.dealCode,
          updatedAt: serverTimestamp(),
        });
        const txId = makeId('wtx');
        tx.set(doc(db, 'walletTransactions', txId), {
          id: txId,
          uid: targetBuyerUid,
          coin: deal.coin,
          type: 'deal_refund',
          amount: totalAmount,
          txHash: null,
          referenceCode: deal.dealCode,
          note: customNote
            ? `Escrow funds refunded for deal ${deal.dealCode} (${customNote})`
            : `Escrow funds refunded for deal ${deal.dealCode}`,
          createdAt: serverTimestamp(),
        });
        creditedUids.push(targetBuyerUid);
      } else if (params.action === 'split' && deal.buyerId && deal.sellerId) {
        const pct = Math.min(99, Math.max(1, Number(params.splitSellerPct ?? 50)));
        const sellerShare = Number(((totalAmount * pct) / 100).toFixed(8));
        const buyerShare = Number((totalAmount - sellerShare).toFixed(8));

        const sRef = doc(db, 'wallets', deal.sellerId);
        const bRef = doc(db, 'wallets', deal.buyerId);
        const [sSnap, bSnap] = await Promise.all([tx.get(sRef), tx.get(bRef)]);

        const sCur = sSnap.exists()
          ? { ...emptyBalances(), ...(sSnap.data().balances as WalletBalances) }
          : emptyBalances();
        const bCur = bSnap.exists()
          ? { ...emptyBalances(), ...(bSnap.data().balances as WalletBalances) }
          : emptyBalances();

        tx.update(dRef, {
          status: 'released',
          confirmedAmount: totalAmount,
          confirmations: Math.max(1, deal.confirmations || 0),
          resolutionNote: customNote,
          completedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        tx.update(sRef, {
          balances: {
            ...sCur,
            [deal.coin]: Number((Number(sCur[deal.coin] || 0) + sellerShare).toFixed(8)),
          },
          lastTxKind: 'deal_release',
          lastTxRef: deal.dealCode,
          updatedAt: serverTimestamp(),
        });
        tx.update(bRef, {
          balances: {
            ...bCur,
            [deal.coin]: Number((Number(bCur[deal.coin] || 0) + buyerShare).toFixed(8)),
          },
          lastTxKind: 'deal_refund',
          lastTxRef: deal.dealCode,
          updatedAt: serverTimestamp(),
        });

        const tx1 = makeId('wtx');
        tx.set(doc(db, 'walletTransactions', tx1), {
          id: tx1,
          uid: deal.sellerId,
          coin: deal.coin,
          type: 'deal_release',
          amount: sellerShare,
          txHash: null,
          referenceCode: deal.dealCode,
          note: `Escrow split settlement (${pct}%) for ${deal.dealCode}`,
          createdAt: serverTimestamp(),
        });
        const tx2 = makeId('wtx');
        tx.set(doc(db, 'walletTransactions', tx2), {
          id: tx2,
          uid: deal.buyerId,
          coin: deal.coin,
          type: 'deal_refund',
          amount: buyerShare,
          txHash: null,
          referenceCode: deal.dealCode,
          note: `Escrow split refund (${100 - pct}%) for ${deal.dealCode}`,
          createdAt: serverTimestamp(),
        });
        creditedUids.push(deal.sellerId, deal.buyerId);
      }
    });
  } catch (err) {
    if (isPermissionErr(err)) handleFirestoreError(err, OperationType.WRITE, `deals/${deal.dealCode}`);
    throw err;
  }

  for (const uid of new Set([...deal.participantUids, ...creditedUids])) {
    if (uid === adminUser.id) continue;
    await createNotification({
      userId: uid,
      type: 'deal_released',
      title:
        params.action === 'refund_to_buyer'
          ? 'Escrow Refunded'
          : params.action === 'split'
            ? 'Escrow Split Settled'
            : 'Escrow Funds Released',
      body:
        params.action === 'refund_to_buyer'
          ? `${formatDealAmountDisplay(totalAmount, deal.coin)} refunded to buyer wallet on deal ${deal.dealCode}.`
          : params.action === 'split'
            ? `Split settlement (${formatDealAmountDisplay(totalAmount, deal.coin)}) completed on deal ${deal.dealCode}.`
            : `${formatDealAmountDisplay(totalAmount, deal.coin)} released to wallet on deal ${deal.dealCode}.`,
      dealId: deal.dealCode,
      dealCode: deal.dealCode,
      actorUsername: null,
    });
  }
}

export async function adminProcessPayout(
  adminUser: PublicUser,
  payout: PayoutRequest,
  action: 'approve' | 'reject',
  adminNote?: string
): Promise<void> {
  if (payout.status !== 'pending') {
    throw new Error('Payout request has already been processed.');
  }
  const cleanNote =
    adminNote?.trim().slice(0, 400) ||
    (action === 'approve'
      ? `Approved & paid by Admin @${adminUser.username}`
      : `Rejected & refunded by Admin @${adminUser.username}`);

  try {
    await runTransaction(db, async (tx) => {
      const pRef = doc(db, 'payoutRequests', payout.id);
      const pSnap = await tx.get(pRef);
      if (!pSnap.exists() || pSnap.data().status !== 'pending') {
        throw new Error('Payout request has already been processed.');
      }

      const pData = pSnap.data() as Record<string, unknown>;
      if (action === 'reject' && pData.walletDebited !== false) {
        const wRef = doc(db, 'wallets', payout.userId);
        const wSnap = await tx.get(wRef);
        const curB = wSnap.exists()
          ? { ...emptyBalances(), ...(wSnap.data().balances as WalletBalances) }
          : emptyBalances();
        tx.update(wRef, {
          balances: {
            ...curB,
            [payout.coin]: Number((Number(curB[payout.coin] || 0) + payout.amount).toFixed(8)),
          },
          lastTxKind: 'payout_refund',
          lastTxRef: payout.id,
          updatedAt: serverTimestamp(),
        });
        const txId = makeId('wtx');
        tx.set(doc(db, 'walletTransactions', txId), {
          id: txId,
          uid: payout.userId,
          coin: payout.coin,
          type: 'payout_refund',
          amount: payout.amount,
          txHash: null,
          referenceCode: payout.requestCode,
          note: `Payout ${payout.requestCode} rejected and refunded: ${cleanNote}`,
          createdAt: serverTimestamp(),
        });
      }

      tx.update(pRef, {
        status: action === 'approve' ? 'approved' : 'rejected',
        adminNote: cleanNote,
        processedAt: serverTimestamp(),
      });
    });
  } catch (err) {
    if (isPermissionErr(err)) handleFirestoreError(err, OperationType.WRITE, `payoutRequests/${payout.id}`);
    throw err;
  }

  await createNotification({
    userId: payout.userId,
    type: 'payout_update',
    title: action === 'approve' ? 'Payout Approved' : 'Payout Rejected',
    body:
      action === 'approve'
        ? `Your payout ${payout.requestCode} (${payout.amount} ${SUPPORTED_COINS[payout.coin].symbol}) was marked as paid.`
        : `Your payout ${payout.requestCode} was rejected and refunded to your wallet.`,
    actorUsername: adminUser.username,
  });
}

export async function adminDeleteDeal(dealId: string, dealCode?: string): Promise<void> {
  const targetId = dealId || dealCode || '';
  if (!targetId) {
    throw new Error('Missing deal identifier.');
  }
  try {
    try {
      const msgsSnap = await getDocs(collection(db, 'deals', targetId, 'messages'));
      if (!msgsSnap.empty) {
        const batch = writeBatch(db);
        msgsSnap.docs.forEach((m) => batch.delete(m.ref));
        await batch.commit();
      }
    } catch {
      // Best-effort cleanup of deal chat messages
    }
    await deleteDoc(doc(db, 'deals', targetId));
    if (dealCode && dealCode !== targetId) {
      await deleteDoc(doc(db, 'deals', dealCode)).catch(() => {});
    }
  } catch (err) {
    if (isPermissionErr(err)) handleFirestoreError(err, OperationType.DELETE, `deals/${targetId}`);
    throw err;
  }
}

export { COIN_LIST };
