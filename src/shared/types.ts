import type { CoinId } from './coins.ts';

export type UserRole = 'user' | 'admin';

export interface PublicUser {
  id: string;
  username: string;
  email: string;
  displayName: string;
  avatarUrl: string | null;
  role: UserRole;
  createdAt: string;
  balances?: WalletBalances;
}

export interface DirectoryUser {
  id: string;
  username: string;
  usernameLower: string;
  avatarUrl: string | null;
  role: UserRole;
  createdAt: string;
}

export type DealStatus =
  | 'awaiting_counterparty'
  | 'awaiting_deposit'
  | 'funded'
  | 'disputed'
  | 'released'
  | 'refunded'
  | 'cancelled';

export type DealFundingSource = 'none' | 'wallet' | 'onchain' | 'admin';

export type DealDetailsCategory =
  | 'Roblox Limiteds'
  | 'CSGO Skins'
  | 'Ingame Items'
  | 'Currency Exchange'
  | 'Robux'
  | 'Other';

export type DealFeePayer = 'sender' | 'receiver' | 'split';

export interface Deal {
  id: string;
  dealCode: string;
  title: string;
  terms: string;
  dealCategory: DealDetailsCategory;
  coin: CoinId;
  amount: number;
  status: DealStatus;
  creatorId: string;
  creatorUsername: string;
  buyerId: string | null;
  buyerUsername: string | null;
  sellerId: string | null;
  sellerUsername: string | null;
  participantUids: string[];
  buyerConfirmed: boolean;
  sellerConfirmed: boolean;
  detailsBuyerConfirmed: boolean;
  detailsSellerConfirmed: boolean;
  feePayer: DealFeePayer | null;
  feeBuyerPick: DealFeePayer | null;
  feeSellerPick: DealFeePayer | null;
  feeBuyerConfirmed: boolean;
  feeSellerConfirmed: boolean;
  fundingSource: DealFundingSource;
  depositAddress: string;
  txHash: string | null;
  confirmedAmount: number | null;
  confirmations: number;
  disputeReason: string | null;
  disputedByUsername: string | null;
  resolutionNote: string | null;
  createdAt: string;
  updatedAt: string;
  fundedAt: string | null;
  completedAt: string | null;
  receiverPayoutAddress?: string | null;
}

export interface DealMessage {
  id: string;
  dealId: string;
  senderId: string;
  senderUsername: string;
  senderRole: UserRole;
  senderAvatar: string | null;
  body: string;
  isSystem: boolean;
  createdAt: string;
}

export type DmRequestStatus = 'none' | 'pending' | 'accepted' | 'declined';

export interface DmConversation {
  id: string;
  threadId: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  role: string;
  createdAt: string;
  lastMessageAt: string;
  lastMessageBody: string;
  requestStatus: DmRequestStatus;
  requesterId: string | null;
  recipientId: string | null;
}

export interface DirectMessage {
  id: string;
  threadId: string;
  senderId: string;
  senderUsername: string;
  senderAvatar: string | null;
  recipientId: string;
  recipientUsername: string;
  recipientAvatar: string | null;
  body: string;
  createdAt: string;
}

export type TicketCategory =
  | 'escrow_support'
  | 'deposit_verification'
  | 'dispute_escalation'
  | 'payout_issue';

export type TicketStatus = 'open' | 'in_progress' | 'resolved' | 'closed';

export interface Ticket {
  id: string;
  ticketCode: string;
  userId: string;
  username: string;
  subject: string;
  category: TicketCategory;
  priority: 'normal' | 'urgent';
  dealCode: string | null;
  status: TicketStatus;
  createdAt: string;
  updatedAt: string;
}

export interface TicketMessage {
  id: string;
  ticketId: string;
  senderId: string;
  senderUsername: string;
  senderRole: UserRole;
  body: string;
  createdAt: string;
}

export type PayoutStatus = 'pending' | 'approved' | 'rejected';

export interface PayoutRequest {
  id: string;
  requestCode: string;
  dealCode?: string | null;
  userId: string;
  username: string;
  coin: CoinId;
  amount: number;
  destinationAddress: string;
  status: PayoutStatus;
  walletDebited?: boolean;
  adminNote: string | null;
  createdAt: string;
  processedAt: string | null;
}

export type WalletBalances = Record<CoinId, number>;

export interface PendingCredit {
  id: string;
  usernameLower: string;
  coin: CoinId;
  amount: number;
  note: string;
  status: 'pending' | 'claimed';
  createdByUid: string;
  claimedByUid: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface WalletTransaction {
  id: string;
  userId: string;
  coin: CoinId;
  type:
    | 'deposit'
    | 'deal_wallet_fund'
    | 'deal_release'
    | 'deal_refund'
    | 'payout_debit'
    | 'payout_refund'
    | 'admin_adjustment';
  amount: number;
  txHash: string | null;
  referenceCode: string | null;
  note: string;
  createdAt: string;
}

export interface AdminStats {
  totalUsers: number;
  totalDeals: number;
  activeDeals: number;
  disputedDeals: number;
  releasedDeals: number;
  pendingPayouts: number;
  openTickets: number;
  totalVolumeByCoin: Record<CoinId, number>;
}

export type NotificationType =
  | 'deal_invite'
  | 'deal_joined'
  | 'deal_funded'
  | 'deal_disputed'
  | 'deal_released'
  | 'deal_closed'
  | 'dm_request'
  | 'payout_update';

export interface AppNotification {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  dealId: string | null;
  dealCode: string | null;
  actorUsername: string | null;
  isRead: boolean;
  createdAt: string;
}
