import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Clock,
  Copy,
  Handshake,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  RefreshCw,
  ShieldCheck,
  ShieldOff,
  Trash2,
  Users,
  Wallet,
} from 'lucide-react';
import {
  adminCloseDeal,
  adminDeleteDeal,
  adminDeletePendingCredit,
  adminMarkDealFunded,
  adminProcessPayout,
  adminResolveDeal,
  adminSetUserBalance,
  adminSetUserRole,
  deleteTicket,
  fetchAdminOverview,
  isMainAdminUser,
  replyToTicket,
  subscribeAllPayouts,
  subscribeTicketMessages,
  updateTicketStatus,
} from '../lib/store';
import { useLiveCoinPrices } from '../lib/prices';
import {
  COIN_LIST,
  SUPPORTED_COINS,
  formatDealAmountDisplay,
  type CoinId,
} from '../shared/coins';
import type {
  AdminStats,
  Deal,
  PayoutRequest,
  PendingCredit,
  PublicUser,
  Ticket,
  TicketMessage,
} from '../shared/types';
import { CoinLogo } from './CoinLogo';
import { DealRoom } from './DealRoom';
import { UserAvatar } from './UserAvatar';

type AdminTab = 'overview' | 'deals' | 'payouts' | 'tickets' | 'users';

interface AdminConsolePageProps {
  admin: PublicUser;
  onSignOut: () => void;
  onBackHome: () => void;
  onGoDashboard?: () => void;
}

export function AdminConsolePage({
  admin,
  onSignOut,
  onBackHome,
  onGoDashboard,
}: AdminConsolePageProps) {
  useLiveCoinPrices();
  const [tab, setTab] = useState<AdminTab>('overview');
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [deals, setDeals] = useState<Deal[]>([]);
  const [payouts, setPayouts] = useState<PayoutRequest[]>([]);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [users, setUsers] = useState<PublicUser[]>([]);
  const [pendingCredits, setPendingCredits] = useState<PendingCredit[]>([]);

  const [dealFilter, setDealFilter] = useState<string>('all');
  const [activeDealId, setActiveDealId] = useState<string | null>(null);
  const [dealActionFeedback, setDealActionFeedback] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);
  const [armedAction, setArmedAction] = useState<string | null>(null);
  const [deletingDealId, setDeletingDealId] = useState<string | null>(null);

  // Payout processing form state (no TXID required)
  const [selectedPayoutId, setSelectedPayoutId] = useState<string | null>(null);
  const [payoutNote, setPayoutNote] = useState('');
  const [payoutError, setPayoutError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Ticket thread state
  const [activeTicketId, setActiveTicketId] = useState<string | null>(null);
  const [ticketMessages, setTicketMessages] = useState<TicketMessage[]>([]);
  const [ticketReply, setTicketReply] = useState('');
  const [ticketFeedback, setTicketFeedback] = useState<string | null>(null);

  const activeTicket = useMemo(
    () => tickets.find((t) => t.id === activeTicketId) ?? null,
    [tickets, activeTicketId]
  );

  // Admin user wallet balance editor state
  const [userPickerFilter, setUserPickerFilter] = useState('');
  const [balanceUsername, setBalanceUsername] = useState('');
  const [balanceCoin, setBalanceCoin] = useState<CoinId>('USDT_BEP20');
  const [balanceAmount, setBalanceAmount] = useState('');
  const [balanceNote, setBalanceNote] = useState('');
  const [allowPendingIfMissing, setAllowPendingIfMissing] = useState(true);
  const [balanceFeedback, setBalanceFeedback] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);
  const [savingBalance, setSavingBalance] = useState(false);

  // Main admin role management state (@admin only)
  const isMainAdmin = isMainAdminUser(admin);
  const [roleUsername, setRoleUsername] = useState('');
  const [roleFeedback, setRoleFeedback] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);
  const [savingRoleUid, setSavingRoleUid] = useState<string | null>(null);

  const loadOverview = async () => {
    const res = await fetchAdminOverview();
    setStats(res.stats);
    setDeals(res.deals);
    setPayouts(res.payouts);
    setTickets(res.tickets);
    setUsers(res.users);
    setPendingCredits(res.pendingCredits);
  };

  useEffect(() => {
    loadOverview().catch(() => {});
    return subscribeAllPayouts(setPayouts);
  }, []);

  useEffect(() => {
    if (!activeTicketId) {
      setTicketMessages([]);
      return;
    }
    return subscribeTicketMessages(activeTicketId, setTicketMessages);
  }, [activeTicketId]);

  const copyText = (key: string, value: string) => {
    navigator.clipboard?.writeText(value);
    setCopiedId(key);
    setTimeout(() => setCopiedId(null), 1500);
  };

  const handleQuickMarkFunded = async (d: Deal) => {
    setDealActionFeedback(null);
    try {
      await adminMarkDealFunded(admin, d);
      await loadOverview();
      setDealActionFeedback({
        type: 'ok',
        text: `Deal ${d.dealCode} marked as funded — both parties now see that funds have arrived.`,
      });
    } catch (err) {
      setDealActionFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to mark funds arrived.',
      });
    }
  };

  const handleQuickReleaseDeal = async (d: Deal) => {
    const armKey = `release-${d.id}`;
    if (armedAction !== armKey) {
      setArmedAction(armKey);
      setTimeout(() => setArmedAction((cur) => (cur === armKey ? null : cur)), 5000);
      return;
    }
    setArmedAction(null);
    setDealActionFeedback(null);
    try {
      await adminResolveDeal(admin, d, { action: 'release_to_seller' });
      await loadOverview();
      setDealActionFeedback({
        type: 'ok',
        text: `Released ${d.confirmedAmount ?? d.amount} ${SUPPORTED_COINS[d.coin].symbol} from deal ${d.dealCode}.`,
      });
    } catch (err) {
      setDealActionFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to release funds.',
      });
    }
  };

  const handleQuickCloseDeal = async (d: Deal) => {
    const armKey = `close-${d.id}`;
    if (armedAction !== armKey) {
      setArmedAction(armKey);
      setTimeout(() => setArmedAction((cur) => (cur === armKey ? null : cur)), 5000);
      return;
    }
    setArmedAction(null);
    setDealActionFeedback(null);
    try {
      await adminCloseDeal(admin, d);
      await loadOverview();
      setDealActionFeedback({
        type: 'ok',
        text: `Deal ${d.dealCode} has been closed.`,
      });
    } catch (err) {
      setDealActionFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to close deal.',
      });
    }
  };

  const handleDeleteDeal = async (dealOrCode: Deal | string) => {
    const dealCode = typeof dealOrCode === 'string' ? dealOrCode : dealOrCode.dealCode;
    const dealId = typeof dealOrCode === 'string' ? dealOrCode : dealOrCode.id;
    const armKey = `delete-${dealId}`;
    if (armedAction !== armKey) {
      setArmedAction(armKey);
      setTimeout(() => setArmedAction((cur) => (cur === armKey ? null : cur)), 5000);
      return;
    }
    setArmedAction(null);
    setDealActionFeedback(null);
    setDeletingDealId(dealId);
    try {
      await adminDeleteDeal(dealId, dealCode);
      setDeals((prev) => prev.filter((item) => item.id !== dealId && item.dealCode !== dealCode));
      await loadOverview();
      setDealActionFeedback({
        type: 'ok',
        text: `Deal ${dealCode} deleted and volume deducted.`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to delete deal.';
      setDealActionFeedback({
        type: 'err',
        text: msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('insufficient')
          ? 'Permission denied deleting deal. Publish the updated Firestore rules in Firebase Console and try again.'
          : msg,
      });
    } finally {
      setDeletingDealId(null);
    }
  };

  const handleProcessPayout = async (
    payout: PayoutRequest,
    action: 'approve' | 'reject'
  ) => {
    setPayoutError(null);
    try {
      await adminProcessPayout(admin, payout, action, payoutNote);
      setSelectedPayoutId(null);
      setPayoutNote('');
      await loadOverview();
    } catch (err) {
      setPayoutError(err instanceof Error ? err.message : 'Failed to process payout.');
    }
  };

  const handleReplyTicket = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeTicket || !ticketReply.trim()) return;
    const body = ticketReply;
    setTicketReply('');
    await replyToTicket(activeTicket.id, admin, body);
    await loadOverview();
  };

  const handleUpdateTicketStatus = async (
    ticketId: string,
    status: Ticket['status']
  ) => {
    await updateTicketStatus(ticketId, status);
    await loadOverview();
  };

  const handleDeleteTicket = async (ticketId: string) => {
    const armKey = `delete-ticket-${ticketId}`;
    if (armedAction !== armKey) {
      setArmedAction(armKey);
      setTimeout(() => setArmedAction((cur) => (cur === armKey ? null : cur)), 5000);
      return;
    }
    setArmedAction(null);
    setTicketFeedback(null);
    try {
      await deleteTicket(ticketId);
      setActiveTicketId(null);
      await loadOverview();
    } catch (err) {
      setTicketFeedback(err instanceof Error ? err.message : 'Failed to delete ticket.');
    }
  };

  const handleSetUserBalance = async (e: FormEvent) => {
    e.preventDefault();
    if (!balanceUsername.trim() || balanceAmount.trim() === '' || savingBalance) return;
    setSavingBalance(true);
    setBalanceFeedback(null);
    try {
      const res = await adminSetUserBalance({
        adminUser: admin,
        targetUsername: balanceUsername.trim(),
        coin: balanceCoin,
        targetBalance: Number(balanceAmount),
        note: balanceNote.trim() || undefined,
        allowPendingIfMissing,
      });
      await loadOverview();
      setBalanceAmount('');
      setBalanceNote('');
      setBalanceFeedback({
        type: 'ok',
        text:
          res.mode === 'updated'
            ? `Set @${res.username} ${SUPPORTED_COINS[res.coin].symbol} (${SUPPORTED_COINS[res.coin].network}) balance to ${res.balance}.`
            : `Pre-assigned ${res.balance} ${SUPPORTED_COINS[res.coin].symbol} (${SUPPORTED_COINS[res.coin].network}) for @${res.username}. It will credit automatically as soon as @${res.username} signs up.`,
      });
    } catch (err) {
      setBalanceFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to update user balance.',
      });
    } finally {
      setSavingBalance(false);
    }
  };

  const handleRemovePendingCredit = async (credit: PendingCredit) => {
    setBalanceFeedback(null);
    try {
      await adminDeletePendingCredit(credit.id);
      await loadOverview();
      setBalanceFeedback({
        type: 'ok',
        text: `Removed pending credit for @${credit.usernameLower}.`,
      });
    } catch (err) {
      setBalanceFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not remove pending credit.',
      });
    }
  };

  const handleSetUserAdminRole = async (
    targetUsername: string,
    nextRole: 'admin' | 'user',
    rowKey?: string
  ) => {
    if (!isMainAdmin || !targetUsername.trim()) return;
    if (nextRole === 'user') {
      const armKey = `demote-${targetUsername.replace(/^@/, '').toLowerCase()}`;
      if (armedAction !== armKey) {
        setArmedAction(armKey);
        setTimeout(() => setArmedAction((cur) => (cur === armKey ? null : cur)), 5000);
        return;
      }
      setArmedAction(null);
    }

    setRoleFeedback(null);
    setSavingRoleUid(rowKey || 'form');
    try {
      const res = await adminSetUserRole({
        mainAdmin: admin,
        targetUsername: targetUsername.trim(),
        nextRole,
      });
      await loadOverview();
      if (!rowKey) setRoleUsername('');
      setRoleFeedback({
        type: 'ok',
        text:
          res.role === 'admin'
            ? `@${res.username} is now an Admin and can manage deals, disputes, payouts, and tickets (cannot promote/demote admins).`
            : `Removed admin privileges from @${res.username}.`,
      });
    } catch (err) {
      setRoleFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to update admin role.',
      });
    } finally {
      setSavingRoleUid(null);
    }
  };

  const filteredUsersForPicker = useMemo(() => {
    const q = userPickerFilter.trim().replace(/^@/, '').toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.username.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q)
    );
  }, [users, userPickerFilter]);

  const filteredDeals = deals.filter((d) =>
    dealFilter === 'all' ? true : d.status === dealFilter
  );

  const navItems: Array<{
    id: AdminTab;
    label: string;
    icon: typeof LayoutDashboard;
    count?: number;
  }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    {
      id: 'deals',
      label: 'All Deals & Disputes',
      icon: Handshake,
      count: stats?.disputedDeals || undefined,
    },
    {
      id: 'payouts',
      label: 'Payout Box',
      icon: Wallet,
      count: payouts.filter((p) => p.status === 'pending').length || undefined,
    },
    {
      id: 'tickets',
      label: 'Support Tickets',
      icon: LifeBuoy,
      count: stats?.openTickets || undefined,
    },
    { id: 'users', label: 'Users', icon: Users },
  ];

  return (
    <div className="min-h-screen bg-[#050505] text-[#F2F7F4] flex flex-col lg:flex-row">
      {/* Sidebar */}
      <aside className="lg:w-64 shrink-0 border-b lg:border-b-0 lg:border-r border-[#1A1A1A] bg-[#080808] flex flex-col justify-between">
        <div>
          <div className="h-16 px-5 border-b border-[#1A1A1A] flex items-center justify-between">
            <button
              type="button"
              onClick={onBackHome}
              className="text-base font-bold text-white tracking-tight hover:text-[#76E875] cursor-pointer"
            >
              Swift MM
            </button>
            <span className="px-2 py-0.5 rounded-full border border-[#242424] bg-[#0C0C0C] text-[11px] font-mono text-[#76E875]">
              {isMainAdmin ? 'Main Admin' : 'Deal Admin'}
            </span>
          </div>

          <nav className="p-3 flex lg:flex-col gap-1 overflow-x-auto">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setTab(item.id);
                    if (item.id !== 'deals') setActiveDealId(null);
                  }}
                  className={`flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#76E875]/12 text-[#76E875] border border-[#76E875]/35'
                      : 'text-[#8C9B8F] hover:text-white hover:bg-[#121212] border border-transparent'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <Icon className="w-4 h-4 shrink-0" />
                    {item.label}
                  </span>
                  {item.count !== undefined && (
                    <span className="px-1.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/35 font-mono text-[11px] text-amber-300 tabular-nums">
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="hidden lg:block p-4 border-t border-[#1A1A1A] space-y-2.5">
          <div className="flex items-center gap-3">
            <UserAvatar username={admin.username} isAdmin size="sm" />
            <div className="min-w-0">
              <div className="text-sm font-semibold text-white truncate">
                @{admin.username}
              </div>
              <div className="text-xs text-[#76E875]">
                {isMainAdmin ? 'Main Escrow Controller' : 'Deal & Ticket Admin'}
              </div>
            </div>
          </div>
          {onGoDashboard && (
            <button
              type="button"
              onClick={onGoDashboard}
              className="w-full py-2 rounded-xl bg-[#76E875] text-[#051308] text-xs font-semibold hover:bg-[#8AF089] transition-colors cursor-pointer"
            >
              Switch to Trading Dashboard
            </button>
          )}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onBackHome}
              className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 rounded-xl border border-[#242424] text-xs text-[#8C9B8F] hover:text-white cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Site
            </button>
            <button
              type="button"
              onClick={onSignOut}
              className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 rounded-xl border border-[#242424] text-xs text-[#8C9B8F] hover:text-red-300 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      </aside>

      {/* Main Viewport */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 px-6 border-b border-[#1A1A1A] bg-[#080808] flex items-center justify-between">
          <div className="text-sm font-medium text-[#8C9B8F]">
            Admin Console /{' '}
            <span className="text-white font-semibold">
              {navItems.find((n) => n.id === tab)?.label}
            </span>
          </div>
          <div className="flex items-center gap-3">
            {onGoDashboard && (
              <button
                type="button"
                onClick={onGoDashboard}
                className="lg:hidden px-3 py-1.5 rounded-xl bg-[#76E875] text-[#051308] text-xs font-semibold"
              >
                Trading Dashboard
              </button>
            )}
            <button
              type="button"
              onClick={() => loadOverview()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#1D3022] text-xs text-[#8C9B8F] hover:text-white cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh
            </button>
            <button
              type="button"
              onClick={onSignOut}
              className="lg:hidden px-3 py-1.5 rounded-xl border border-[#1D3022] text-xs text-[#8C9B8F]"
            >
              Sign Out
            </button>
          </div>
        </header>

        <main className="flex-1 p-6 max-w-6xl w-full mx-auto">
          {/* OVERVIEW TAB */}
          {tab === 'overview' && stats && (
            <div className="space-y-6">
              <div>
                <h1 className="text-2xl font-bold text-white">
                  Middleman Control Overview
                </h1>
                <p className="text-sm text-[#8C9B8F]">
                  Monitor active escrows, resolve raised disputes, and process user payout requests.
                </p>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
                <div className="rounded-2xl border border-[#1E1E1E] bg-[#0A0A0A] p-4">
                  <div className="text-xs text-[#8C9B8F]">Active Deals</div>
                  <div className="text-2xl font-bold text-white tabular-nums mt-1">
                    {stats.activeDeals}
                  </div>
                </div>
                <div className="rounded-2xl border border-amber-500/35 bg-[#120F08] p-4">
                  <div className="text-xs text-amber-300">Open Disputes</div>
                  <div className="text-2xl font-bold text-amber-200 tabular-nums mt-1">
                    {stats.disputedDeals}
                  </div>
                </div>
                <div className="rounded-2xl border border-[#76E875]/35 bg-[#0A0A0A] p-4">
                  <div className="text-xs text-[#76E875]">Pending Payouts</div>
                  <div className="text-2xl font-bold text-[#9BF39A] tabular-nums mt-1">
                    {payouts.filter((p) => p.status === 'pending').length}
                  </div>
                </div>
                <div className="rounded-2xl border border-[#1E1E1E] bg-[#0A0A0A] p-4">
                  <div className="text-xs text-[#8C9B8F]">Open Tickets</div>
                  <div className="text-2xl font-bold text-white tabular-nums mt-1">
                    {stats.openTickets}
                  </div>
                </div>
                <div className="rounded-2xl border border-[#1E1E1E] bg-[#0A0A0A] p-4">
                  <div className="text-xs text-[#8C9B8F]">Registered Users</div>
                  <div className="text-2xl font-bold text-white tabular-nums mt-1">
                    {stats.totalUsers}
                  </div>
                </div>
              </div>

              <div>
                <h2 className="text-sm font-semibold text-white mb-3">
                  Escrowed Volume by Asset
                </h2>
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {COIN_LIST.map((c) => (
                    <div
                      key={c.id}
                      className="rounded-2xl border border-[#1E1E1E] bg-[#0A0A0A] p-4 flex items-center justify-between"
                    >
                      <div className="flex items-center gap-3">
                        <CoinLogo coin={c.id} size={30} />
                        <div>
                          <div className="text-sm font-semibold text-white">
                            {c.name}
                          </div>
                          <div className="text-xs text-[#737373]">{c.network}</div>
                        </div>
                      </div>
                      <div className="font-mono tabular-nums text-base font-bold text-[#76E875]">
                        {stats.totalVolumeByCoin[c.id]} {c.symbol}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ALL DEALS & DISPUTES TAB */}
          {tab === 'deals' && (
            <>
              {activeDealId ? (
                <DealRoom
                  dealId={activeDealId}
                  currentUser={admin}
                  adminView
                  onBack={() => setActiveDealId(null)}
                  onDealUpdated={() => loadOverview()}
                />
              ) : (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <h1 className="text-2xl font-bold text-white">
                        All Deals &amp; Disputes
                      </h1>
                      <p className="text-sm text-[#8C9B8F]">
                        Inspect any escrow deal, join chat as Admin, release funds, or arbitrate disputes.
                      </p>
                    </div>

                    <div className="flex items-center gap-1 p-1 rounded-xl bg-[#0A0A0A] border border-[#1E1E1E] overflow-x-auto">
                      {[
                        { key: 'all', label: 'All' },
                        { key: 'disputed', label: 'Disputed' },
                        { key: 'funded', label: 'Funded' },
                        { key: 'awaiting_deposit', label: 'Awaiting Deposit' },
                        { key: 'awaiting_counterparty', label: 'Open Invite' },
                        { key: 'released', label: 'Released' },
                        { key: 'cancelled', label: 'Closed' },
                      ].map((f) => (
                        <button
                          key={f.key}
                          type="button"
                          onClick={() => setDealFilter(f.key)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer ${
                            dealFilter === f.key
                              ? 'bg-[#76E875] text-[#051308]'
                              : 'text-[#8C9B8F] hover:text-white'
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {dealActionFeedback && (
                    <div
                      className={`rounded-xl border px-4 py-3 text-xs ${
                        dealActionFeedback.type === 'ok'
                          ? 'border-[#76E875]/40 bg-[#76E875]/10 text-[#9BF39A]'
                          : 'border-red-500/40 bg-red-500/10 text-red-200'
                      }`}
                    >
                      {dealActionFeedback.text}
                    </div>
                  )}

                  {filteredDeals.length === 0 ? (
                    <div className="rounded-2xl border border-[#1E1E1E] bg-[#0A0A0A] p-10 text-center text-sm text-[#8C9B8F]">
                      No deals match this filter.
                    </div>
                  ) : (
                    <div className="rounded-2xl border border-[#1E1E1E] bg-[#0A0A0A] overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-[#1E1E1E] text-xs text-[#737373]">
                            <th className="py-3 px-4 font-medium">Deal</th>
                            <th className="py-3 px-4 font-medium">Asset</th>
                            <th className="py-3 px-4 font-medium text-right">Amount</th>
                            <th className="py-3 px-4 font-medium">Parties</th>
                            <th className="py-3 px-4 font-medium">Status</th>
                            <th className="py-3 px-4 font-medium text-right">Control</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#1A1A1A] text-sm">
                          {filteredDeals.map((d) => {
                            const c = SUPPORTED_COINS[d.coin];
                            return (
                              <tr key={d.id} className="hover:bg-[#121212]">
                                <td className="py-3.5 px-4">
                                  <div className="font-semibold text-white">
                                    {d.title}
                                  </div>
                                  <div className="text-xs font-mono text-[#76E875]">
                                    {d.dealCode}
                                  </div>
                                </td>
                                <td className="py-3.5 px-4">
                                  <div className="flex items-center gap-2">
                                    <CoinLogo coin={d.coin} size={22} />
                                    <span className="text-xs text-[#D1DBD5]">
                                      {c.symbol}
                                    </span>
                                  </div>
                                </td>
                                <td className="py-3.5 px-4 text-right font-mono tabular-nums text-white">
                                  {formatDealAmountDisplay(d.amount, d.coin)}
                                </td>
                                <td className="py-3.5 px-4 text-xs text-[#8C9B8F]">
                                  B: {d.buyerUsername ? `@${d.buyerUsername}` : '—'}
                                  <br />
                                  S: {d.sellerUsername ? `@${d.sellerUsername}` : '—'}
                                </td>
                                <td className="py-3.5 px-4 text-xs font-semibold">
                                  {d.status === 'disputed' ? (
                                    <span className="inline-flex items-center gap-1 text-amber-300">
                                      <AlertTriangle className="w-3.5 h-3.5" />
                                      disputed
                                    </span>
                                  ) : (
                                    <span
                                      className={
                                        d.status === 'released' || d.status === 'funded'
                                          ? 'text-[#76E875]'
                                          : 'text-[#8C9B8F]'
                                      }
                                    >
                                      {d.status.replace(/_/g, ' ')}
                                    </span>
                                  )}
                                </td>
                                <td className="py-3.5 px-4 text-right">
                                  <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                                    {(d.status === 'awaiting_counterparty' ||
                                      d.status === 'awaiting_deposit') && (
                                      <button
                                        type="button"
                                        onClick={() => handleQuickMarkFunded(d)}
                                        className="px-2.5 py-1.5 rounded-lg border border-[#76E875]/45 bg-[#76E875]/10 text-[#76E875] text-[11px] font-semibold hover:bg-[#76E875] hover:text-[#051308] cursor-pointer"
                                      >
                                        Mark Arrived
                                      </button>
                                    )}
                                    {!['released', 'refunded', 'cancelled'].includes(
                                      d.status
                                    ) &&
                                      d.sellerId && (
                                        <button
                                          type="button"
                                          onClick={() => handleQuickReleaseDeal(d)}
                                          className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer ${
                                            armedAction === `release-${d.id}`
                                              ? 'bg-[#76E875] text-[#051308]'
                                              : 'border border-[#1D3022] bg-[#060B08] text-[#76E875] hover:bg-[#76E875] hover:text-[#051308]'
                                          }`}
                                        >
                                          {armedAction === `release-${d.id}`
                                            ? 'Confirm Release'
                                            : 'Release'}
                                        </button>
                                      )}
                                    {!['released', 'refunded', 'cancelled'].includes(
                                      d.status
                                    ) && (
                                      <button
                                        type="button"
                                        onClick={() => handleQuickCloseDeal(d)}
                                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer ${
                                          armedAction === `close-${d.id}`
                                            ? 'bg-red-500 text-white'
                                            : 'border border-red-500/35 bg-red-500/10 text-red-200 hover:bg-red-500/20'
                                        }`}
                                      >
                                        {armedAction === `close-${d.id}`
                                          ? 'Confirm Close'
                                          : 'Close'}
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => setActiveDealId(d.dealCode)}
                                      className="px-3 py-1.5 rounded-lg bg-[#76E875] text-[#051308] text-xs font-semibold hover:bg-[#8AF089] cursor-pointer"
                                    >
                                      Manage
                                    </button>
                                    <button
                                      type="button"
                                      disabled={deletingDealId === d.id}
                                      onClick={() => handleDeleteDeal(d)}
                                      title="Delete Deal & Deduct Volume"
                                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer disabled:opacity-50 ${
                                        armedAction === `delete-${d.id}`
                                          ? 'bg-red-500 text-white'
                                          : 'border border-red-500/30 bg-red-500/10 text-red-400 hover:bg-red-500/20'
                                      }`}
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                      {deletingDealId === d.id
                                        ? 'Deleting...'
                                        : armedAction === `delete-${d.id}`
                                          ? 'Confirm Delete'
                                          : 'Delete'}
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {/* PAYOUT BOX TAB (NO TXID REQUIRED) */}
          {tab === 'payouts' && (
            <div className="space-y-6">
              <div>
                <h1 className="text-2xl font-bold text-white">
                  Admin Payout Requests Box
                </h1>
                <p className="text-sm text-[#8C9B8F]">
                  Review user withdrawal requests, send funds to their destination wallet, and mark them paid or reject &amp; refund.
                </p>
              </div>

              {payoutError && (
                <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
                  {payoutError}
                </div>
              )}

              {payouts.length === 0 ? (
                <div className="rounded-2xl border border-[#1E1E1E] bg-[#0A0A0A] p-10 text-center text-sm text-[#8C9B8F]">
                  No payout requests received yet.
                </div>
              ) : (
                <div className="space-y-4">
                  {payouts.map((p) => {
                    const c = SUPPORTED_COINS[p.coin];
                    const isEditing = selectedPayoutId === p.id;
                    return (
                      <div
                        key={p.id}
                        className="rounded-2xl border border-[#1E1E1E] bg-[#0A0A0A] p-5 space-y-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-4">
                          <div className="flex items-center gap-3.5">
                            <CoinLogo coin={p.coin} size={34} />
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono text-sm font-bold text-white tabular-nums">
                                  {p.amount} {c.symbol}
                                </span>
                                <span className="text-xs font-mono text-[#76E875]">
                                  {p.requestCode}
                                </span>
                                {p.dealCode && (
                                  <span className="text-xs font-mono text-[#C5D0C7]">
                                    · Deal {p.dealCode}
                                  </span>
                                )}
                                <span className="text-xs text-[#8C9B8F]">
                                  by @{p.username}
                                </span>
                              </div>
                              <div className="text-xs text-[#737373] mt-0.5">
                                {c.network} · Requested {p.createdAt}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-3">
                            <span
                              className={`text-xs font-semibold ${
                                p.status === 'approved'
                                  ? 'text-[#76E875]'
                                  : p.status === 'rejected'
                                    ? 'text-red-300'
                                    : 'text-amber-300'
                              }`}
                            >
                              {p.status.toUpperCase()}
                            </span>
                            {p.status === 'pending' && (
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedPayoutId(isEditing ? null : p.id);
                                  setPayoutNote('');
                                  setPayoutError(null);
                                }}
                                className="px-3.5 py-1.5 rounded-xl bg-[#76E875] text-[#051308] text-xs font-semibold hover:bg-[#8AF089] cursor-pointer"
                              >
                                {isEditing ? 'Close' : 'Process Payout'}
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="rounded-xl bg-[#080808] border border-[#1E1E1E] p-3 flex items-center justify-between gap-2">
                          <div>
                            <div className="text-[11px] text-[#737373]">
                              Destination Address
                            </div>
                            <code className="text-xs font-mono text-[#76E875] break-all">
                              {p.destinationAddress}
                            </code>
                          </div>
                          <button
                            type="button"
                            onClick={() => copyText(`p-${p.id}`, p.destinationAddress)}
                            className="p-2 rounded hover:bg-[#161616] text-[#8C9B8F] hover:text-white shrink-0 cursor-pointer"
                          >
                            {copiedId === `p-${p.id}` ? (
                              <Check className="w-4 h-4 text-[#76E875]" />
                            ) : (
                              <Copy className="w-4 h-4" />
                            )}
                          </button>
                        </div>

                        {p.adminNote && p.status !== 'pending' && (
                          <div className="text-xs text-[#8C9B8F]">
                            Note: {p.adminNote}
                          </div>
                        )}

                        {isEditing && p.status === 'pending' && (
                          <div className="pt-2 border-t border-[#1E1E1E] space-y-3">
                            <input
                              type="text"
                              value={payoutNote}
                              onChange={(e) => setPayoutNote(e.target.value)}
                              placeholder="Admin note (optional)..."
                              className="w-full rounded-xl bg-[#080808] border border-[#242424] px-3 py-2 text-xs text-white focus:outline-none focus:border-[#76E875]"
                            />
                            <div className="flex flex-wrap items-center gap-3">
                              <button
                                type="button"
                                onClick={() => handleProcessPayout(p, 'approve')}
                                className="px-4 py-2 rounded-xl bg-[#76E875] text-[#051308] text-xs font-semibold hover:bg-[#8AF089] cursor-pointer"
                              >
                                Approve &amp; Mark Paid
                              </button>
                              <button
                                type="button"
                                onClick={() => handleProcessPayout(p, 'reject')}
                                className="px-4 py-2 rounded-xl border border-red-500/40 bg-red-500/10 text-red-200 text-xs font-semibold hover:bg-red-500/20 cursor-pointer"
                              >
                                Reject &amp; Refund Wallet
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* SUPPORT TICKETS TAB */}
          {tab === 'tickets' && (
            <div className="space-y-6">
              <div>
                <h1 className="text-2xl font-bold text-white">Support Tickets</h1>
                <p className="text-sm text-[#8C9B8F]">
                  Respond to user tickets and update resolution statuses.
                </p>
              </div>

              <div className="grid lg:grid-cols-12 gap-6">
                <div className="lg:col-span-5 rounded-2xl border border-[#1E1E1E] bg-[#0A0A0A] divide-y divide-[#1A1A1A] overflow-hidden">
                  {tickets.length === 0 ? (
                    <div className="p-8 text-center text-sm text-[#8C9B8F]">
                      No tickets submitted.
                    </div>
                  ) : (
                    tickets.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setActiveTicketId(t.id)}
                        className={`w-full text-left p-4 hover:bg-[#121212] cursor-pointer ${
                          activeTicket?.id === t.id ? 'bg-[#161616]' : ''
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-mono text-[#76E875]">
                            {t.ticketCode} · @{t.username}
                          </span>
                          <span className="text-[#8C9B8F]">
                            {t.status.replace(/_/g, ' ')}
                          </span>
                        </div>
                        <div className="text-sm font-semibold text-white mt-1">
                          {t.subject}
                        </div>
                        <div className="text-xs text-[#737373] mt-0.5">
                          {t.category.replace(/_/g, ' ')} · {t.priority}
                        </div>
                      </button>
                    ))
                  )}
                </div>

                <div className="lg:col-span-7 rounded-2xl border border-[#1E1E1E] bg-[#0A0A0A] flex flex-col min-h-[420px]">
                  {activeTicket ? (
                    <>
                      <div className="p-4 border-b border-[#1E1E1E] flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <div className="text-sm font-semibold text-white">
                            {activeTicket.subject}
                          </div>
                          <div className="text-xs text-[#8C9B8F] font-mono">
                            {activeTicket.ticketCode} · @{activeTicket.username}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <select
                            value={activeTicket.status}
                            onChange={(e) =>
                              handleUpdateTicketStatus(
                                activeTicket.id,
                                e.target.value as Ticket['status']
                              )
                            }
                            className="rounded-xl bg-[#080808] border border-[#242424] px-2.5 py-1.5 text-xs text-white"
                          >
                            <option value="open">Open</option>
                            <option value="in_progress">In Progress</option>
                            <option value="resolved">Resolved</option>
                            <option value="closed">Closed</option>
                          </select>
                          <button
                            type="button"
                            onClick={() => handleDeleteTicket(activeTicket.id)}
                            title="Delete Ticket"
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
                              armedAction === `delete-ticket-${activeTicket.id}`
                                ? 'bg-red-500 text-white'
                                : 'bg-red-500/10 border border-red-500/30 text-red-400 hover:bg-red-500/20'
                            }`}
                          >
                            <Trash2 className="w-4 h-4" />
                            {armedAction === `delete-ticket-${activeTicket.id}` ? 'Confirm Delete' : 'Delete'}
                          </button>
                        </div>
                      </div>
                      {ticketFeedback && (
                        <div className="mx-4 mt-3 rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-200">
                          {ticketFeedback}
                        </div>
                      )}
                      <div className="flex-1 p-4 space-y-3 overflow-y-auto max-h-96">
                        {ticketMessages.map((m) => (
                          <div
                            key={m.id}
                            className={`rounded-xl border p-3 text-sm ${
                              m.senderRole === 'admin'
                                ? 'bg-[#76E875]/10 border-[#76E875]/35 text-[#F2F7F4]'
                                : 'bg-[#080808] border-[#1E1E1E] text-[#D7E0DB]'
                            }`}
                          >
                            <div className="text-xs text-[#737373] mb-1 font-mono">
                              @{m.senderUsername} · {m.createdAt}
                            </div>
                            <p className="whitespace-pre-wrap">{m.body}</p>
                          </div>
                        ))}
                      </div>
                      <form
                        onSubmit={handleReplyTicket}
                        className="p-3.5 border-t border-[#1E1E1E] flex items-center gap-2"
                      >
                        <input
                          type="text"
                          value={ticketReply}
                          onChange={(e) => setTicketReply(e.target.value)}
                          placeholder="Reply as Swift MM Admin..."
                          className="flex-1 rounded-xl bg-[#080808] border border-[#242424] px-3.5 py-2 text-sm text-white focus:outline-none focus:border-[#76E875]"
                        />
                        <button
                          type="submit"
                          className="px-4 py-2 rounded-xl bg-[#76E875] text-[#051308] font-semibold text-sm hover:bg-[#8AF089] cursor-pointer"
                        >
                          Send Reply
                        </button>
                      </form>
                    </>
                  ) : (
                    <div className="flex-1 flex items-center justify-center p-8 text-sm text-[#737373]">
                      Select a ticket on the left to inspect and reply.
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* USERS DIRECTORY & BALANCE CONTROL TAB */}
          {tab === 'users' && (
            <div className="space-y-5">
              <div>
                <h1 className="text-2xl font-bold text-white">
                  Registered Users &amp; Balances
                </h1>
                <p className="text-sm text-[#8C9B8F]">
                  Adjust any registered user&apos;s balance immediately, or pre-assign a pending balance for a @username before they sign up.
                </p>
              </div>

              {isMainAdmin && (
                <div className="rounded-2xl border border-[#76E875]/30 bg-[#0A0A0A] p-5 space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-semibold text-white flex items-center gap-2">
                        <ShieldCheck className="w-4 h-4 text-[#76E875]" />
                        Admin Role Management (Main Admin Only)
                      </div>
                      <p className="text-xs text-[#8C9B8F] mt-0.5">
                        Grant Deal Admin access to any registered user so they can control deals, disputes, payouts, and tickets. Sub-admins cannot promote or demote admins.
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded-full border border-[#242424] bg-[#080808] text-[11px] font-mono text-[#76E875]">
                      {users.filter((u) => u.role === 'admin').length} Admin(s)
                    </span>
                  </div>

                  {roleFeedback && (
                    <div
                      className={`rounded-xl border px-3.5 py-2.5 text-xs ${
                        roleFeedback.type === 'ok'
                          ? 'border-[#76E875]/40 bg-[#76E875]/10 text-[#9BF39A]'
                          : 'border-red-500/40 bg-red-500/10 text-red-200'
                      }`}
                    >
                      {roleFeedback.text}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2.5">
                    <input
                      type="text"
                      value={roleUsername}
                      onChange={(e) => setRoleUsername(e.target.value)}
                      placeholder="@username to promote"
                      className="flex-1 min-w-[200px] rounded-xl bg-[#080808] border border-[#242424] px-3 py-2 text-xs font-mono text-white placeholder-[#5A655D] focus:outline-none focus:border-[#76E875]"
                    />
                    <select
                      value=""
                      onChange={(e) => {
                        if (e.target.value) setRoleUsername(e.target.value);
                      }}
                      className="rounded-xl bg-[#080808] border border-[#242424] px-2.5 py-2 text-xs text-[#D1DBD5] focus:outline-none focus:border-[#76E875]"
                    >
                      <option value="">Pick user...</option>
                      {users
                        .filter((u) => !isMainAdminUser(u))
                        .map((u) => (
                          <option key={u.id} value={`@${u.username}`}>
                            @{u.username} ({u.role === 'admin' ? 'Deal Admin' : 'user'})
                          </option>
                        ))}
                    </select>
                    <button
                      type="button"
                      disabled={savingRoleUid !== null || !roleUsername.trim()}
                      onClick={() => handleSetUserAdminRole(roleUsername, 'admin')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#76E875] text-[#051308] font-semibold text-xs hover:bg-[#8AF089] disabled:opacity-50 cursor-pointer"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      {savingRoleUid === 'form' ? 'Updating...' : 'Make Admin'}
                    </button>
                  </div>
                </div>
              )}

              <form
                onSubmit={handleSetUserBalance}
                className="rounded-2xl border border-[#1E1E1E] bg-[#0A0A0A] p-5 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="text-sm font-semibold text-white">
                    Set User Wallet Balance
                  </div>

                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={userPickerFilter}
                      onChange={(e) => setUserPickerFilter(e.target.value)}
                      placeholder="Filter registered users..."
                      className="rounded-xl bg-[#080808] border border-[#242424] px-2.5 py-1.5 text-xs text-white placeholder-[#5A655D] focus:outline-none focus:border-[#76E875]"
                    />
                    <select
                      value=""
                      onChange={(e) => {
                        if (e.target.value) setBalanceUsername(e.target.value);
                      }}
                      className="rounded-xl bg-[#080808] border border-[#242424] px-2.5 py-1.5 text-xs text-[#D1DBD5] focus:outline-none focus:border-[#76E875]"
                    >
                      <option value="">Pick registered user ({filteredUsersForPicker.length})</option>
                      {filteredUsersForPicker.map((u) => (
                        <option key={u.id} value={`@${u.username}`}>
                          @{u.username} ({u.balances?.[balanceCoin] ?? 0} {SUPPORTED_COINS[balanceCoin].symbol})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {balanceFeedback && (
                  <div
                    className={`rounded-xl border px-3.5 py-2.5 text-xs ${
                      balanceFeedback.type === 'ok'
                        ? 'border-[#76E875]/40 bg-[#76E875]/10 text-[#9BF39A]'
                        : 'border-red-500/40 bg-red-500/10 text-red-200'
                    }`}
                  >
                    {balanceFeedback.text}
                  </div>
                )}

                <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <input
                    type="text"
                    required
                    value={balanceUsername}
                    onChange={(e) => setBalanceUsername(e.target.value)}
                    placeholder="@username (e.g. btc)"
                    className="rounded-xl bg-[#080808] border border-[#242424] px-3 py-2 text-xs font-mono text-white placeholder-[#5A655D] focus:outline-none focus:border-[#76E875]"
                  />
                  <select
                    value={balanceCoin}
                    onChange={(e) => setBalanceCoin(e.target.value as CoinId)}
                    className="rounded-xl bg-[#080808] border border-[#242424] px-3 py-2 text-xs text-white focus:outline-none focus:border-[#76E875]"
                  >
                    {COIN_LIST.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.symbol} · {c.network}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    required
                    value={balanceAmount}
                    onChange={(e) => setBalanceAmount(e.target.value)}
                    placeholder="New balance (e.g. 1)"
                    className="rounded-xl bg-[#080808] border border-[#242424] px-3 py-2 text-xs font-mono text-white placeholder-[#5A655D] focus:outline-none focus:border-[#76E875]"
                  />
                  <button
                    type="submit"
                    disabled={savingBalance}
                    className="px-4 py-2 rounded-xl bg-[#76E875] text-[#051308] font-semibold text-xs hover:bg-[#8AF089] disabled:opacity-50 cursor-pointer"
                  >
                    {savingBalance ? 'Saving...' : 'Set Balance'}
                  </button>
                </div>

                <div className="grid sm:grid-cols-2 gap-3 items-center">
                  <input
                    type="text"
                    value={balanceNote}
                    onChange={(e) => setBalanceNote(e.target.value)}
                    placeholder="Optional ledger note..."
                    className="w-full rounded-xl bg-[#080808] border border-[#242424] px-3 py-2 text-xs text-white placeholder-[#5A655D] focus:outline-none focus:border-[#76E875]"
                  />
                  <label className="inline-flex items-center gap-2 text-xs text-[#8C9B8F] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={allowPendingIfMissing}
                      onChange={(e) => setAllowPendingIfMissing(e.target.checked)}
                      className="accent-[#76E875] rounded"
                    />
                    Pre-assign as pending balance if @username hasn&apos;t signed up yet
                  </label>
                </div>
              </form>

              {pendingCredits.length > 0 && (
                <div className="rounded-2xl border border-[#1E1E1E] bg-[#0A0A0A] p-4 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#76E875]">
                    <Clock className="w-3.5 h-3.5" />
                    Pending Pre-Assigned Balances (Auto-credited on signup)
                  </div>
                  <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {pendingCredits.map((credit) => {
                      const c = SUPPORTED_COINS[credit.coin];
                      return (
                        <div
                          key={credit.id}
                          className="rounded-xl border border-[#1E1E1E] bg-[#080808] p-3 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-mono font-bold text-white truncate">
                              @{credit.usernameLower} · {credit.amount} {c.symbol}
                            </div>
                            <div className="text-[11px] text-[#737373] truncate">
                              {c.network}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemovePendingCredit(credit)}
                            title="Delete pending credit"
                            className="p-1.5 rounded hover:bg-[#161616] text-[#737373] hover:text-red-300 cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="rounded-2xl border border-[#1E1E1E] bg-[#0A0A0A] overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#1E1E1E] text-xs text-[#737373]">
                      <th className="py-3 px-4 font-medium">User</th>
                      <th className="py-3 px-4 font-medium">Email</th>
                      <th className="py-3 px-4 font-medium">Role</th>
                      <th className="py-3 px-4 font-medium">Balances</th>
                      <th className="py-3 px-4 font-medium">Joined</th>
                      <th className="py-3 px-4 font-medium text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1A1A1A] text-sm">
                    {users.length === 0 ? (
                      <tr>
                        <td
                          colSpan={6}
                          className="py-8 text-center text-xs text-[#737373]"
                        >
                          No users registered yet.
                        </td>
                      </tr>
                    ) : (
                      users.map((u) => {
                        const nonZero = COIN_LIST.filter(
                          (c) => (u.balances?.[c.id] ?? 0) > 0
                        );
                        return (
                          <tr key={u.id} className="hover:bg-[#121212]">
                            <td className="py-3 px-4">
                              <div className="flex items-center gap-3">
                                <UserAvatar
                                  username={u.username}
                                  avatarUrl={u.avatarUrl}
                                  size="sm"
                                  isAdmin={u.role === 'admin'}
                                />
                                <div>
                                  <div className="font-semibold text-white">
                                    {u.displayName}
                                  </div>
                                  <div className="text-xs font-mono text-[#76E875]">
                                    @{u.username}
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="py-3 px-4 text-xs text-[#8C9B8F]">
                              {u.email}
                            </td>
                            <td className="py-3 px-4 text-xs font-mono">
                              {isMainAdminUser(u) ? (
                                <span className="text-[#76E875] font-semibold">
                                  main admin
                                </span>
                              ) : u.role === 'admin' ? (
                                <span className="text-emerald-300 font-semibold">
                                  deal admin
                                </span>
                              ) : (
                                <span className="text-[#8C9B8F]">user</span>
                              )}
                            </td>
                            <td className="py-3 px-4 text-xs font-mono text-[#D1DBD5] tabular-nums">
                              {nonZero.length === 0 ? (
                                <span className="text-[#737373]">0.00</span>
                              ) : (
                                <div className="flex flex-wrap gap-1.5">
                                  {nonZero.map((c) => (
                                    <span
                                      key={c.id}
                                      className="px-2 py-0.5 rounded-md border border-[#242424] bg-[#080808] text-[11px] text-[#76E875]"
                                    >
                                      {u.balances?.[c.id]} {c.symbol}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-4 text-xs font-mono text-[#737373]">
                              {u.createdAt}
                            </td>
                            <td className="py-3 px-4 text-right">
                              <div className="inline-flex items-center justify-end gap-1.5">
                                {isMainAdmin && !isMainAdminUser(u) && (
                                  u.role === 'admin' ? (
                                    <button
                                      type="button"
                                      disabled={savingRoleUid === u.id}
                                      onClick={() =>
                                        handleSetUserAdminRole(u.username, 'user', u.id)
                                      }
                                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50 ${
                                        armedAction === `demote-${u.username.toLowerCase()}`
                                          ? 'bg-red-500 text-white'
                                          : 'border border-red-500/40 bg-red-500/10 text-red-200 hover:bg-red-500/20'
                                      }`}
                                    >
                                      <ShieldOff className="w-3.5 h-3.5" />
                                      {armedAction === `demote-${u.username.toLowerCase()}`
                                        ? 'Confirm Remove'
                                        : 'Remove Admin'}
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      disabled={savingRoleUid === u.id}
                                      onClick={() =>
                                        handleSetUserAdminRole(u.username, 'admin', u.id)
                                      }
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#76E875]/45 bg-[#76E875]/10 text-[#76E875] text-xs font-semibold hover:bg-[#76E875] hover:text-[#051308] cursor-pointer disabled:opacity-50"
                                    >
                                      <ShieldCheck className="w-3.5 h-3.5" />
                                      {savingRoleUid === u.id ? 'Saving...' : 'Make Admin'}
                                    </button>
                                  )
                                )}
                                <button
                                  type="button"
                                  onClick={() => setBalanceUsername(`@${u.username}`)}
                                  className="px-2.5 py-1.5 rounded-lg border border-[#76E875]/45 bg-[#76E875]/10 text-[#76E875] text-xs font-semibold hover:bg-[#76E875] hover:text-[#051308] cursor-pointer"
                                >
                                  Edit Balance
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
