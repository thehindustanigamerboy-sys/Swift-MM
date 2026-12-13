import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Bell,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  FileWarning,
  Headphones,
  HelpCircle,
  LayoutGrid,
  MessageSquare,
  Search,
  Send,
  ShieldAlert,
  UserPlus,
  Volume2,
  VolumeX,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import {
  createDeal,
  createTicket,
  getDmThreadId,
  getPeerDealStats,
  joinDealByCode,
  markAllNotificationsRead,
  markNotificationRead,
  replyToTicket,
  resolveUsernameToDirectory,
  respondToDmRequest,
  searchDirectoryUsers,
  sendDirectMessage,
  submitPayoutRequest,
  subscribeDmConversations,
  subscribeDmThreadMessages,
  subscribeMyDeals,
  subscribeNotifications,
  subscribeTicketMessages,
  subscribeTickets,
  subscribeWalletData,
  verifyAndCreditWalletDeposit,
} from '../lib/store';
import { COIN_LIST, SUPPORTED_COINS, type CoinId } from '../shared/coins';
import type {
  AppNotification,
  Deal,
  DirectMessage,
  DirectoryUser,
  DmConversation,
  DmRequestStatus,
  PayoutRequest,
  PublicUser,
  Ticket,
  TicketCategory,
  TicketMessage,
  WalletBalances,
  WalletTransaction,
} from '../shared/types';
import { CoinLogo } from './CoinLogo';
import { DealRoom } from './DealRoom';
import {
  ProfileSettingsModal,
  type NotificationPrefs,
} from './ProfileSettingsModal';
import { DiscordInviteButton, SwiftLogoMark } from './SwiftBrand';
import { UserAvatar } from './UserAvatar';
import { PrivacyPolicyContent, TermsOfServiceContent } from './LegalContent';

type DashboardTab = 'dashboard' | 'deals' | 'tickets' | 'messages' | 'wallet';

interface UserDashboardProps {
  user: PublicUser;
  onUserUpdated: (user: PublicUser) => void;
  onSignOut: () => void;
  onBackHome: () => void;
  onGoAdmin?: () => void;
}

interface PeerProfileInfo {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  role: string;
  createdAt: string;
  totalDeals: number;
  completedDeals: number;
}

interface SupportTopicOption {
  id: 'general' | 'disputes' | 'payment' | 'bug';
  title: string;
  subtitle: string;
  category: TicketCategory;
  defaultSubject: string;
  priority: 'normal' | 'urgent';
  icon: typeof HelpCircle;
}

const SUPPORT_TOPIC_OPTIONS: SupportTopicOption[] = [
  {
    id: 'general',
    title: 'General Question',
    subtitle: 'Question about SWIFT or account',
    category: 'escrow_support',
    defaultSubject: 'General Question',
    priority: 'normal',
    icon: HelpCircle,
  },
  {
    id: 'disputes',
    title: 'Disputes',
    subtitle: 'Ongoing SWIFT dispute',
    category: 'dispute_escalation',
    defaultSubject: 'SWIFT Trade Dispute',
    priority: 'urgent',
    icon: ArrowLeftRight,
  },
  {
    id: 'payment',
    title: 'Payment Issue',
    subtitle: 'Get help with crypto issues',
    category: 'payout_issue',
    defaultSubject: 'Payment / Crypto Issue',
    priority: 'urgent',
    icon: Clock,
  },
  {
    id: 'bug',
    title: 'Bug Report',
    subtitle: 'Report bugs or errors with SWIFT',
    category: 'escrow_support',
    defaultSubject: 'Bug Report',
    priority: 'normal',
    icon: FileWarning,
  },
];

// Only the 6 user-specified coins in clean showcase order matching screenshot layout
const WIZARD_COINS: Array<{
  id: CoinId;
  title: string;
  sublabel?: string;
}> = [
  { id: 'BTC', title: 'Bitcoin' },
  { id: 'ETH', title: 'Ethereum' },
  { id: 'LTC', title: 'Litecoin' },
  { id: 'SOL', title: 'Solana' },
  { id: 'USDT_BEP20', title: 'USDT', sublabel: 'BSC' },
  { id: 'USDT_POLYGON', title: 'USDT', sublabel: 'Polygon' },
];

function playNotificationTone() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.11);
    gain.gain.setValueAtTime(0.06, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.18);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.18);
  } catch {
    // Ignore audio context block before gesture
  }
}

const BANNER_COLUMNS = [
  24, 38, 56, 78, 44, 66, 88, 52, 34, 62, 84, 48, 72, 92, 54, 36, 64, 82, 46,
];

function SpectrumBannerBackground() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      <div className="absolute -top-12 left-1/2 -translate-x-1/2 w-[540px] h-40 rounded-full bg-[#7CEB7E]/[0.08] blur-[90px]" />
      <div className="absolute inset-x-0 bottom-0 h-32 flex items-end">
        {BANNER_COLUMNS.map((h, idx) => (
          <div
            key={idx}
            className="flex-1"
            style={{
              height: `${h}%`,
              background:
                'linear-gradient(to top, rgba(124, 235, 126, 0.32) 0%, rgba(124, 235, 126, 0.10) 55%, transparent 100%)',
            }}
          />
        ))}
      </div>
    </div>
  );
}

export function UserDashboard({
  user,
  onUserUpdated,
  onSignOut,
  onBackHome,
  onGoAdmin,
}: UserDashboardProps) {
  const [tab, setTab] = useState<DashboardTab>('dashboard');
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [profileModalTab, setProfileModalTab] = useState<'profile' | 'settings'>(
    'profile'
  );
  const [prefs, setPrefs] = useState<NotificationPrefs>({
    soundNotifications: true,
    confirmTwoStep: true,
  });
  const [legalDoc, setLegalDoc] = useState<'terms' | 'privacy' | null>(null);
  const [feesModalOpen, setFeesModalOpen] = useState(false);

  // Notifications state
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifOpen, setNotifOpen] = useState(false);
  const [toastNotification, setToastNotification] =
    useState<AppNotification | null>(null);
  const seenNotifIdsRef = useRef<Set<string>>(new Set());
  const initialNotifLoadRef = useRef(true);
  const soundEnabledRef = useRef(true);
  const notifContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    soundEnabledRef.current = prefs.soundNotifications;
  }, [prefs.soundNotifications]);

  // Deals & New Deal Wizard state
  const [deals, setDeals] = useState<Deal[]>([]);
  const [activeDealId, setActiveDealId] = useState<string | null>(null);
  const [sidebarDealFilter, setSidebarDealFilter] = useState<'open' | 'all'>(
    'open'
  );
  const [wizardStep, setWizardStep] = useState<1 | 2>(1);
  const [dealCoin, setDealCoin] = useState<CoinId>('BTC');
  const [dealAmount, setDealAmount] = useState('');
  const [counterpartyUsername, setCounterpartyUsername] = useState('');
  const [counterpartySuggestionsOpen, setCounterpartySuggestionsOpen] =
    useState(false);
  const [counterpartyLookupStatus, setCounterpartyLookupStatus] = useState<
    'idle' | 'checking' | 'found' | 'not_found' | 'self'
  >('idle');
  const [resolvedCounterparty, setResolvedCounterparty] =
    useState<DirectoryUser | null>(null);
  const [creatingDeal, setCreatingDeal] = useState(false);
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [dealError, setDealError] = useState<string | null>(null);

  // Direct Messages state
  const [conversations, setConversations] = useState<DmConversation[]>([]);
  const [userSearchQuery, setUserSearchQuery] = useState('');
  const [userSearchResults, setUserSearchResults] = useState<DirectoryUser[]>([]);
  const [activePeer, setActivePeer] = useState<PeerProfileInfo | null>(null);
  const [activePeerStatus, setActivePeerStatus] =
    useState<DmRequestStatus>('none');
  const [activeRequesterId, setActiveRequesterId] = useState<string | null>(null);
  const [activeRecipientId, setActiveRecipientId] = useState<string | null>(null);
  const [dmMessages, setDmMessages] = useState<DirectMessage[]>([]);
  const [dmInput, setDmInput] = useState('');
  const [dmError, setDmError] = useState<string | null>(null);
  const dmEndRef = useRef<HTMLDivElement | null>(null);

  // Support Tickets state
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [activeTicketId, setActiveTicketId] = useState<string | null>(null);
  const [ticketMessages, setTicketMessages] = useState<TicketMessage[]>([]);
  const [showNewTicket, setShowNewTicket] = useState(false);
  const [selectedTopic, setSelectedTopic] =
    useState<SupportTopicOption['id']>('payment');
  const [ticketDealCode, setTicketDealCode] = useState('');
  const [ticketBody, setTicketBody] = useState('');
  const [ticketError, setTicketError] = useState<string | null>(null);
  const [submittingTicket, setSubmittingTicket] = useState(false);
  const [ticketReply, setTicketReply] = useState('');

  const activeTicket = useMemo(
    () => tickets.find((t) => t.id === activeTicketId) ?? null,
    [tickets, activeTicketId]
  );

  // Wallet & Payout state
  const [balances, setBalances] = useState<WalletBalances>({
    USDT_BEP20: 0,
    USDT_POLYGON: 0,
    SOL: 0,
    BTC: 0,
    ETH: 0,
    LTC: 0,
  });
  const [walletTxs, setWalletTxs] = useState<WalletTransaction[]>([]);
  const [payouts, setPayouts] = useState<PayoutRequest[]>([]);
  const [depositCoin, setDepositCoin] = useState<CoinId>('USDT_BEP20');
  const [depositTxHash, setDepositTxHash] = useState('');
  const [payoutCoin, setPayoutCoin] = useState<CoinId>('USDT_BEP20');
  const [payoutAmount, setPayoutAmount] = useState('');
  const [payoutAddress, setPayoutAddress] = useState('');
  const [walletFeedback, setWalletFeedback] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);
  const [copiedAddr, setCopiedAddr] = useState(false);

  // Real-time Firestore subscriptions
  useEffect(() => {
    initialNotifLoadRef.current = true;
    seenNotifIdsRef.current.clear();

    const unsubDeals = subscribeMyDeals(user.id, setDeals);
    const unsubWallet = subscribeWalletData(user.id, {
      onBalances: setBalances,
      onTransactions: setWalletTxs,
      onPayouts: setPayouts,
    });
    const unsubTickets = subscribeTickets(
      user.id,
      user.role === 'admin',
      setTickets
    );
    const unsubDm = subscribeDmConversations(user, setConversations);
    const unsubNotif = subscribeNotifications(user.id, (list, unread) => {
      if (initialNotifLoadRef.current) {
        list.forEach((n) => seenNotifIdsRef.current.add(n.id));
        initialNotifLoadRef.current = false;
      } else {
        const newestUnread = list.find(
          (n) => !n.isRead && !seenNotifIdsRef.current.has(n.id)
        );
        list.forEach((n) => seenNotifIdsRef.current.add(n.id));
        if (newestUnread) {
          setToastNotification(newestUnread);
          if (soundEnabledRef.current) playNotificationTone();
        }
      }
      setNotifications(list);
      setUnreadCount(unread);
    });

    return () => {
      unsubDeals();
      unsubWallet();
      unsubTickets();
      unsubDm();
      unsubNotif();
    };
  }, [user.id, user.role]);

  // Real-time DM thread subscription
  useEffect(() => {
    if (!activePeer) {
      setDmMessages([]);
      return;
    }
    const threadId = getDmThreadId(user.id, activePeer.id);
    return subscribeDmThreadMessages(
      threadId,
      (meta) => {
        setActivePeerStatus(meta.status);
        setActiveRequesterId(meta.requesterId);
        setActiveRecipientId(meta.recipientId);
      },
      setDmMessages
    );
  }, [activePeer?.id, user.id]);

  // Real-time Support Ticket messages subscription
  useEffect(() => {
    if (!activeTicketId) {
      setTicketMessages([]);
      return;
    }
    return subscribeTicketMessages(activeTicketId, setTicketMessages);
  }, [activeTicketId]);

  useEffect(() => {
    dmEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [dmMessages.length]);

  useEffect(() => {
    if (!toastNotification) return;
    const timer = setTimeout(() => setToastNotification(null), 6500);
    return () => clearTimeout(timer);
  }, [toastNotification]);

  useEffect(() => {
    if (!notifOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      if (
        notifContainerRef.current &&
        !notifContainerRef.current.contains(e.target as Node)
      ) {
        setNotifOpen(false);
      }
    };
    window.addEventListener('mousedown', onMouseDown);
    return () => window.removeEventListener('mousedown', onMouseDown);
  }, [notifOpen]);

  useEffect(() => {
    const isSearchingMessages = tab === 'messages';
    const isSearchingWizard = tab === 'deals' && !activeDealId && wizardStep === 2;
    if (!isSearchingMessages && !isSearchingWizard) {
      return;
    }
    const rawTerm = isSearchingMessages
      ? userSearchQuery
      : counterpartyUsername.replace(/^@/, '');
    const cleanLower = rawTerm.trim().toLowerCase();

    if (isSearchingWizard) {
      if (!cleanLower) {
        setCounterpartyLookupStatus('idle');
        setResolvedCounterparty(null);
      } else if (cleanLower === user.username.toLowerCase()) {
        setCounterpartyLookupStatus('self');
        setResolvedCounterparty(null);
      } else if (!/^[a-z0-9_]{3,24}$/.test(cleanLower)) {
        setCounterpartyLookupStatus('not_found');
        setResolvedCounterparty(null);
      } else {
        setCounterpartyLookupStatus('checking');
      }
    }

    let cancelled = false;
    const timer = setTimeout(() => {
      searchDirectoryUsers(rawTerm, user.id)
        .then((results) => {
          if (!cancelled) setUserSearchResults(results);
        })
        .catch(() => {});

      if (isSearchingWizard && cleanLower && cleanLower !== user.username.toLowerCase() && /^[a-z0-9_]{3,24}$/.test(cleanLower)) {
        resolveUsernameToDirectory(cleanLower)
          .then((found) => {
            if (cancelled) return;
            if (found && found.id !== user.id) {
              setResolvedCounterparty(found);
              setCounterpartyLookupStatus('found');
            } else {
              setResolvedCounterparty(null);
              setCounterpartyLookupStatus('not_found');
            }
          })
          .catch(() => {
            if (!cancelled) {
              setResolvedCounterparty(null);
              setCounterpartyLookupStatus('not_found');
            }
          });
      }
    }, 180);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [userSearchQuery, counterpartyUsername, tab, activeDealId, wizardStep, user.id, user.username]);

  // Dashboard metrics & 7-day chart computed strictly from real deals
  const dashboardStats = useMemo(() => {
    const completed = deals.filter((d) => d.status === 'released');
    const open = deals.filter((d) =>
      ['awaiting_counterparty', 'awaiting_deposit', 'funded', 'disputed'].includes(
        d.status
      )
    );
    const closed = deals.filter((d) =>
      ['released', 'refunded', 'cancelled'].includes(d.status)
    );

    const durationsMins: number[] = [];
    for (const d of completed) {
      if (d.createdAt && d.completedAt) {
        const start = new Date(d.createdAt.replace(' ', 'T') + 'Z').getTime();
        const end = new Date(d.completedAt.replace(' ', 'T') + 'Z').getTime();
        if (!Number.isNaN(start) && !Number.isNaN(end) && end >= start) {
          durationsMins.push((end - start) / 60000);
        }
      }
    }
    let avgLengthLabel = '-';
    if (durationsMins.length > 0) {
      const avgM =
        durationsMins.reduce((a, b) => a + b, 0) / durationsMins.length;
      if (avgM < 60) {
        avgLengthLabel = `${Math.max(1, Math.round(avgM))}m`;
      } else if (avgM < 1440) {
        avgLengthLabel = `${(avgM / 60).toFixed(1)}h`;
      } else {
        avgLengthLabel = `${(avgM / 1440).toFixed(1)}d`;
      }
    }

    const days: Array<{
      dateKey: string;
      label: string;
      completedCount: number;
      createdCount: number;
    }> = [];
    const now = new Date();
    for (let i = 6; i >= 0; i--) {
      const dt = new Date(now.getTime() - i * 86400000);
      const dateKey = dt.toISOString().slice(0, 10);
      const label = dt.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
      });
      const completedCount = completed.filter((d) =>
        (d.completedAt || d.updatedAt).startsWith(dateKey)
      ).length;
      const createdCount = deals.filter((d) =>
        d.createdAt.startsWith(dateKey)
      ).length;
      days.push({ dateKey, label, completedCount, createdCount });
    }

    return {
      completedCount: completed.length,
      activeCount: open.length,
      avgLengthLabel,
      openDeals: open,
      closedDeals: closed,
      days,
    };
  }, [deals]);

  const incomingRequestConversations = useMemo(
    () =>
      conversations.filter(
        (c) => c.requestStatus === 'pending' && c.recipientId === user.id
      ),
    [conversations, user.id]
  );

  const regularConversations = useMemo(
    () =>
      conversations.filter(
        (c) => !(c.requestStatus === 'pending' && c.recipientId === user.id)
      ),
    [conversations, user.id]
  );

  const handleSearchCounterparty = async () => {
    setDealError(null);
    const cleanLower = counterpartyUsername.trim().replace(/^@/, '').toLowerCase();
    if (!cleanLower) {
      setResolvedCounterparty(null);
      setCounterpartyLookupStatus('not_found');
      return;
    }
    if (cleanLower === user.username.toLowerCase()) {
      setResolvedCounterparty(null);
      setCounterpartyLookupStatus('self');
      return;
    }
    if (!/^[a-z0-9_]{3,24}$/.test(cleanLower)) {
      setResolvedCounterparty(null);
      setCounterpartyLookupStatus('not_found');
      return;
    }
    setCounterpartyLookupStatus('checking');
    try {
      const found = await resolveUsernameToDirectory(cleanLower);
      if (found && found.id !== user.id) {
        setResolvedCounterparty(found);
        setCounterpartyLookupStatus('found');
        setCounterpartyUsername(found.username);
        setCounterpartySuggestionsOpen(false);
      } else {
        setResolvedCounterparty(null);
        setCounterpartyLookupStatus('not_found');
      }
    } catch {
      setResolvedCounterparty(null);
      setCounterpartyLookupStatus('not_found');
    }
  };

  const handleCreateDeal = async (e?: FormEvent) => {
    if (e) e.preventDefault();
    if (creatingDeal) return;
    setDealError(null);

    const cleanTarget = counterpartyUsername.trim().replace(/^@/, '');
    if (cleanTarget) {
      if (cleanTarget.toLowerCase() === user.username.toLowerCase()) {
        setCounterpartyLookupStatus('self');
        setDealError('You cannot invite yourself.');
        return;
      }
      const verified = await resolveUsernameToDirectory(cleanTarget).catch(() => null);
      if (!verified) {
        setResolvedCounterparty(null);
        setCounterpartyLookupStatus('not_found');
        setDealError('User not found.');
        return;
      }
      setResolvedCounterparty(verified);
      setCounterpartyLookupStatus('found');
    }

    const parsedAmount = Number(dealAmount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setDealError(
        `Enter a valid positive ${SUPPORTED_COINS[dealCoin].symbol} amount.`
      );
      return;
    }

    setCreatingDeal(true);
    try {
      const created = await createDeal({
        user,
        title: `SWIFT ${SUPPORTED_COINS[dealCoin].symbol} Escrow`,
        terms: '',
        coin: dealCoin,
        amount: parsedAmount,
        creatorRole: 'buyer',
        counterpartyUsername: cleanTarget || undefined,
      });
      setDealAmount('');
      setCounterpartyUsername('');
      setResolvedCounterparty(null);
      setCounterpartyLookupStatus('idle');
      setWizardStep(1);
      setActiveDealId(created.dealCode);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to create deal.';
      if (msg.toLowerCase().includes('not found')) {
        setCounterpartyLookupStatus('not_found');
      }
      setDealError(msg);
    } finally {
      setCreatingDeal(false);
    }
  };

  const handleJoinByCode = async (e: FormEvent) => {
    e.preventDefault();
    if (!joinCodeInput.trim()) return;
    setDealError(null);
    try {
      const joined = await joinDealByCode(joinCodeInput.trim(), user);
      setJoinCodeInput('');
      setTab('deals');
      setActiveDealId(joined.dealCode);
    } catch (err) {
      setDealError(err instanceof Error ? err.message : 'Invalid deal code.');
    }
  };

  const handleOpenNotification = async (n: AppNotification) => {
    setNotifOpen(false);
    setToastNotification(null);
    if (!n.isRead) {
      setNotifications((prev) =>
        prev.map((item) =>
          item.id === n.id ? { ...item, isRead: true } : item
        )
      );
      setUnreadCount((c) => Math.max(0, c - 1));
      markNotificationRead(n.id).catch(() => {});
    }
    if (n.dealId) {
      setTab('deals');
      setActiveDealId(n.dealId);
    } else if (n.type === 'dm_request') {
      setTab('messages');
      if (n.actorUsername) {
        openDirectChat(n.actorUsername).catch(() => {});
      }
    } else if (n.type === 'payout_update') {
      setTab('wallet');
    }
  };

  const handleMarkAllNotificationsRead = async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    setUnreadCount(0);
    await markAllNotificationsRead(notifications);
  };

  const openDirectChat = async (targetUsername: string) => {
    setDmError(null);
    const peerDir = await resolveUsernameToDirectory(targetUsername);
    if (!peerDir) {
      setDmError(`User "@${targetUsername}" not found.`);
      return;
    }
    const stats = await getPeerDealStats(peerDir.id);
    setActivePeer({
      id: peerDir.id,
      username: peerDir.username,
      displayName: peerDir.username,
      avatarUrl: peerDir.avatarUrl,
      role: peerDir.role,
      createdAt: peerDir.createdAt,
      totalDeals: stats.totalDeals,
      completedDeals: stats.completedDeals,
    });
  };

  const handleSendDm = async (e: FormEvent) => {
    e.preventDefault();
    if (!activePeer || !dmInput.trim()) return;
    setDmError(null);
    try {
      const body = dmInput;
      setDmInput('');
      await sendDirectMessage(
        user,
        { id: activePeer.id, username: activePeer.username },
        body
      );
    } catch (err) {
      setDmError(err instanceof Error ? err.message : 'Could not send message.');
    }
  };

  const handleRespondDmRequest = async (action: 'accept' | 'decline') => {
    if (!activePeer) return;
    setDmError(null);
    try {
      const threadId = getDmThreadId(user.id, activePeer.id);
      await respondToDmRequest(
        threadId,
        action === 'accept' ? 'accepted' : 'declined'
      );
    } catch (err) {
      setDmError(
        err instanceof Error ? err.message : 'Failed to respond to request.'
      );
    }
  };

  const handleCreateTicket = async (e: FormEvent) => {
    e.preventDefault();
    if (submittingTicket) return;
    setTicketError(null);
    const topic =
      SUPPORT_TOPIC_OPTIONS.find((o) => o.id === selectedTopic) ||
      SUPPORT_TOPIC_OPTIONS[0];
    const cleanBody = ticketBody.trim();
    if (!cleanBody) {
      setTicketError('Please add details about your request before submitting.');
      return;
    }

    setSubmittingTicket(true);
    try {
      const newId = await createTicket({
        user,
        subject: topic.defaultSubject,
        category: topic.category,
        priority: topic.priority,
        dealCode: ticketDealCode.trim(),
        body: cleanBody.slice(0, 1500),
      });
      setShowNewTicket(false);
      setTicketDealCode('');
      setTicketBody('');
      setTab('tickets');
      setActiveTicketId(newId);
    } catch (err) {
      setTicketError(
        err instanceof Error ? err.message : 'Failed to create support ticket.'
      );
    } finally {
      setSubmittingTicket(false);
    }
  };

  const handleTicketReply = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeTicket || !ticketReply.trim()) return;
    const reply = ticketReply;
    setTicketReply('');
    await replyToTicket(activeTicket.id, user, reply);
  };

  const handleWalletDeposit = async (e: FormEvent) => {
    e.preventDefault();
    setWalletFeedback(null);
    try {
      const res = await verifyAndCreditWalletDeposit(
        user.id,
        depositCoin,
        depositTxHash
      );
      setDepositTxHash('');
      setWalletFeedback({
        type: 'ok',
        text: `Confirmed ${res.amount} ${SUPPORTED_COINS[depositCoin].symbol} on-chain and credited to your wallet.`,
      });
    } catch (err) {
      setWalletFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Verification failed.',
      });
    }
  };

  const handleRequestPayout = async (e: FormEvent) => {
    e.preventDefault();
    setWalletFeedback(null);
    try {
      await submitPayoutRequest(
        user,
        payoutCoin,
        Number(payoutAmount),
        payoutAddress
      );
      setPayoutAmount('');
      setPayoutAddress('');
      setWalletFeedback({
        type: 'ok',
        text: 'Payout request submitted to the SWIFT Admin Payout Box.',
      });
    } catch (err) {
      setWalletFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Payout request failed.',
      });
    }
  };

  const navItems: Array<{
    id: DashboardTab;
    label: string;
    icon: typeof LayoutGrid;
    badge?: number;
  }> = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutGrid },
    { id: 'deals', label: 'Deals', icon: CheckCircle2 },
    { id: 'tickets', label: 'Support', icon: Headphones },
    {
      id: 'messages',
      label: 'Messages',
      icon: MessageSquare,
      badge: incomingRequestConversations.length || undefined,
    },
    { id: 'wallet', label: 'Wallet', icon: Wallet },
  ];

  // SVG chart scaling for Deals per day
  const chartMaxY = Math.max(
    1,
    ...dashboardStats.days.map((d) => Math.max(d.completedCount, d.createdCount))
  );
  const chartWidth = 960;
  const chartHeight = 200;
  const toPoint = (idx: number, val: number) => {
    const x = 36 + (idx / 6) * (chartWidth - 72);
    const y = chartHeight - 28 - (val / chartMaxY) * (chartHeight - 52);
    return { x, y };
  };
  const completedPoints = dashboardStats.days.map((d, i) =>
    toPoint(i, d.completedCount)
  );
  const createdPoints = dashboardStats.days.map((d, i) =>
    toPoint(i, d.createdCount)
  );
  const completedLine = completedPoints
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`)
    .join(' ');
  const createdLine = createdPoints
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`)
    .join(' ');
  const completedArea = `${completedLine} L ${completedPoints[completedPoints.length - 1].x} ${chartHeight - 28} L ${completedPoints[0].x} ${chartHeight - 28} Z`;

  const sidebarDeals =
    sidebarDealFilter === 'open' ? dashboardStats.openDeals : deals;

  return (
    <div className="min-h-screen bg-[#060706] text-[#F2F7F4] flex flex-col">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 h-14 border-b border-[#161B16] bg-[#060706]/95 backdrop-blur-md">
        <div className="max-w-[1440px] mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-6 sm:gap-8 h-full overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={onBackHome}
              className="flex items-center gap-2.5 shrink-0 text-sm font-bold text-white tracking-tight hover:text-[#7CEB7E] transition-colors cursor-pointer"
            >
              <SwiftLogoMark size={22} />
              <span>SWIFT</span>
            </button>

            <nav className="flex items-center gap-1 sm:gap-3 h-full">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setTab(item.id);
                      if (item.id === 'deals') {
                        setDealError(null);
                      }
                    }}
                    className={`h-full px-2.5 sm:px-3 inline-flex items-center gap-2 text-xs font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'border-[#7CEB7E] text-white'
                        : 'border-transparent text-[#8C968E] hover:text-white'
                    }`}
                  >
                    <Icon
                      className={`w-3.5 h-3.5 ${
                        active ? 'text-[#7CEB7E]' : 'text-[#6E7870]'
                      }`}
                    />
                    {item.label}
                    {item.badge ? (
                      <span className="px-1.5 py-0.5 rounded bg-[#7CEB7E] text-[#051208] text-[10px] font-bold leading-none tabular-nums">
                        {item.badge}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Right controls: Admin (if applicable), Discord ONLY (no Telegram), Bell, Sound, User Profile */}
          <div className="flex items-center gap-2.5 shrink-0">
            {onGoAdmin && (
              <button
                type="button"
                onClick={onGoAdmin}
                className="px-3 py-1.5 rounded-md border border-[#1E2E21] bg-[#0B120C] text-[11px] font-semibold text-[#7CEB7E] hover:bg-[#7CEB7E] hover:text-[#051208] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Admin Console
              </button>
            )}

            <DiscordInviteButton variant="outline" />

            {/* Notification Bell + Dropdown */}
            <div ref={notifContainerRef} className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((o) => !o)}
                title="Notifications"
                className="relative w-8 h-8 rounded-full border border-[#1E251F] bg-[#0B0F0C] flex items-center justify-center text-[#8C968E] hover:text-white hover:border-[#7CEB7E]/40 transition-colors cursor-pointer"
              >
                <Bell className="w-3.5 h-3.5" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#7CEB7E] text-[#051208] text-[9px] font-bold flex items-center justify-center leading-none tabular-nums">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-xl border border-[#1E251F] bg-[#0B0D0B] shadow-2xl overflow-hidden z-50">
                  <div className="px-4 py-3 border-b border-[#161B16] flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-white">
                        Notifications
                      </span>
                      {unreadCount > 0 && (
                        <span className="text-[11px] font-medium text-[#7CEB7E] tabular-nums">
                          ({unreadCount} new)
                        </span>
                      )}
                    </div>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={handleMarkAllNotificationsRead}
                        className="text-[11px] text-[#7CEB7E] hover:underline cursor-pointer"
                      >
                        Mark all read
                      </button>
                    )}
                  </div>

                  <div className="max-h-80 overflow-y-auto divide-y divide-[#161B16]">
                    {notifications.length === 0 ? (
                      <div className="py-10 px-4 text-center text-xs text-[#6E7870]">
                        No notifications yet. Deal invites and updates appear here.
                      </div>
                    ) : (
                      notifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => handleOpenNotification(n)}
                          className={`w-full text-left px-4 py-3 hover:bg-[#111611] transition-colors flex items-start gap-2.5 cursor-pointer ${
                            n.isRead ? 'opacity-70' : 'bg-[#0D140E]'
                          }`}
                        >
                          <span
                            className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${
                              n.isRead ? 'bg-[#223826]' : 'bg-[#7CEB7E]'
                            }`}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-white truncate">
                                {n.title}
                              </span>
                              {n.dealCode && (
                                <span className="text-[10px] font-mono text-[#7CEB7E] shrink-0">
                                  {n.dealCode}
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-[#8C968E] mt-0.5 line-clamp-2">
                              {n.body}
                            </p>
                            <div className="text-[10px] text-[#6E7870] font-mono mt-1">
                              {n.createdAt.slice(0, 16)}
                            </div>
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() =>
                setPrefs((p) => ({
                  ...p,
                  soundNotifications: !p.soundNotifications,
                }))
              }
              title={
                prefs.soundNotifications
                  ? 'Sound notifications on'
                  : 'Sound notifications muted'
              }
              className="w-8 h-8 rounded-full border border-[#1E251F] bg-[#0B0F0C] flex items-center justify-center text-[#8C968E] hover:text-white cursor-pointer"
            >
              {prefs.soundNotifications ? (
                <Volume2 className="w-3.5 h-3.5" />
              ) : (
                <VolumeX className="w-3.5 h-3.5 text-[#6E7870]" />
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setProfileModalTab('profile');
                setProfileModalOpen(true);
              }}
              className="inline-flex items-center gap-2 pl-1.5 pr-3 py-1 rounded-full border border-[#1E251F] bg-[#0B0F0C] hover:border-[#7CEB7E]/45 transition-colors cursor-pointer"
              title="Open Profile & Settings"
            >
              <UserAvatar
                username={user.username}
                avatarUrl={user.avatarUrl}
                size="sm"
              />
              <span className="text-xs font-medium text-white hidden sm:inline">
                {user.username}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-5 flex flex-col">
        {/* ==================== 1. DASHBOARD OVERVIEW ==================== */}
        {tab === 'dashboard' && (
          <div className="space-y-4">
            {/* Overview Hero Banner + 4 KPI Cards */}
            <div className="relative rounded-2xl border border-[#191E19] bg-[#0B0D0B] overflow-hidden">
              <SpectrumBannerBackground />
              <div className="relative z-10 px-6 py-6">
                <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
                  Welcome Back, {user.username}
                </h1>
                <p className="text-xs text-[#8C968E] mt-1">
                  Here&apos;s an overview of your deals and activity.
                </p>
              </div>

              <div className="relative z-10 grid sm:grid-cols-2 lg:grid-cols-4 gap-3 px-4 pb-4">
                <div className="rounded-xl border border-[#191E19] bg-[#070907]/90 p-5">
                  <div className="flex items-center gap-1.5 text-[11px] text-[#8C968E]">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#7CEB7E]" />
                    Total Deals Completed
                  </div>
                  <div className="text-2xl font-bold text-white tabular-nums mt-2.5">
                    {dashboardStats.completedCount}
                  </div>
                </div>

                <div className="rounded-xl border border-[#191E19] bg-[#070907]/90 p-5">
                  <div className="flex items-center gap-1.5 text-[11px] text-[#8C968E]">
                    <ArrowLeftRight className="w-3.5 h-3.5 text-[#7CEB7E]" />
                    Active Escrow Deals
                  </div>
                  <div className="text-2xl font-bold text-white tabular-nums mt-2.5">
                    {dashboardStats.activeCount}
                  </div>
                </div>

                <div className="rounded-xl border border-[#191E19] bg-[#070907]/90 p-5">
                  <div className="flex items-center gap-1.5 text-[11px] text-[#8C968E]">
                    <Calendar className="w-3.5 h-3.5 text-[#7CEB7E]" />
                    Avg. Deal Length
                  </div>
                  <div className="text-2xl font-bold text-white tabular-nums mt-2.5">
                    {dashboardStats.avgLengthLabel}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setTab('deals');
                    setActiveDealId(null);
                    setWizardStep(1);
                    setDealError(null);
                  }}
                  className="rounded-xl bg-gradient-to-br from-[#7CEB7E] via-[#74E776] to-[#61DA64] hover:brightness-105 text-[#051208] p-5 text-left flex flex-col justify-between shadow-[0_0_24px_rgba(124,235,126,0.2)] transition-all cursor-pointer group"
                >
                  <div>
                    <div className="text-sm font-bold leading-tight text-[#051208]">
                      Get Started Now
                    </div>
                    <div className="text-[11px] font-medium text-[#051208]/80 mt-0.5">
                      Head to the deals page
                    </div>
                  </div>
                  <div className="mt-3">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#060807] text-white text-[11px] font-semibold">
                      Create Deal
                      <ArrowUpRight className="w-3 h-3 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                    </span>
                  </div>
                </button>
              </div>
            </div>

            {dealError && (
              <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-red-200">
                {dealError}
              </div>
            )}

            {/* Deals per day chart */}
            <div className="rounded-xl border border-[#191E19] bg-[#0B0D0B] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-sm font-semibold text-white">
                    <span className="w-2 h-2 rounded-full bg-[#7CEB7E]" />
                    <span>Deals per day</span>
                  </div>
                  <p className="text-[11px] text-[#8C968E] mt-0.5">
                    Completed and created deals finished on each day (last 7 days)
                  </p>
                </div>
                <div className="flex items-center gap-4 text-[11px] text-[#8C968E]">
                  <span className="text-[#7CEB7E] font-medium">
                    Completed Deals
                  </span>
                  <span className="text-[#60A5FA] font-medium">
                    Created Deals
                  </span>
                  <span className="px-2.5 py-1 rounded-md bg-[#111511] border border-[#1E251F] text-[11px] text-[#A5AEA7]">
                    Last 7 days
                  </span>
                </div>
              </div>

              <div className="w-full overflow-x-auto">
                <svg
                  viewBox={`0 0 ${chartWidth} ${chartHeight}`}
                  className="w-full h-48 min-w-[600px]"
                >
                  <defs>
                    <linearGradient id="dashGreenArea" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#7CEB7E" stopOpacity="0.26" />
                      <stop offset="100%" stopColor="#7CEB7E" stopOpacity="0" />
                    </linearGradient>
                  </defs>
                  {[0, 0.5, 1].map((frac) => {
                    const y = chartHeight - 28 - frac * (chartHeight - 52);
                    const tickVal = Math.round(frac * chartMaxY);
                    return (
                      <g key={frac}>
                        <line
                          x1={32}
                          y1={y}
                          x2={chartWidth - 20}
                          y2={y}
                          stroke="#181D18"
                          strokeDasharray="3 3"
                        />
                        <text
                          x={14}
                          y={y + 4}
                          fill="#6E7870"
                          fontSize="10"
                          fontFamily="monospace"
                        >
                          {tickVal}
                        </text>
                      </g>
                    );
                  })}

                  <path d={completedArea} fill="url(#dashGreenArea)" />
                  <path
                    d={createdLine}
                    fill="none"
                    stroke="#60A5FA"
                    strokeWidth="2"
                  />
                  <path
                    d={completedLine}
                    fill="none"
                    stroke="#7CEB7E"
                    strokeWidth="2.2"
                  />

                  {dashboardStats.days.map((d, i) => {
                    const cp = completedPoints[i];
                    const crp = createdPoints[i];
                    return (
                      <g key={d.dateKey}>
                        <circle cx={crp.x} cy={crp.y} r="3" fill="#60A5FA" />
                        <circle cx={cp.x} cy={cp.y} r="3.5" fill="#7CEB7E" />
                        <text
                          x={cp.x}
                          y={chartHeight - 8}
                          textAnchor="middle"
                          fill="#6E7870"
                          fontSize="10"
                        >
                          {d.label}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            </div>

            {/* Bottom 2-column Open Deals / Closed Deals */}
            <div className="grid lg:grid-cols-2 gap-4">
              {/* Open Deals */}
              <div className="rounded-xl border border-[#191E19] bg-[#0B0D0B] flex flex-col min-h-[280px]">
                <div className="px-5 py-3.5 border-b border-[#161B16] flex items-center justify-between gap-3">
                  <span className="text-xs font-semibold text-white">
                    Open Deals ({dashboardStats.openDeals.length})
                  </span>
                  <form
                    onSubmit={handleJoinByCode}
                    className="flex items-center gap-1.5"
                  >
                    <input
                      type="text"
                      value={joinCodeInput}
                      onChange={(e) => setJoinCodeInput(e.target.value)}
                      placeholder="Join SWF code..."
                      className="w-32 sm:w-36 rounded bg-[#070907] border border-[#1E251F] px-2.5 py-1 text-[11px] font-mono text-white placeholder-[#5A655D] focus:outline-none focus:border-[#7CEB7E]"
                    />
                    <button
                      type="submit"
                      className="px-2.5 py-1 rounded bg-[#141A15] border border-[#243226] text-[11px] font-medium text-[#7CEB7E] hover:bg-[#7CEB7E] hover:text-[#051208] transition-colors cursor-pointer"
                    >
                      Join
                    </button>
                  </form>
                </div>
                <div className="flex-1 overflow-x-auto">
                  {dashboardStats.openDeals.length === 0 ? (
                    <div className="h-44 flex items-center justify-center text-xs text-[#6E7870]">
                      No deals yet.
                    </div>
                  ) : (
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-[#161B16] text-[11px] text-[#8C968E]">
                          <th className="py-2.5 px-4 font-medium">Involved User(s)</th>
                          <th className="py-2.5 px-3 font-medium">Coin</th>
                          <th className="py-2.5 px-3 font-medium">Amount</th>
                          <th className="py-2.5 px-3 font-medium">Status</th>
                          <th className="py-2.5 px-4 font-medium text-right">View</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#161B16]">
                        {dashboardStats.openDeals.map((d) => {
                          const other =
                            d.buyerId === user.id
                              ? d.sellerUsername
                              : d.buyerUsername;
                          const c = SUPPORTED_COINS[d.coin];
                          return (
                            <tr key={d.id} className="hover:bg-[#101410]">
                              <td className="py-3 px-4 text-white">
                                <div className="flex items-center gap-2">
                                  <UserAvatar
                                    username={other || 'Open'}
                                    avatarUrl={null}
                                    size="sm"
                                  />
                                  <div>
                                    <div className="font-medium">
                                      {other || 'Unknown'}
                                    </div>
                                    <div className="text-[10px] font-mono text-[#7CEB7E]">
                                      {d.dealCode}
                                    </div>
                                  </div>
                                </div>
                              </td>
                              <td className="py-3 px-3">
                                <CoinLogo coin={d.coin} size={20} />
                              </td>
                              <td className="py-3 px-3 font-mono text-white tabular-nums">
                                {d.amount} {c.symbol}
                              </td>
                              <td className="py-3 px-3 text-[#8C968E]">
                                {d.status.replace(/_/g, ' ')}
                              </td>
                              <td className="py-3 px-4 text-right">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setTab('deals');
                                    setActiveDealId(d.id);
                                  }}
                                  className="px-2.5 py-1 rounded bg-[#141A15] border border-[#243226] text-[11px] font-medium text-[#7CEB7E] hover:bg-[#7CEB7E] hover:text-[#051208] transition-colors cursor-pointer"
                                >
                                  View
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </div>
                <div className="px-5 py-3 border-t border-[#161B16] text-center text-[11px] text-[#8C968E]">
                  Create another deal?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setTab('deals');
                      setActiveDealId(null);
                      setWizardStep(1);
                      setDealError(null);
                    }}
                    className="text-[#7CEB7E] hover:underline font-medium cursor-pointer"
                  >
                    Click here
                  </button>
                </div>
              </div>

              {/* Closed Deals */}
              <div className="rounded-xl border border-[#191E19] bg-[#0B0D0B] flex flex-col min-h-[280px]">
                <div className="px-5 py-3.5 border-b border-[#161B16] flex items-center justify-between">
                  <span className="text-xs font-semibold text-white">
                    Closed Deals ({dashboardStats.closedDeals.length})
                  </span>
                </div>
                <div className="flex-1 overflow-x-auto">
                  {dashboardStats.closedDeals.length === 0 ? (
                    <div className="h-44 flex items-center justify-center text-xs text-[#6E7870]">
                      No closed deals yet.
                    </div>
                  ) : (
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-[#161B16] text-[11px] text-[#8C968E]">
                          <th className="py-2.5 px-4 font-medium">Involved User(s)</th>
                          <th className="py-2.5 px-3 font-medium">Coin</th>
                          <th className="py-2.5 px-3 font-medium">Amount</th>
                          <th className="py-2.5 px-3 font-medium">Status</th>
                          <th className="py-2.5 px-4 font-medium text-right">View</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#161B16]">
                        {dashboardStats.closedDeals.map((d) => {
                          const other =
                            d.buyerId === user.id
                              ? d.sellerUsername
                              : d.buyerUsername;
                          const c = SUPPORTED_COINS[d.coin];
                          return (
                            <tr key={d.id} className="hover:bg-[#101410]">
                              <td className="py-3 px-4 text-white">
                                <div className="flex items-center gap-2">
                                  <UserAvatar
                                    username={other || 'Unknown'}
                                    avatarUrl={null}
                                    size="sm"
                                  />
                                  <div>
                                    <div className="font-medium">
                                      {other || 'Unknown'}
                                    </div>
                                    <div className="text-[10px] font-mono text-[#8C968E]">
                                      {d.dealCode}
                                    </div>
                                  </div>
                                </div>
                              </td>
                              <td className="py-3 px-3">
                                <CoinLogo coin={d.coin} size={20} />
                              </td>
                              <td className="py-3 px-3 font-mono text-white tabular-nums">
                                {d.amount} {c.symbol}
                              </td>
                              <td className="py-3 px-3 capitalize text-[#8C968E]">
                                {d.status}
                              </td>
                              <td className="py-3 px-4 text-right">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setTab('deals');
                                    setActiveDealId(d.id);
                                  }}
                                  className="px-2.5 py-1 rounded bg-[#141A15] border border-[#243226] text-[11px] font-medium text-[#7CEB7E] hover:bg-[#7CEB7E] hover:text-[#051208] transition-colors cursor-pointer"
                                >
                                  View
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ==================== 2. DEALS TAB (Exact Split Layout + Wizard) ==================== */}
        {tab === 'deals' && (
          <div className="space-y-4 flex-1 flex flex-col">
            {/* Banner Header + 4 KPI Cards matching Screenshot 145718 */}
            <div className="relative rounded-2xl border border-[#191E19] bg-[#0B0D0B] overflow-hidden">
              <SpectrumBannerBackground />
              <div className="relative z-10 px-6 py-6">
                <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
                  Your Current Deals
                </h1>
                <p className="text-xs text-[#8C968E] mt-1">
                  Monitor your current deals and their status.
                </p>
              </div>

              <div className="relative z-10 grid sm:grid-cols-2 lg:grid-cols-4 gap-3 px-4 pb-4">
                <div className="rounded-xl border border-[#191E19] bg-[#070907]/90 p-5">
                  <div className="flex items-center gap-1.5 text-[11px] text-[#8C968E]">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#7CEB7E]" />
                    Total Deals Completed
                  </div>
                  <div className="text-2xl font-bold text-white tabular-nums mt-2.5">
                    {dashboardStats.completedCount}
                  </div>
                </div>

                <div className="rounded-xl border border-[#191E19] bg-[#070907]/90 p-5">
                  <div className="flex items-center gap-1.5 text-[11px] text-[#8C968E]">
                    <ArrowLeftRight className="w-3.5 h-3.5 text-[#7CEB7E]" />
                    Active Escrow Deals
                  </div>
                  <div className="text-2xl font-bold text-white tabular-nums mt-2.5">
                    {dashboardStats.activeCount}
                  </div>
                </div>

                <div className="rounded-xl border border-[#191E19] bg-[#070907]/90 p-5">
                  <div className="flex items-center gap-1.5 text-[11px] text-[#8C968E]">
                    <Calendar className="w-3.5 h-3.5 text-[#7CEB7E]" />
                    Avg. Deal Length
                  </div>
                  <div className="text-2xl font-bold text-white tabular-nums mt-2.5">
                    {dashboardStats.avgLengthLabel}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setTicketError(null);
                    setShowNewTicket(true);
                  }}
                  className="rounded-xl bg-gradient-to-br from-[#7CEB7E] via-[#74E776] to-[#61DA64] hover:brightness-105 text-[#051208] p-5 text-left flex flex-col justify-between shadow-[0_0_24px_rgba(124,235,126,0.2)] transition-all cursor-pointer group"
                >
                  <div>
                    <div className="text-sm font-bold leading-tight text-[#051208]">
                      Make a support request
                    </div>
                    <div className="text-[11px] font-medium text-[#051208]/80 mt-0.5">
                      Having trouble? Contact our staff
                    </div>
                  </div>
                  <div className="mt-3">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#060807] text-white text-[11px] font-semibold">
                      Make Request
                      <ArrowUpRight className="w-3 h-3 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                    </span>
                  </div>
                </button>
              </div>
            </div>

            {/* Persistent 2-Column Split: Left Open Deals Sidebar + Right Wizard / DealRoom */}
            <div className="grid lg:grid-cols-12 gap-4 flex-1 min-h-[540px]">
              {/* Left Sidebar */}
              <div className="lg:col-span-4 rounded-xl border border-[#191E19] bg-[#0B0D0B] flex flex-col overflow-hidden">
                <div className="px-4 py-3.5 border-b border-[#161B16] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-white">
                      {sidebarDealFilter === 'open'
                        ? `Open Deals (${dashboardStats.openDeals.length})`
                        : `All Deals (${deals.length})`}
                    </span>
                    {dashboardStats.closedDeals.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setSidebarDealFilter((prev) =>
                            prev === 'open' ? 'all' : 'open'
                          )
                        }
                        className="text-[10px] text-[#7CEB7E] hover:underline cursor-pointer"
                      >
                        {sidebarDealFilter === 'open' ? 'Show all' : 'Open only'}
                      </button>
                    )}
                  </div>
                  <span className="text-[11px] text-[#6E7870]">
                    Select an open deal to continue
                  </span>
                </div>

                {/* Join by SWF code inline bar */}
                <form
                  onSubmit={handleJoinByCode}
                  className="px-3.5 py-2.5 border-b border-[#161B16] bg-[#080A08] flex items-center gap-2"
                >
                  <input
                    type="text"
                    value={joinCodeInput}
                    onChange={(e) => setJoinCodeInput(e.target.value)}
                    placeholder="Join by SWF code (e.g. SWF-123456)"
                    className="flex-1 rounded bg-[#060706] border border-[#1E251F] px-2.5 py-1.5 text-[11px] font-mono text-white placeholder-[#5A655D] focus:outline-none focus:border-[#7CEB7E]"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded bg-[#141A15] border border-[#243226] text-[11px] font-medium text-[#7CEB7E] hover:bg-[#7CEB7E] hover:text-[#051208] transition-colors cursor-pointer shrink-0"
                  >
                    Join
                  </button>
                </form>

                {/* Deals list */}
                <div className="flex-1 overflow-y-auto">
                  {sidebarDeals.length === 0 ? (
                    <div className="h-52 flex items-center justify-center text-xs text-[#6E7870]">
                      No deals yet.
                    </div>
                  ) : (
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-[#161B16] text-[11px] text-[#8C968E]">
                          <th className="py-2.5 px-3.5 font-medium">Other Party</th>
                          <th className="py-2.5 px-2 font-medium">Coin</th>
                          <th className="py-2.5 px-2 font-medium">Amount</th>
                          <th className="py-2.5 px-3.5 font-medium text-right">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#161B16]">
                        {sidebarDeals.map((d) => {
                          const other =
                            d.buyerId === user.id
                              ? d.sellerUsername
                              : d.buyerUsername;
                          const c = SUPPORTED_COINS[d.coin];
                          const isSelected = activeDealId === d.id;
                          return (
                            <tr
                              key={d.id}
                              onClick={() => {
                                setActiveDealId(d.id);
                                setDealError(null);
                              }}
                              className={`cursor-pointer transition-colors ${
                                isSelected ? 'bg-[#121A13]' : 'hover:bg-[#101410]'
                              }`}
                            >
                              <td className="py-3 px-3.5 text-white">
                                <div className="flex items-center gap-2">
                                  <UserAvatar
                                    username={other || 'Unknown'}
                                    avatarUrl={null}
                                    size="sm"
                                  />
                                  <div className="min-w-0">
                                    <div className="font-medium truncate max-w-[95px]">
                                      {other || 'Unknown'}
                                    </div>
                                    <div className="text-[10px] font-mono text-[#7CEB7E]">
                                      {d.dealCode}
                                    </div>
                                  </div>
                                </div>
                              </td>
                              <td className="py-3 px-2">
                                <CoinLogo coin={d.coin} size={20} />
                              </td>
                              <td className="py-3 px-2 font-mono text-white tabular-nums whitespace-nowrap">
                                {d.amount} {c.symbol}
                              </td>
                                <td className="py-3 px-3.5 text-right text-[11px] text-[#8C968E] whitespace-nowrap">
                                  {d.status === 'awaiting_counterparty'
                                    ? 'Select User'
                                    : d.status === 'awaiting_deposit'
                                      ? !d.buyerConfirmed || !d.sellerConfirmed
                                        ? 'Confirm Roles'
                                        : !d.detailsBuyerConfirmed || !d.detailsSellerConfirmed
                                          ? 'Deal details'
                                          : !d.feeBuyerConfirmed || !d.feeSellerConfirmed
                                            ? 'Fee'
                                            : 'Awaiting payment'
                                      : d.status.replace(/_/g, ' ')}
                                </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </div>

                {/* Bottom Open Chat + Create another deal bar matching image_99abadb1.png */}
                <div className="border-t border-[#161B16] bg-[#080A08] divide-y divide-[#161B16]">
                  <button
                    type="button"
                    onClick={() => setTab('messages')}
                    className="w-full py-2.5 px-4 flex items-center justify-center gap-2 text-xs font-medium text-white hover:bg-[#111711] transition-colors cursor-pointer"
                  >
                    <MessageSquare className="w-3.5 h-3.5 text-[#7CEB7E]" />
                    <span>Open Chat</span>
                  </button>
                  <div className="py-3 px-4 text-center text-[11px] text-[#8C968E]">
                    Create another deal?{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setActiveDealId(null);
                        setWizardStep(1);
                        setDealError(null);
                      }}
                      className="text-[#7CEB7E] hover:underline font-medium cursor-pointer"
                    >
                      Click here
                    </button>
                  </div>
                </div>
              </div>

              {/* Right Workspace: Selected DealRoom OR 2-Step Deal Creation Wizard */}
              <div className="lg:col-span-8 flex flex-col">
                {activeDealId ? (
                  <DealRoom
                    dealId={activeDealId}
                    currentUser={user}
                    balances={balances}
                    confirmTwoStep={prefs.confirmTwoStep}
                    onBack={() => {
                      setActiveDealId(null);
                      setWizardStep(1);
                    }}
                    onGoWallet={() => {
                      setActiveDealId(null);
                      setTab('wallet');
                    }}
                  />
                ) : wizardStep === 1 ? (
                  /* STEP 1: Select desired cryptocurrency (matching 145718 & image_f2796c9e) */
                  <div className="rounded-xl border border-[#191E19] bg-[#0B0D0B] flex flex-col justify-between flex-1 min-h-[540px] overflow-hidden">
                    <div className="px-6 py-4 border-b border-[#161B16] flex items-center justify-between gap-4">
                      <button
                        type="button"
                        onClick={() => setFeesModalOpen(true)}
                        className="px-3 py-1 rounded border border-[#1E251F] bg-[#111511] text-[11px] font-medium text-[#A5AEA7] hover:text-white cursor-pointer"
                      >
                        Fees
                      </button>
                      <span className="text-[11px] text-[#8C968E]">
                        Select a coin to create a new deal
                      </span>
                    </div>

                    <div className="p-6 sm:p-10 flex-1 flex flex-col justify-center max-w-2xl mx-auto w-full space-y-8">
                      <div>
                        <h2 className="text-lg font-bold text-white">
                          Select desired cryptocurrency
                        </h2>
                        <p className="text-xs text-[#8C968E] mt-1">
                          Choose from the options below
                        </p>
                      </div>

                      {dealError && (
                        <div className="rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-200">
                          {dealError}
                        </div>
                      )}

                      <div className="grid grid-cols-3 sm:grid-cols-3 gap-5 max-w-md mx-auto w-full">
                        {WIZARD_COINS.map((wc) => {
                          const selected = dealCoin === wc.id;
                          return (
                            <button
                              key={wc.id}
                              type="button"
                              onClick={() => setDealCoin(wc.id)}
                              className={`p-3 rounded-xl border flex flex-col items-center justify-center gap-2 transition-all cursor-pointer ${
                                selected
                                  ? 'border-[#7CEB7E] bg-[#121D13] shadow-[0_0_20px_rgba(124,235,126,0.12)]'
                                  : 'border-transparent hover:border-[#1E251F] hover:bg-[#101310]'
                              }`}
                            >
                              <CoinLogo coin={wc.id} size={42} />
                              <div className="text-center leading-tight">
                                <div className="text-xs font-medium text-white">
                                  {wc.title}
                                </div>
                                {wc.sublabel && (
                                  <div className="text-[10px] text-[#6E7870]">
                                    {wc.sublabel}
                                  </div>
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="px-6 py-3.5 border-t border-[#161B16] flex items-center justify-between gap-4">
                      <span className="text-[11px] text-[#6E7870]">
                        Selected:{' '}
                        <strong className="text-white">
                          {SUPPORTED_COINS[dealCoin].symbol}
                        </strong>{' '}
                        ({SUPPORTED_COINS[dealCoin].network})
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setDealError(null);
                          setWizardStep(2);
                        }}
                        className="px-5 py-2 rounded-md bg-[#7CEB7E] hover:bg-[#91F393] text-[#051208] font-bold text-xs transition-colors cursor-pointer"
                      >
                        Continue
                      </button>
                    </div>
                  </div>
                ) : (
                  /* STEP 2: Add User + Amount ONLY, then proceed to Role Confirmation */
                  <form
                    onSubmit={handleCreateDeal}
                    className="rounded-xl border border-[#191E19] bg-[#0B0D0B] flex flex-col justify-between flex-1 min-h-[540px] overflow-hidden"
                  >
                    <div className="px-6 py-4 border-b border-[#161B16] flex items-center justify-between gap-4">
                      <div className="flex items-center gap-2.5 text-xs">
                        <CoinLogo coin={dealCoin} size={18} />
                        <span className="font-semibold text-white">
                          New {SUPPORTED_COINS[dealCoin].symbol} Deal
                        </span>
                        <span className="text-[#6E7870]">
                          ({SUPPORTED_COINS[dealCoin].network})
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setWizardStep(1);
                          setDealError(null);
                          setCounterpartyLookupStatus('idle');
                          setResolvedCounterparty(null);
                        }}
                        className="px-3 py-1.5 rounded-md border border-red-500/40 bg-red-500/10 text-red-300 text-xs font-medium hover:bg-red-500/20 cursor-pointer"
                      >
                        Cancel deal
                      </button>
                    </div>

                    <div className="p-6 sm:p-10 flex-1 flex flex-col justify-center max-w-lg mx-auto w-full space-y-6">
                      <div>
                        <h2 className="text-lg font-bold text-white">
                          Add the other user
                        </h2>
                        <p className="text-xs text-[#8C968E] mt-0.5">
                          Search their username and set the deal amount before confirming roles.
                        </p>
                      </div>

                      {dealError && (
                        <div className="rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-200">
                          {dealError}
                        </div>
                      )}

                      {/* Search username bar */}
                      <div className="relative space-y-2">
                        <label className="block text-[11px] text-[#8C968E]">
                          Counterparty Username
                        </label>
                        <div className="flex items-center gap-2">
                          <div className="relative flex-1">
                            <Search className="w-3.5 h-3.5 text-[#6E7870] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                              type="text"
                              value={counterpartyUsername}
                              onFocus={() => setCounterpartySuggestionsOpen(true)}
                              onBlur={() =>
                                setTimeout(
                                  () => setCounterpartySuggestionsOpen(false),
                                  150
                                )
                              }
                              onChange={(e) => {
                                setCounterpartyUsername(e.target.value);
                                setDealError(null);
                                setCounterpartySuggestionsOpen(true);
                              }}
                              placeholder="Search username.."
                              className={`w-full rounded-md bg-[#0E130F] border pl-9 pr-3 py-2.5 text-xs text-white placeholder-[#6E7870] focus:outline-none ${
                                counterpartyLookupStatus === 'not_found' ||
                                counterpartyLookupStatus === 'self'
                                  ? 'border-red-500/60 focus:border-red-400'
                                  : 'border-[#3E6B42] focus:border-[#7CEB7E]'
                              }`}
                            />
                          </div>
                          <button
                            type="button"
                            onClick={handleSearchCounterparty}
                            className="px-5 py-2.5 rounded-md bg-[#7CEB7E] hover:bg-[#91F393] text-[#051208] font-bold text-xs cursor-pointer shrink-0"
                          >
                            Search
                          </button>
                        </div>

                        {counterpartyLookupStatus === 'checking' && (
                          <div className="text-[11px] text-[#8C968E]">
                            Searching user...
                          </div>
                        )}
                        {counterpartyLookupStatus === 'not_found' && (
                          <div className="rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300 flex items-center gap-1.5">
                            <XCircle className="w-3.5 h-3.5 shrink-0" />
                            <span>User not found</span>
                          </div>
                        )}
                        {counterpartyLookupStatus === 'self' && (
                          <div className="rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300 flex items-center gap-1.5">
                            <XCircle className="w-3.5 h-3.5 shrink-0" />
                            <span>You cannot add yourself</span>
                          </div>
                        )}
                        {counterpartyLookupStatus === 'found' && resolvedCounterparty && (
                          <div className="rounded-md border border-[#7CEB7E]/35 bg-[#0F1B11] px-3 py-2 text-xs text-[#9BF39A] flex items-center justify-between gap-2">
                            <span className="flex items-center gap-2">
                              <UserAvatar
                                username={resolvedCounterparty.username}
                                avatarUrl={resolvedCounterparty.avatarUrl}
                                size="sm"
                              />
                              <span className="font-semibold text-white">
                                @{resolvedCounterparty.username}
                              </span>
                            </span>
                            <span className="inline-flex items-center gap-1 text-[11px] text-[#7CEB7E]">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              User found
                            </span>
                          </div>
                        )}

                        {counterpartySuggestionsOpen &&
                          userSearchResults.filter(
                            (u) =>
                              u.username.toLowerCase() !==
                              user.username.toLowerCase()
                          ).length > 0 && (
                            <div className="rounded-md border border-[#1E2820] bg-[#0D110E] divide-y divide-[#161C17] max-h-40 overflow-y-auto">
                              {userSearchResults
                                .filter(
                                  (u) =>
                                    u.username.toLowerCase() !==
                                    user.username.toLowerCase()
                                )
                                .slice(0, 5)
                                .map((u) => (
                                  <button
                                    key={u.id}
                                    type="button"
                                    onMouseDown={(e) => {
                                      e.preventDefault();
                                      setCounterpartyUsername(u.username);
                                      setResolvedCounterparty(u);
                                      setCounterpartyLookupStatus('found');
                                      setCounterpartySuggestionsOpen(false);
                                    }}
                                    className="w-full px-3 py-2 flex items-center justify-between text-left hover:bg-[#131D15] cursor-pointer text-xs"
                                  >
                                    <span className="flex items-center gap-2 text-white">
                                      <UserAvatar
                                        username={u.username}
                                        avatarUrl={u.avatarUrl}
                                        size="sm"
                                      />
                                      <span>@{u.username}</span>
                                    </span>
                                    <span className="text-[11px] text-[#7CEB7E]">
                                      Select
                                    </span>
                                  </button>
                                ))}
                            </div>
                          )}
                      </div>

                      {/* Deal Amount ONLY */}
                      <div>
                        <label className="block text-[11px] text-[#8C968E] mb-1.5">
                          Amount ({SUPPORTED_COINS[dealCoin].symbol})
                        </label>
                        <input
                          type="number"
                          step="any"
                          min="0.000001"
                          required
                          value={dealAmount}
                          onChange={(e) => setDealAmount(e.target.value)}
                          placeholder="0.00"
                          className="w-full rounded-md bg-[#070907] border border-[#1E251F] px-3.5 py-2.5 text-sm font-mono text-white placeholder-[#5A655D] focus:outline-none focus:border-[#7CEB7E]"
                        />
                      </div>
                    </div>

                    <div className="px-6 py-3.5 border-t border-[#161B16] flex items-center justify-between gap-4">
                      <button
                        type="button"
                        onClick={() => {
                          setWizardStep(1);
                          setDealError(null);
                        }}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md border border-[#1E251F] bg-[#141714] text-xs font-medium text-white hover:border-[#344036] cursor-pointer"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        Back
                      </button>
                      <div className="text-[11px] text-[#6E7870] hidden sm:flex items-center gap-1.5">
                        <AlertCircle className="w-3.5 h-3.5" />
                        <span>
                          {resolvedCounterparty
                            ? `Next: Confirm Sending / Receiving roles with @${resolvedCounterparty.username}`
                            : counterpartyUsername.trim()
                              ? `Search @${counterpartyUsername.replace(/^@/, '')} or leave blank for invite code`
                              : 'Leave blank to generate a shareable SWF code'}
                        </span>
                      </div>
                      <button
                        type="submit"
                        disabled={
                          creatingDeal ||
                          counterpartyLookupStatus === 'not_found' ||
                          counterpartyLookupStatus === 'self'
                        }
                        className="px-5 py-2 rounded-md bg-[#7CEB7E] hover:bg-[#91F393] text-[#051208] font-bold text-xs transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {creatingDeal ? 'Creating...' : 'Continue'}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ==================== 3. SUPPORT TICKETS TAB (Screenshot 145725) ==================== */}
        {tab === 'tickets' && (
          <div className="space-y-4 flex-1 flex flex-col">
            {/* Banner Header + 4 KPI Cards */}
            <div className="relative rounded-2xl border border-[#191E19] bg-[#0B0D0B] overflow-hidden">
              <SpectrumBannerBackground />
              <div className="relative z-10 px-6 py-6">
                <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
                  Support Tickets
                </h1>
                <p className="text-xs text-[#8C968E] mt-1">
                  View your current support tickets.
                </p>
              </div>

              <div className="relative z-10 grid sm:grid-cols-2 lg:grid-cols-4 gap-3 px-4 pb-4">
                <div className="rounded-xl border border-[#191E19] bg-[#070907]/90 p-5">
                  <div className="flex items-center gap-1.5 text-[11px] text-[#8C968E]">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#7CEB7E]" />
                    Total Deals Completed
                  </div>
                  <div className="text-2xl font-bold text-white tabular-nums mt-2.5">
                    {dashboardStats.completedCount}
                  </div>
                </div>

                <div className="rounded-xl border border-[#191E19] bg-[#070907]/90 p-5">
                  <div className="flex items-center gap-1.5 text-[11px] text-[#8C968E]">
                    <Headphones className="w-3.5 h-3.5 text-[#7CEB7E]" />
                    Open Support Tickets
                  </div>
                  <div className="text-2xl font-bold text-white tabular-nums mt-2.5">
                    {
                      tickets.filter(
                        (t) => t.status === 'open' || t.status === 'in_progress'
                      ).length
                    }
                  </div>
                </div>

                <div className="rounded-xl border border-[#191E19] bg-[#070907]/90 p-5">
                  <div className="flex items-center gap-1.5 text-[11px] text-[#8C968E]">
                    <Calendar className="w-3.5 h-3.5 text-[#7CEB7E]" />
                    Avg. Deal Length
                  </div>
                  <div className="text-2xl font-bold text-white tabular-nums mt-2.5">
                    {dashboardStats.avgLengthLabel}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setTicketError(null);
                    setShowNewTicket(true);
                  }}
                  className="rounded-xl bg-gradient-to-br from-[#7CEB7E] via-[#74E776] to-[#61DA64] hover:brightness-105 text-[#051208] p-5 text-left flex flex-col justify-between shadow-[0_0_24px_rgba(124,235,126,0.2)] transition-all cursor-pointer group"
                >
                  <div>
                    <div className="text-sm font-bold leading-tight text-[#051208]">
                      Make a support request
                    </div>
                    <div className="text-[11px] font-medium text-[#051208]/80 mt-0.5">
                      Having trouble? Contact our staff
                    </div>
                  </div>
                  <div className="mt-3">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#060807] text-white text-[11px] font-semibold">
                      Make Request
                      <ArrowUpRight className="w-3 h-3 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                    </span>
                  </div>
                </button>
              </div>
            </div>

            {/* 2-Column Split */}
            <div className="grid lg:grid-cols-12 gap-4 flex-1 min-h-[460px]">
              <div className="lg:col-span-4 rounded-xl border border-[#191E19] bg-[#0B0D0B] flex flex-col overflow-hidden">
                <div className="px-5 py-3.5 border-b border-[#161B16] text-xs font-semibold text-white">
                  Support Tickets ({tickets.length})
                </div>
                <div className="flex-1 divide-y divide-[#161B16] overflow-y-auto">
                  {tickets.length === 0 ? (
                    <div className="h-44 flex items-center justify-center text-xs text-[#6E7870]">
                      No tickets yet.
                    </div>
                  ) : (
                    tickets.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setActiveTicketId(t.id)}
                        className={`w-full text-left p-4 hover:bg-[#111611] transition-colors cursor-pointer ${
                          activeTicket?.id === t.id ? 'bg-[#121A13]' : ''
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-mono text-[#7CEB7E]">
                            {t.ticketCode}
                          </span>
                          <span className="text-[#8C968E]">
                            {t.status.replace(/_/g, ' ')}
                          </span>
                        </div>
                        <div className="text-xs font-semibold text-white mt-1">
                          {t.subject}
                        </div>
                        <div className="text-[11px] text-[#8C968E] mt-1">
                          {t.category.replace(/_/g, ' ')} · {t.priority}
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </div>

              <div className="lg:col-span-8 rounded-xl border border-[#191E19] bg-[#0B0D0B] flex flex-col min-h-[440px]">
                {activeTicket ? (
                  <>
                    <div className="p-4 border-b border-[#161B16] flex items-center justify-between">
                      <div>
                        <div className="text-sm font-semibold text-white">
                          {activeTicket.subject}
                        </div>
                        <div className="text-[11px] text-[#8C968E] font-mono">
                          {activeTicket.ticketCode} · {activeTicket.status}
                        </div>
                      </div>
                    </div>
                    <div className="flex-1 p-4 space-y-3 overflow-y-auto max-h-96">
                      {ticketMessages.map((m) => (
                        <div
                          key={m.id}
                          className={`rounded-lg border p-3 text-xs ${
                            m.senderRole === 'admin'
                              ? 'bg-[#7CEB7E]/10 border-[#7CEB7E]/35 text-emerald-50'
                              : 'bg-[#070907] border-[#191E19] text-[#D7E0DB]'
                          }`}
                        >
                          <div className="text-[11px] text-[#8C968E] mb-1 font-mono">
                            @{m.senderUsername}{' '}
                            {m.senderRole === 'admin' ? '(Support)' : ''} ·{' '}
                            {m.createdAt}
                          </div>
                          <p className="whitespace-pre-wrap">{m.body}</p>
                        </div>
                      ))}
                    </div>
                    <form
                      onSubmit={handleTicketReply}
                      className="p-3.5 border-t border-[#161B16] flex items-center gap-2"
                    >
                      <input
                        type="text"
                        value={ticketReply}
                        onChange={(e) => setTicketReply(e.target.value)}
                        placeholder="Reply to ticket..."
                        className="flex-1 rounded-lg bg-[#070907] border border-[#1E251F] px-3.5 py-2 text-xs text-white focus:outline-none focus:border-[#7CEB7E]"
                      />
                      <button
                        type="submit"
                        className="px-4 py-2 rounded-lg bg-[#7CEB7E] text-[#051208] font-bold text-xs hover:bg-[#91F393] cursor-pointer"
                      >
                        Reply
                      </button>
                    </form>
                  </>
                ) : (
                  <div className="flex-1 flex items-center justify-center p-8 text-xs text-[#6E7870]">
                    Select a support ticket to view the conversation
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ==================== 4. DIRECT MESSAGES TAB ==================== */}
        {tab === 'messages' && (
          <div className="flex-1 rounded-2xl border border-[#191E19] bg-[#0B0D0B] overflow-hidden grid lg:grid-cols-12 min-h-[600px] max-h-[calc(100vh-110px)]">
            {/* Left pane */}
            <div className="lg:col-span-3 border-r border-[#161B16] bg-[#080A08] flex flex-col overflow-hidden">
              <div className="p-3.5 border-b border-[#161B16] space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-white">
                    Direct Messages
                  </span>
                  <UserPlus className="w-3.5 h-3.5 text-[#7CEB7E]" />
                </div>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#6E7870] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={userSearchQuery}
                    onChange={(e) => setUserSearchQuery(e.target.value)}
                    placeholder="Find or start a DM (@user)..."
                    className="w-full rounded-md bg-[#060706] border border-[#1E251F] pl-8 pr-2.5 py-1.5 text-xs text-white placeholder-[#5A655D] focus:outline-none focus:border-[#7CEB7E]"
                  />
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-2 space-y-3">
                {!userSearchQuery && incomingRequestConversations.length > 0 && (
                  <div className="space-y-1">
                    <div className="px-2 py-1 text-[11px] font-semibold text-amber-300 flex items-center justify-between">
                      <span>Message Requests</span>
                      <span className="font-mono tabular-nums text-amber-300">
                        {incomingRequestConversations.length}
                      </span>
                    </div>
                    {incomingRequestConversations.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => openDirectChat(c.username)}
                        className={`w-full px-2.5 py-2 rounded-md flex items-center gap-2.5 text-left transition-colors cursor-pointer ${
                          activePeer?.username === c.username
                            ? 'bg-[#121D13]'
                            : 'hover:bg-[#101510]'
                        }`}
                      >
                        <UserAvatar
                          username={c.username}
                          avatarUrl={c.avatarUrl}
                          size="sm"
                          isAdmin={c.role === 'admin'}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-xs font-semibold text-white truncate">
                              @{c.username}
                            </span>
                            <span className="text-[10px] text-amber-300 font-medium shrink-0">
                              Request
                            </span>
                          </div>
                          <div className="text-[11px] text-[#8C968E] truncate">
                            {c.lastMessageBody}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                )}

                <div className="space-y-0.5">
                  <div className="px-2 py-1 text-[11px] font-medium text-[#6E7870]">
                    {userSearchQuery ? 'Matching Users' : 'Direct Messages'}
                  </div>

                  {userSearchQuery ? (
                    userSearchResults.length === 0 ? (
                      <div className="px-3 py-4 text-xs text-[#6E7870]">
                        No users match &quot;{userSearchQuery}&quot;.
                      </div>
                    ) : (
                      userSearchResults.map((u) => (
                        <button
                          key={u.id}
                          type="button"
                          onClick={() => openDirectChat(u.username)}
                          className={`w-full px-2.5 py-2 rounded-md flex items-center gap-2.5 text-left transition-colors cursor-pointer ${
                            activePeer?.username === u.username
                              ? 'bg-[#121D13]'
                              : 'hover:bg-[#101510]'
                          }`}
                        >
                          <UserAvatar
                            username={u.username}
                            avatarUrl={u.avatarUrl}
                            size="sm"
                            isAdmin={u.role === 'admin'}
                          />
                          <div className="min-w-0">
                            <div className="text-xs font-medium text-white truncate">
                              @{u.username}
                            </div>
                            <div className="text-[10px] text-[#7CEB7E]">
                              {u.role === 'admin' ? 'SWIFT Admin' : 'Trader'}
                            </div>
                          </div>
                        </button>
                      ))
                    )
                  ) : regularConversations.length > 0 ? (
                    regularConversations.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => openDirectChat(c.username)}
                        className={`w-full px-2.5 py-2 rounded-md flex items-center gap-2.5 text-left transition-colors cursor-pointer ${
                          activePeer?.username === c.username
                            ? 'bg-[#121D13]'
                            : 'hover:bg-[#101510]'
                        }`}
                      >
                        <UserAvatar
                          username={c.username}
                          avatarUrl={c.avatarUrl}
                          size="sm"
                          isAdmin={c.role === 'admin'}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-xs font-medium text-white truncate">
                              @{c.username}
                            </span>
                            {c.requestStatus === 'pending' && (
                              <span className="text-[9px] text-[#8C968E] shrink-0">
                                Pending
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-[#8C968E] truncate">
                            {c.lastMessageBody}
                          </div>
                        </div>
                      </button>
                    ))
                  ) : (
                    userSearchResults.map((u) => (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => openDirectChat(u.username)}
                        className="w-full px-2.5 py-2 rounded-md flex items-center gap-2.5 text-left hover:bg-[#101510] transition-colors cursor-pointer"
                      >
                        <UserAvatar
                          username={u.username}
                          avatarUrl={u.avatarUrl}
                          size="sm"
                          isAdmin={u.role === 'admin'}
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-white truncate">
                            @{u.username}
                          </div>
                          <div className="text-[10px] text-[#6E7870]">
                            Click to send message request
                          </div>
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </div>
            </div>

            {/* Center Pane */}
            <div className="lg:col-span-6 flex flex-col bg-[#0B0D0B] overflow-hidden">
              {activePeer ? (
                <>
                  <div className="h-12 px-4 border-b border-[#161B16] flex items-center justify-between shrink-0 bg-[#080A08]">
                    <div className="flex items-center gap-2.5">
                      <UserAvatar
                        username={activePeer.username}
                        avatarUrl={activePeer.avatarUrl}
                        size="sm"
                        isAdmin={activePeer.role === 'admin'}
                      />
                      <span className="text-sm font-semibold text-white">
                        @{activePeer.username}
                      </span>
                      {activePeer.role === 'admin' && (
                        <span className="text-[11px] font-medium text-[#7CEB7E]">
                          Staff
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] text-[#8C968E]">
                      {activePeerStatus === 'accepted'
                        ? 'Connected'
                        : activePeerStatus === 'pending'
                          ? 'Message Request'
                          : activePeerStatus === 'declined'
                            ? 'Declined'
                            : 'New Request'}
                    </span>
                  </div>

                  <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3.5">
                    {dmMessages.length === 0 ? (
                      <div className="py-12 text-center space-y-2">
                        <div className="flex justify-center">
                          <UserAvatar
                            username={activePeer.username}
                            avatarUrl={activePeer.avatarUrl}
                            size="lg"
                          />
                        </div>
                        <div className="text-sm font-bold text-white">
                          @{activePeer.username}
                        </div>
                        <p className="text-xs text-[#8C968E] max-w-xs mx-auto">
                          Send a message below to send @{activePeer.username} a message request.
                        </p>
                      </div>
                    ) : (
                      dmMessages.map((m) => (
                        <div
                          key={m.id}
                          className="flex items-start gap-3 group hover:bg-[#101410] -mx-2 px-2 py-1 rounded-md"
                        >
                          <UserAvatar
                            username={m.senderUsername}
                            avatarUrl={m.senderAvatar}
                            size="sm"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-baseline gap-2">
                              <span
                                className={`text-xs font-semibold ${
                                  m.senderId === user.id
                                    ? 'text-[#7CEB7E]'
                                    : 'text-white'
                                }`}
                              >
                                @{m.senderUsername}
                              </span>
                              <span className="text-[10px] text-[#6E7870] font-mono">
                                {m.createdAt.slice(11, 16)}
                              </span>
                            </div>
                            <p className="text-sm text-[#DFE5E2] whitespace-pre-wrap break-words mt-0.5">
                              {m.body}
                            </p>
                          </div>
                        </div>
                      ))
                    )}
                    <div ref={dmEndRef} />
                  </div>

                  {dmError && (
                    <div className="mx-4 mb-2 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-200">
                      {dmError}
                    </div>
                  )}

                  {activePeerStatus === 'pending' &&
                  activeRecipientId === user.id ? (
                    <div className="p-4 border-t border-[#161B16] bg-[#080A08] space-y-3">
                      <div className="flex items-center gap-2 text-xs text-[#D1DBD5]">
                        <ShieldAlert className="w-4 h-4 text-amber-300 shrink-0" />
                        <span>
                          <strong className="text-white">
                            @{activePeer.username}
                          </strong>{' '}
                          sent you a message request. Accept to chat directly or decline to block this request.
                        </span>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => handleRespondDmRequest('accept')}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#7CEB7E] text-[#051208] text-xs font-bold hover:bg-[#91F393] cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Accept
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRespondDmRequest('decline')}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md border border-red-500/40 bg-red-500/10 text-red-200 text-xs font-semibold hover:bg-red-500/20 cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Decline
                        </button>
                      </div>
                    </div>
                  ) : activePeerStatus === 'declined' ? (
                    <div className="p-4 border-t border-[#161B16] bg-[#080A08] text-xs text-[#8C968E] flex items-center justify-between gap-3">
                      <span>
                        {activeRequesterId === user.id
                          ? `@${activePeer.username} declined your message request.`
                          : `You declined @${activePeer.username}'s message request.`}
                      </span>
                      {activeRecipientId === user.id && (
                        <button
                          type="button"
                          onClick={() => handleRespondDmRequest('accept')}
                          className="px-3 py-1.5 rounded bg-[#141A15] text-[#7CEB7E] text-xs font-medium cursor-pointer"
                        >
                          Accept Anyway
                        </button>
                      )}
                    </div>
                  ) : (
                    <form
                      onSubmit={handleSendDm}
                      className="p-3 border-t border-[#161B16] bg-[#080A08] space-y-2"
                    >
                      {activePeerStatus === 'pending' &&
                        activeRequesterId === user.id && (
                          <div className="text-[11px] text-amber-300/90 px-1">
                            Message request pending — waiting for @{activePeer.username} to accept.
                          </div>
                        )}
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={dmInput}
                          onChange={(e) => setDmInput(e.target.value)}
                          placeholder={
                            activePeerStatus === 'none'
                              ? `Send a message request to @${activePeer.username}...`
                              : `Message @${activePeer.username}`
                          }
                          className="flex-1 rounded-lg bg-[#060706] border border-[#1E251F] px-3.5 py-2.5 text-xs text-white placeholder-[#5A655D] focus:outline-none focus:border-[#7CEB7E]"
                        />
                        <button
                          type="submit"
                          disabled={!dmInput.trim()}
                          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#7CEB7E] text-[#051208] font-bold text-xs hover:bg-[#91F393] disabled:opacity-50 cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5" />
                          Send
                        </button>
                      </div>
                    </form>
                  )}
                </>
              ) : (
                <div className="flex-1 flex items-center justify-center p-8 text-center text-xs text-[#8C968E]">
                  Select a conversation, review a message request, or search any @username on the left.
                </div>
              )}
            </div>

            {/* Right Pane */}
            <div className="hidden lg:flex lg:col-span-3 border-l border-[#161B16] bg-[#080A08] flex-col">
              {activePeer ? (
                <div>
                  <div className="h-16 bg-gradient-to-r from-[#112A18] via-[#1B4926] to-[#112A18] border-b border-[#191E19]" />
                  <div className="px-4 pb-4 -mt-7 space-y-3">
                    <div className="inline-block rounded-full p-1 bg-[#080A08]">
                      <UserAvatar
                        username={activePeer.username}
                        avatarUrl={activePeer.avatarUrl}
                        size="lg"
                        isAdmin={activePeer.role === 'admin'}
                      />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-white">
                        {activePeer.username}
                      </div>
                      <div className="text-xs font-mono text-[#7CEB7E]">
                        @{activePeer.username}
                      </div>
                    </div>

                    <div className="rounded-xl border border-[#191E19] bg-[#0B0D0B] p-3 space-y-2.5 text-xs">
                      <div>
                        <div className="text-[11px] text-[#8C968E]">
                          Member Since
                        </div>
                        <div className="text-[#DFE5E2] mt-0.5 tabular-nums">
                          {activePeer.createdAt.slice(0, 10)}
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#161B16]">
                        <div>
                          <div className="text-[10px] text-[#8C968E]">
                            Total Deals
                          </div>
                          <div className="font-bold text-white tabular-nums">
                            {activePeer.totalDeals}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] text-[#8C968E]">
                            Completed
                          </div>
                          <div className="font-bold text-[#7CEB7E] tabular-nums">
                            {activePeer.completedDeals}
                          </div>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setCounterpartyUsername(activePeer.username);
                        setTab('deals');
                        setActiveDealId(null);
                        setWizardStep(2);
                      }}
                      className="w-full py-2 rounded-lg border border-[#7CEB7E]/45 bg-[#7CEB7E]/10 text-xs font-semibold text-[#7CEB7E] hover:bg-[#7CEB7E] hover:text-[#051208] transition-colors cursor-pointer"
                    >
                      Start Escrow with @{activePeer.username}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex-1 flex items-center justify-center p-6 text-center text-[11px] text-[#6E7870]">
                  Peer profile details appear here.
                </div>
              )}
            </div>
          </div>
        )}

        {/* ==================== 5. WALLET & PAYOUTS TAB ==================== */}
        {tab === 'wallet' && (
          <div className="space-y-5">
            <div>
              <h1 className="text-xl font-bold text-white">
                Wallet &amp; Payouts
              </h1>
              <p className="text-xs text-[#8C968E] mt-0.5">
                Released escrow earnings credit here automatically. Request payouts directly to your external wallet.
              </p>
            </div>

            {walletFeedback && (
              <div
                className={`rounded-xl border px-4 py-3 text-xs ${
                  walletFeedback.type === 'ok'
                    ? 'border-[#7CEB7E]/40 bg-[#7CEB7E]/10 text-emerald-100'
                    : 'border-red-500/40 bg-red-500/10 text-red-200'
                }`}
              >
                {walletFeedback.text}
              </div>
            )}

            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {COIN_LIST.map((c) => (
                <div
                  key={c.id}
                  className="rounded-xl border border-[#191E19] bg-[#0B0D0B] p-4 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3">
                    <CoinLogo coin={c.id} size={32} />
                    <div>
                      <div className="text-xs font-semibold text-white">
                        {c.name}
                      </div>
                      <div className="text-[11px] text-[#8C968E]">
                        {c.network}
                      </div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-sm font-bold font-mono tabular-nums text-[#7CEB7E]">
                      {balances[c.id].toFixed(6).replace(/\.?0+$/, '') || '0'}
                    </div>
                    <div className="text-[10px] text-[#8C968E]">{c.symbol}</div>
                  </div>
                </div>
              ))}
            </div>

            <div className="grid lg:grid-cols-2 gap-5">
              <form
                onSubmit={handleWalletDeposit}
                className="rounded-xl border border-[#191E19] bg-[#0B0D0B] p-5 space-y-4"
              >
                <h2 className="text-sm font-semibold text-white">
                  Deposit to Wallet (On-Chain Verified)
                </h2>
                <div>
                  <label className="block text-[11px] text-[#8C968E] mb-1.5">
                    Select Asset
                  </label>
                  <select
                    value={depositCoin}
                    onChange={(e) => setDepositCoin(e.target.value as CoinId)}
                    className="w-full rounded-lg bg-[#070907] border border-[#1E251F] px-3 py-2 text-xs text-white focus:outline-none focus:border-[#7CEB7E]"
                  >
                    {COIN_LIST.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.symbol}) — {c.network}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="rounded-lg bg-[#070907] border border-[#191E19] p-3">
                  <div className="text-[10px] text-[#8C968E] mb-1">
                    SWIFT Deposit Address
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <code className="text-xs text-[#7CEB7E] font-mono break-all">
                      {SUPPORTED_COINS[depositCoin].address}
                    </code>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(
                          SUPPORTED_COINS[depositCoin].address
                        );
                        setCopiedAddr(true);
                        setTimeout(() => setCopiedAddr(false), 1500);
                      }}
                      className="p-1.5 rounded hover:bg-[#141A15] text-[#8C968E] hover:text-white cursor-pointer"
                    >
                      {copiedAddr ? (
                        <Check className="w-3.5 h-3.5 text-[#7CEB7E]" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] text-[#8C968E] mb-1.5">
                    Transaction Hash (TXID)
                  </label>
                  <input
                    type="text"
                    required
                    value={depositTxHash}
                    onChange={(e) => setDepositTxHash(e.target.value)}
                    placeholder={SUPPORTED_COINS[depositCoin].txHashHint}
                    className="w-full rounded-lg bg-[#070907] border border-[#1E251F] px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-[#7CEB7E]"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-lg border border-[#7CEB7E]/45 bg-[#7CEB7E]/10 text-[#7CEB7E] font-semibold text-xs hover:bg-[#7CEB7E] hover:text-[#051208] transition-colors cursor-pointer"
                >
                  Verify &amp; Credit Deposit
                </button>
              </form>

              <form
                onSubmit={handleRequestPayout}
                className="rounded-xl border border-[#191E19] bg-[#0B0D0B] p-5 space-y-4"
              >
                <h2 className="text-sm font-semibold text-white">
                  Request Payout
                </h2>
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] text-[#8C968E] mb-1.5">
                      Asset
                    </label>
                    <select
                      value={payoutCoin}
                      onChange={(e) => setPayoutCoin(e.target.value as CoinId)}
                      className="w-full rounded-lg bg-[#070907] border border-[#1E251F] px-3 py-2 text-xs text-white focus:outline-none focus:border-[#7CEB7E]"
                    >
                      {COIN_LIST.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.symbol} ({c.network})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#8C968E] mb-1.5">
                      Amount (Avail: {balances[payoutCoin]})
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0.000001"
                      required
                      value={payoutAmount}
                      onChange={(e) => setPayoutAmount(e.target.value)}
                      placeholder="0.00"
                      className="w-full rounded-lg bg-[#070907] border border-[#1E251F] px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-[#7CEB7E]"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] text-[#8C968E] mb-1.5">
                    Your Destination Wallet Address (
                    {SUPPORTED_COINS[payoutCoin].network})
                  </label>
                  <input
                    type="text"
                    required
                    value={payoutAddress}
                    onChange={(e) => setPayoutAddress(e.target.value)}
                    placeholder="Enter external receiving address..."
                    className="w-full rounded-lg bg-[#070907] border border-[#1E251F] px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-[#7CEB7E]"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-lg bg-[#7CEB7E] text-[#051208] font-bold text-xs hover:bg-[#91F393] cursor-pointer"
                >
                  Submit Payout Request
                </button>
              </form>
            </div>

            <div className="grid lg:grid-cols-2 gap-5">
              <div className="rounded-xl border border-[#191E19] bg-[#0B0D0B] p-5 space-y-3">
                <h3 className="text-xs font-semibold text-white">
                  Payout Requests
                </h3>
                {payouts.length === 0 ? (
                  <p className="text-xs text-[#6E7870]">No payout requests yet.</p>
                ) : (
                  <div className="space-y-2.5">
                    {payouts.map((p) => (
                      <div
                        key={p.id}
                        className="rounded-lg border border-[#161B16] bg-[#070907] p-3 text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-[#7CEB7E]">
                            {p.requestCode}
                          </span>
                          <span
                            className={
                              p.status === 'approved'
                                ? 'text-[#7CEB7E] font-semibold'
                                : p.status === 'rejected'
                                  ? 'text-red-300 font-semibold'
                                  : 'text-amber-300 font-semibold'
                            }
                          >
                            {p.status}
                          </span>
                        </div>
                        <div className="font-mono text-white">
                          {p.amount} {SUPPORTED_COINS[p.coin].symbol} →{' '}
                          {p.destinationAddress}
                        </div>
                        {p.adminNote && (
                          <div className="text-[#8C968E]">{p.adminNote}</div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-[#191E19] bg-[#0B0D0B] p-5 space-y-3">
                <h3 className="text-xs font-semibold text-white">Wallet Ledger</h3>
                {walletTxs.length === 0 ? (
                  <p className="text-xs text-[#6E7870]">
                    No wallet movements yet.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-72 overflow-y-auto">
                    {walletTxs.map((tx) => (
                      <div
                        key={tx.id}
                        className="rounded-lg border border-[#161B16] bg-[#070907] p-3 text-xs flex items-center justify-between gap-3"
                      >
                        <div>
                          <div className="text-white font-medium">{tx.note}</div>
                          <div className="text-[#6E7870] font-mono">
                            {tx.createdAt}
                          </div>
                        </div>
                        <div
                          className={`font-mono tabular-nums font-semibold shrink-0 ${
                            tx.amount >= 0 ? 'text-[#7CEB7E]' : 'text-amber-300'
                          }`}
                        >
                          {tx.amount >= 0 ? '+' : ''}
                          {tx.amount} {SUPPORTED_COINS[tx.coin].symbol}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Bottom minimalist footer matching screenshots */}
      <footer className="border-t border-[#161B16] py-4 px-6">
        <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-3 text-[11px] text-[#6E7870]">
          <span>All rights reserved, SWIFT MM 2026</span>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setLegalDoc('terms')}
              className="hover:text-white cursor-pointer"
            >
              Terms &amp; Conditions
            </button>
            <button
              type="button"
              onClick={() => setLegalDoc('privacy')}
              className="hover:text-white cursor-pointer"
            >
              Privacy Policy
            </button>
            <button
              type="button"
              onClick={onBackHome}
              className="hover:text-white cursor-pointer"
            >
              Home
            </button>
          </div>
        </div>
      </footer>

      {/* Make a Support Ticket Modal (matching image_2177c6d1.png) */}
      {showNewTicket && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateTicket}
            className="w-full max-w-md rounded-2xl border border-[#222822] bg-[#121412] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-white">
                  Make a support ticket
                </h2>
                <p className="text-[11px] text-[#8C968E] mt-0.5">
                  Select your issue below to continue
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowNewTicket(false)}
                className="text-[#8C968E] hover:text-white p-1 cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {ticketError && (
              <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-200">
                {ticketError}
              </div>
            )}

            <div className="space-y-2.5">
              {SUPPORT_TOPIC_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const active = selectedTopic === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSelectedTopic(opt.id)}
                    className={`w-full px-3.5 py-3 rounded-xl border flex items-center gap-3.5 text-left transition-all cursor-pointer ${
                      active
                        ? 'border-[#7CEB7E]/75 bg-[#1B1F1B]'
                        : 'border-[#232823] bg-[#191B19] hover:border-[#343E35]'
                    }`}
                  >
                    <div className="w-8 h-8 rounded-lg bg-[#1A2D1C] border border-[#2C4F30] flex items-center justify-center shrink-0">
                      <Icon className="w-4 h-4 text-[#7CEB7E]" />
                    </div>
                    <div>
                      <div className="text-xs font-semibold text-white">
                        {opt.title}
                      </div>
                      <div className="text-[11px] text-[#8C968E] mt-0.5">
                        {opt.subtitle}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {(selectedTopic === 'disputes' || selectedTopic === 'payment') && (
              <div>
                <input
                  type="text"
                  value={ticketDealCode}
                  onChange={(e) => setTicketDealCode(e.target.value)}
                  placeholder="Related Deal Code (Optional, e.g. SWF-123456)"
                  className="w-full rounded-xl bg-[#181A18] border border-[#242A24] px-3.5 py-2 text-xs font-mono text-white placeholder-[#6E7870] focus:outline-none focus:border-[#7CEB7E]"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <textarea
                rows={3}
                maxLength={1500}
                required
                value={ticketBody}
                onChange={(e) => setTicketBody(e.target.value)}
                placeholder="Add other information..."
                className="w-full rounded-xl bg-[#181A18] border border-[#242A24] px-3.5 py-2.5 text-xs text-white placeholder-[#6E7870] focus:outline-none focus:border-[#7CEB7E] resize-none"
              />
              <div className="text-right text-[10px] font-mono text-[#6E7870] tabular-nums">
                {ticketBody.length}/1500
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={submittingTicket}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#7CEB7E] hover:bg-[#91F393] text-[#051208] font-bold text-xs transition-colors cursor-pointer disabled:opacity-50"
              >
                <span>{submittingTicket ? 'Submitting...' : 'Make Request'}</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Fees Breakdown Modal */}
      {feesModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#222822] bg-[#0B0D0B] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">
                SWIFT Escrow Fees
              </h3>
              <button
                type="button"
                onClick={() => setFeesModalOpen(false)}
                className="text-xs text-[#8C968E] hover:text-white cursor-pointer"
              >
                Close
              </button>
            </div>
            <div className="space-y-2.5 text-xs text-[#A5AEA7]">
              <div className="rounded-lg border border-[#191E19] bg-[#070907] p-3 flex items-center justify-between">
                <span>Standard Crypto Escrow</span>
                <span className="font-mono font-semibold text-[#7CEB7E]">
                  0.5% (Flat Fee)
                </span>
              </div>
              <div className="rounded-lg border border-[#191E19] bg-[#070907] p-3 flex items-center justify-between">
                <span>Fee Payer Options</span>
                <span className="font-mono font-semibold text-[#7CEB7E]">
                  Sender · Receiver · Split (0.25%)
                </span>
              </div>
              <p className="text-[11px] text-[#6E7870] leading-relaxed">
                A flat 0.5% escrow fee applies to every deal. Both parties agree whether the Sender pays, Receiver pays, or both split it 0.25% each.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Legal Terms / Privacy Modal */}
      {legalDoc && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setLegalDoc(null)}
        >
          <div
            className="w-full max-w-2xl max-h-[85vh] flex flex-col rounded-2xl border border-[#1D251E] bg-[#0A0D0A] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-[#181E19] flex items-center justify-between">
              <h3 className="text-base font-bold text-white">
                {legalDoc === 'terms' ? 'SWIFT Terms of Service' : 'SWIFT Privacy Policy'}
              </h3>
              <button
                type="button"
                onClick={() => setLegalDoc(null)}
                className="text-xs text-[#8C968E] hover:text-white px-2.5 py-1 rounded bg-[#141814] border border-[#222923] cursor-pointer"
              >
                Close
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-6 sm:p-8">
              {legalDoc === 'terms' ? <TermsOfServiceContent /> : <PrivacyPolicyContent />}
            </div>
          </div>
        </div>
      )}

      {profileModalOpen && (
        <ProfileSettingsModal
          isOpen={profileModalOpen}
          initialTab={profileModalTab}
          user={user}
          deals={deals}
          prefs={prefs}
          onUpdatePrefs={setPrefs}
          onUserUpdated={onUserUpdated}
          onSignOut={onSignOut}
          onClose={() => setProfileModalOpen(false)}
        />
      )}

      {/* Real-time Notification Toast */}
      <AnimatePresence>
        {toastNotification && (
          <motion.div
            key={toastNotification.id}
            initial={{ opacity: 0, y: 20, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            transition={{ duration: 0.2 }}
            className="fixed bottom-5 right-5 z-50 w-80 sm:w-96 rounded-xl border border-[#1E251F] bg-[#0B0D0B]/95 backdrop-blur-md p-4 shadow-2xl"
          >
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-lg bg-[#7CEB7E]/10 border border-[#7CEB7E]/35 flex items-center justify-center shrink-0">
                <Bell className="w-4 h-4 text-[#7CEB7E]" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-white truncate">
                    {toastNotification.title}
                  </span>
                  <button
                    type="button"
                    onClick={() => setToastNotification(null)}
                    className="text-[#6E7870] hover:text-white cursor-pointer"
                    aria-label="Dismiss notification"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="text-[11px] text-[#8C968E] mt-1">
                  {toastNotification.body}
                </p>
                <div className="mt-2.5 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleOpenNotification(toastNotification)}
                    className="px-3 py-1 rounded-md bg-[#7CEB7E] text-[#051208] text-[11px] font-bold hover:bg-[#91F393] cursor-pointer"
                  >
                    {toastNotification.dealId
                      ? 'Open Deal'
                      : toastNotification.type === 'dm_request'
                        ? 'Open Chat'
                        : 'View'}
                  </button>
                  {toastNotification.dealCode && (
                    <span className="text-[10px] font-mono text-[#7CEB7E]">
                      {toastNotification.dealCode}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
