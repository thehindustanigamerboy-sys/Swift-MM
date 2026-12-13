# Swift MM Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. **PII Isolation**: User email addresses reside strictly inside `/users/{uid}`, readable only by the owner (`uid`) or verified Admin (`isAdmin()`). Public trader lookup uses `/userDirectory/{usernameLower}` with zero PII.
2. **No Self-Promoted Roles**: A user creating `/users/{uid}` cannot assign `role: 'admin'` unless their verified auth email matches the bootstrapped admin email (`thehindustanigamerboy@gmail.com`). Users cannot mutate their own `role`.
3. **Atomic Wallet Integrity**: A non-admin user can only update `/wallets/{uid}` via an atomic transaction paired with either:
   - claiming a matching `pendingCredits` document on registration (`pending_claim`),
   - claiming a unique `verifiedTransactions` deposit (`wallet_deposit`),
   - submitting a matching `pending` `payoutRequests` document (`payout_debit`),
   - funding an `awaiting_deposit` deal as `buyerUid` (`deal_wallet_fund`), or
   - as a Buyer releasing a `funded` deal to `sellerUid` (`deal_release`).
4. **Master Gate on Subcollections**: Access to `/deals/{dealCode}/messages`, `/dmThreads/{threadId}/messages`, and `/tickets/{ticketId}/messages` requires membership or ownership on the parent document (or `isAdmin()`).
5. **Terminal State Locking**: Deals in `released`, `refunded`, or `cancelled` states and payout requests in `approved` or `rejected` states are immutable to standard users (and payouts are immutable once processed).
6. **Temporal Integrity**: All `createdAt`, `updatedAt`, and `verifiedAt` timestamps must match `request.time`.

## 2. Dirty Dozen Security Test Payloads
1. **Self-Admin Escalation**: Creating `/users/attacker` with `role: 'admin'` by non-admin email -> DENIED.
2. **PII Read Leak**: `get` on `/users/victimUid` by another authenticated user -> DENIED.
3. **Arbitrary Wallet Credit**: Updating `/wallets/attackerUid` balance from `0` to `500` without an accompanying atomic deal/deposit/pending-credit proof -> DENIED.
4. **Negative Wallet Overdraft**: Updating `/wallets/attackerUid` balance below `0` -> DENIED.
5. **TXID Replay**: Creating `/verifiedTransactions/0xabc` when it already exists -> DENIED.
6. **Unconfirmed Role Wallet Fund**: Moving deal from `awaiting_deposit` to `funded` via wallet when `buyerConfirmed == false || sellerConfirmed == false` -> DENIED.
7. **Post-Release Deal Tampering**: Updating `/deals/SWF-123` after `status == 'released'` as Buyer or Seller -> DENIED.
8. **Shadow Field Injection**: Updating `/deals/SWF-123` with an extra undeclared property `bypassEscrow: true` -> DENIED.
9. **Path ID Poisoning**: Creating `/deals/../../evil` or 500-char ID -> DENIED (`isValidId`).
10. **Deal Chat Eavesdropping**: Listing `/deals/SWF-123/messages` by non-participant user -> DENIED.
11. **Unaccepted DM Messaging**: Posting into `/dmThreads/{id}/messages` while thread `status != 'accepted'` -> DENIED.
12. **Payout Self-Approval**: User updating `/payoutRequests/{id}` to `status: 'approved'` -> DENIED.
