# Golden Germ Hunter — Firestore Security Specification (Phase 0)

## 1. Entities & Ownership Boundaries

1. **`/users/{userId}` (`UserProfile`)**
   - **Owner**: Only `request.auth.uid == userId` (or `isAdmin()`).
   - **Zero Secret Storage**: Never stores raw Bitget `apiKey`, `secretKey`, or `passphrase`. Only stores `bitgetConnected` boolean, `bitgetMaskedKey`, and `bitgetEnvironment`.
   - **Privilege Escalation Prevention**: `tier` is locked to `'FREE'` on self-creation and cannot be elevated by the owner on update (only `isAdmin()` can modify `tier`). No `role` or `isAdmin` field exists on user documents.

2. **`/users/{userId}/watchlists/{watchlistId}` (`WatchlistItem`)**
   - **Owner**: Strictly scoped to `request.auth.uid == userId`.
   - **Immutable Binding**: `userId` and `createdAt` cannot be modified after creation.

3. **`/users/{userId}/trades/{tradeId}` (`TradePnlRecord`)**
   - **Owner**: Strictly scoped to `request.auth.uid == userId`.
   - **Audit Integrity**: `userId`, `orderId`, `clientOid`, `symbol`, `side`, `price`, `size`, `totalUsd`, and `createdAt` are immutable once recorded; only `status`, `realizedPnlUsd`, `feesUsd` can be reconciled.

4. **`/admins/{userId}` (`AdminRecord`)**
   - **Access**: Read-only by the matching user (`isOwner(userId)`) or an existing admin; client writes permanently denied (`allow write: if false`).
   - **Bootstrap**: Verified primary admin email `thengigidavid@gmail.com` (`email_verified == true`).

5. **`/review_queue/{reviewId}` (`ReviewQueueItem`)**
   - **Read**: Authenticated users can inspect token discrepancy telemetry (public market/contract facts only; zero PII).
   - **Create**: Authenticated users can submit new discrepancy items only with `submittedBy == request.auth.uid` and `status == 'pending'`.
   - **Approve/Reject/Delete**: Strictly restricted to `isAdmin()`.

## 2. Adversarial "Dirty Dozen" Edge Cases Covered
- Missing or extra injected keys (`hasAll` + `hasOnly` enforced on every write).
- Type confusion (numbers bounded with `is number`, strings with `.size()` upper/lower limits, booleans checked with `is bool`).
- Negative or out-of-range prices, trade sizes, or scan counts rejected.
- Client-spoofed timestamps rejected (`createdAt == request.time`, `updatedAt == request.time`).
- Cross-user IDOR (`userId == request.auth.uid`) blocked on both path and payload fields.
- Malformed document IDs blocked (`isValidId` rejects `.` / `..` / `/` / oversized IDs).
