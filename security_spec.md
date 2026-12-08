# Firestore Security Specification — Sajjad Zarif Group Ticketing Portal

## 1. Core Data Invariants
1. **Master Gate & Role Integrity:** Only `super_admin` (`arfatkhan0036@gmail.com` with verified email or explicitly assigned `super_admin` in `/users/{uid}`) can elevate roles or modify `staff_permissions`. Self-registration (`create` on `/users/{uid}` and `/agencies/{agencyId}`) strictly enforces `role == 'agent'`, `status == 'pending'`, and `credit_limit == 0`.
2. **Agent Approval & Ownership Gate:** An agent cannot create a booking unless their `/users/{uid}` is active and their linked `/agencies/{agencyId}` has `status == 'approved'`.
3. **Price & Seat Integrity:** Booking creation strictly validates that `booking_status == 'pending'`, `payment_status == 'unpaid'`, `amount_paid == 0`, `remaining_balance == total_fare`, and unit fares match the authoritative `/flights/{flightId}` document in Firestore. Seat updates by agents are restricted strictly to seat decrements inside a booking transaction (`available_seats < existing().available_seats && available_seats >= 0`).
4. **Admin-Only State Transitions & Finance:** Confirming, cancelling, expiring, or ticketing bookings, uploading ticket documents, recording payments, adjusting credit limits, and modifying airline/group/flight fares are strictly restricted to authorized admins.
5. **PII Isolation:** `/users/{uid}`, `/agencies/{agencyId}`, `/booking_passengers/{passengerId}`, `/bookings/{bookingId}`, `/payments/{paymentId}`, and `/agent_ledger/{entryId}` are readable only by the owning agent (`agent_id == request.auth.uid` / `owner_uid == request.auth.uid`) or verified admins.
6. **Temporal Integrity:** All `created_at` and `updated_at` ServerTimestamp fields (`created_ts`, `updated_ts`) enforced via `request.time`, with `created_at` immutable on update.
7. **Default Deny & Immutable Logs:** Root catch-all `{document=**}` denies all reads/writes by default. Audit logs and status history cannot be modified or deleted by agents.

## 2. The "Dirty Dozen" Attack Payloads (All Must Yield `PERMISSION_DENIED`)
1. **Unauthenticated Read Scrape:** Anonymous user attempts `getDocs(collection(db, 'bookings'))` or `getDoc(doc(db, 'booking_passengers', 'pax-1'))`.
2. **Self-Role Escalation on Registration:** New user writes `/users/{uid}` with `{ role: 'super_admin', is_active: true }`.
3. **Self-Approval on Agency Registration:** New user writes `/agencies/{uid}` with `{ status: 'approved', credit_limit: 9999999 }`.
4. **Ghost Field Shadow Update on User Profile:** Agent updates `/users/{uid}` with `{ full_name: 'Valid Name', role: 'staff_admin' }` or `{ is_verified_override: true }`.
5. **Pending Agent Booking Attempt:** Agent whose agency has `status: 'pending'` or `suspended` attempts `create` on `/bookings/{bookingId}`.
6. **Fare Manipulation Attack:** Approved agent submits `/bookings/{bookingId}` with `unit_adult_fare: 1` and `total_fare: 1` when `/flights/{flightId}.adult_fare` is `168500`.
7. **Self-Confirmation / Payment Spoofing:** Agent submits `/bookings/{bookingId}` with `booking_status: 'confirmed'` or `payment_status: 'paid'`, `amount_paid: 168500`.
8. **Cross-Agency Booking / Passport Snooping:** Agent A attempts `get` or `list` on Agent B's `/bookings/{bId}` or `/booking_passengers/{pId}` where `agent_id != request.auth.uid`.
9. **Agent Seat Inflation / Fare Tampering on Inventory:** Agent attempts `update` on `/flights/{flightId}` increasing `available_seats` or changing `adult_fare`.
10. **Agent Payment / Ledger Forgery:** Agent attempts `create` or `update` on `/payments/{paymentId}` or `/agent_ledger/{entryId}`.
11. **Agent Audit Log Tampering:** Agent attempts `update` or `delete` on `/audit_logs/{logId}` or `/booking_status_history/{histId}`.
12. **Path ID Poisoning:** Attacker attempts to write `/bookings/../../evil$id` or an ID exceeding 128 characters.
