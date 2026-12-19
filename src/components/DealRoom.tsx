import { useEffect, useRef, useState, type FormEvent } from 'react';
import QRCode from 'qrcode';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  MessageSquare,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import {
  adminCloseDeal,
  adminMarkDealFunded,
  adminResolveDeal,
  assignDealRoles,
  cancelDeal,
  confirmDealDetails,
  confirmDealFeePayer,
  confirmDealRole,
  emptyBalances,
  inviteDealCounterparty,
  isTxHashAlreadyClaimed,
  raiseDealDispute,
  releaseDealFunds,
  resolveUsernameToDirectory,
  searchDirectoryUsers,
  selectDealFeePayer,
  sendDealMessage,
  subscribeDealRoom,
  subscribeWalletData,
  submitReceiverPayoutAddress,
  updateDealDetails,
  verifyDealOnChainDeposit,
} from '../lib/store';
import { useLiveCoinPrices } from '../lib/prices';
import {
  calculateDealFeeBreakdown,
  COIN_QR_IMAGES,
  DEAL_DETAIL_CATEGORIES,
  formatDealAmountDisplay,
  SUPPORTED_COINS,
} from '../shared/coins';
import type {
  Deal,
  DealDetailsCategory,
  DealFeePayer,
  DealMessage,
  DirectoryUser,
  PublicUser,
  WalletBalances,
} from '../shared/types';
import { CoinLogo } from './CoinLogo';
import { UserAvatar } from './UserAvatar';

interface DealRoomProps {
  dealId: string;
  currentUser: PublicUser;
  balances?: WalletBalances;
  confirmTwoStep?: boolean;
  adminView?: boolean;
  onBack: () => void;
  onDealUpdated?: () => void;
}

type WizardStage = 'roles' | 'details' | 'fee' | 'invoice';

export function DealRoom({
  dealId,
  currentUser,
  balances: propBalances,
  confirmTwoStep = false,
  adminView = false,
  onBack,
  onDealUpdated,
}: DealRoomProps) {
  useLiveCoinPrices();
  const [deal, setDeal] = useState<Deal | null>(null);
  const [messages, setMessages] = useState<DealMessage[]>([]);
  const [localBalances, setLocalBalances] = useState<WalletBalances>(
    propBalances ?? emptyBalances()
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  const [chatBody, setChatBody] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);
  const [wizardChatOpen, setWizardChatOpen] = useState(false);

  const [scanningTxs, setScanningTxs] = useState(false);
  const [payoutAddrInput, setPayoutAddrInput] = useState('');
  const [submittingAddress, setSubmittingAddress] = useState(false);
  const [payoutErr, setPayoutErr] = useState<string | null>(null);
  const [submittedPayoutAddr, setSubmittedPayoutAddr] = useState<string | null>(null);

  const [roleUpdating, setRoleUpdating] = useState(false);
  const [wizardStage, setWizardStage] = useState<WizardStage | null>(null);

  // Deal details local editor state (creator edits, both confirm)
  const [localCategory, setLocalCategory] = useState<DealDetailsCategory>('Other');
  const [localDescription, setLocalDescription] = useState('');
  const [detailsSaving, setDetailsSaving] = useState(false);
  const [detailsConfirming, setDetailsConfirming] = useState(false);
  const detailsDirtyRef = useRef(false);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Fee payer local loading state
  const [feeUpdating, setFeeUpdating] = useState(false);

  // QR code data URL for payment invoice
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [qrModalOpen, setQrModalOpen] = useState(false);

  const [confirmReleaseArm, setConfirmReleaseArm] = useState(false);
  const [showDisputeForm, setShowDisputeForm] = useState(false);
  const [disputeReason, setDisputeReason] = useState('');
  const [submittingAction, setSubmittingAction] = useState(false);

  const [adminAction, setAdminAction] = useState<
    'release_to_seller' | 'refund_to_buyer' | 'split'
  >('release_to_seller');
  const [splitSellerPct, setSplitSellerPct] = useState(50);
  const [resolutionNote, setResolutionNote] = useState('');
  const [adminRecipientInput, setAdminRecipientInput] = useState('');
  const [adminMarkAmount, setAdminMarkAmount] = useState('');
  const [confirmCloseArm, setConfirmCloseArm] = useState(false);

  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [inviteUsernameInput, setInviteUsernameInput] = useState('');
  const [inviteSuggestions, setInviteSuggestions] = useState<DirectoryUser[]>([]);
  const [inviteLookupStatus, setInviteLookupStatus] = useState<
    'idle' | 'checking' | 'found' | 'not_found' | 'self'
  >('idle');
  const [resolvedInviteUser, setResolvedInviteUser] = useState<DirectoryUser | null>(null);
  const [invitingUser, setInvitingUser] = useState(false);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const balances = propBalances ?? localBalances;

  useEffect(() => {
    setLoading(true);
    setError(null);
    setPayoutErr(null);
    setSubmittedPayoutAddr(null);
    setPayoutAddrInput('');
    setActionMsg(null);
    setWizardStage(null);
    setWizardChatOpen(false);
    detailsDirtyRef.current = false;

    const unsub = subscribeDealRoom(dealId, {
      onDeal: (nextDeal) => {
        setDeal(nextDeal);
        setLoading(false);
      },
      onMessages: setMessages,
    });
    return () => unsub();
  }, [dealId]);

  // Sync initial wizard stage when deal first loads, and keep stage valid if confirmations reset
  useEffect(() => {
    if (!deal || deal.status !== 'awaiting_deposit' || !deal.buyerId || !deal.sellerId) {
      return;
    }
    const rOk = Boolean(deal.buyerConfirmed && deal.sellerConfirmed);
    const dOk = Boolean(deal.detailsBuyerConfirmed && deal.detailsSellerConfirmed);
    const fOk = Boolean(deal.feeBuyerConfirmed && deal.feeSellerConfirmed && deal.feePayer);

    setWizardStage((prev) => {
      if (prev === null) {
        if (!rOk) return 'roles';
        if (!dOk) return 'details';
        if (!fOk) return 'fee';
        return 'invoice';
      }
      if (!rOk && prev !== 'roles') return 'roles';
      if (rOk && !dOk && (prev === 'fee' || prev === 'invoice')) return 'details';
      if (rOk && dOk && !fOk && prev === 'invoice') return 'fee';
      return prev;
    });
  }, [
    deal?.id,
    deal?.status,
    deal?.buyerId,
    deal?.sellerId,
    deal?.buyerConfirmed,
    deal?.sellerConfirmed,
    deal?.detailsBuyerConfirmed,
    deal?.detailsSellerConfirmed,
    deal?.feeBuyerConfirmed,
    deal?.feeSellerConfirmed,
    deal?.feePayer,
  ]);

  // Sync creator/viewer details from Firestore when not actively mid-typing
  useEffect(() => {
    if (!deal) return;
    if (!detailsDirtyRef.current || currentUser.id !== deal.creatorId) {
      setLocalCategory(deal.dealCategory || 'Other');
      setLocalDescription(deal.terms || '');
    }
  }, [deal?.id, deal?.dealCategory, deal?.terms, deal?.creatorId, currentUser.id]);

  // Debounced auto-save for creator's Deal Description
  useEffect(() => {
    if (!deal || currentUser.id !== deal.creatorId || !detailsDirtyRef.current) return;
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = setTimeout(async () => {
      saveTimerRef.current = null;
      setDetailsSaving(true);
      try {
        await updateDealDetails(deal, currentUser, localCategory, localDescription);
        detailsDirtyRef.current = false;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to save deal details.');
      } finally {
        setDetailsSaving(false);
      }
    }, 500);
    return () => {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
    };
  }, [localCategory, localDescription, deal, currentUser]);

  // Generate QR code for deposit address
  const depositAddr = deal ? SUPPORTED_COINS[deal.coin].address : null;
  useEffect(() => {
    if (!depositAddr) {
      setQrDataUrl(null);
      return;
    }
    let cancelled = false;
    QRCode.toDataURL(depositAddr, {
      width: 148,
      margin: 1,
      color: { dark: '#050806', light: '#ffffff' },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl(null);
      });
    return () => {
      cancelled = true;
    };
  }, [depositAddr]);

  useEffect(() => {
    if (propBalances) return;
    return subscribeWalletData(currentUser.id, {
      onBalances: setLocalBalances,
      onTransactions: () => {},
      onPayouts: () => {},
    });
  }, [currentUser.id, propBalances]);

  const humanMessages = messages.filter((m) => !m.isSystem);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [humanMessages.length]);

  useEffect(() => {
    if (deal?.status !== 'awaiting_counterparty') return;
    const cleanLower = inviteUsernameInput.trim().replace(/^@/, '').toLowerCase();
    if (!cleanLower) {
      setInviteLookupStatus('idle');
      setResolvedInviteUser(null);
    } else if (cleanLower === currentUser.username.toLowerCase()) {
      setInviteLookupStatus('self');
      setResolvedInviteUser(null);
    } else if (!/^[a-z0-9_]{3,24}$/.test(cleanLower)) {
      setInviteLookupStatus('not_found');
      setResolvedInviteUser(null);
    } else {
      setInviteLookupStatus('checking');
    }

    let cancelled = false;
    const t = setTimeout(() => {
      searchDirectoryUsers(inviteUsernameInput.replace(/^@/, ''), currentUser.id)
        .then((results) => {
          if (!cancelled) setInviteSuggestions(results);
        })
        .catch(() => {});

      if (
        cleanLower &&
        cleanLower !== currentUser.username.toLowerCase() &&
        /^[a-z0-9_]{3,24}$/.test(cleanLower)
      ) {
        resolveUsernameToDirectory(cleanLower)
          .then((found) => {
            if (cancelled) return;
            if (found && found.id !== currentUser.id) {
              setResolvedInviteUser(found);
              setInviteLookupStatus('found');
            } else {
              setResolvedInviteUser(null);
              setInviteLookupStatus('not_found');
            }
          })
          .catch(() => {
            if (!cancelled) {
              setResolvedInviteUser(null);
              setInviteLookupStatus('not_found');
            }
          });
      }
    }, 150);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [inviteUsernameInput, deal?.status, currentUser.id, currentUser.username]);

  const copyText = (key: string, text: string) => {
    navigator.clipboard?.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1600);
  };

  const handleSendMessage = async (e: FormEvent) => {
    e.preventDefault();
    if (!chatBody.trim() || sendingMsg || !deal) return;
    const text = chatBody;
    setChatBody('');
    setSendingMsg(true);
    try {
      await sendDealMessage(deal.dealCode, currentUser, text);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send message.');
    } finally {
      setSendingMsg(false);
    }
  };



  const handleAutoCheckBlockchain = async () => {
    if (!deal || scanningTxs) return;
    if (!rolesConfirmed && !isAdmin) {
      setError('Both parties must confirm their roles before checking for a deposit.');
      return;
    }
    setScanningTxs(true);
    setError(null);
    setActionMsg(null);
    try {
      const res = await apiRequest<{
        transactions: Array<{ txHash: string; confirmed: boolean; amount: number | null }>;
      }>(`/api/blockchain/scan-incoming?coin=${encodeURIComponent(deal.coin)}`);
      const recentTxs = Array.isArray(res.transactions) ? res.transactions : [];
      const required = calculateDealFeeBreakdown(deal.amount, deal.feePayer).senderFundsRequired;

      const checked = await Promise.all(
        recentTxs.map(async (tx) => ({
          ...tx,
          claimed: await isTxHashAlreadyClaimed(tx.txHash),
        }))
      );
      const unclaimedTxs = checked
        .filter((tx) => !tx.claimed)
        .map(({ claimed: _claimed, ...rest }) => rest);

      if (unclaimedTxs.length === 0) {
        setError(
          `No new incoming ${coinInfo.symbol} deposit found yet on ${coinInfo.network}. Wait a moment after sending and click Check again.`
        );
        return;
      }

      const matchingConfirmed = unclaimedTxs.find(
        (tx) => tx.confirmed && (tx.amount === null || tx.amount + 1e-8 >= required)
      );

      if (matchingConfirmed) {
        await verifyDealOnChainDeposit(deal, matchingConfirmed.txHash, currentUser);
        setActionMsg(
          `On-chain deposit verified (${matchingConfirmed.txHash}) and locked in SWIFT escrow.`
        );
        onDealUpdated?.();
        return;
      }

      const pendingMatch = unclaimedTxs.find(
        (tx) => !tx.confirmed && (tx.amount === null || tx.amount + 1e-8 >= required)
      );
      if (pendingMatch) {
        setError(
          `Detected incoming ${coinInfo.symbol} transaction (${pendingMatch.txHash.slice(0, 12)}...), waiting for confirmations. Click Check again shortly.`
        );
        return;
      }

      const underpaid = unclaimedTxs.find(
        (tx) => tx.amount !== null && tx.amount + 1e-8 < required
      );
      if (underpaid) {
        setError(
          `Found incoming ${underpaid.amount} ${coinInfo.symbol} (${underpaid.txHash.slice(0, 12)}...), which is less than the required ${formatDealAmountDisplay(required, deal.coin)}.`
        );
        return;
      }

      setError(
        `No confirmed incoming ${coinInfo.symbol} deposit matching ${formatDealAmountDisplay(required, deal.coin)} found yet.`
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to check blockchain for deposit.'
      );
    } finally {
      setScanningTxs(false);
    }
  };

  const handleAssignRoles = async (nextBuyerId: string, nextSellerId: string) => {
    if (roleUpdating || !deal) return;
    setRoleUpdating(true);
    setError(null);
    setActionMsg(null);
    try {
      await assignDealRoles(deal, nextBuyerId, nextSellerId, currentUser);
      onDealUpdated?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to assign roles.');
    } finally {
      setRoleUpdating(false);
    }
  };

  const handleConfirmMyRole = async () => {
    if (roleUpdating || !deal) return;
    setRoleUpdating(true);
    setError(null);
    setActionMsg(null);
    try {
      await confirmDealRole(deal, currentUser);
      onDealUpdated?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not confirm role.');
    } finally {
      setRoleUpdating(false);
    }
  };

  const handleSelectCategory = async (category: DealDetailsCategory) => {
    if (!deal || currentUser.id !== deal.creatorId || detailsSaving) return;
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    setLocalCategory(category);
    detailsDirtyRef.current = false;
    setError(null);
    setDetailsSaving(true);
    try {
      await updateDealDetails(deal, currentUser, category, localDescription);
      onDealUpdated?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update category.');
    } finally {
      setDetailsSaving(false);
    }
  };

  const handleConfirmDealDetails = async () => {
    if (!deal || detailsConfirming) return;
    if (!deal.buyerConfirmed || !deal.sellerConfirmed) {
      setError('Both parties must confirm their roles before confirming deal details.');
      return;
    }
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    setError(null);
    setDetailsConfirming(true);
    try {
      let targetDeal = deal;
      if (currentUser.id === deal.creatorId) {
        if (!localDescription.trim()) {
          throw new Error('Please write out the deal description before confirming.');
        }
        if (
          detailsDirtyRef.current ||
          localCategory !== deal.dealCategory ||
          localDescription !== deal.terms
        ) {
          await updateDealDetails(deal, currentUser, localCategory, localDescription);
          detailsDirtyRef.current = false;
          targetDeal = {
            ...deal,
            dealCategory: localCategory,
            terms: localDescription,
            detailsBuyerConfirmed: false,
            detailsSellerConfirmed: false,
          };
        }
      }
      await confirmDealDetails(targetDeal, currentUser);
      onDealUpdated?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not confirm deal details.');
    } finally {
      setDetailsConfirming(false);
    }
  };

  const handleSelectFeeOption = async (option: DealFeePayer) => {
    if (!deal || feeUpdating) return;
    setFeeUpdating(true);
    setError(null);
    try {
      await selectDealFeePayer(deal, currentUser, option);
      onDealUpdated?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update fee option.');
    } finally {
      setFeeUpdating(false);
    }
  };

  const handleConfirmFeeOption = async () => {
    if (!deal || feeUpdating) return;
    setFeeUpdating(true);
    setError(null);
    try {
      await confirmDealFeePayer(deal, currentUser);
      onDealUpdated?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not confirm fee option.');
    } finally {
      setFeeUpdating(false);
    }
  };

  const handleInviteByUsername = async (e: FormEvent) => {
    e.preventDefault();
    const cleanTarget = inviteUsernameInput.trim().replace(/^@/, '');
    if (!cleanTarget || invitingUser || !deal) return;

    if (cleanTarget.toLowerCase() === currentUser.username.toLowerCase()) {
      setResolvedInviteUser(null);
      setInviteLookupStatus('self');
      setError('You cannot add yourself.');
      return;
    }
    if (!/^[a-z0-9_]{3,24}$/.test(cleanTarget.toLowerCase())) {
      setResolvedInviteUser(null);
      setInviteLookupStatus('not_found');
      setError('User not found.');
      return;
    }

    setInvitingUser(true);
    setError(null);
    setActionMsg(null);
    try {
      const found = await resolveUsernameToDirectory(cleanTarget);
      if (!found || found.id === currentUser.id) {
        setResolvedInviteUser(null);
        setInviteLookupStatus('not_found');
        setError('User not found.');
        return;
      }
      await inviteDealCounterparty(deal.dealCode, found.username, currentUser);
      setInviteUsernameInput('');
      setResolvedInviteUser(null);
      setInviteLookupStatus('idle');
      setActionMsg('Counterparty added and notified in real time.');
      onDealUpdated?.();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to invite user.';
      if (msg.toLowerCase().includes('not found')) {
        setResolvedInviteUser(null);
        setInviteLookupStatus('not_found');
      }
      setError(msg);
    } finally {
      setInvitingUser(false);
    }
  };

  const handleReleaseFunds = async () => {
    if (!deal) return;
    if (confirmTwoStep && !confirmReleaseArm) {
      setConfirmReleaseArm(true);
      setTimeout(() => setConfirmReleaseArm(false), 6000);
      return;
    }
    setSubmittingAction(true);
    setConfirmReleaseArm(false);
    setError(null);
    setActionMsg(null);
    try {
      await releaseDealFunds(deal, currentUser);
      setActionMsg('Funds released to the seller’s SWIFT wallet.');
      onDealUpdated?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Release failed.');
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleRaiseDispute = async (e: FormEvent) => {
    e.preventDefault();
    if (!disputeReason.trim() || !deal) return;
    setSubmittingAction(true);
    setError(null);
    try {
      await raiseDealDispute(deal, disputeReason, currentUser);
      setShowDisputeForm(false);
      setDisputeReason('');
      setActionMsg('Dispute raised. SWIFT support has been notified.');
      onDealUpdated?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not raise dispute.');
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleCancelDeal = async () => {
    if (!deal) return;
    setSubmittingAction(true);
    setError(null);
    try {
      await cancelDeal(deal, currentUser);
      onDealUpdated?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to cancel deal.');
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleAdminMarkFunded = async () => {
    if (!deal) return;
    setSubmittingAction(true);
    setError(null);
    setActionMsg(null);
    try {
      await adminMarkDealFunded(
        currentUser,
        deal,
        adminMarkAmount.trim() ? Number(adminMarkAmount) : undefined,
        resolutionNote.trim() || undefined
      );
      setAdminMarkAmount('');
      setActionMsg('Deal marked as funded — both parties see escrow funds arrived.');
      onDealUpdated?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to mark deal as funded.');
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleAdminCloseDeal = async () => {
    if (!deal) return;
    if (!confirmCloseArm) {
      setConfirmCloseArm(true);
      setTimeout(() => setConfirmCloseArm(false), 5000);
      return;
    }
    setConfirmCloseArm(false);
    setSubmittingAction(true);
    setError(null);
    setActionMsg(null);
    try {
      await adminCloseDeal(currentUser, deal, resolutionNote.trim() || undefined);
      setResolutionNote('');
      setActionMsg('Deal closed by Admin.');
      onDealUpdated?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to close deal.');
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleAdminResolve = async (e: FormEvent) => {
    e.preventDefault();
    if (!deal) return;
    setSubmittingAction(true);
    setError(null);
    setActionMsg(null);
    try {
      await adminResolveDeal(currentUser, deal, {
        action: adminAction,
        splitSellerPct,
        resolutionNote,
        recipientUsername: adminRecipientInput.trim() || undefined,
        amount: adminMarkAmount.trim() ? Number(adminMarkAmount) : undefined,
      });
      setAdminRecipientInput('');
      setAdminMarkAmount('');
      setResolutionNote('');
      setActionMsg('Deal funds settled and wallet balances updated.');
      onDealUpdated?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Resolution failed.');
    } finally {
      setSubmittingAction(false);
    }
  };

  if (loading || !deal) {
    return (
      <div className="rounded-xl border border-[#1E1E1E] bg-[#0A0A0A] p-8 flex flex-col items-center justify-center min-h-[420px] space-y-3">
        <div className="text-xs text-[#8C8C8C]">
          {error ? error : loading ? 'Loading deal room...' : 'Deal not found.'}
        </div>
        <button
          type="button"
          onClick={onBack}
          className="px-4 py-2 rounded-md border border-[#242424] bg-[#121212] text-xs text-white cursor-pointer"
        >
          ← Back
        </button>
      </div>
    );
  }

  const coinInfo = SUPPORTED_COINS[deal.coin];
  const isBuyer = currentUser.id === deal.buyerId;
  const isSeller = currentUser.id === deal.sellerId;
  const isCreator = currentUser.id === deal.creatorId;
  const isAdmin = currentUser.role === 'admin';
  const isAdminView = Boolean(adminView && isAdmin);
  const buyerWalletAvail = Number(balances[deal.coin] || 0);

  const rolesConfirmed = Boolean(deal.buyerConfirmed && deal.sellerConfirmed);
  const detailsConfirmed = Boolean(
    deal.detailsBuyerConfirmed && deal.detailsSellerConfirmed
  );
  const feeConfirmed = Boolean(
    deal.feeBuyerConfirmed && deal.feeSellerConfirmed && deal.feePayer
  );

  const feeBreakdown = calculateDealFeeBreakdown(deal.amount, deal.feePayer);
  const canWalletFund =
    isBuyer &&
    rolesConfirmed &&
    buyerWalletAvail + 1e-12 >= feeBreakdown.senderFundsRequired;

  const isWalletFunded =
    deal.fundingSource === 'wallet' || Boolean(deal.txHash?.startsWith('WALLET-FUND-'));
  const isAdminFunded =
    deal.fundingSource === 'admin' ||
    Boolean(deal.txHash?.startsWith('ADMIN-CONFIRMED-')) ||
    Boolean(deal.txHash?.startsWith('ADMIN-RELEASED-'));

  const otherId = isBuyer ? deal.sellerId : deal.buyerId;
  const otherUsername = (isBuyer ? deal.sellerUsername : deal.buyerUsername) || 'Counterparty';
  const myRoleConfirmed = isBuyer
    ? deal.buyerConfirmed
    : isSeller
      ? deal.sellerConfirmed
      : false;
  const myDetailsConfirmed = isBuyer
    ? deal.detailsBuyerConfirmed
    : isSeller
      ? deal.detailsSellerConfirmed
      : false;
  const otherDetailsConfirmed = isBuyer
    ? deal.detailsSellerConfirmed
    : isSeller
      ? deal.detailsBuyerConfirmed
      : false;
  const myFeePick = isBuyer
    ? deal.feeBuyerPick
    : isSeller
      ? deal.feeSellerPick
      : null;
  const otherFeePick = isBuyer
    ? deal.feeSellerPick
    : isSeller
      ? deal.feeBuyerPick
      : null;
  const myFeeConfirmed = isBuyer
    ? deal.feeBuyerConfirmed
    : isSeller
      ? deal.feeSellerConfirmed
      : false;
  const otherFeeConfirmed = isBuyer
    ? deal.feeSellerConfirmed
    : isSeller
      ? deal.feeBuyerConfirmed
      : false;

  const feePayerLabel =
    deal.feePayer === 'sender'
      ? 'Sender pays (0.5%)'
      : deal.feePayer === 'receiver'
        ? 'Receiver pays (0.5%)'
        : deal.feePayer === 'split'
          ? 'Split 50/50 (0.25% each)'
          : '0.5% Flat Fee';

  const renderChatBox = (heightClass = 'h-[480px]') => (
    <div
      className={`rounded-xl border border-[#1E1E1E] bg-[#0A0A0A] flex flex-col ${heightClass}`}
    >
      <div className="px-5 py-3.5 border-b border-[#1A1A1A] flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold text-white">Live Deal Room Chat</h3>
          <p className="text-xs text-[#737373]">
            {deal.buyerUsername ? `@${deal.buyerUsername}` : 'Open'} ·{' '}
            {deal.sellerUsername ? `@${deal.sellerUsername}` : 'Open'}
          </p>
        </div>
        <span className="text-xs font-mono text-[#7CEB7E]">{deal.dealCode}</span>
      </div>

      <div className="flex-1 overflow-y-auto p-5 space-y-3">
        {humanMessages.length === 0 ? (
          <div className="h-full flex items-center justify-center text-xs text-[#666666] text-center px-4">
            No messages yet. Use this chat to talk and coordinate your trade directly.
          </div>
        ) : (
          humanMessages.map((msg) => {
            const isMine = msg.senderId === currentUser.id;
            return (
              <div
                key={msg.id}
                className={`flex items-start gap-3 ${isMine ? 'flex-row-reverse' : ''}`}
              >
                <UserAvatar
                  username={msg.senderUsername}
                  avatarUrl={msg.senderAvatar}
                  size="sm"
                  isAdmin={msg.senderRole === 'admin'}
                />
                <div
                  className={`max-w-[78%] rounded-xl px-3.5 py-2.5 border ${
                    msg.senderRole === 'admin'
                      ? 'bg-[#141414] border-[#7CEB7E]/35 text-white'
                      : isMine
                        ? 'bg-[#161616] border-[#2A2A2A] text-white'
                        : 'bg-[#080808] border-[#1F1F1F] text-[#DCDCDC]'
                  }`}
                >
                  <div className="flex items-center gap-2 text-[11px] text-[#737373] mb-1">
                    <span className="font-semibold text-[#7CEB7E]">
                      @{msg.senderUsername}
                    </span>
                    {msg.senderRole === 'admin' && (
                      <span className="text-[#7CEB7E] font-semibold">Staff</span>
                    )}
                    <span>·</span>
                    <span className="font-mono">{msg.createdAt.slice(11, 16)}</span>
                  </div>
                  <p className="text-xs sm:text-sm whitespace-pre-wrap break-words">
                    {msg.body}
                  </p>
                </div>
              </div>
            );
          })
        )}
        <div ref={chatEndRef} />
      </div>

      <form
        onSubmit={handleSendMessage}
        className="p-3.5 border-t border-[#1A1A1A] flex items-center gap-2.5"
      >
        <input
          type="text"
          value={chatBody}
          onChange={(e) => setChatBody(e.target.value)}
          placeholder={`Message deal room as @${currentUser.username}...`}
          className="flex-1 rounded-md bg-[#070707] border border-[#242424] px-3.5 py-2.5 text-xs text-white placeholder-[#666666] focus:outline-none focus:border-[#7CEB7E]"
        />
        <button
          type="submit"
          disabled={sendingMsg || !chatBody.trim()}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-md bg-[#7CEB7E] text-[#051208] font-bold text-xs hover:bg-[#91F393] disabled:opacity-50 transition-colors cursor-pointer"
        >
          <Send className="w-3.5 h-3.5" />
          Send
        </button>
      </form>
    </div>
  );

  // STEP 2 SCREEN: Add the other user
  if (deal.status === 'awaiting_counterparty' && !isAdminView) {
    return (
      <div className="rounded-xl border border-[#1E1E1E] bg-[#0A0A0A] flex flex-col min-h-[540px] justify-between overflow-hidden">
        <div className="px-6 py-4 border-b border-[#1A1A1A] flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-xs">
            <span className="text-[#737373]">Deal</span>
            <span className="font-mono font-bold text-white">{deal.dealCode}</span>
            <button
              type="button"
              onClick={() => copyText('code', deal.dealCode)}
              className="p-1 text-[#7CEB7E] hover:text-white cursor-pointer"
              title="Copy Deal Code"
            >
              {copiedKey === 'code' ? (
                <Check className="w-3.5 h-3.5" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
          {isCreator && (
            <button
              type="button"
              disabled={submittingAction}
              onClick={handleCancelDeal}
              className="px-3 py-1.5 rounded-md border border-red-500/40 bg-red-500/10 text-red-300 text-xs font-medium hover:bg-red-500/20 cursor-pointer"
            >
              Cancel deal
            </button>
          )}
        </div>

        <div className="p-6 sm:p-10 flex-1 flex flex-col items-center justify-center max-w-lg mx-auto w-full space-y-6">
          <div className="text-center space-y-1">
            <h2 className="text-lg font-bold text-white">Add the other user</h2>
            <p className="text-xs text-[#8C8C8C]">
              Search their username to add or share code{' '}
              <span className="font-mono text-[#7CEB7E]">{deal.dealCode}</span>
            </p>
          </div>

          {error && (
            <div className="w-full rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-200">
              {error}
            </div>
          )}

          <form onSubmit={handleInviteByUsername} className="w-full space-y-2 relative">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-[#737373] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  required
                  value={inviteUsernameInput}
                  onChange={(e) => {
                    setInviteUsernameInput(e.target.value);
                    setError(null);
                  }}
                  placeholder="Search username.."
                  className={`w-full rounded-md bg-[#0E0E0E] border pl-9 pr-3 py-2.5 text-xs text-white placeholder-[#737373] focus:outline-none ${
                    inviteLookupStatus === 'not_found' || inviteLookupStatus === 'self'
                      ? 'border-red-500/60 focus:border-red-400'
                      : 'border-[#2E2E2E] focus:border-[#7CEB7E]'
                  }`}
                />
              </div>
              <button
                type="submit"
                disabled={invitingUser || !inviteUsernameInput.trim()}
                className="px-5 py-2.5 rounded-md bg-[#7CEB7E] hover:bg-[#91F393] text-[#051208] font-bold text-xs cursor-pointer disabled:opacity-50"
              >
                {invitingUser ? 'Adding...' : 'Search'}
              </button>
            </div>

            {inviteLookupStatus === 'checking' && (
              <div className="text-[11px] text-[#8C8C8C]">Searching user...</div>
            )}
            {inviteLookupStatus === 'not_found' && (
              <div className="rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300 flex items-center gap-1.5">
                <XCircle className="w-3.5 h-3.5 shrink-0" />
                <span>User not found</span>
              </div>
            )}
            {inviteLookupStatus === 'self' && (
              <div className="rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300 flex items-center gap-1.5">
                <XCircle className="w-3.5 h-3.5 shrink-0" />
                <span>You cannot add yourself</span>
              </div>
            )}
            {inviteLookupStatus === 'found' && resolvedInviteUser && (
              <div className="rounded-md border border-[#7CEB7E]/35 bg-[#121212] px-3 py-2 text-xs text-[#9BF39A] flex items-center justify-between gap-2">
                <span className="flex items-center gap-2">
                  <UserAvatar
                    username={resolvedInviteUser.username}
                    avatarUrl={resolvedInviteUser.avatarUrl}
                    size="sm"
                  />
                  <span className="font-semibold text-white">
                    @{resolvedInviteUser.username}
                  </span>
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] text-[#7CEB7E]">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  User found
                </span>
              </div>
            )}

            {inviteUsernameInput.trim() && inviteSuggestions.length > 0 && (
              <div className="w-full rounded-md border border-[#242424] bg-[#0E0E0E] divide-y divide-[#1A1A1A] max-h-36 overflow-y-auto">
                {inviteSuggestions.slice(0, 5).map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => {
                      setInviteUsernameInput(u.username);
                      setResolvedInviteUser(u);
                      setInviteLookupStatus('found');
                      setError(null);
                    }}
                    className="w-full px-3 py-2 flex items-center justify-between text-left hover:bg-[#171717] cursor-pointer text-xs"
                  >
                    <span className="flex items-center gap-2 text-white">
                      <UserAvatar
                        username={u.username}
                        avatarUrl={u.avatarUrl}
                        size="sm"
                      />
                      <span>@{u.username}</span>
                    </span>
                    <span className="text-[11px] text-[#7CEB7E]">Select</span>
                  </button>
                ))}
              </div>
            )}
          </form>
        </div>

        <div className="px-6 py-3.5 border-t border-[#1A1A1A] flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md border border-[#242424] bg-[#141414] text-xs font-medium text-white hover:border-[#3A3A3A] cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back
          </button>
          <div className="text-[11px] text-[#737373] hidden sm:flex items-center gap-1.5">
            <AlertCircle className="w-3.5 h-3.5" />
            <span>Share {deal.dealCode} or add a @username above to proceed.</span>
          </div>
          <button
            type="button"
            disabled
            className="px-4 py-2 rounded-md bg-[#2E5932] text-[#051208] font-semibold text-xs opacity-60 cursor-not-allowed"
          >
            Continue
          </button>
        </div>
      </div>
    );
  }

  // PRE-INVOICE WIZARD STAGES (Role Assignment -> Deal details -> Select Fee Payer)
  const effectiveStage: WizardStage =
    !rolesConfirmed
      ? 'roles'
      : (wizardStage ??
        (!detailsConfirmed
          ? 'details'
          : !feeConfirmed
            ? 'fee'
            : 'invoice'));

  if (
    deal.status === 'awaiting_deposit' &&
    deal.buyerId &&
    deal.sellerId &&
    !isAdminView &&
    effectiveStage !== 'invoice'
  ) {
    const wizardHeader = (
      <div className="px-6 py-4 border-b border-[#1A1A1A] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 text-xs">
          <span className="text-[#737373]">Deal</span>
          <span className="font-mono font-bold text-white">{deal.dealCode}</span>
          <button
            type="button"
            onClick={() => copyText('code', deal.dealCode)}
            className="p-1 text-[#7CEB7E] hover:text-white cursor-pointer"
            title="Copy Deal Code"
          >
            {copiedKey === 'code' ? (
              <Check className="w-3.5 h-3.5" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setWizardChatOpen((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded border text-[11px] font-medium cursor-pointer transition-colors ${
              wizardChatOpen
                ? 'border-[#7CEB7E]/60 bg-[#7CEB7E]/15 text-[#7CEB7E]'
                : 'border-[#242424] bg-[#121212] text-[#A3A3A3] hover:text-white'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5 text-[#7CEB7E]" />
            <span>{wizardChatOpen ? 'Hide Chat' : 'Open Chat'}</span>
            {humanMessages.length > 0 && (
              <span className="font-mono text-[#7CEB7E]">({humanMessages.length})</span>
            )}
          </button>
          {isCreator && (
            <button
              type="button"
              disabled={submittingAction}
              onClick={handleCancelDeal}
              className="px-3 py-1 rounded border border-red-500/40 bg-red-500/10 text-red-300 text-[11px] font-medium hover:bg-red-500/20 cursor-pointer"
            >
              Cancel deal
            </button>
          )}
        </div>
      </div>
    );

    // STAGE 1: Role Assignment
    if (effectiveStage === 'roles') {
      return (
        <div className="space-y-4">
          <div className="rounded-xl border border-[#1E1E1E] bg-[#0A0A0A] flex flex-col min-h-[540px] justify-between overflow-hidden">
            {wizardHeader}

            <div className="p-6 sm:p-8 space-y-6 flex-1 flex flex-col justify-center">
              <div className="space-y-1">
                <h2 className="text-base font-bold text-white">Role Assignment</h2>
                <p className="text-xs text-[#8C8C8C]">
                  Each person chooses Sending or Receiving on their side. If either changes their pick, both confirmations reset until you agree again.
                </p>
              </div>

              {error && (
                <div className="rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-200">
                  {error}
                </div>
              )}

              <div className="max-w-xl mx-auto w-full grid grid-cols-1 sm:grid-cols-2 gap-6 items-center py-2 relative">
                <div className="hidden sm:block absolute left-1/2 top-4 bottom-4 w-px bg-[#222222]" />

                {/* Me */}
                <div className="flex flex-col items-center space-y-4">
                  <div className="w-28 rounded-xl border border-[#242424] bg-[#121212] p-4 flex flex-col items-center gap-2.5">
                    <UserAvatar
                      username={currentUser.username}
                      avatarUrl={currentUser.avatarUrl}
                      size="lg"
                    />
                    <span className="text-xs font-semibold text-white">Me</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={roleUpdating}
                      onClick={() => {
                        if (!isBuyer && otherId) {
                          handleAssignRoles(currentUser.id, otherId);
                        }
                      }}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                        isBuyer
                          ? 'bg-[#7CEB7E] text-[#051208]'
                          : 'bg-[#1D221E] text-[#8C968E] hover:text-white'
                      }`}
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                      Sending
                    </button>
                    <button
                      type="button"
                      disabled={roleUpdating}
                      onClick={() => {
                        if (!isSeller && otherId) {
                          handleAssignRoles(otherId, currentUser.id);
                        }
                      }}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                        isSeller
                          ? 'bg-[#7CEB7E] text-[#051208]'
                          : 'bg-[#1D221E] text-[#8C968E] hover:text-white'
                      }`}
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                      Receiving
                    </button>
                  </div>
                </div>

                {/* Counterparty */}
                <div className="flex flex-col items-center space-y-4">
                  <div className="w-28 rounded-xl border border-[#242424] bg-[#121212] p-4 flex flex-col items-center gap-2.5">
                    <UserAvatar username={otherUsername} avatarUrl={null} size="lg" />
                    <span className="text-xs font-semibold text-white truncate max-w-full">
                      {otherUsername}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-semibold transition-colors cursor-default ${
                        !isBuyer
                          ? 'bg-[#7CEB7E] text-[#051208]'
                          : 'bg-[#141815] text-[#5C665E]'
                      }`}
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                      Sending
                    </button>
                    <button
                      type="button"
                      disabled
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-semibold transition-colors cursor-default ${
                        !isSeller
                          ? 'bg-[#7CEB7E] text-[#051208]'
                          : 'bg-[#141815] text-[#5C665E]'
                      }`}
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                      Receiving
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex flex-col items-center gap-2.5 pt-2">
                <div className="inline-flex items-center gap-1.5 text-xs text-[#8C8C8C]">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#7CEB7E]" />
                  <span>
                    {myRoleConfirmed
                      ? 'You confirmed your role assignment'
                      : 'Please confirm your role assignment'}
                  </span>
                </div>

                {!myRoleConfirmed && (isBuyer || isSeller) ? (
                  <button
                    type="button"
                    disabled={roleUpdating}
                    onClick={handleConfirmMyRole}
                    className="px-5 py-2 rounded-md bg-white hover:bg-[#E7ECE8] text-[#051208] font-semibold text-xs transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {roleUpdating ? 'Confirming...' : 'Confirm?'}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled
                    className="px-5 py-2 rounded-md bg-[#1C231D] text-[#7CEB7E] font-semibold text-xs opacity-90"
                  >
                    {rolesConfirmed ? 'Confirmed' : 'Waiting for counterparty'}
                  </button>
                )}
              </div>
            </div>

            <div className="px-6 py-3.5 border-t border-[#1A1A1A] flex flex-wrap items-center justify-between gap-4">
              <button
                type="button"
                onClick={onBack}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md border border-[#242424] bg-[#141414] text-xs font-medium text-white hover:border-[#3A3A3A] cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back
              </button>

              <div className="text-center text-[11px] space-y-0.5">
                <div className="text-[#8C8C8C] font-medium">
                  {rolesConfirmed
                    ? 'Both have confirmed roles'
                    : 'Awaiting both confirmations'}
                </div>
                <div className="flex items-center justify-center gap-3 text-white">
                  <span className="inline-flex items-center gap-1">
                    <CheckCircle2
                      className={`w-3 h-3 ${deal.buyerConfirmed ? 'text-[#7CEB7E]' : 'text-[#525252]'}`}
                    />
                    <span>{deal.buyerId === currentUser.id ? 'Me' : deal.buyerUsername}</span>
                    <span className="text-[#737373]">(Sender)</span>
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <CheckCircle2
                      className={`w-3 h-3 ${deal.sellerConfirmed ? 'text-[#7CEB7E]' : 'text-[#525252]'}`}
                    />
                    <span>{deal.sellerId === currentUser.id ? 'Me' : deal.sellerUsername}</span>
                    <span className="text-[#737373]">(Receiver)</span>
                  </span>
                </div>
              </div>

              <button
                type="button"
                disabled={!rolesConfirmed}
                onClick={() => setWizardStage('details')}
                className={`px-4 py-2 rounded-md font-semibold text-xs transition-colors ${
                  rolesConfirmed
                    ? 'bg-[#7CEB7E] hover:bg-[#91F393] text-[#051208] cursor-pointer'
                    : 'bg-[#253B27] text-[#051208]/70 cursor-not-allowed'
                }`}
              >
                Continue
              </button>
            </div>
          </div>

          {wizardChatOpen && renderChatBox('h-[380px]')}
        </div>
      );
    }

    // STAGE 2: Deal details (matching image_338da828.png)
    if (effectiveStage === 'details') {
      const detailsStatusText = detailsConfirmed
        ? 'Both have confirmed deal details'
        : deal.detailsBuyerConfirmed || deal.detailsSellerConfirmed
          ? 'Waiting for counterparty confirmation'
          : 'None have confirmed deal details';

      return (
        <div className="space-y-4">
          <div className="rounded-xl border border-[#1E1E1E] bg-[#0A0A0A] flex flex-col min-h-[540px] justify-between overflow-hidden">
            {wizardHeader}

            <div className="p-6 sm:p-8 space-y-5 flex-1">
              <div className="space-y-1">
                <h2 className="text-base font-bold text-white">Deal details</h2>
                <p className="text-xs text-[#8C8C8C] leading-relaxed">
                  To avoid scams, please write out all deal details such as usernames being dealt with, amounts, types, etc.
                  <br />
                  Only the deal creator can edit this. Read what they enter, communicate through chat, and ensure both sides are clear on the deal&apos;s details.
                </p>
              </div>

              {error && (
                <div className="rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-200">
                  {error}
                </div>
              )}

              {/* Category selector pills */}
              <div className="flex flex-wrap items-center gap-2">
                {DEAL_DETAIL_CATEGORIES.map((category) => {
                  const selected = localCategory === category;
                  return (
                    <button
                      key={category}
                      type="button"
                      disabled={!isCreator || detailsSaving}
                      onClick={() => handleSelectCategory(category)}
                      className={`px-3 py-1.5 rounded-md border text-xs font-medium transition-colors ${
                        selected
                          ? 'border-[#7CEB7E] bg-[#7CEB7E]/15 text-[#7CEB7E]'
                          : 'border-[#262626] bg-[#121212] text-[#A3A3A3] hover:text-white'
                      } ${isCreator ? 'cursor-pointer' : 'cursor-default opacity-85'}`}
                    >
                      {category}
                    </button>
                  );
                })}
              </div>

              {/* Deal description box */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <label className="font-medium text-white">Deal description</label>
                  {detailsSaving && (
                    <span className="text-[11px] text-[#7CEB7E]">Saving...</span>
                  )}
                </div>
                <textarea
                  rows={5}
                  value={localDescription}
                  readOnly={!isCreator}
                  onChange={(e) => {
                    if (!isCreator) return;
                    detailsDirtyRef.current = true;
                    setLocalDescription(e.target.value);
                    setError(null);
                  }}
                  placeholder="Creator will type deal details here..."
                  className={`w-full rounded-lg bg-[#0E0E0E] border border-[#262626] px-4 py-3 text-xs sm:text-sm text-white placeholder-[#666666] focus:outline-none focus:border-[#7CEB7E] resize-y ${
                    !isCreator ? 'opacity-90 cursor-default' : ''
                  }`}
                />
              </div>

              <div className="flex justify-center pt-1">
                {!myDetailsConfirmed && (isBuyer || isSeller) ? (
                  <button
                    type="button"
                    disabled={
                      detailsConfirming ||
                      detailsSaving ||
                      !localDescription.trim()
                    }
                    onClick={handleConfirmDealDetails}
                    className="px-5 py-2 rounded-md bg-white hover:bg-[#E7ECE8] text-[#051208] font-semibold text-xs transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                  >
                    {detailsConfirming ? 'Confirming...' : 'Confirm?'}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled
                    className="px-5 py-2 rounded-md bg-[#1C231D] text-[#7CEB7E] font-semibold text-xs"
                  >
                    {detailsConfirmed ? 'Confirmed' : 'Waiting for counterparty'}
                  </button>
                )}
              </div>
            </div>

            <div className="px-6 py-3.5 border-t border-[#1A1A1A] flex flex-wrap items-center justify-between gap-4">
              <button
                type="button"
                onClick={() => setWizardStage('roles')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md border border-[#242424] bg-[#141414] text-xs font-medium text-white hover:border-[#3A3A3A] cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back
              </button>

              <div className="text-center text-[11px] space-y-0.5">
                <div className="text-[#8C8C8C] font-medium">{detailsStatusText}</div>
                <div className="flex items-center justify-center gap-3 text-white">
                  <span className="inline-flex items-center gap-1">
                    <CheckCircle2
                      className={`w-3 h-3 ${
                        otherDetailsConfirmed ? 'text-[#7CEB7E]' : 'text-[#525252]'
                      }`}
                    />
                    <span>{otherUsername}</span>
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <CheckCircle2
                      className={`w-3 h-3 ${
                        myDetailsConfirmed ? 'text-[#7CEB7E]' : 'text-[#525252]'
                      }`}
                    />
                    <span>Me</span>
                  </span>
                </div>
              </div>

              <button
                type="button"
                disabled={!detailsConfirmed}
                onClick={() => setWizardStage('fee')}
                className={`px-4 py-2 rounded-md font-semibold text-xs transition-colors ${
                  detailsConfirmed
                    ? 'bg-[#7CEB7E] hover:bg-[#91F393] text-[#051208] cursor-pointer'
                    : 'bg-[#253B27] text-[#051208]/70 cursor-not-allowed'
                }`}
              >
                Continue
              </button>
            </div>
          </div>

          {wizardChatOpen && renderChatBox('h-[380px]')}
        </div>
      );
    }

    // STAGE 3: Select Fee Payer (flat 0.5% fee on every deal)
    const feeOptions: Array<{
      id: DealFeePayer;
      title: string;
      subtitle: string;
    }> = [
      {
        id: 'sender',
        title: deal.buyerId === currentUser.id ? 'Me' : deal.buyerUsername || 'Sender',
        subtitle: `Sender pays the 0.5% fee (${formatDealAmountDisplay(feeBreakdown.totalFee, deal.coin)})`,
      },
      {
        id: 'receiver',
        title: deal.sellerId === currentUser.id ? 'Me' : deal.sellerUsername || 'Receiver',
        subtitle: `Receiver pays the 0.5% fee (${formatDealAmountDisplay(feeBreakdown.totalFee, deal.coin)})`,
      },
      {
        id: 'split',
        title: 'Split the fee between both parties',
        subtitle: `0.25% each (${formatDealAmountDisplay(Number((feeBreakdown.totalFee / 2).toFixed(8)), deal.coin)} per side)`,
      },
    ];

    const feeSelectionsMatch = Boolean(myFeePick && otherFeePick && myFeePick === otherFeePick);
    const feeStatusText = feeConfirmed
      ? 'Both have confirmed fee payer'
      : deal.feeBuyerConfirmed || deal.feeSellerConfirmed
        ? 'Waiting for counterparty confirmation'
        : 'None have confirmed fee payer';

    return (
      <div className="space-y-4">
        <div className="rounded-xl border border-[#1E1E1E] bg-[#0A0A0A] flex flex-col min-h-[540px] justify-between overflow-hidden">
          {wizardHeader}

          <div className="p-6 sm:p-8 space-y-6 flex-1 flex flex-col justify-center">
            <div className="space-y-1">
              <h2 className="text-base font-bold text-white">Select Fee Payer</h2>
              <p className="text-xs text-[#8C8C8C]">
                Both parties choose who pays the platform fee. You move forward once both pick the same option and confirm.
              </p>
            </div>

            {error && (
              <div className="rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-200">
                {error}
              </div>
            )}

            {/* Centered Options Card */}
            <div className="max-w-md w-full mx-auto rounded-xl border border-[#222222] bg-[#101010] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2 pb-1">
                <span className="text-sm font-bold text-white">Options</span>
                <span className="text-xs font-medium text-[#8C8C8C]">
                  Current Fee:{' '}
                  <span className="font-mono font-semibold text-[#7CEB7E]">
                    0.5% ({formatDealAmountDisplay(feeBreakdown.totalFee, deal.coin)})
                  </span>
                </span>
              </div>

              <div className="grid grid-cols-[1fr_44px_64px] items-center text-[11px] text-[#8C8C8C] px-1">
                <span />
                <span className="text-center font-medium">Me</span>
                <span className="text-center font-medium truncate">{otherUsername}</span>
              </div>

              <div className="divide-y divide-[#1E1E1E]">
                {feeOptions.map((opt) => {
                  const mineSelected = myFeePick === opt.id;
                  const otherSelected = otherFeePick === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={feeUpdating}
                      onClick={() => handleSelectFeeOption(opt.id)}
                      className="w-full py-3 px-1 grid grid-cols-[1fr_44px_64px] items-center text-left hover:bg-[#171717] rounded transition-colors cursor-pointer"
                    >
                      <div className="pr-3">
                        <div className="text-xs font-semibold text-white">{opt.title}</div>
                        <div className="text-[11px] text-[#8C8C8C]">{opt.subtitle}</div>
                      </div>
                      <div className="flex justify-center">
                        <span
                          className={`w-4 h-4 rounded-full border transition-colors flex items-center justify-center ${
                            mineSelected
                              ? 'border-[#7CEB7E] bg-[#7CEB7E]'
                              : 'border-[#3A3A3A] bg-[#242424]'
                          }`}
                        >
                          {mineSelected && <span className="w-1.5 h-1.5 rounded-full bg-[#051208]" />}
                        </span>
                      </div>
                      <div className="flex justify-center">
                        <span
                          className={`w-4 h-4 rounded-full border transition-colors flex items-center justify-center ${
                            otherSelected
                              ? 'border-[#7CEB7E] bg-[#7CEB7E]/80'
                              : 'border-[#303030] bg-[#1C1C1C]'
                          }`}
                        >
                          {otherSelected && <span className="w-1.5 h-1.5 rounded-full bg-[#051208]" />}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Confirm action */}
            <div className="flex flex-col items-center gap-2.5">
              <div className="inline-flex items-center gap-1.5 text-xs text-[#8C8C8C]">
                <CheckCircle2
                  className={`w-3.5 h-3.5 ${
                    feeSelectionsMatch ? 'text-[#7CEB7E]' : 'text-[#525252]'
                  }`}
                />
                <span>
                  {feeSelectionsMatch
                    ? myFeeConfirmed
                      ? 'You confirmed the fee option.'
                      : 'Both selected the same option. Confirm to continue.'
                    : 'Both parties must select the same option.'}
                </span>
              </div>

              {!myFeeConfirmed && (isBuyer || isSeller) ? (
                <button
                  type="button"
                  disabled={feeUpdating || !feeSelectionsMatch}
                  onClick={handleConfirmFeeOption}
                  className="px-5 py-2 rounded-md bg-white hover:bg-[#E7ECE8] text-[#051208] font-semibold text-xs transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  {feeUpdating ? 'Confirming...' : 'Confirm?'}
                </button>
              ) : (
                <button
                  type="button"
                  disabled
                  className="px-5 py-2 rounded-md bg-[#1C231D] text-[#7CEB7E] font-semibold text-xs"
                >
                  {feeConfirmed ? 'Confirmed' : 'Waiting for counterparty'}
                </button>
              )}
            </div>
          </div>

          <div className="px-6 py-3.5 border-t border-[#1A1A1A] flex flex-wrap items-center justify-between gap-4">
            <button
              type="button"
              onClick={() => setWizardStage('details')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md border border-[#242424] bg-[#141414] text-xs font-medium text-white hover:border-[#3A3A3A] cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back
            </button>

            <div className="text-center text-[11px] space-y-0.5">
              <div className="text-[#8C8C8C] font-medium">{feeStatusText}</div>
              <div className="flex items-center justify-center gap-3 text-white">
                <span className="inline-flex items-center gap-1">
                  <CheckCircle2
                    className={`w-3 h-3 ${
                      otherFeeConfirmed ? 'text-[#7CEB7E]' : 'text-[#525252]'
                    }`}
                  />
                  <span>{otherUsername}</span>
                  <span className="text-[#737373]">
                    ({isBuyer ? 'Receiver' : 'Sender'})
                  </span>
                </span>
                <span className="inline-flex items-center gap-1">
                  <CheckCircle2
                    className={`w-3 h-3 ${
                      myFeeConfirmed ? 'text-[#7CEB7E]' : 'text-[#525252]'
                    }`}
                  />
                  <span>Me</span>
                  <span className="text-[#737373]">
                    ({isBuyer ? 'Sender' : 'Receiver'})
                  </span>
                </span>
              </div>
            </div>

            <button
              type="button"
              disabled={!feeConfirmed}
              onClick={() => setWizardStage('invoice')}
              className={`px-4 py-2 rounded-md font-semibold text-xs transition-colors ${
                feeConfirmed
                  ? 'bg-[#7CEB7E] hover:bg-[#91F393] text-[#051208] cursor-pointer'
                  : 'bg-[#253B27] text-[#051208]/70 cursor-not-allowed'
              }`}
            >
              Continue
            </button>
          </div>
        </div>

        {wizardChatOpen && renderChatBox('h-[380px]')}
      </div>
    );
  }

  // STAGE 4 & ACTIVE/SETTLED DEAL ROOM: Deal Summary + Payment Invoice + Funding + Actions + Human-Only Chat
  const statusDisplayLabel =
    deal.status === 'awaiting_deposit'
      ? 'Awaiting deposit'
      : deal.status === 'funded'
        ? 'Funded & In Escrow'
        : deal.status === 'disputed'
          ? 'Disputed'
          : deal.status === 'released'
            ? 'Released'
            : deal.status === 'refunded'
              ? 'Refunded'
              : deal.status === 'cancelled'
                ? 'Cancelled'
                : 'Awaiting user';

  return (
    <div className="space-y-5">
      {/* Main Deal Summary + Payment Invoice Card */}
      <div className="rounded-xl border border-[#1E1E1E] bg-[#0A0A0A] overflow-hidden">
        <div className="px-6 py-4 border-b border-[#1A1A1A] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                if (deal.status === 'awaiting_deposit' && !isAdminView && feeConfirmed) {
                  setWizardStage('fee');
                } else {
                  onBack();
                }
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#242424] bg-[#121212] text-xs font-medium text-[#A3A3A3] hover:text-white cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              {deal.status === 'awaiting_deposit' && !isAdminView && feeConfirmed
                ? 'Fee Step'
                : 'Back'}
            </button>
            <div className="flex items-center gap-2 text-xs">
              <span className="text-[#737373]">Deal</span>
              <span className="font-mono font-bold text-white">{deal.dealCode}</span>
              <button
                type="button"
                onClick={() => copyText('code', deal.dealCode)}
                className="p-1 text-[#7CEB7E] hover:text-white cursor-pointer"
                title="Copy Deal Code"
              >
                {copiedKey === 'code' ? (
                  <Check className="w-3.5 h-3.5" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {deal.status === 'awaiting_deposit' && isCreator && (
              <button
                type="button"
                disabled={submittingAction}
                onClick={handleCancelDeal}
                className="px-3 py-1.5 rounded-md border border-red-500/40 bg-red-500/10 text-red-300 text-xs font-medium hover:bg-red-500/20 cursor-pointer"
              >
                Cancel deal
              </button>
            )}
          </div>
        </div>

        <div className="p-5 sm:p-6 space-y-5">
          {/* Scam Warning Banner */}
          <div className="rounded-lg border border-red-500/35 bg-red-500/10 px-4 py-2.5 text-xs text-red-300 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
            <span>
              Scam Warning: Always verify deal details directly through the website chat and never do deals through Discord DMs alone.
            </span>
          </div>

          {/* Payment Invoice Title Row */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-white">Payment Invoice</h2>
              <p className="text-xs text-[#8C8C8C]">
                Please notify staff if support is required
              </p>
            </div>
            <div className="inline-flex items-center gap-2 text-xs text-white font-medium">
              <CoinLogo coin={deal.coin} size={18} />
              <span>
                {coinInfo.name} · <span className="text-[#8C8C8C]">{coinInfo.network}</span>
              </span>
            </div>
          </div>

          {error && (
            <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-red-200">
              {error}
            </div>
          )}
          {actionMsg && (
            <div className="rounded-lg border border-[#7CEB7E]/40 bg-[#7CEB7E]/10 px-4 py-3 text-xs text-[#9BF39A]">
              {actionMsg}
            </div>
          )}

          {/* Two Side-by-Side Cards: Deal Summary & Payment Invoice */}
          <div className="grid md:grid-cols-2 gap-4 items-stretch">
            {/* Left Card: Deal Summary */}
            <div className="rounded-xl border border-[#222222] bg-[#101010] p-4 space-y-3 flex flex-col justify-between">
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold text-white">
                  <ShieldCheck className="w-4 h-4 text-[#7CEB7E]" />
                  <span>Deal Summary</span>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <div className="text-[11px] text-[#8C8C8C]">Sender</div>
                    <div className="rounded-md border border-[#242424] bg-[#161616] px-3 py-2 text-xs font-semibold text-white truncate">
                      {deal.buyerId === currentUser.id
                        ? 'Me'
                        : deal.buyerUsername
                          ? `@${deal.buyerUsername}`
                          : 'Waiting'}
                    </div>
                  </div>
                  <div className="space-y-1">
                    <div className="text-[11px] text-[#8C8C8C]">Receiver</div>
                    <div className="rounded-md border border-[#242424] bg-[#161616] px-3 py-2 text-xs font-semibold text-white truncate">
                      {deal.sellerId === currentUser.id
                        ? 'Me'
                        : deal.sellerUsername
                          ? `@${deal.sellerUsername}`
                          : 'Waiting'}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <div className="text-[11px] text-[#8C8C8C]">Coin</div>
                    <div className="rounded-md border border-[#242424] bg-[#161616] px-3 py-2 text-xs font-semibold text-white flex items-center gap-2">
                      <CoinLogo coin={deal.coin} size={16} />
                      <span className="truncate">{coinInfo.name}</span>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <div className="text-[11px] text-[#8C8C8C]">Deal Value</div>
                    <div className="rounded-md border border-[#242424] bg-[#161616] px-3 py-2 text-xs font-semibold text-white flex items-center justify-between gap-2 font-mono tabular-nums">
                      <span className="truncate">{formatDealAmountDisplay(deal.amount, deal.coin)}</span>
                    </div>
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="text-[11px] text-[#8C8C8C]">Fee</div>
                  <div className="rounded-md border border-[#242424] bg-[#161616] px-3 py-2 text-xs flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-white font-mono tabular-nums">
                      0.5% ({formatDealAmountDisplay(feeBreakdown.totalFee, deal.coin)})
                    </span>
                    <span className="text-[11px] text-[#7CEB7E]">{feePayerLabel}</span>
                  </div>
                </div>
              </div>

              {(deal.terms || deal.dealCategory) && (
                <div className="rounded-md border border-[#222222] bg-[#0B0B0B] p-2.5 space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-[#737373]">Deal Details</span>
                    <span className="text-[#7CEB7E] font-medium">{deal.dealCategory}</span>
                  </div>
                  {deal.terms && (
                    <p className="text-xs text-[#DCDCDC] whitespace-pre-wrap leading-relaxed">
                      {deal.terms}
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Right Card: Payment Invoice */}
            <div className="rounded-xl border border-[#222222] bg-[#101010] p-4 space-y-3 flex flex-col justify-between">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-xs font-bold text-white">
                    <ShieldCheck className="w-4 h-4 text-[#7CEB7E]" />
                    <span>Payment Invoice</span>
                  </div>
                  <p className="text-[11px] text-[#8C8C8C] leading-relaxed">
                    Please send funds as a part of the deal to the Middleman address below
                  </p>
                </div>
                {(COIN_QR_IMAGES[deal.coin] || qrDataUrl) && (
                  <button
                    type="button"
                    onClick={() => setQrModalOpen(true)}
                    className="bg-white p-1 rounded-lg shrink-0 cursor-pointer hover:ring-2 hover:ring-[#7CEB7E] transition-all group relative block"
                    title="Click to enlarge QR code"
                  >
                    <img
                      src={COIN_QR_IMAGES[deal.coin] || qrDataUrl!}
                      alt={`${coinInfo.symbol} deposit QR`}
                      className="w-20 h-20 object-contain block rounded"
                    />
                    <div className="absolute inset-0 bg-black/40 rounded opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                      <span className="text-[9px] text-white font-semibold bg-black/80 px-1.5 py-0.5 rounded shadow">
                        Zoom QR
                      </span>
                    </div>
                  </button>
                )}
              </div>

              <div className="space-y-2.5">
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 text-[11px] text-[#8C8C8C]">
                    <span>Address:</span>
                    <button
                      type="button"
                      onClick={() => copyText('addr', coinInfo.address)}
                      className="text-[#8C8C8C] hover:text-[#7CEB7E] cursor-pointer"
                      title="Copy Address"
                    >
                      {copiedKey === 'addr' ? (
                        <Check className="w-3 h-3 text-[#7CEB7E]" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyText('addr', coinInfo.address)}
                    className="w-full text-left rounded-md border border-[#242424] bg-[#161616] hover:border-[#363636] px-3 py-2 text-xs font-mono text-white break-all cursor-pointer transition-colors"
                  >
                    {coinInfo.address}
                  </button>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 text-[11px] text-[#8C8C8C]">
                    <span>Amount:</span>
                    <button
                      type="button"
                      onClick={() =>
                        copyText('amt', String(feeBreakdown.senderFundsRequired))
                      }
                      className="text-[#8C8C8C] hover:text-[#7CEB7E] cursor-pointer"
                      title="Copy Amount"
                    >
                      {copiedKey === 'amt' ? (
                        <Check className="w-3 h-3 text-[#7CEB7E]" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                    </button>
                  </div>
                  <div className="rounded-md border border-[#242424] bg-[#161616] px-3 py-2 text-xs flex flex-wrap items-center justify-between gap-2 font-mono tabular-nums">
                    <span className="font-semibold text-white">
                      {formatDealAmountDisplay(feeBreakdown.senderFundsRequired, deal.coin)}
                    </span>
                    <span className="text-[11px] text-[#8C8C8C]">
                      Seller gets {formatDealAmountDisplay(feeBreakdown.sellerReceives, deal.coin)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Current status bar */}
          <div className="rounded-xl border border-[#222222] bg-[#101010] px-5 py-3 flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-[#737373]">Current status:</span>
            <div className="flex items-center gap-2 text-xs font-semibold text-white">
              {deal.status === 'awaiting_deposit' ? (
                <CheckCircle2 className="w-4 h-4 text-[#7CEB7E]" />
              ) : (
                <span
                  className={`w-2.5 h-2.5 rounded-full ${
                    deal.status === 'disputed'
                      ? 'bg-amber-400'
                      : deal.status === 'cancelled'
                        ? 'bg-red-400'
                        : 'bg-[#7CEB7E]'
                  }`}
                />
              )}
              <span>{statusDisplayLabel}</span>
            </div>
            {deal.status === 'awaiting_deposit' ? (
              <button
                type="button"
                onClick={handleAutoCheckBlockchain}
                disabled={scanningTxs}
                className="bg-[#7CEB7E] hover:bg-[#91F393] text-[#051208] font-semibold text-xs px-4 py-1.5 rounded-md cursor-pointer disabled:opacity-60 transition-colors"
              >
                {scanningTxs ? 'Checking...' : 'Check again'}
              </button>
            ) : (
              <span className="px-3 py-1 rounded-md bg-[#2E7D32]/30 border border-[#7CEB7E]/30 text-[11px] font-medium text-[#7CEB7E]">
                {deal.status === 'funded' ? 'In Escrow' : statusDisplayLabel}
              </span>
            )}
          </div>

          {/* Funded / Settled / Dispute status details */}
          {(deal.txHash ||
            deal.status === 'funded' ||
            deal.status === 'disputed' ||
            deal.status === 'released' ||
            deal.status === 'refunded') && (
            <div className="rounded-lg bg-[#7CEB7E]/10 border border-[#7CEB7E]/35 p-3.5 space-y-1">
              <div className="flex items-center justify-between text-xs text-[#7CEB7E] font-semibold">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4" />
                  {deal.status === 'released'
                    ? 'Escrow Settled — Funds Released'
                    : deal.status === 'refunded'
                      ? 'Escrow Settled — Funds Refunded'
                      : isWalletFunded
                        ? 'Funded from Escrow Wallet — Locked'
                        : isAdminFunded || !deal.txHash
                          ? 'Funds Arrived & Locked in Escrow'
                          : 'On-Chain Deposit Verified — Funds Arrived'}
                </span>
                <span className="tabular-nums font-mono">
                  {formatDealAmountDisplay(
                    deal.confirmedAmount ?? feeBreakdown.senderFundsRequired,
                    deal.coin
                  )}
                </span>
              </div>
              {deal.txHash && !isWalletFunded && !isAdminFunded ? (
                <a
                  href={`${coinInfo.explorerTxUrl}${deal.txHash}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-mono text-[#8C8C8C] hover:text-[#7CEB7E] break-all"
                >
                  {deal.txHash}
                  <ExternalLink className="w-3 h-3 shrink-0" />
                </a>
              ) : isWalletFunded ? (
                <div className="text-[11px] text-[#9BF39A]/85">
                  Locked directly from @{deal.buyerUsername}&apos;s SWIFT wallet balance
                </div>
              ) : (
                <div className="text-[11px] text-[#9BF39A]/85">
                  {deal.status === 'released'
                    ? `Escrow settled — ${formatDealAmountDisplay(feeBreakdown.sellerReceives, deal.coin)} released to @${deal.sellerUsername || 'seller'}`
                    : deal.status === 'refunded'
                      ? `Escrow settled — funds refunded to @${deal.buyerUsername || 'buyer'}`
                      : 'Escrow deposit verified — funds arrived safely'}
                </div>
              )}
            </div>
          )}

          {deal.disputeReason && (
            <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 space-y-1">
              <div className="text-xs font-semibold text-amber-200 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4" />
                Dispute Raised by @{deal.disputedByUsername}
              </div>
              <p className="text-xs text-amber-100/90 leading-relaxed">
                {deal.disputeReason}
              </p>
            </div>
          )}

          {deal.resolutionNote && (
            <div className="rounded-lg border border-[#1E1E1E] bg-[#080808] p-3 text-xs text-[#A3A3A3]">
              Resolution: {deal.resolutionNote}
            </div>
          )}
        </div>
      </div>

      {/* Escrow Controls & Live Deal Room Chat */}
      <div className="grid lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-5 space-y-4">
          {/* Released Payout Receiving Address / Withdraw Box */}
          {deal.status === 'released' && (() => {
            const savedPayoutAddress = deal.receiverPayoutAddress || submittedPayoutAddr;
            const handleSubmitPayoutAddress = async (e?: FormEvent) => {
              if (e) e.preventDefault();
              if (submittingAddress) return;
              setPayoutErr(null);
              const trimmed = payoutAddrInput.trim();
              if (!trimmed) {
                setPayoutErr(`Please paste your ${coinInfo.symbol} (${coinInfo.network}) wallet address.`);
                return;
              }
              setSubmittingAddress(true);
              setError(null);
              try {
                const res = await submitReceiverPayoutAddress(deal, trimmed, currentUser);
                setSubmittedPayoutAddr(res.address);
                setPayoutAddrInput('');
                setActionMsg('Withdraw sent! May take 10–15 mins to arrive.');
                onDealUpdated?.();
              } catch (err) {
                const msg = err instanceof Error ? err.message : 'Could not submit withdrawal request.';
                setPayoutErr(msg);
                setError(msg);
              } finally {
                setSubmittingAddress(false);
              }
            };

            return (
              <div className="rounded-xl border border-[#7CEB7E]/40 bg-[#0A0A0A] p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-white inline-flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-[#7CEB7E]" />
                    Withdraw Released Funds
                  </h3>
                  <span className="text-[11px] font-mono text-[#7CEB7E] tabular-nums">
                    {formatDealAmountDisplay(feeBreakdown.sellerReceives, deal.coin)}
                  </span>
                </div>

                {savedPayoutAddress ? (
                  <div className="space-y-3">
                    <div className="rounded-lg border border-[#7CEB7E]/45 bg-[#7CEB7E]/10 px-3.5 py-3 flex items-start gap-2.5">
                      <CheckCircle2 className="w-4 h-4 text-[#7CEB7E] shrink-0 mt-0.5" />
                      <div className="space-y-0.5">
                        <div className="text-xs font-semibold text-[#9BF39A]">
                          Withdraw sent — may take 10–15 mins to arrive.
                        </div>
                        <div className="text-[11px] text-[#A3A3A3]">
                          Your withdrawal request has been sent to the payout queue for processing.
                        </div>
                      </div>
                    </div>
                    <div className="rounded-lg bg-[#080808] border border-[#1E1E1E] p-3 space-y-1">
                      <div className="text-[10px] text-[#8C8C8C]">Destination Wallet Address ({coinInfo.network})</div>
                      <div className="font-mono text-xs text-[#7CEB7E] break-all">{savedPayoutAddress}</div>
                    </div>
                  </div>
                ) : isSeller || isAdmin ? (
                  <>
                    <p className="text-xs text-[#8C8C8C] leading-relaxed">
                      Escrow funds have been released. Paste your external receiving wallet address on {coinInfo.network} to withdraw your payout.
                    </p>
                    <form onSubmit={handleSubmitPayoutAddress} noValidate className="space-y-3">
                      <div>
                        <label className="block text-[11px] text-[#8C8C8C] mb-1.5">
                          Your {coinInfo.symbol} ({coinInfo.network}) Address
                        </label>
                        <input
                          type="text"
                          value={payoutAddrInput}
                          onChange={(e) => {
                            setPayoutAddrInput(e.target.value);
                            if (payoutErr) setPayoutErr(null);
                          }}
                          placeholder={`Paste external ${coinInfo.symbol} address...`}
                          className="w-full rounded-lg bg-[#080808] border border-[#242424] px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-[#7CEB7E]"
                        />
                      </div>
                      {payoutErr && (
                        <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-[11px] text-red-200">
                          {payoutErr}
                        </div>
                      )}
                      <button
                        type="submit"
                        disabled={submittingAddress}
                        className="w-full py-2.5 rounded-lg bg-[#7CEB7E] text-[#051208] font-bold text-xs hover:bg-[#91F393] disabled:opacity-50 cursor-pointer"
                      >
                        {submittingAddress ? 'Sending Withdraw Request...' : 'Withdraw Funds'}
                      </button>
                    </form>
                  </>
                ) : (
                  <p className="text-xs text-[#8C8C8C] leading-relaxed">
                    Escrow funds have been released. Waiting for @{deal.sellerUsername || 'seller'} to submit their payout wallet address on {coinInfo.network}.
                  </p>
                )}
              </div>
            );
          })()}

          {/* Escrow Funding Box */}
          {deal.status === 'awaiting_deposit' && (
            <div className="rounded-xl border border-[#1E1E1E] bg-[#0A0A0A] p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-white">Fund Escrow</h3>
                <span className="text-[11px] font-mono text-[#7CEB7E] tabular-nums">
                  {formatDealAmountDisplay(feeBreakdown.senderFundsRequired, deal.coin)}
                </span>
              </div>

              <div className="space-y-3">
                <p className="text-xs text-[#8C8C8C] leading-relaxed">
                  Send {formatDealAmountDisplay(feeBreakdown.senderFundsRequired, deal.coin)} on {coinInfo.network} to the invoice address above, then click below to automatically scan the blockchain.
                </p>
                <button
                  type="button"
                  onClick={handleAutoCheckBlockchain}
                  disabled={scanningTxs || (!isAdmin && !rolesConfirmed)}
                  className="w-full py-2.5 rounded-md bg-[#7CEB7E] text-[#051208] font-bold text-xs hover:bg-[#91F393] disabled:opacity-50 cursor-pointer inline-flex items-center justify-center gap-2"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${scanningTxs ? 'animate-spin' : ''}`} />
                  {scanningTxs ? 'Checking Blockchain...' : 'Check Blockchain for Deposit'}
                </button>
              </div>
            </div>
          )}

          {/* Deal Action Controls */}
          {(isBuyer || isSeller || isCreator) &&
            (deal.status === 'funded' ||
              deal.status === 'awaiting_counterparty' ||
              deal.status === 'awaiting_deposit') && (
              <div className="rounded-xl border border-[#1E1E1E] bg-[#0A0A0A] p-5 space-y-3">
                <h3 className="text-sm font-semibold text-white">Deal Actions</h3>

                {deal.status === 'funded' && isBuyer && (
                  <button
                    type="button"
                    disabled={submittingAction}
                    onClick={handleReleaseFunds}
                    className="w-full py-2.5 rounded-md bg-[#7CEB7E] hover:bg-[#91F393] text-[#051208] font-bold text-xs disabled:opacity-60 cursor-pointer"
                  >
                    {confirmReleaseArm
                      ? `Click again to confirm Release to @${deal.sellerUsername}`
                      : `Release ${formatDealAmountDisplay(
                          deal.feePayer
                            ? feeBreakdown.sellerReceives
                            : (deal.confirmedAmount ?? deal.amount),
                          deal.coin
                        )} to @${deal.sellerUsername}`}
                  </button>
                )}

                {deal.status === 'funded' && (isBuyer || isSeller) && (
                  <>
                    {!showDisputeForm ? (
                      <button
                        type="button"
                        onClick={() => setShowDisputeForm(true)}
                        className="w-full py-2 rounded-md border border-amber-500/40 bg-amber-500/10 text-amber-200 font-semibold text-xs hover:bg-amber-500/20 cursor-pointer"
                      >
                        Raise a Dispute
                      </button>
                    ) : (
                      <form onSubmit={handleRaiseDispute} className="space-y-2.5">
                        <textarea
                          rows={3}
                          required
                          value={disputeReason}
                          onChange={(e) => setDisputeReason(e.target.value)}
                          placeholder="Describe the dispute clearly..."
                          className="w-full rounded-md bg-[#080808] border border-amber-500/40 px-3 py-2 text-xs text-white focus:outline-none"
                        />
                        <div className="flex items-center gap-2">
                          <button
                            type="submit"
                            disabled={submittingAction}
                            className="flex-1 py-2 rounded-md bg-amber-500 text-[#1B1102] font-semibold text-xs cursor-pointer"
                          >
                            Submit Dispute
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowDisputeForm(false)}
                            className="px-3 py-2 rounded-md border border-[#242424] text-xs text-[#8C8C8C] cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      </form>
                    )}
                  </>
                )}

                {(deal.status === 'awaiting_counterparty' ||
                  deal.status === 'awaiting_deposit') &&
                  isCreator && (
                    <button
                      type="button"
                      disabled={submittingAction}
                      onClick={handleCancelDeal}
                      className="w-full py-2 rounded-md border border-red-500/35 bg-red-500/10 text-red-200 text-xs font-medium hover:bg-red-500/20 cursor-pointer"
                    >
                      Cancel Unfunded Deal
                    </button>
                  )}
              </div>
            )}

          {/* Admin Escrow Controls */}
          {isAdmin &&
            !['released', 'refunded', 'cancelled'].includes(deal.status) && (
              <div className="rounded-xl border border-[#7CEB7E]/35 bg-[#0A0A0A] p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-[#7CEB7E]">
                    Admin Escrow Controls
                  </h3>
                  <span className="text-[11px] font-mono text-[#737373]">
                    Admin Override
                  </span>
                </div>

                {(deal.status === 'awaiting_counterparty' ||
                  deal.status === 'awaiting_deposit') && (
                  <div className="rounded-lg border border-[#1E1E1E] bg-[#080808] p-3.5 space-y-2.5">
                    <div className="text-xs font-semibold text-white">
                      Confirm Funds Arrived
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="number"
                        step="any"
                        min="0.000001"
                        value={adminMarkAmount}
                        onChange={(e) => setAdminMarkAmount(e.target.value)}
                        placeholder={`Amount (${deal.amount} ${coinInfo.symbol})`}
                        className="flex-1 rounded-md bg-[#050505] border border-[#242424] px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-[#7CEB7E]"
                      />
                      <button
                        type="button"
                        disabled={submittingAction}
                        onClick={handleAdminMarkFunded}
                        className="px-3.5 py-2 rounded-md bg-[#7CEB7E]/15 border border-[#7CEB7E]/45 text-[#7CEB7E] font-semibold text-xs hover:bg-[#7CEB7E] hover:text-[#051208] whitespace-nowrap cursor-pointer"
                      >
                        Mark Funds Arrived
                      </button>
                    </div>
                  </div>
                )}

                <form onSubmit={handleAdminResolve} className="space-y-3">
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setAdminAction('release_to_seller')}
                      className={`py-2 px-2 rounded-md text-xs font-medium border cursor-pointer ${
                        adminAction === 'release_to_seller'
                          ? 'bg-[#7CEB7E] text-[#051208] border-[#7CEB7E]'
                          : 'bg-[#080808] text-[#8C8C8C] border-[#242424]'
                      }`}
                    >
                      Release Seller
                    </button>
                    <button
                      type="button"
                      onClick={() => setAdminAction('refund_to_buyer')}
                      className={`py-2 px-2 rounded-md text-xs font-medium border cursor-pointer ${
                        adminAction === 'refund_to_buyer'
                          ? 'bg-amber-500 text-[#180E02] border-amber-500'
                          : 'bg-[#080808] text-[#8C8C8C] border-[#242424]'
                      }`}
                    >
                      Refund Buyer
                    </button>
                    <button
                      type="button"
                      onClick={() => setAdminAction('split')}
                      className={`py-2 px-2 rounded-md text-xs font-medium border cursor-pointer ${
                        adminAction === 'split'
                          ? 'bg-[#7CEB7E] text-[#051208] border-[#7CEB7E]'
                          : 'bg-[#080808] text-[#8C8C8C] border-[#242424]'
                      }`}
                    >
                      Split Funds
                    </button>
                  </div>

                  {((adminAction === 'release_to_seller' && !deal.sellerId) ||
                    (adminAction === 'refund_to_buyer' && !deal.buyerId)) && (
                    <input
                      type="text"
                      required
                      value={adminRecipientInput}
                      onChange={(e) => setAdminRecipientInput(e.target.value)}
                      placeholder="Recipient @username"
                      className="w-full rounded-md bg-[#080808] border border-amber-500/40 px-3 py-2 text-xs text-white focus:outline-none"
                    />
                  )}

                  {adminAction === 'split' && (
                    <div>
                      <label className="block text-xs text-[#8C8C8C] mb-1">
                        Seller Share: {splitSellerPct}%
                      </label>
                      <input
                        type="range"
                        min={1}
                        max={99}
                        value={splitSellerPct}
                        onChange={(e) => setSplitSellerPct(Number(e.target.value))}
                        className="w-full accent-[#7CEB7E]"
                      />
                    </div>
                  )}

                  <input
                    type="text"
                    value={resolutionNote}
                    onChange={(e) => setResolutionNote(e.target.value)}
                    placeholder="Admin note (optional)..."
                    className="w-full rounded-md bg-[#080808] border border-[#242424] px-3 py-2 text-xs text-white focus:outline-none focus:border-[#7CEB7E]"
                  />

                  <div className="grid sm:grid-cols-2 gap-2">
                    <button
                      type="submit"
                      disabled={submittingAction}
                      className="w-full py-2.5 rounded-md bg-[#7CEB7E] text-[#051208] font-semibold text-xs hover:bg-[#91F393] cursor-pointer"
                    >
                      {submittingAction ? 'Executing...' : 'Release / Settle Funds'}
                    </button>
                    <button
                      type="button"
                      disabled={submittingAction}
                      onClick={handleAdminCloseDeal}
                      className={`w-full py-2.5 rounded-md font-semibold text-xs border cursor-pointer ${
                        confirmCloseArm
                          ? 'bg-red-500 text-white border-red-500'
                          : 'border-red-500/40 bg-red-500/10 text-red-200 hover:bg-red-500/20'
                      }`}
                    >
                      {confirmCloseArm ? 'Click Again to Close Deal' : 'Close Deal'}
                    </button>
                  </div>
                </form>
              </div>
            )}
        </div>

        {/* Right column: Human-Only Real-time Deal Chat */}
        <div className="lg:col-span-7">{renderChatBox('h-[500px]')}</div>
      </div>

      {/* Enlarged QR Modal */}
      {qrModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
          onClick={() => setQrModalOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-[#242424] bg-[#0C0C0C] p-6 space-y-4 text-center shadow-2xl relative"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CoinLogo coin={deal.coin} size={22} />
                <span className="text-sm font-bold text-white">
                  {coinInfo.name} ({coinInfo.symbol})
                </span>
              </div>
              <button
                type="button"
                onClick={() => setQrModalOpen(false)}
                className="text-[#8C8C8C] hover:text-white cursor-pointer p-1 text-sm"
              >
                ✕
              </button>
            </div>

            <div className="bg-white p-3 rounded-xl inline-block shadow-inner mx-auto">
              <img
                src={COIN_QR_IMAGES[deal.coin] || qrDataUrl!}
                alt={`${coinInfo.symbol} QR code`}
                className="w-64 h-64 object-contain mx-auto block rounded"
              />
            </div>

            <div className="space-y-1">
              <div className="text-[11px] text-[#8C8C8C]">
                Deposit Address ({coinInfo.network})
              </div>
              <button
                type="button"
                onClick={() => copyText('addr_modal', coinInfo.address)}
                className="w-full text-center rounded-lg border border-[#242424] bg-[#141414] hover:border-[#363636] px-3 py-2 text-xs font-mono text-white break-all cursor-pointer transition-colors"
              >
                {coinInfo.address}
              </button>
              {copiedKey === 'addr_modal' && (
                <div className="text-[11px] text-[#7CEB7E] font-medium pt-0.5">
                  Address copied!
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setQrModalOpen(false)}
              className="w-full py-2.5 rounded-lg bg-[#7CEB7E] text-[#051208] font-bold text-xs hover:bg-[#91F393] cursor-pointer transition-colors"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
