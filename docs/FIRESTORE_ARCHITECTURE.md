# SAJJAD ZARIF GROUP TICKETING PORTAL — Firebase Architecture & Migration Guide

## 1. Firebase Project & Configuration
- **Project ID**: `gen-lang-client-0124261229`
- **Firestore Database ID**: `ai-studio-sajjadzarifgroup-030ce19b-ce5c-4cb6-9daa-0ff5c51ae879` (Region: `asia-east1`)
- **Storage Bucket**: `gen-lang-client-0124261229.firebasestorage.app`
- **Centralized SDK File**: `src/lib/firebase.ts`
- **Portal Service Layer**: `src/services/firebasePortal.ts`

### Environment Variables (`VITE_FIREBASE_*`)
Supported via `.env` / Vite environment overrides with automatic fallback to `firebase-applet-config.json`:
- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_STORAGE_BUCKET`
- `VITE_FIREBASE_MESSAGING_SENDER_ID`
- `VITE_FIREBASE_APP_ID`
- `VITE_FIREBASE_FIRESTORE_DATABASE_ID`
- `VITE_FIREBASE_APPCHECK_SITE_KEY` (optional reCAPTCHA v3 site key for App Check)

---

## 2. Cloud Firestore Data Architecture (14 Collections)

| Collection | Document ID | Key Fields & Relationships |
|---|---|---|
| `users` | `{uid}` (Firebase Auth UID) | `uid`, `username`, `full_name`, `email`, `role` (`super_admin` \| `staff_admin` \| `agent`), `agency_id`, `staff_permissions`, `is_active`, `created_ts`, `updated_ts` |
| `agencies` | `{uid}` (Owner UID) | `owner_uid`, `agency_name`, `owner_name`, `email`, `phone`, `whatsapp`, `business_address`, `status` (`pending` \| `approved` \| `rejected` \| `suspended`), `credit_limit` |
| `airlines` | `{airlineId}` | `name`, `iata_code`, `country`, `is_active` |
| `group_allocations` | `{groupId}` | `group_name`, `category` (Umrah, Saudi Arabia, UAE, Qatar, Bahrain, Oman, United Kingdom, Other International Groups), `airline_id`, `origin_code`, `destination_code`, `departure_date`, `return_date`, `total_seats`, `available_seats`, `reserved_seats`, `adult_fare`, `child_fare`, `infant_fare`, `baggage_allowance`, `booking_deadline`, `status` (`active` \| `closed` \| `sold_out`) |
| `flights` | `{flightId}` | `group_id`, `airline_id`, `flight_number`, `departure_airport`, `arrival_airport`, `departure_terminal`, `arrival_terminal`, `departure_date`, `departure_time`, `arrival_date`, `arrival_time`, `baggage_allowance`, `flight_status`, `available_seats`, `adult_fare`, `child_fare`, `infant_fare` |
| `bookings` | `{bookingId}` | `booking_reference` (`SZGT-YYYY-XXXXXX`), `idempotency_key`, `agent_id`, `agency_id`, `group_id`, `flight_id`, `adults_count`, `children_count`, `infants_count`, `seated_passengers`, `total_passengers`, `unit_adult_fare`, `unit_child_fare`, `unit_infant_fare`, `total_fare`, `amount_paid`, `remaining_balance`, `booking_status`, `payment_status`, `airline_pnr`, `expires_at`, `expiring_notified` |
| `booking_passengers` | `{passengerId}` | `booking_id`, `agent_id`, `agency_id`, `passenger_type`, `first_name`, `last_name`, `gender`, `date_of_birth`, `nationality`, `passport_number`, `passport_expiry`, `ticket_number` |
| `booking_status_history` | `{historyId}` | `booking_id`, `agent_id`, `agency_id`, `previous_status`, `new_status`, `changed_by`, `changed_by_name`, `reason` |
| `payments` | `{paymentId}` | `agency_id`, `agent_id`, `booking_id`, `booking_reference`, `payment_date`, `payment_method`, `amount`, `transaction_reference`, `recorded_by`, `recorded_by_name` |
| `agent_ledger` | `{entryId}` | `agency_id`, `agent_id`, `booking_id`, `payment_id`, `entry_type` (`debit` \| `credit` \| `adjustment`), `amount`, `balance_after`, `description` |
| `tickets` | `{ticketId}` | `booking_id`, `agent_id`, `agency_id`, `passenger_id`, `airline_pnr`, `ticket_number`, `file_name`, `storage_path`, `download_url`, `file_size`, `uploaded_by`, `issued_at` |
| `notifications` | `{notificationId}` | `agency_id`, `user_id`, `booking_id`, `notification_type`, `title`, `message`, `is_read` |
| `audit_logs` | `{logId}` | `actor_id`, `actor_name`, `actor_role`, `action`, `entity_type`, `entity_id`, `details` |
| `system_settings` | `{settingKey}` | `key`, `value`, `updated_at`, `updated_ts` |

---

## 3. Security Rules & Atomic Transactions
- **Deployed Rules**: `firestore.rules` is deployed to database `ai-studio-sajjadzarifgroup-030ce19b-ce5c-4cb6-9daa-0ff5c51ae879`.
- **Server-Enforced Invariants**:
  - Pending, rejected, or suspended agencies are blocked from creating bookings.
  - Booking creation uses Firestore `runTransaction` + `getAfter()` rules checks guaranteeing `unit_*_fare` matches trusted `flights/{flightId}` fares, `total_fare` math matches exactly, and `flights` + `group_allocations` seat counts decrement atomically.
  - Confirmed and ticketed bookings are locked in rules from transitioning to `expired`.
  - Passport PII (`booking_passengers`), `payments`, `agent_ledger`, and `tickets` are isolated to the owning agent or authorized admins.
- **Storage Rules**: `storage.rules` restricts `tickets/{agencyId}/{bookingId}/{fileName}` PDF uploads to Admins and reads to Admins or the owning agency.

---

## 4. Data Migration Instructions

### A. Preserving & Migrating Local SQLite (`/data/portal.db`)
`/data/portal.db` has been preserved untouched on disk. To export all records into Firestore-mapped JSON:
```bash
npx tsx scripts/migrate-sqlite-to-firestore.ts --export-only
```
This writes `/data/sqlite-export.json` in read-only mode without modifying `/data/portal.db`.
To import those exported documents into Firestore using a Firebase Admin SDK service account JSON key:
1. Download a service account key from **Firebase Console → Project Settings → Service Accounts → Generate new private key**.
2. Import the collections from `/data/sqlite-export.json` into database `ai-studio-sajjadzarifgroup-030ce19b-ce5c-4cb6-9daa-0ff5c51ae879`, and create corresponding Auth users in Firebase Auth (or invite existing agents to sign in with Google / reset password).

### B. Migrating Existing Cloud Supabase Data (If Any)
Your original Supabase cloud project was **not modified or deleted**. If you have live rows in Supabase PostgreSQL (`agencies`, `profiles`, `group_allocations`, `flights`, `bookings`, `booking_passengers`, `payments`, `agent_ledger`, `tickets`):
1. Export each table as CSV or JSON from the Supabase Dashboard → Table Editor / SQL Editor.
2. Map each table using the schema table above (converting `profiles` → `users`, `portal_settings` → `system_settings`, and copying PDFs from the Supabase `tickets` bucket into Firebase Storage `tickets/{agencyId}/{bookingId}/`).
3. Do not store Supabase keys in this repository; run any one-time migration from a secure local admin environment using the Firebase Admin SDK.

---

## 5. Manual Firebase Console Steps Required to Complete Live Activation
1. **Enable Email/Password Sign-In**: Firebase Console → Authentication → Sign-in method → Enable **Email/Password** (Google Sign-In is already active).
2. **Enable Firebase Storage & Deploy Rules**: Firebase Console → Storage → Get Started, then deploy `storage.rules` via Firebase CLI:
   ```bash
   firebase deploy --only storage,firestore:indexes
   ```
3. **Deploy Cloud Functions (Scheduled 1-Minute Expiry Worker & Server Callables)**: Cloud Functions v2 requires the Firebase **Blaze (Pay-as-you-go)** plan. Once upgraded:
   ```bash
   cd functions && npm install && npm run build && cd ..
   firebase deploy --only functions
   ```
