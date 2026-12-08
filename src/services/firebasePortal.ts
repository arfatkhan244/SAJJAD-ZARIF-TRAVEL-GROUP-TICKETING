import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type QueryConstraint,
} from 'firebase/firestore';
import {
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { getDownloadURL, ref as storageRef, uploadBytes } from 'firebase/storage';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  storage,
} from '../lib/firebase.ts';
import type {
  AgencyAccount,
  Airline,
  Booking,
  BookingPassenger,
  BookingStatus,
  BookingStatusHistory,
  Flight,
  GroupAllocation,
  GroupCategory,
  LedgerEntry,
  PaymentRecord,
  PortalNotification,
  PortalUser,
  StaffAccount,
  StaffPermissions,
  TicketDocument,
  UserRole,
} from '../types/portal.ts';

export const BOOTSTRAPPED_SUPER_ADMIN_EMAIL = 'arfatkhan0036@gmail.com';

export const DEFAULT_STAFF_PERMISSIONS: StaffPermissions = {
  manage_groups: true,
  manage_flights: true,
  manage_airlines: false,
  manage_agents: true,
  manage_bookings: true,
  manage_tickets: true,
  manage_payments: true,
  view_reports: false,
  manage_settings: false,
};

export const FULL_STAFF_PERMISSIONS: StaffPermissions = {
  manage_groups: true,
  manage_flights: true,
  manage_airlines: true,
  manage_agents: true,
  manage_bookings: true,
  manage_tickets: true,
  manage_payments: true,
  view_reports: true,
  manage_settings: true,
};

export const DEFAULT_SYSTEM_SETTINGS: Record<string, string> = {
  default_expiry_hours: '48',
  expiring_soon_alert_hours: '3',
  company_name: 'Sajjad Zarif Group Ticketing Portal',
  company_phone: '+92 51 2804411',
  company_email: 'desk@sajjadzarifgroup.com',
  company_address: 'Suite 14, Blue Area Aviation Plaza, Jinnah Avenue, Islamabad',
  booking_terms:
    'Group fares are non-refundable and non-changeable once ticketed. Temporary seat holds automatically expire if payment is not settled before the server-authoritative deadline. Passports must hold minimum 6 months validity.',
  currency_code: 'PKR',
};

function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function nowIso(): string {
  return new Date().toISOString();
}

function addHoursIso(hours: number): string {
  return new Date(Date.now() + hours * 3600 * 1000).toISOString();
}

function sanitizePermissions(raw: any, role: UserRole): StaffPermissions {
  if (role === 'super_admin') return { ...FULL_STAFF_PERMISSIONS };
  const base = { ...DEFAULT_STAFF_PERMISSIONS };
  if (raw && typeof raw === 'object') {
    for (const k of Object.keys(base) as Array<keyof StaffPermissions>) {
      if (typeof raw[k] === 'boolean') base[k] = raw[k];
    }
  }
  return base;
}

function mapAuthError(err: any): Error {
  const code = String(err?.code || '');
  if (code === 'auth/operation-not-allowed') {
    return new Error(
      'Email/Password sign-in is not yet enabled in Firebase Console (Authentication → Sign-in method). Enable Email/Password there, or sign in with Google.'
    );
  }
  if (code === 'auth/email-already-in-use') {
    return new Error('An account with this email address already exists.');
  }
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return new Error('Invalid email or password. Please verify your credentials.');
  }
  if (code === 'auth/popup-closed-by-user') {
    return new Error('Google sign-in popup was closed before completing authentication.');
  }
  if (code === 'auth/too-many-requests') {
    return new Error('Too many authentication attempts. Please wait a moment and try again.');
  }
  return new Error(err?.message || 'Authentication error.');
}

async function writeAuditLog(
  actor: { id: string; fullName: string; role: string },
  action: string,
  entityType: string,
  entityId: string | null,
  details: string
): Promise<void> {
  const logId = makeId('aud');
  try {
    await setDoc(doc(db, 'audit_logs', logId), {
      actor_id: actor.id,
      actor_name: actor.fullName,
      actor_role: actor.role,
      action,
      entity_type: entityType,
      entity_id: entityId,
      details,
      created_at: nowIso(),
      created_ts: serverTimestamp(),
    });
  } catch {
    // Non-blocking secondary audit write
  }
}

// ============================================================================
// AUTHENTICATION & USER PROFILE RESOLUTION
// ============================================================================
export async function getSystemSettingsMap(): Promise<Record<string, string>> {
  const result: Record<string, string> = { ...DEFAULT_SYSTEM_SETTINGS };
  if (!auth.currentUser) return result;
  try {
    const snap = await getDocs(collection(db, 'system_settings'));
    snap.forEach((d) => {
      const data = d.data();
      if (data?.key && typeof data?.value === 'string') {
        result[data.key] = data.value;
      }
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'system_settings');
  }
  return result;
}

async function ensureDefaultSettingsForAdmin(): Promise<void> {
  try {
    const snap = await getDocs(query(collection(db, 'system_settings'), limit(1)));
    if (!snap.empty) return;
    const batch = writeBatch(db);
    const ts = nowIso();
    for (const [key, value] of Object.entries(DEFAULT_SYSTEM_SETTINGS)) {
      batch.set(doc(db, 'system_settings', key), {
        key,
        value,
        updated_at: ts,
        updated_ts: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch {
    // Ignore if non-settings staff or already populated
  }
}

export async function resolveCurrentPortalUser(): Promise<PortalUser | null> {
  const fbUser = auth.currentUser;
  if (!fbUser) return null;

  const userRef = doc(db, 'users', fbUser.uid);
  let userSnap;
  try {
    userSnap = await getDoc(userRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${fbUser.uid}`);
  }

  const emailLower = (fbUser.email || '').toLowerCase();
  const isBootstrappedAdmin =
    emailLower === BOOTSTRAPPED_SUPER_ADMIN_EMAIL && fbUser.emailVerified;

  if (!userSnap.exists()) {
    if (isBootstrappedAdmin) {
      const ts = nowIso();
      const username = (emailLower.split('@')[0] || 'superadmin').replace(/[^a-z0-9_.-]/gi, '_');
      const fullName = fbUser.displayName || 'Sajjad Zarif Super Admin';
      try {
        await setDoc(userRef, {
          uid: fbUser.uid,
          username,
          full_name: fullName,
          email: emailLower,
          role: 'super_admin',
          agency_id: null,
          staff_permissions: FULL_STAFF_PERMISSIONS,
          is_active: true,
          created_at: ts,
          updated_at: ts,
          created_ts: serverTimestamp(),
          updated_ts: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `users/${fbUser.uid}`);
      }
      await ensureDefaultSettingsForAdmin();
      return {
        id: fbUser.uid,
        username,
        fullName,
        email: emailLower,
        role: 'super_admin',
        staffPermissions: { ...FULL_STAFF_PERMISSIONS },
        agencyId: null,
        agencyName: null,
        agencyStatus: null,
        creditLimit: 0,
        phone: '',
        whatsapp: '',
        businessAddress: '',
        ownerName: '',
      };
    }
    return null;
  }

  const uData = userSnap.data();
  if (!uData.is_active) {
    throw new Error('Your portal account has been deactivated. Contact administration.');
  }

  if (uData.role === 'super_admin') {
    await ensureDefaultSettingsForAdmin();
  }

  let agData: any = null;
  if (uData.agency_id) {
    try {
      const agSnap = await getDoc(doc(db, 'agencies', uData.agency_id));
      if (agSnap.exists()) agData = agSnap.data();
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `agencies/${uData.agency_id}`);
    }
  }

  if (uData.role === 'agent' && (agData?.status === 'rejected' || agData?.status === 'suspended')) {
    throw new Error(`Your agency account is currently ${agData.status}. Contact administration.`);
  }

  return {
    id: fbUser.uid,
    username: uData.username,
    fullName: uData.full_name,
    email: uData.email,
    role: uData.role as UserRole,
    staffPermissions: sanitizePermissions(uData.staff_permissions, uData.role as UserRole),
    agencyId: uData.agency_id ?? null,
    agencyName: agData?.agency_name ?? null,
    agencyStatus: agData?.status ?? null,
    creditLimit: Number(agData?.credit_limit ?? 0),
    phone: agData?.phone ?? '',
    whatsapp: agData?.whatsapp ?? '',
    businessAddress: agData?.business_address ?? '',
    ownerName: agData?.owner_name ?? '',
  };
}

export async function loginWithEmailAndPassword(email: string, password: string): Promise<PortalUser> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail.includes('@')) {
    throw new Error('Please sign in using your registered email address.');
  }
  try {
    await signInWithEmailAndPassword(auth, cleanEmail, password);
  } catch (err) {
    throw mapAuthError(err);
  }
  const user = await resolveCurrentPortalUser();
  if (!user) {
    throw new Error('Your authentication succeeded, but your agency profile is not completed yet.');
  }
  await writeAuditLog(user, 'USER_LOGIN', 'user', user.id, `Signed in as ${user.email}`);
  return user;
}

export async function loginWithGoogle(): Promise<{
  status: 'authenticated' | 'needs_agency_registration';
  user?: PortalUser;
  googleEmail?: string;
  googleName?: string;
}> {
  let cred;
  try {
    cred = await signInWithPopup(auth, googleProvider);
  } catch (err) {
    throw mapAuthError(err);
  }
  const user = await resolveCurrentPortalUser();
  if (user) {
    await writeAuditLog(user, 'USER_LOGIN_GOOGLE', 'user', user.id, `Google sign-in: ${user.email}`);
    return { status: 'authenticated', user };
  }
  return {
    status: 'needs_agency_registration',
    googleEmail: cred.user.email || '',
    googleName: cred.user.displayName || '',
  };
}

let emailRegistrationDepth = 0;

export function isEmailRegistrationInProgress(): boolean {
  return emailRegistrationDepth > 0;
}

export async function registerNewAgency(input: {
  agencyName: string;
  ownerName: string;
  email: string;
  phone: string;
  whatsapp: string;
  businessAddress: string;
  username?: string;
  password?: string;
  useExistingSignedInUser?: boolean;
}): Promise<{ message: string; status: 'pending' }> {
  const cleanEmail = input.email.trim().toLowerCase();
  const cleanOwner = input.ownerName.trim();
  const cleanAgency = input.agencyName.trim();
  const cleanPhone = input.phone.trim();
  const cleanWhatsapp = input.whatsapp.trim();
  const cleanAddress = input.businessAddress.trim();
  const cleanUsername = (input.username?.trim() || cleanEmail.split('@')[0] || 'agent')
    .toLowerCase()
    .replace(/[^a-z0-9_.-]/g, '_')
    .slice(0, 64);

  if (!cleanAgency || !cleanOwner || !cleanEmail || !cleanPhone || !cleanWhatsapp || !cleanAddress) {
    throw new Error('All agency registration fields are mandatory.');
  }
  if (cleanAgency.length < 2) {
    throw new Error('Agency name must be at least 2 characters.');
  }
  if (cleanOwner.length < 2) {
    throw new Error('Owner / agent name must be at least 2 characters.');
  }
  if (cleanEmail.length < 5 || !cleanEmail.includes('@')) {
    throw new Error('Please enter a valid business email address.');
  }
  if (cleanUsername.length < 2) {
    throw new Error('Username must be at least 2 characters.');
  }
  if (cleanPhone.length < 4 || cleanWhatsapp.length < 4) {
    throw new Error('Phone and WhatsApp numbers must be at least 4 characters.');
  }
  if (cleanAddress.length < 4) {
    throw new Error('Business address must be at least 4 characters.');
  }

  let uid: string;
  let createdAuthUser: import('firebase/auth').User | null = null;
  const usingEmailCreate = !(input.useExistingSignedInUser && auth.currentUser);

  if (usingEmailCreate) {
    if (!input.password || input.password.length < 6) {
      throw new Error('Password must be at least 6 characters.');
    }
    emailRegistrationDepth++;
    try {
      const cred = await createUserWithEmailAndPassword(auth, cleanEmail, input.password);
      createdAuthUser = cred.user;
      await updateProfile(cred.user, { displayName: cleanOwner }).catch(() => {});
      uid = cred.user.uid;
    } catch (err) {
      emailRegistrationDepth = Math.max(0, emailRegistrationDepth - 1);
      throw mapAuthError(err);
    }
  } else {
    uid = auth.currentUser!.uid;
  }

  try {
    const ts = nowIso();
    const batch = writeBatch(db);
    batch.set(doc(db, 'agencies', uid), {
      owner_uid: uid,
      username: cleanUsername,
      agency_name: cleanAgency,
      owner_name: cleanOwner,
      email: cleanEmail,
      phone: cleanPhone,
      whatsapp: cleanWhatsapp,
      business_address: cleanAddress,
      status: 'pending',
      credit_limit: 0,
      created_at: ts,
      updated_at: ts,
      created_ts: serverTimestamp(),
      updated_ts: serverTimestamp(),
    });

    batch.set(doc(db, 'users', uid), {
      uid,
      username: cleanUsername,
      full_name: cleanOwner,
      email: cleanEmail,
      role: 'agent',
      agency_id: uid,
      staff_permissions: {},
      is_active: true,
      created_at: ts,
      updated_at: ts,
      created_ts: serverTimestamp(),
      updated_ts: serverTimestamp(),
    });

    const notifId = makeId('ntf');
    batch.set(doc(db, 'notifications', notifId), {
      agency_id: uid,
      user_id: uid,
      booking_id: null,
      notification_type: 'agent_status',
      title: `Agency Registration Submitted: ${cleanAgency}`,
      message: `Your agency registration (${cleanEmail}) is Pending Approval by an administrator.`,
      is_read: false,
      created_at: ts,
      created_ts: serverTimestamp(),
    });

    const auditId = makeId('aud');
    batch.set(doc(db, 'audit_logs', auditId), {
      actor_id: uid,
      actor_name: cleanOwner,
      actor_role: 'agent',
      action: 'AGENCY_REGISTERED',
      entity_type: 'agency',
      entity_id: uid,
      details: `Registered ${cleanAgency} (${cleanEmail}) with pending status`,
      created_at: ts,
      created_ts: serverTimestamp(),
    });

    try {
      await batch.commit();
    } catch (err) {
      if (createdAuthUser) {
        await createdAuthUser.delete().catch(() => signOut(auth).catch(() => {}));
      }
      handleFirestoreError(err, OperationType.WRITE, `agencies/${uid}`);
    }

    if (usingEmailCreate) {
      await signOut(auth).catch(() => {});
    }

    return {
      message:
        'Registration submitted to Firebase. Your agency status is Pending Approval until verified by an administrator.',
      status: 'pending',
    };
  } finally {
    if (usingEmailCreate) {
      emailRegistrationDepth = Math.max(0, emailRegistrationDepth - 1);
    }
  }
}

export async function sendFirebasePasswordReset(email: string): Promise<{ message: string }> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail) throw new Error('Please enter your registered email address.');
  try {
    await sendPasswordResetEmail(auth, cleanEmail);
    return {
      message: 'If an account matches that email, Firebase Authentication has sent a password reset link to your inbox.',
    };
  } catch (err) {
    throw mapAuthError(err);
  }
}

async function requireSessionUser(): Promise<PortalUser> {
  const user = await resolveCurrentPortalUser();
  if (!user) throw new Error('Authentication required. Please sign in.');
  return user;
}

function assertAdmin(user: PortalUser): void {
  if (user.role !== 'super_admin' && user.role !== 'staff_admin') {
    throw new Error('Administrator access required.');
  }
}

function assertPerm(user: PortalUser, perm: keyof StaffPermissions): void {
  assertAdmin(user);
  if (user.role === 'super_admin') return;
  if (!user.staffPermissions?.[perm]) {
    throw new Error(`Permission "${perm}" is required for this operation.`);
  }
}

// ============================================================================
// SERVER-AUTHORITATIVE EXPIRY SWEEP (FOR ADMIN SESSIONS / SCHEDULED PARITY)
// ============================================================================
export async function runClientAdminExpirySweep(user: PortalUser): Promise<number> {
  if (user.role !== 'super_admin' && user.role !== 'staff_admin') return 0;
  if (user.role === 'staff_admin' && !user.staffPermissions?.manage_bookings) return 0;

  let expiredCount = 0;
  try {
    const snap = await getDocs(
      query(collection(db, 'bookings'), where('booking_status', '==', 'pending'))
    );
    const nowMs = Date.now();
    for (const d of snap.docs) {
      const bData = d.data();
      const expMs = new Date(bData.expires_at).getTime();
      if (!Number.isNaN(expMs) && expMs <= nowMs) {
        await runTransaction(db, async (tx) => {
          const bRef = doc(db, 'bookings', d.id);
          const curSnap = await tx.get(bRef);
          if (!curSnap.exists()) return;
          const cur = curSnap.data();
          // Never expire confirmed or ticketed bookings
          if (cur.booking_status !== 'pending') return;

          const fRef = doc(db, 'flights', cur.flight_id);
          const gRef = doc(db, 'group_allocations', cur.group_id);
          const fSnap = await tx.get(fRef);
          const gSnap = await tx.get(gRef);

          const ts = nowIso();
          const seated = Number(cur.seated_passengers || 0);

          if (fSnap.exists()) {
            const f = fSnap.data();
            const nextSeats = Number(f.available_seats || 0) + seated;
            tx.update(fRef, {
              available_seats: nextSeats,
              flight_status: f.flight_status === 'closed' && nextSeats > 0 ? 'scheduled' : f.flight_status,
              updated_at: ts,
              updated_ts: serverTimestamp(),
            });
          }

          if (gSnap.exists()) {
            const g = gSnap.data();
            const totalSeats = Number(g.total_seats || 0);
            const nextGroupSeats = Math.min(totalSeats, Number(g.available_seats || 0) + seated);
            const nextReserved = Math.max(0, Number(g.reserved_seats || 0) - seated);
            tx.update(gRef, {
              available_seats: nextGroupSeats,
              reserved_seats: nextReserved,
              status: g.status === 'sold_out' && nextGroupSeats > 0 ? 'active' : g.status,
              updated_at: ts,
              updated_ts: serverTimestamp(),
            });
          }

          const unpaid = Math.max(0, Number(cur.total_fare || 0) - Number(cur.amount_paid || 0));
          tx.update(bRef, {
            booking_status: 'expired',
            remaining_balance: 0,
            updated_at: ts,
            updated_ts: serverTimestamp(),
          });

          tx.set(doc(db, 'booking_status_history', makeId('bsh')), {
            booking_id: d.id,
            agent_id: cur.agent_id,
            agency_id: cur.agency_id,
            previous_status: 'pending',
            new_status: 'expired',
            changed_by: user.id,
            changed_by_name: 'Expiry Automation',
            reason: 'Pending hold deadline elapsed; seats automatically released back to group allocation.',
            created_at: ts,
            created_ts: serverTimestamp(),
          });

          if (unpaid > 0) {
            tx.set(doc(db, 'agent_ledger', makeId('ldg')), {
              agency_id: cur.agency_id,
              agency_name: cur.agency_name,
              agent_id: cur.agent_id,
              booking_id: d.id,
              booking_reference: cur.booking_reference,
              payment_id: null,
              entry_type: 'adjustment',
              amount: unpaid,
              balance_after: 0,
              description: `Expiry Seat Release Reversal: ${cur.booking_reference}`,
              created_by: user.id,
              created_at: ts,
              created_ts: serverTimestamp(),
            });
          }

          tx.set(doc(db, 'notifications', makeId('ntf')), {
            agency_id: cur.agency_id,
            user_id: cur.agent_id,
            booking_id: d.id,
            notification_type: 'booking_expired',
            title: `Booking Expired: ${cur.booking_reference}`,
            message: `Pending booking ${cur.booking_reference} expired and ${seated} seat(s) were released.`,
            is_read: false,
            created_at: ts,
            created_ts: serverTimestamp(),
          });
        });
        expiredCount++;
      }
    }
  } catch {
    // Non-fatal if background sweep hits concurrent update
  }
  return expiredCount;
}

// ============================================================================
// INVENTORY HELPERS
// ============================================================================
function mapAirline(id: string, d: any): Airline {
  return {
    id,
    name: d.name,
    iata_code: d.iata_code,
    country: d.country,
    is_active: d.is_active ? 1 : 0,
  };
}

function mapGroup(id: string, d: any, flightCount = 0): GroupAllocation {
  return {
    id,
    group_name: d.group_name,
    category: d.category as GroupCategory,
    airline_id: d.airline_id,
    airline_name: d.airline_name,
    airline_iata: d.airline_iata,
    origin_code: d.origin_code,
    origin_city: d.origin_city,
    destination_code: d.destination_code,
    destination_city: d.destination_city,
    departure_date: d.departure_date,
    return_date: d.return_date ?? null,
    total_seats: Number(d.total_seats ?? 0),
    available_seats: Number(d.available_seats ?? 0),
    adult_fare: Number(d.adult_fare ?? 0),
    child_fare: Number(d.child_fare ?? 0),
    infant_fare: Number(d.infant_fare ?? 0),
    baggage_allowance: d.baggage_allowance,
    booking_deadline: d.booking_deadline,
    status: d.status,
    description: d.description ?? null,
    is_demo: d.is_demo ? 1 : 0,
    flight_count: flightCount,
  };
}

function mapFlight(id: string, d: any, groupMap?: Map<string, GroupAllocation>): Flight {
  const grp = groupMap?.get(d.group_id);
  return {
    id,
    group_id: d.group_id,
    airline_id: d.airline_id,
    airline_name: d.airline_name,
    airline_iata: d.airline_iata,
    flight_number: d.flight_number,
    departure_airport: d.departure_airport,
    arrival_airport: d.arrival_airport,
    departure_terminal: d.departure_terminal,
    arrival_terminal: d.arrival_terminal,
    departure_date: d.departure_date,
    departure_time: d.departure_time,
    arrival_date: d.arrival_date,
    arrival_time: d.arrival_time,
    baggage_allowance: d.baggage_allowance,
    flight_status: d.flight_status,
    available_seats: Number(d.available_seats ?? 0),
    adult_fare: Number(d.adult_fare ?? 0),
    child_fare: Number(d.child_fare ?? 0),
    infant_fare: Number(d.infant_fare ?? 0),
    is_demo: d.is_demo ? 1 : 0,
    group_name: grp?.group_name,
    category: grp?.category,
    origin_code: grp?.origin_code,
    destination_code: grp?.destination_code,
  };
}

function mapBooking(id: string, d: any, ticketCount = 0): Booking {
  return {
    id,
    booking_reference: d.booking_reference,
    agent_id: d.agent_id,
    agency_id: d.agency_id,
    agency_name: d.agency_name,
    agency_phone: d.agency_phone,
    agency_email: d.agency_email,
    agency_address: d.agency_address,
    owner_name: d.owner_name,
    group_id: d.group_id,
    group_name: d.group_name,
    category: d.category as GroupCategory,
    flight_id: d.flight_id,
    flight_number: d.flight_number,
    airline_name: d.airline_name,
    airline_iata: d.airline_iata,
    departure_airport: d.departure_airport,
    arrival_airport: d.arrival_airport,
    departure_terminal: d.departure_terminal,
    arrival_terminal: d.arrival_terminal,
    departure_date: d.departure_date,
    departure_time: d.departure_time,
    arrival_date: d.arrival_date,
    arrival_time: d.arrival_time,
    return_date: d.return_date ?? null,
    baggage_allowance: d.baggage_allowance,
    adults_count: Number(d.adults_count ?? 1),
    children_count: Number(d.children_count ?? 0),
    infants_count: Number(d.infants_count ?? 0),
    seated_passengers: Number(d.seated_passengers ?? 1),
    total_passengers: Number(d.total_passengers ?? 1),
    unit_adult_fare: Number(d.unit_adult_fare ?? 0),
    unit_child_fare: Number(d.unit_child_fare ?? 0),
    unit_infant_fare: Number(d.unit_infant_fare ?? 0),
    total_fare: Number(d.total_fare ?? 0),
    amount_paid: Number(d.amount_paid ?? 0),
    remaining_balance: Number(d.remaining_balance ?? 0),
    booking_status: d.booking_status,
    payment_status: d.payment_status,
    airline_pnr: d.airline_pnr ?? null,
    notes: d.notes ?? null,
    is_demo: d.is_demo ? 1 : 0,
    expires_at: d.expires_at,
    created_at: d.created_at,
    updated_at: d.updated_at,
    uploaded_ticket_count: ticketCount,
  };
}

// ============================================================================
// ONE-CLICK SAMPLE INVENTORY SEEDING (SUPER ADMIN ONLY, NON-DESTRUCTIVE)
// ============================================================================
export async function seedSampleInventoryForAdmin(user: PortalUser): Promise<{ message: string }> {
  assertAdmin(user);
  if (user.role !== 'super_admin') {
    throw new Error('Only Super Admin can initialize starter airlines and sample groups.');
  }

  const existingAirlines = await getDocs(query(collection(db, 'airlines'), limit(1)));
  if (!existingAirlines.empty) {
    return { message: 'Inventory already contains airlines/groups. No duplicate seed records were written.' };
  }

  const ts = nowIso();
  const batch = writeBatch(db);

  const airlinesSeed = [
    { id: 'air_sv', name: 'Saudia Airlines', iata_code: 'SV', country: 'Saudi Arabia' },
    { id: 'air_pk', name: 'Pakistan International Airlines', iata_code: 'PK', country: 'Pakistan' },
    { id: 'air_ek', name: 'Emirates Airline', iata_code: 'EK', country: 'United Arab Emirates' },
    { id: 'air_qr', name: 'Qatar Airways', iata_code: 'QR', country: 'Qatar' },
    { id: 'air_gf', name: 'Gulf Air', iata_code: 'GF', country: 'Bahrain' },
    { id: 'air_ba', name: 'British Airways', iata_code: 'BA', country: 'United Kingdom' },
  ];

  for (const a of airlinesSeed) {
    const { id, ...airlinePayload } = a;
    batch.set(doc(db, 'airlines', id), {
      ...airlinePayload,
      is_active: true,
      created_at: ts,
      updated_at: ts,
      created_ts: serverTimestamp(),
      updated_ts: serverTimestamp(),
    });
  }

  const deadlineIso = addHoursIso(24 * 14);
  const groupsSeed = [
    {
      id: 'grp_umrah_sv',
      group_name: 'Ramadan & Shawwal Umrah Block — ISB to JED (Saudia)',
      category: 'Umrah',
      airline_id: 'air_sv',
      airline_name: 'Saudia Airlines',
      airline_iata: 'SV',
      origin_code: 'ISB',
      origin_city: 'Islamabad',
      destination_code: 'JED',
      destination_city: 'Jeddah',
      departure_date: '2026-12-20',
      return_date: '2027-01-03',
      total_seats: 45,
      available_seats: 45,
      reserved_seats: 0,
      adult_fare: 162000,
      child_fare: 138000,
      infant_fare: 42000,
      baggage_allowance: '46 KG (2x23KG) + Zamzam 5L + 7 KG Hand',
      booking_deadline: deadlineIso,
      status: 'active',
      description: 'Direct group allocation with return confirmed block and Zamzam allowance.',
      is_demo: true,
    },
    {
      id: 'grp_uae_ek',
      group_name: 'Dubai Group Block — LHE to DXB (Emirates)',
      category: 'UAE',
      airline_id: 'air_ek',
      airline_name: 'Emirates Airline',
      airline_iata: 'EK',
      origin_code: 'LHE',
      origin_city: 'Lahore',
      destination_code: 'DXB',
      destination_city: 'Dubai',
      departure_date: '2026-12-24',
      return_date: '2026-12-31',
      total_seats: 30,
      available_seats: 30,
      reserved_seats: 0,
      adult_fare: 118000,
      child_fare: 98000,
      infant_fare: 30000,
      baggage_allowance: '30 KG + 7 KG Hand',
      booking_deadline: deadlineIso,
      status: 'active',
      description: 'Confirmed Emirates commercial group block for corporate & leisure agencies.',
      is_demo: true,
    },
    {
      id: 'grp_uk_ba',
      group_name: 'London Heathrow Group — ISB to LHR (British Airways)',
      category: 'United Kingdom',
      airline_id: 'air_ba',
      airline_name: 'British Airways',
      airline_iata: 'BA',
      origin_code: 'ISB',
      origin_city: 'Islamabad',
      destination_code: 'LHR',
      destination_city: 'London',
      departure_date: '2027-01-10',
      return_date: '2027-01-25',
      total_seats: 25,
      available_seats: 25,
      reserved_seats: 0,
      adult_fare: 295000,
      child_fare: 245000,
      infant_fare: 65000,
      baggage_allowance: '46 KG (2x23KG) + 7 KG Hand',
      booking_deadline: deadlineIso,
      status: 'active',
      description: 'Non-stop Islamabad–London Heathrow Terminal 5 group allocation.',
      is_demo: true,
    },
  ];

  for (const g of groupsSeed) {
    const { id, ...groupPayload } = g;
    batch.set(doc(db, 'group_allocations', id), {
      ...groupPayload,
      created_at: ts,
      updated_at: ts,
      created_ts: serverTimestamp(),
      updated_ts: serverTimestamp(),
    });
  }

  const flightsSeed = [
    {
      id: 'flt_sv_723',
      group_id: 'grp_umrah_sv',
      airline_id: 'air_sv',
      airline_name: 'Saudia Airlines',
      airline_iata: 'SV',
      flight_number: 'SV-723',
      departure_airport: 'ISB',
      arrival_airport: 'JED',
      departure_terminal: 'Intl Terminal',
      arrival_terminal: 'Terminal 1',
      departure_date: '2026-12-20',
      departure_time: '02:15',
      arrival_date: '2026-12-20',
      arrival_time: '06:10',
      baggage_allowance: '46 KG + Zamzam 5L + 7 KG Hand',
      flight_status: 'scheduled',
      available_seats: 45,
      adult_fare: 162000,
      child_fare: 138000,
      infant_fare: 42000,
      is_demo: true,
    },
    {
      id: 'flt_ek_625',
      group_id: 'grp_uae_ek',
      airline_id: 'air_ek',
      airline_name: 'Emirates Airline',
      airline_iata: 'EK',
      flight_number: 'EK-625',
      departure_airport: 'LHE',
      arrival_airport: 'DXB',
      departure_terminal: 'Allama Iqbal Intl',
      arrival_terminal: 'Terminal 3',
      departure_date: '2026-12-24',
      departure_time: '09:30',
      arrival_date: '2026-12-24',
      arrival_time: '12:05',
      baggage_allowance: '30 KG + 7 KG Hand',
      flight_status: 'scheduled',
      available_seats: 30,
      adult_fare: 118000,
      child_fare: 98000,
      infant_fare: 30000,
      is_demo: true,
    },
    {
      id: 'flt_ba_260',
      group_id: 'grp_uk_ba',
      airline_id: 'air_ba',
      airline_name: 'British Airways',
      airline_iata: 'BA',
      flight_number: 'BA-260',
      departure_airport: 'ISB',
      arrival_airport: 'LHR',
      departure_terminal: 'Intl Terminal',
      arrival_terminal: 'Terminal 5',
      departure_date: '2027-01-10',
      departure_time: '11:20',
      arrival_date: '2027-01-10',
      arrival_time: '15:15',
      baggage_allowance: '46 KG (2x23KG) + 7 KG Hand',
      flight_status: 'scheduled',
      available_seats: 25,
      adult_fare: 295000,
      child_fare: 245000,
      infant_fare: 65000,
      is_demo: true,
    },
  ];

  for (const f of flightsSeed) {
    const { id, ...flightPayload } = f;
    batch.set(doc(db, 'flights', id), {
      ...flightPayload,
      created_at: ts,
      updated_at: ts,
      created_ts: serverTimestamp(),
      updated_ts: serverTimestamp(),
    });
  }

  for (const [key, value] of Object.entries(DEFAULT_SYSTEM_SETTINGS)) {
    batch.set(doc(db, 'system_settings', key), {
      key,
      value,
      updated_at: ts,
      updated_ts: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'starter_inventory_seed');
  }
  await writeAuditLog(user, 'SAMPLE_INVENTORY_INITIALIZED', 'system', 'seed', 'Initialized starter airlines, groups, flights, and settings');
  return { message: 'Starter airlines, group allocations, flights, and system settings initialized in Firestore.' };
}

// ============================================================================
// PORTAL DISPATCHER (BACKS apiFetch PATHS CLEANLY WITH FIRESTORE / STORAGE)
// ============================================================================
function parseBody(body: BodyInit | null | undefined): any {
  if (!body || typeof body !== 'string') return {};
  try {
    return JSON.parse(body);
  } catch {
    return {};
  }
}

export async function dispatchPortalRequest<T = any>(
  rawPath: string,
  options: RequestInit = {}
): Promise<T> {
  const [pathOnly, queryString = ''] = rawPath.split('?');
  const params = new URLSearchParams(queryString);
  const method = (options.method || 'GET').toUpperCase();
  const serverNow = nowIso();

  // Public system endpoints
  if (pathOnly === '/system/info' && method === 'GET') {
    const settings = await getSystemSettingsMap();
    return {
      mode: 'firebase',
      schemaReady: true,
      schemaError: null,
      missingEnvVars: [],
      serverNow,
      settings,
    } as T;
  }

  if (pathOnly === '/auth/register' && method === 'POST') {
    const body = parseBody(options.body);
    const result = await registerNewAgency(body);
    return { ...result, serverNow } as T;
  }

  if (pathOnly === '/auth/forgot-password' && method === 'POST') {
    const body = parseBody(options.body);
    const result = await sendFirebasePasswordReset(String(body.email || ''));
    return { ...result, demoResetCode: null, serverNow } as T;
  }

  // Authenticated operations below
  const user = await requireSessionUser();

  if (pathOnly === '/auth/me' && method === 'GET') {
    return { user, mode: 'firebase', serverNow } as T;
  }

  if (pathOnly === '/auth/profile' && method === 'PATCH') {
    const { fullName, phone, whatsapp, businessAddress } = parseBody(options.body);
    const cleanName = fullName !== undefined ? String(fullName).trim() : undefined;
    const cleanPhone = phone !== undefined ? String(phone).trim() : undefined;
    const cleanWa = whatsapp !== undefined ? String(whatsapp).trim() : undefined;
    const cleanAddr = businessAddress !== undefined ? String(businessAddress).trim() : undefined;

    if (cleanName !== undefined && cleanName.length < 2) {
      throw new Error('Full name must be at least 2 characters.');
    }
    if (user.agencyId) {
      if (cleanPhone !== undefined && cleanPhone.length < 4) {
        throw new Error('Phone number must be at least 4 characters.');
      }
      if (cleanWa !== undefined && cleanWa.length < 4) {
        throw new Error('WhatsApp number must be at least 4 characters.');
      }
      if (cleanAddr !== undefined && cleanAddr.length < 4) {
        throw new Error('Business address must be at least 4 characters.');
      }
    }

    const ts = nowIso();
    const batch = writeBatch(db);
    if (cleanName) {
      batch.update(doc(db, 'users', user.id), {
        full_name: cleanName,
        updated_at: ts,
        updated_ts: serverTimestamp(),
      });
    }
    if (user.agencyId) {
      const updates: any = { updated_at: ts, updated_ts: serverTimestamp() };
      if (cleanName) updates.owner_name = cleanName;
      if (cleanPhone) updates.phone = cleanPhone;
      if (cleanWa) updates.whatsapp = cleanWa;
      if (cleanAddr) updates.business_address = cleanAddr;
      batch.update(doc(db, 'agencies', user.agencyId), updates);
    }
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${user.id}`);
    }
    return { message: 'Profile updated successfully.', serverNow } as T;
  }

  // --------------------------------------------------------------------------
  // AIRLINES, GROUPS & FLIGHTS
  // --------------------------------------------------------------------------
  if (pathOnly === '/airlines' && method === 'GET') {
    try {
      const snap = await getDocs(collection(db, 'airlines'));
      const airlines = snap.docs
        .map((d) => mapAirline(d.id, d.data()))
        .sort((a, b) => a.name.localeCompare(b.name));
      return { airlines, serverNow } as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'airlines');
    }
  }

  if (pathOnly === '/groups' && method === 'GET') {
    await runClientAdminExpirySweep(user);
    try {
      const [gSnap, fSnap] = await Promise.all([
        getDocs(collection(db, 'group_allocations')),
        getDocs(collection(db, 'flights')),
      ]);
      const fCounts = new Map<string, number>();
      fSnap.forEach((d) => {
        const gid = d.data().group_id;
        fCounts.set(gid, (fCounts.get(gid) || 0) + 1);
      });

      let groups = gSnap.docs.map((d) => mapGroup(d.id, d.data(), fCounts.get(d.id) || 0));
      const origin = params.get('origin')?.trim().toLowerCase();
      const destination = params.get('destination')?.trim().toLowerCase();
      const airlineId = params.get('airlineId');
      const departureDate = params.get('departureDate');
      const category = params.get('category');
      const availability = params.get('availability');

      if (origin) {
        groups = groups.filter(
          (g) => g.origin_code.toLowerCase().includes(origin) || g.origin_city.toLowerCase().includes(origin)
        );
      }
      if (destination) {
        groups = groups.filter(
          (g) =>
            g.destination_code.toLowerCase().includes(destination) ||
            g.destination_city.toLowerCase().includes(destination)
        );
      }
      if (airlineId) groups = groups.filter((g) => g.airline_id === airlineId);
      if (departureDate) groups = groups.filter((g) => g.departure_date === departureDate);
      if (category && category !== 'ALL') groups = groups.filter((g) => g.category === category);
      if (availability === 'available') {
        groups = groups.filter((g) => g.available_seats > 0 && g.status === 'active');
      } else if (availability === 'low') {
        groups = groups.filter((g) => g.available_seats > 0 && g.available_seats <= 15 && g.status === 'active');
      }
      groups.sort((a, b) => a.departure_date.localeCompare(b.departure_date));
      return { groups, serverNow } as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'group_allocations');
    }
  }

  const groupMatch = pathOnly.match(/^\/groups\/([^/]+)$/);
  if (groupMatch && method === 'GET') {
    const groupId = groupMatch[1];
    try {
      const [gSnap, fSnap] = await Promise.all([
        getDoc(doc(db, 'group_allocations', groupId)),
        getDocs(query(collection(db, 'flights'), where('group_id', '==', groupId))),
      ]);
      if (!gSnap.exists()) throw new Error('Group allocation not found.');
      const group = mapGroup(gSnap.id, gSnap.data(), fSnap.size);
      const flights = fSnap.docs
        .map((d) => mapFlight(d.id, d.data()))
        .sort((a, b) => `${a.departure_date} ${a.departure_time}`.localeCompare(`${b.departure_date} ${b.departure_time}`));
      return { group, flights, serverNow } as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `group_allocations/${groupId}`);
    }
  }

  if (pathOnly === '/flights' && method === 'GET') {
    try {
      const [fSnap, gSnap] = await Promise.all([
        getDocs(collection(db, 'flights')),
        getDocs(collection(db, 'group_allocations')),
      ]);
      const gMap = new Map<string, GroupAllocation>();
      gSnap.forEach((d) => gMap.set(d.id, mapGroup(d.id, d.data())));
      const flights = fSnap.docs
        .map((d) => mapFlight(d.id, d.data(), gMap))
        .sort((a, b) => `${a.departure_date} ${a.departure_time}`.localeCompare(`${b.departure_date} ${b.departure_time}`));
      return { flights, serverNow } as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'flights');
    }
  }

  // --------------------------------------------------------------------------
  // AGENT DASHBOARD
  // --------------------------------------------------------------------------
  if (pathOnly === '/agent/dashboard' && method === 'GET') {
    const settings = await getSystemSettingsMap();
    const warnHours = Math.max(1, Number(settings.expiring_soon_alert_hours || '3'));
    const warnBeforeMs = Date.now() + warnHours * 3600 * 1000;

    try {
      const [gSnap, bSnap, nSnap] = await Promise.all([
        getDocs(query(collection(db, 'group_allocations'), where('status', '==', 'active'))),
        user.agencyId
          ? getDocs(query(collection(db, 'bookings'), where('agent_id', '==', user.id)))
          : Promise.resolve({ docs: [] } as any),
        getDocs(query(collection(db, 'notifications'), where('user_id', '==', user.id))),
      ]);

      let availableGroups = 0;
      let availableSeats = 0;
      gSnap.forEach((d) => {
        const seats = Number(d.data().available_seats || 0);
        if (seats > 0) {
          availableGroups++;
          availableSeats += seats;
        }
      });

      const allBookings: Booking[] = bSnap.docs
        .map((d: any) => mapBooking(d.id, d.data()))
        .sort((a: Booking, b: Booking) => b.created_at.localeCompare(a.created_at));

      const stats = {
        availableGroups,
        availableSeats,
        totalBookings: allBookings.length,
        pendingBookings: allBookings.filter((b) => b.booking_status === 'pending').length,
        confirmedBookings: allBookings.filter((b) => b.booking_status === 'confirmed').length,
        ticketedBookings: allBookings.filter((b) => b.booking_status === 'ticketed').length,
        expiringBookings: allBookings.filter(
          (b) => b.booking_status === 'pending' && new Date(b.expires_at).getTime() <= warnBeforeMs
        ).length,
        outstandingBalance: allBookings
          .filter((b) => ['pending', 'confirmed', 'ticketed'].includes(b.booking_status))
          .reduce((acc, b) => acc + b.remaining_balance, 0),
      };

      const notifications: PortalNotification[] = nSnap.docs
        .map((d) => ({
          id: d.id,
          notification_type: d.data().notification_type,
          booking_id: d.data().booking_id ?? null,
          title: d.data().title,
          message: d.data().message,
          is_read: d.data().is_read ? 1 : 0,
          created_at: d.data().created_at,
        }))
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
        .slice(0, 8);

      return {
        stats,
        recentBookings: allBookings.slice(0, 8),
        notifications,
        serverNow,
      } as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'bookings');
    }
  }

  // --------------------------------------------------------------------------
  // ATOMIC BOOKING CREATION (FIRESTORE TRANSACTION + RULE-ENFORCED PRICING)
  // --------------------------------------------------------------------------
  if (pathOnly === '/bookings' && method === 'POST') {
    if (user.role !== 'agent') {
      throw new Error('Only registered travel agents submit agent bookings.');
    }
    if (!user.agencyId || user.agencyStatus !== 'approved') {
      throw new Error(
        `Your agency account status is "${user.agencyStatus || 'pending'}". Only approved agencies can submit bookings.`
      );
    }

    const { flightId, adults, children = 0, infants = 0, passengers, idempotencyKey, notes } = parseBody(
      options.body
    );
    const adultsCount = Number(adults);
    const childrenCount = Number(children);
    const infantsCount = Number(infants);
    if (
      !flightId ||
      !Number.isInteger(adultsCount) ||
      adultsCount < 1 ||
      !Number.isInteger(childrenCount) ||
      childrenCount < 0 ||
      !Number.isInteger(infantsCount) ||
      infantsCount < 0
    ) {
      throw new Error('Valid flightId and passenger quantities (at least 1 adult) are required.');
    }
    const totalPassengers = adultsCount + childrenCount + infantsCount;
    const seatedPassengers = adultsCount + childrenCount;

    if (!Array.isArray(passengers) || passengers.length !== totalPassengers) {
      throw new Error(`Expected exactly ${totalPassengers} passenger records matching selected quantities.`);
    }
    for (let i = 0; i < passengers.length; i++) {
      const p = passengers[i];
      if (
        !p?.firstName?.trim() ||
        !p?.lastName?.trim() ||
        !['Male', 'Female'].includes(p?.gender) ||
        !p?.dateOfBirth ||
        !p?.nationality?.trim() ||
        !p?.passportNumber?.trim() ||
        !p?.passportExpiry
      ) {
        throw new Error(`Passenger #${i + 1} is missing mandatory passport or identity fields.`);
      }
      if (p.nationality.trim().length < 2) {
        throw new Error(`Passenger #${i + 1}: Nationality must be at least 2 characters.`);
      }
      if (p.passportNumber.trim().length < 4) {
        throw new Error(`Passenger #${i + 1}: Passport number must be at least 4 characters.`);
      }
    }
    const cleanNotes = notes ? String(notes).trim() : null;
    if (cleanNotes && cleanNotes.length > 1000) {
      throw new Error('Booking notes must not exceed 1000 characters.');
    }

    const cleanIdempotency =
      idempotencyKey && String(idempotencyKey).trim().length >= 6
        ? String(idempotencyKey).trim()
        : makeId('idem');

    if (!auth.currentUser || auth.currentUser.uid !== user.id) {
      throw new Error('Firebase authentication session expired. Please sign in again.');
    }

    // Duplicate prevention check (single-field agent_id query to avoid multi-field index dependency)
    let agentBookingsSnap;
    try {
      agentBookingsSnap = await getDocs(
        query(collection(db, 'bookings'), where('agent_id', '==', user.id))
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'bookings');
    }
    const dupDoc = agentBookingsSnap.docs.find(
      (d) => d.data().idempotency_key === cleanIdempotency
    );

    const settings = await getSystemSettingsMap();
    const defaultExpiryHours = Math.max(1, Number(settings.default_expiry_hours || '48'));

    // Read current ledger balance safely before transaction
    let priorBalance = 0;
    try {
      const ledgerSnap = await getDocs(
        query(collection(db, 'agent_ledger'), where('agent_id', '==', user.id))
      );
      if (!ledgerSnap.empty) {
        const sorted = ledgerSnap.docs
          .map((d) => d.data())
          .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
        priorBalance = Number(sorted[0]?.balance_after ?? 0);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'agent_ledger');
    }

    // Helper to ensure status history, ledger debit, notification, audit, and passenger rows exist
    const persistPostBookingRecords = async (paramsForPost: {
      bookingId: string;
      bookingReference: string;
      totalFare: number;
      expiresAt: string;
      ts: string;
      routeLabel: string;
      flightNumber: string;
      skipIfAlreadyPresent?: boolean;
    }) => {
      let needHistory = true;
      let needLedger = true;
      let needPassengers = true;

      if (paramsForPost.skipIfAlreadyPresent) {
        const [histCheck, ldgCheck, paxCheck] = await Promise.all([
          getDocs(
            query(
              collection(db, 'booking_status_history'),
              where('booking_id', '==', paramsForPost.bookingId),
              where('agent_id', '==', user.id)
            )
          ).catch(() => null),
          getDocs(query(collection(db, 'agent_ledger'), where('agent_id', '==', user.id))).catch(() => null),
          getDocs(
            query(
              collection(db, 'booking_passengers'),
              where('booking_id', '==', paramsForPost.bookingId),
              where('agent_id', '==', user.id)
            )
          ).catch(() => null),
        ]);
        if (histCheck && !histCheck.empty) needHistory = false;
        if (ldgCheck && ldgCheck.docs.some((d) => d.data().booking_id === paramsForPost.bookingId)) needLedger = false;
        if (paxCheck && !paxCheck.empty) needPassengers = false;
      }

      if (needHistory || needLedger) {
        const metaBatch = writeBatch(db);
        if (needHistory) {
          metaBatch.set(doc(db, 'booking_status_history', makeId('bsh')), {
            booking_id: paramsForPost.bookingId,
            agent_id: user.id,
            agency_id: user.agencyId!,
            previous_status: null,
            new_status: 'pending',
            changed_by: user.id,
            changed_by_name: String(user.fullName || 'Agent').slice(0, 120),
            reason: 'Agent submitted group booking request',
            created_at: paramsForPost.ts,
            created_ts: serverTimestamp(),
          });
        }
        if (needLedger) {
          metaBatch.set(doc(db, 'agent_ledger', makeId('ldg')), {
            agency_id: user.agencyId!,
            agency_name: String(user.agencyName || 'Travel Agency').slice(0, 160),
            agent_id: user.id,
            booking_id: paramsForPost.bookingId,
            booking_reference: paramsForPost.bookingReference.slice(0, 40),
            payment_id: null,
            entry_type: 'debit',
            amount: paramsForPost.totalFare,
            balance_after: Math.max(0, priorBalance + paramsForPost.totalFare),
            description: `Booking Hold: ${paramsForPost.bookingReference} (${totalPassengers} Pax ${paramsForPost.routeLabel})`.slice(0, 300),
            created_by: user.id,
            created_at: paramsForPost.ts,
            created_ts: serverTimestamp(),
          });
        }
        try {
          await metaBatch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `agent_ledger/${paramsForPost.bookingId}`);
        }
      }

      if (!paramsForPost.skipIfAlreadyPresent) {
        const notifyBatch = writeBatch(db);
        notifyBatch.set(doc(db, 'notifications', makeId('ntf')), {
          agency_id: user.agencyId!,
          user_id: user.id,
          booking_id: paramsForPost.bookingId,
          notification_type: 'booking_submitted',
          title: `Booking Request Submitted: ${paramsForPost.bookingReference}`.slice(0, 200),
          message: `Your hold for ${totalPassengers} passenger(s) on ${paramsForPost.flightNumber} is active until ${new Date(paramsForPost.expiresAt).toUTCString()}.`.slice(0, 1000),
          is_read: false,
          created_at: paramsForPost.ts,
          created_ts: serverTimestamp(),
        });
        notifyBatch.set(doc(db, 'audit_logs', makeId('aud')), {
          actor_id: user.id,
          actor_name: String(user.fullName || 'Agent').slice(0, 120),
          actor_role: user.role,
          action: 'BOOKING_CREATED',
          entity_type: 'booking',
          entity_id: paramsForPost.bookingId,
          details: `Created ${paramsForPost.bookingReference} (${totalPassengers} pax, PKR ${paramsForPost.totalFare})`.slice(0, 1500),
          created_at: paramsForPost.ts,
          created_ts: serverTimestamp(),
        });
        await notifyBatch.commit().catch(() => {});
      }

      if (needPassengers) {
        // Persist passenger passport records in bounded chunks (2 per batch) so
        // Firestore Security Rules stay well below the 20-lookup limit for any group size.
        const PASSENGER_BATCH_SIZE = 2;
        for (let i = 0; i < passengers.length; i += PASSENGER_BATCH_SIZE) {
          const chunk = passengers.slice(i, i + PASSENGER_BATCH_SIZE);
          const paxBatch = writeBatch(db);
          for (const p of chunk) {
            const paxType = ['adult', 'child', 'infant'].includes(p.passengerType) ? p.passengerType : 'adult';
            paxBatch.set(doc(db, 'booking_passengers', makeId('pax')), {
              booking_id: paramsForPost.bookingId,
              agent_id: user.id,
              agency_id: user.agencyId!,
              passenger_type: paxType,
              first_name: String(p.firstName).trim().toUpperCase().slice(0, 80),
              last_name: String(p.lastName).trim().toUpperCase().slice(0, 80),
              gender: p.gender,
              date_of_birth: String(p.dateOfBirth).trim().slice(0, 20),
              nationality: String(p.nationality).trim().slice(0, 80),
              passport_number: String(p.passportNumber).trim().toUpperCase().slice(0, 32),
              passport_expiry: String(p.passportExpiry).trim().slice(0, 20),
              ticket_number: null,
              created_at: paramsForPost.ts,
              created_ts: serverTimestamp(),
            });
          }
          try {
            await paxBatch.commit();
          } catch (err) {
            handleFirestoreError(err, OperationType.WRITE, `booking_passengers/${paramsForPost.bookingId}`);
          }
        }
      }
    };

    if (dupDoc) {
      const existingData = dupDoc.data();
      await persistPostBookingRecords({
        bookingId: dupDoc.id,
        bookingReference: String(existingData.booking_reference || ''),
        totalFare: Number(existingData.total_fare || 0),
        expiresAt: String(existingData.expires_at || nowIso()),
        ts: String(existingData.created_at || nowIso()),
        routeLabel: `${existingData.departure_airport || 'XXX'}-${existingData.arrival_airport || 'XXX'}`,
        flightNumber: String(existingData.flight_number || 'FLT'),
        skipIfAlreadyPresent: true,
      });
      return {
        message: 'Duplicate submission prevented; returning existing booking.',
        duplicate: true,
        bookingId: dupDoc.id,
        bookingReference: existingData.booking_reference,
        serverNow,
      } as T;
    }

    const year = new Date().getUTCFullYear();
    const randomSeq = String(Math.floor(100000 + Math.random() * 899999));
    const bookingReference = `SZGT-${year}-${randomSeq}`;
    const bookingId = makeId('bkg');

    let txResult!: {
      bookingId: string;
      bookingReference: string;
      totalFare: number;
      expiresAt: string;
      ts: string;
      routeLabel: string;
      flightNumber: string;
      flightGroupId: string;
    };
    let capturedFlightGroupId = '';
    try {
      txResult = await runTransaction(db, async (tx) => {
        const flightRef = doc(db, 'flights', String(flightId));
        const flightSnap = await tx.get(flightRef);
        if (!flightSnap.exists()) throw new Error('Selected flight was not found.');
        const flight = flightSnap.data();
        capturedFlightGroupId = String(flight.group_id || '');

        const groupRef = doc(db, 'group_allocations', String(flight.group_id));
        const groupSnap = await tx.get(groupRef);
        if (!groupSnap.exists()) throw new Error('Group allocation not found.');
        const group = groupSnap.data();

        if (
          group.status !== 'active' ||
          !['scheduled', 'limited'].includes(String(flight.flight_status))
        ) {
          throw new Error(
            `This group flight is currently unavailable for reservations (group: ${group.status}, flight: ${flight.flight_status}).`
          );
        }
        if (new Date(group.booking_deadline).getTime() <= Date.now()) {
          throw new Error('The group booking deadline has already passed.');
        }

        if (typeof flight.available_seats !== 'number' || typeof group.available_seats !== 'number') {
          throw new Error('Flight or group seat availability record is invalid. Contact administration.');
        }
        if (
          typeof flight.adult_fare !== 'number' ||
          typeof flight.child_fare !== 'number' ||
          typeof flight.infant_fare !== 'number'
        ) {
          throw new Error('Flight fare configuration is invalid. Contact administration.');
        }

        const flightAvail = flight.available_seats;
        const groupAvail = group.available_seats;
        if (flightAvail < seatedPassengers || groupAvail < seatedPassengers) {
          throw new Error(`Insufficient seats available. Requested ${seatedPassengers} seat(s).`);
        }

        const unitAdult = flight.adult_fare;
        const unitChild = flight.child_fare;
        const unitInfant = flight.infant_fare;
        const totalFare = adultsCount * unitAdult + childrenCount * unitChild + infantsCount * unitInfant;

        const ts = nowIso().slice(0, 40);
        const deadlineMs = new Date(group.booking_deadline).getTime();
        const computedExpiryMs = Math.min(Date.now() + defaultExpiryHours * 3600 * 1000, deadlineMs);
        const expiresAt = new Date(Math.max(Date.now() + 3600 * 1000, computedExpiryMs)).toISOString().slice(0, 40);

        const nextFlightSeats = flightAvail - seatedPassengers;
        const nextGroupSeats = groupAvail - seatedPassengers;
        const currentReserved = typeof group.reserved_seats === 'number' ? group.reserved_seats : 0;

        const cleanAgencyName = String(user.agencyName || 'Travel Agency').trim().slice(0, 160) || 'Travel Agency';
        const cleanGroupName = String(group.group_name || 'Group Block').trim().slice(0, 180) || 'Group Block';
        const cleanCategory = String(group.category || 'Other International Groups').trim().slice(0, 60) || 'Other International Groups';
        const cleanFlightNo = String(flight.flight_number || 'FLT').trim().slice(0, 24) || 'FLT';
        const cleanAirlineName = String(flight.airline_name || 'Airline').trim().slice(0, 120) || 'Airline';
        const cleanAirlineIata = String(flight.airline_iata || 'XX').trim().slice(0, 4) || 'XX';
        const cleanDepAirport = String(flight.departure_airport || group.origin_code || 'XXX').trim().slice(0, 8) || 'XXX';
        const cleanArrAirport = String(flight.arrival_airport || group.destination_code || 'XXX').trim().slice(0, 8) || 'XXX';
        const cleanDepTerminal = String(flight.departure_terminal || 'Main').trim().slice(0, 64) || 'Main';
        const cleanArrTerminal = String(flight.arrival_terminal || 'Main').trim().slice(0, 64) || 'Main';
        const cleanDepDate = String(flight.departure_date || group.departure_date || ts.slice(0, 10)).trim().slice(0, 32);
        const cleanDepTime = String(flight.departure_time || '00:00').trim().slice(0, 16) || '00:00';
        const cleanArrDate = String(flight.arrival_date || cleanDepDate).trim().slice(0, 32);
        const cleanArrTime = String(flight.arrival_time || '00:00').trim().slice(0, 16) || '00:00';
        const cleanReturnDate = group.return_date ? String(group.return_date).trim().slice(0, 32) : null;
        const cleanBaggage = String(flight.baggage_allowance || group.baggage_allowance || '30 KG').trim().slice(0, 140) || '30 KG';

        tx.update(flightRef, {
          available_seats: nextFlightSeats,
          flight_status: nextFlightSeats === 0 ? 'closed' : flight.flight_status,
          updated_at: ts,
          updated_ts: serverTimestamp(),
        });

        tx.update(groupRef, {
          available_seats: nextGroupSeats,
          reserved_seats: currentReserved + seatedPassengers,
          status: nextGroupSeats === 0 ? 'sold_out' : group.status,
          updated_at: ts,
          updated_ts: serverTimestamp(),
        });

        tx.set(doc(db, 'bookings', bookingId), {
          booking_reference: bookingReference.slice(0, 40),
          idempotency_key: cleanIdempotency.slice(0, 128),
          agent_id: user.id,
          agency_id: user.agencyId!,
          agency_name: cleanAgencyName,
          agency_phone: String(user.phone || '').slice(0, 40),
          agency_email: String(user.email || '').slice(0, 160),
          agency_address: String(user.businessAddress || '').slice(0, 300),
          owner_name: String(user.ownerName || user.fullName || 'Agent').slice(0, 120),
          group_id: String(flight.group_id),
          group_name: cleanGroupName,
          category: cleanCategory,
          flight_id: flightSnap.id,
          flight_number: cleanFlightNo,
          airline_name: cleanAirlineName,
          airline_iata: cleanAirlineIata,
          departure_airport: cleanDepAirport,
          arrival_airport: cleanArrAirport,
          departure_terminal: cleanDepTerminal,
          arrival_terminal: cleanArrTerminal,
          departure_date: cleanDepDate,
          departure_time: cleanDepTime,
          arrival_date: cleanArrDate,
          arrival_time: cleanArrTime,
          return_date: cleanReturnDate,
          baggage_allowance: cleanBaggage,
          adults_count: adultsCount,
          children_count: childrenCount,
          infants_count: infantsCount,
          seated_passengers: seatedPassengers,
          total_passengers: totalPassengers,
          unit_adult_fare: unitAdult,
          unit_child_fare: unitChild,
          unit_infant_fare: unitInfant,
          total_fare: totalFare,
          amount_paid: 0,
          remaining_balance: totalFare,
          booking_status: 'pending',
          payment_status: 'unpaid',
          airline_pnr: null,
          notes: cleanNotes ? cleanNotes.slice(0, 1000) : null,
          is_demo: Boolean(flight.is_demo),
          expires_at: expiresAt,
          expiring_notified: false,
          created_at: ts,
          updated_at: ts,
          created_ts: serverTimestamp(),
          updated_ts: serverTimestamp(),
        });

        return {
          bookingId,
          bookingReference,
          totalFare,
          expiresAt,
          ts,
          routeLabel: `${cleanDepAirport}-${cleanArrAirport}`,
          flightNumber: cleanFlightNo,
          flightGroupId: String(flight.group_id),
        };
      });
    } catch (err: any) {
      const msgLower = String(err?.message || '').toLowerCase();
      if (msgLower.includes('permission') || err?.code === 'permission-denied') {
        try {
          const validIdRe = /^[a-zA-Z0-9_-]{1,128}$/;
          const [uSnap, agSnap, fSnap] = await Promise.all([
            getDoc(doc(db, 'users', user.id)),
            user.agencyId ? getDoc(doc(db, 'agencies', user.agencyId)) : Promise.resolve(null),
            getDoc(doc(db, 'flights', String(flightId))),
          ]);
          const reasons: string[] = [];
          if (!validIdRe.test(user.id)) reasons.push(`Invalid user ID format: ${user.id}`);
          if (!user.agencyId || !validIdRe.test(user.agencyId)) reasons.push(`Invalid agency ID format: ${String(user.agencyId)}`);
          if (!validIdRe.test(String(flightId))) reasons.push(`Invalid flight ID format: ${String(flightId)}`);
          if (!uSnap.exists()) reasons.push('User profile document missing in Firestore.');
          else {
            const ud = uSnap.data();
            if (ud.is_active !== true) reasons.push(`User is_active must be boolean true (found ${String(ud.is_active)}).`);
            if (ud.role !== 'agent') reasons.push(`User role is "${ud.role}" instead of "agent".`);
            if (ud.agency_id !== user.agencyId) reasons.push('User agency_id mismatch.');
          }
          if (!agSnap || !agSnap.exists()) reasons.push('Agency profile document missing in Firestore.');
          else if (agSnap.data().status !== 'approved') reasons.push(`Agency status is "${agSnap.data().status}" (must be "approved").`);
          if (fSnap.exists()) {
            const fd = fSnap.data();
            if (!['scheduled', 'limited'].includes(String(fd.flight_status))) {
              reasons.push(`Flight status is "${fd.flight_status}".`);
            }
            if (typeof fd.available_seats !== 'number') {
              reasons.push(`Flight available_seats is ${typeof fd.available_seats} instead of number.`);
            }
            const gId = capturedFlightGroupId || String(fd.group_id || '');
            if (!validIdRe.test(gId)) reasons.push(`Invalid group ID format: ${gId}`);
            if (gId) {
              const gSnap = await getDoc(doc(db, 'group_allocations', gId));
              if (!gSnap.exists()) reasons.push('Linked group allocation document missing.');
              else {
                const gd = gSnap.data();
                if (gd.status !== 'active') reasons.push(`Group status is "${gd.status}".`);
                if (typeof gd.available_seats !== 'number') reasons.push(`Group available_seats is ${typeof gd.available_seats}.`);
              }
            }
          }
          if (reasons.length > 0) {
            console.error('[Booking Diagnostic]', reasons.join(' | '));
            throw new Error(`Booking rejected by security rules: ${reasons.join(' ')}`);
          }
        } catch (diagErr: any) {
          if (String(diagErr?.message || '').startsWith('Booking rejected by security rules:')) {
            throw diagErr;
          }
        }
      }
      handleFirestoreError(err, OperationType.WRITE, `bookings/${bookingId}`);
    }

    await persistPostBookingRecords({
      ...txResult,
      skipIfAlreadyPresent: false,
    });

    return {
      message: 'Booking request confirmed and seats temporarily held.',
      bookingId: txResult.bookingId,
      bookingReference: txResult.bookingReference,
      totalFare: txResult.totalFare,
      expiresAt: txResult.expiresAt,
      serverNow,
    } as T;
  }

  // --------------------------------------------------------------------------
  // BOOKINGS LIST & DETAIL
  // --------------------------------------------------------------------------
  if (pathOnly === '/bookings' && method === 'GET') {
    await runClientAdminExpirySweep(user);
    const statusFilter = params.get('status');
    const search = params.get('search')?.trim().toLowerCase();
    const page = Math.max(1, Number(params.get('page') || '1'));
    const pageSize = Math.min(100, Math.max(1, Number(params.get('pageSize') || '15')));

    try {
      const constraints: QueryConstraint[] = [];
      if (user.role === 'agent') {
        constraints.push(where('agent_id', '==', user.id));
      }
      const [bSnap, tSnap] = await Promise.all([
        getDocs(query(collection(db, 'bookings'), ...constraints)),
        user.role === 'agent'
          ? getDocs(query(collection(db, 'tickets'), where('agent_id', '==', user.id)))
          : getDocs(collection(db, 'tickets')),
      ]);

      const ticketCounts = new Map<string, number>();
      tSnap.forEach((d) => {
        const bid = d.data().booking_id;
        ticketCounts.set(bid, (ticketCounts.get(bid) || 0) + 1);
      });

      let all = bSnap.docs
        .map((d) => mapBooking(d.id, d.data(), ticketCounts.get(d.id) || 0))
        .sort((a, b) => b.created_at.localeCompare(a.created_at));

      if (statusFilter && statusFilter !== 'ALL') {
        if (statusFilter === 'confirmed_or_ticketed') {
          all = all.filter((b) => b.booking_status === 'confirmed' || b.booking_status === 'ticketed');
        } else {
          all = all.filter((b) => b.booking_status === statusFilter);
        }
      }
      if (search) {
        all = all.filter(
          (b) =>
            b.booking_reference.toLowerCase().includes(search) ||
            (b.airline_pnr || '').toLowerCase().includes(search) ||
            b.agency_name.toLowerCase().includes(search) ||
            b.flight_number.toLowerCase().includes(search)
        );
      }

      const total = all.length;
      const offset = (page - 1) * pageSize;
      const bookings = all.slice(offset, offset + pageSize);
      return { bookings, total, page, pageSize, serverNow } as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'bookings');
    }
  }

  const bookingDetailMatch = pathOnly.match(/^\/bookings\/([^/]+)$/);
  if (bookingDetailMatch && method === 'GET') {
    await runClientAdminExpirySweep(user);
    const bookingId = bookingDetailMatch[1];
    try {
      const bSnap = await getDoc(doc(db, 'bookings', bookingId));
      if (!bSnap.exists()) throw new Error('Booking not found.');
      const bData = bSnap.data();
      if (user.role === 'agent' && bData.agent_id !== user.id && bData.agency_id !== user.agencyId) {
        throw new Error('Access denied to another agency booking.');
      }

      const subConstraints: QueryConstraint[] = [where('booking_id', '==', bookingId)];
      if (user.role === 'agent') {
        subConstraints.push(where('agent_id', '==', user.id));
      }

      const [paxSnap, histSnap, paySnap, tktSnap] = await Promise.all([
        getDocs(query(collection(db, 'booking_passengers'), ...subConstraints)),
        getDocs(query(collection(db, 'booking_status_history'), ...subConstraints)),
        getDocs(query(collection(db, 'payments'), ...subConstraints)),
        getDocs(query(collection(db, 'tickets'), ...subConstraints)),
      ]);

      const passengers: BookingPassenger[] = paxSnap.docs
        .map((d) => ({
          id: d.id,
          booking_id: d.data().booking_id,
          passenger_type: d.data().passenger_type,
          first_name: d.data().first_name,
          last_name: d.data().last_name,
          gender: d.data().gender,
          date_of_birth: d.data().date_of_birth,
          nationality: d.data().nationality,
          passport_number: d.data().passport_number,
          passport_expiry: d.data().passport_expiry,
          ticket_number: d.data().ticket_number ?? null,
        }))
        .sort((a, b) => a.id.localeCompare(b.id));

      const statusHistory: BookingStatusHistory[] = histSnap.docs
        .map((d) => ({
          id: d.id,
          booking_id: d.data().booking_id,
          previous_status: d.data().previous_status ?? null,
          new_status: d.data().new_status,
          changed_by_name: d.data().changed_by_name ?? null,
          reason: d.data().reason ?? null,
          created_at: d.data().created_at,
        }))
        .sort((a, b) => b.created_at.localeCompare(a.created_at));

      const payments: PaymentRecord[] = paySnap.docs
        .map((d) => ({
          id: d.id,
          agency_id: d.data().agency_id,
          agency_name: d.data().agency_name,
          booking_id: d.data().booking_id,
          booking_reference: d.data().booking_reference,
          payment_date: d.data().payment_date,
          payment_method: d.data().payment_method,
          amount: Number(d.data().amount ?? 0),
          transaction_reference: d.data().transaction_reference,
          notes: d.data().notes ?? null,
          recorded_by_name: d.data().recorded_by_name,
        }))
        .sort((a, b) => b.payment_date.localeCompare(a.payment_date));

      const tickets: TicketDocument[] = tktSnap.docs
        .map((d) => ({
          id: d.id,
          booking_id: d.data().booking_id,
          booking_reference: d.data().booking_reference,
          agency_name: d.data().agency_name,
          flight_number: d.data().flight_number,
          departure_airport: d.data().departure_airport,
          arrival_airport: d.data().arrival_airport,
          airline_pnr: d.data().airline_pnr,
          ticket_number: d.data().ticket_number ?? null,
          file_name: d.data().file_name,
          storage_path: d.data().storage_path,
          download_url: d.data().download_url,
          file_size: Number(d.data().file_size ?? 0),
          issued_at: d.data().issued_at,
          uploaded_by_name: d.data().uploaded_by_name,
        }))
        .sort((a, b) => b.issued_at.localeCompare(a.issued_at));

      return {
        booking: mapBooking(bSnap.id, bData, tickets.length),
        passengers,
        statusHistory,
        payments,
        tickets,
        serverNow,
      } as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `bookings/${bookingId}`);
    }
  }

  // --------------------------------------------------------------------------
  // LEDGER, PAYMENTS & NOTIFICATIONS
  // --------------------------------------------------------------------------
  if (pathOnly === '/ledger' && method === 'GET') {
    const requestedAgency = params.get('agencyId');
    const targetAgencyId = user.role === 'agent' ? user.agencyId : requestedAgency;
    try {
      const ledgerSnap =
        user.role === 'agent'
          ? await getDocs(query(collection(db, 'agent_ledger'), where('agent_id', '==', user.id)))
          : targetAgencyId
          ? await getDocs(query(collection(db, 'agent_ledger'), where('agency_id', '==', targetAgencyId)))
          : await getDocs(query(collection(db, 'agent_ledger'), orderBy('created_at', 'desc'), limit(200)));

      const ledger: LedgerEntry[] = ledgerSnap.docs
        .map((d) => ({
          id: d.id,
          agency_id: d.data().agency_id,
          agency_name: d.data().agency_name,
          booking_id: d.data().booking_id ?? null,
          booking_reference: d.data().booking_reference ?? null,
          entry_type: d.data().entry_type,
          amount: Number(d.data().amount ?? 0),
          balance_after: Number(d.data().balance_after ?? 0),
          description: d.data().description,
          created_at: d.data().created_at,
        }))
        .sort((a, b) => b.created_at.localeCompare(a.created_at));

      let summary = { totalBookedAmount: 0, totalPaid: 0, outstandingBalance: 0, creditLimit: 0 };
      if (targetAgencyId) {
        const [agSnap, bSnap] = await Promise.all([
          getDoc(doc(db, 'agencies', targetAgencyId)),
          user.role === 'agent'
            ? getDocs(query(collection(db, 'bookings'), where('agent_id', '==', user.id)))
            : getDocs(query(collection(db, 'bookings'), where('agency_id', '==', targetAgencyId))),
        ]);
        let totalBookedAmount = 0;
        let totalPaid = 0;
        let outstandingBalance = 0;
        bSnap.forEach((d) => {
          const b = d.data();
          totalPaid += Number(b.amount_paid ?? 0);
          if (['pending', 'confirmed', 'ticketed'].includes(b.booking_status)) {
            totalBookedAmount += Number(b.total_fare ?? 0);
            outstandingBalance += Number(b.remaining_balance ?? 0);
          }
        });
        summary = {
          totalBookedAmount,
          totalPaid,
          outstandingBalance,
          creditLimit: agSnap.exists() ? Number(agSnap.data().credit_limit ?? 0) : 0,
        };
      }
      return { ledger, summary, serverNow } as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'agent_ledger');
    }
  }

  if (pathOnly === '/payments' && method === 'GET') {
    const requestedAgency = params.get('agencyId');
    try {
      const snap =
        user.role === 'agent'
          ? await getDocs(query(collection(db, 'payments'), where('agent_id', '==', user.id)))
          : requestedAgency
          ? await getDocs(query(collection(db, 'payments'), where('agency_id', '==', requestedAgency)))
          : await getDocs(collection(db, 'payments'));

      const payments: PaymentRecord[] = snap.docs
        .map((d) => ({
          id: d.id,
          agency_id: d.data().agency_id,
          agency_name: d.data().agency_name,
          booking_id: d.data().booking_id,
          booking_reference: d.data().booking_reference,
          payment_date: d.data().payment_date,
          payment_method: d.data().payment_method,
          amount: Number(d.data().amount ?? 0),
          transaction_reference: d.data().transaction_reference,
          notes: d.data().notes ?? null,
          recorded_by_name: d.data().recorded_by_name,
        }))
        .sort((a, b) => b.payment_date.localeCompare(a.payment_date));
      return { payments, serverNow } as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'payments');
    }
  }

  if (pathOnly === '/notifications' && method === 'GET') {
    try {
      const snap =
        user.role === 'agent'
          ? await getDocs(query(collection(db, 'notifications'), where('user_id', '==', user.id)))
          : await getDocs(collection(db, 'notifications'));
      const notifications: PortalNotification[] = snap.docs
        .map((d) => ({
          id: d.id,
          notification_type: d.data().notification_type,
          booking_id: d.data().booking_id ?? null,
          title: d.data().title,
          message: d.data().message,
          is_read: d.data().is_read ? 1 : 0,
          created_at: d.data().created_at,
        }))
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
        .slice(0, 60);
      return { notifications, serverNow } as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'notifications');
    }
  }

  const notifReadMatch = pathOnly.match(/^\/notifications\/([^/]+)\/read$/);
  if (notifReadMatch && method === 'PATCH') {
    const nid = notifReadMatch[1];
    try {
      await updateDoc(doc(db, 'notifications', nid), { is_read: true });
      return { success: true } as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `notifications/${nid}`);
    }
  }

  if (pathOnly === '/notifications/read-all' && method === 'POST') {
    try {
      const snap = await getDocs(
        query(collection(db, 'notifications'), where('user_id', '==', user.id))
      );
      const unreadDocs = snap.docs.filter((d) => !d.data().is_read);
      if (unreadDocs.length > 0) {
        const batch = writeBatch(db);
        unreadDocs.forEach((d) => batch.update(d.ref, { is_read: true }));
        await batch.commit();
      }
      return { success: true } as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'notifications');
    }
  }

  // --------------------------------------------------------------------------
  // ADMIN OPERATIONS
  // --------------------------------------------------------------------------
  if (pathOnly === '/admin/overview' && method === 'GET') {
    assertAdmin(user);
    await runClientAdminExpirySweep(user);
    try {
      const [bSnap, gSnap, agSnap, audSnap] = await Promise.all([
        getDocs(collection(db, 'bookings')),
        getDocs(collection(db, 'group_allocations')),
        getDocs(collection(db, 'agencies')),
        getDocs(query(collection(db, 'audit_logs'), orderBy('created_at', 'desc'), limit(12))),
      ]);

      const allBookings = bSnap.docs.map((d) => mapBooking(d.id, d.data()));
      const kpis = {
        totalBookings: allBookings.length,
        pendingBookings: allBookings.filter((b) => b.booking_status === 'pending').length,
        confirmedBookings: allBookings.filter((b) => b.booking_status === 'confirmed').length,
        ticketedBookings: allBookings.filter((b) => b.booking_status === 'ticketed').length,
        expiredBookings: allBookings.filter((b) => b.booking_status === 'expired').length,
        totalRevenue: allBookings
          .filter((b) => ['pending', 'confirmed', 'ticketed'].includes(b.booking_status))
          .reduce((s, b) => s + b.total_fare, 0),
        totalCollected: allBookings.reduce((s, b) => s + b.amount_paid, 0),
        totalReceivable: allBookings
          .filter((b) => ['pending', 'confirmed', 'ticketed'].includes(b.booking_status))
          .reduce((s, b) => s + b.remaining_balance, 0),
        activeGroups: 0,
        availableSeats: 0,
        totalSeats: 0,
        pendingAgencies: 0,
        totalAgencies: agSnap.size,
      };

      gSnap.forEach((d) => {
        const g = d.data();
        if (g.status === 'active') {
          kpis.activeGroups++;
          kpis.availableSeats += Number(g.available_seats || 0);
          kpis.totalSeats += Number(g.total_seats || 0);
        }
      });

      agSnap.forEach((d) => {
        if (d.data().status === 'pending') kpis.pendingAgencies++;
      });

      const expiringSoon = allBookings
        .filter((b) => b.booking_status === 'pending')
        .sort((a, b) => a.expires_at.localeCompare(b.expires_at))
        .slice(0, 6);

      const recentAudit = audSnap.docs.map((d) => ({
        id: d.id,
        actor_name: d.data().actor_name || 'System',
        action: d.data().action,
        entity_type: d.data().entity_type,
        details: d.data().details || '',
        created_at: d.data().created_at,
      }));

      return { kpis, expiringSoon, recentAudit, serverNow } as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'bookings');
    }
  }

  if (pathOnly === '/admin/airlines' && method === 'POST') {
    assertPerm(user, 'manage_airlines');
    const { name, iataCode, country = 'Pakistan' } = parseBody(options.body);
    const cleanName = String(name || '').trim();
    const cleanIata = String(iataCode || '').trim().toUpperCase();
    const cleanCountry = String(country || 'Pakistan').trim();
    if (cleanName.length < 2) throw new Error('Airline name must be at least 2 characters.');
    if (cleanIata.length < 2 || cleanIata.length > 4) throw new Error('IATA code must be 2–4 characters.');
    if (cleanCountry.length < 2) throw new Error('Country must be at least 2 characters.');
    const id = makeId('air');
    const ts = nowIso();
    try {
      await setDoc(doc(db, 'airlines', id), {
        name: cleanName,
        iata_code: cleanIata,
        country: cleanCountry,
        is_active: true,
        created_at: ts,
        updated_at: ts,
        created_ts: serverTimestamp(),
        updated_ts: serverTimestamp(),
      });
      await writeAuditLog(user, 'AIRLINE_CREATED', 'airline', id, `Added airline ${cleanName}`);
      return { id, serverNow } as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `airlines/${id}`);
    }
  }

  const airlineMatch = pathOnly.match(/^\/admin\/airlines\/([^/]+)$/);
  if (airlineMatch && method === 'PATCH') {
    assertPerm(user, 'manage_airlines');
    const id = airlineMatch[1];
    const { name, iataCode, country, isActive } = parseBody(options.body);
    const updates: any = { updated_at: nowIso(), updated_ts: serverTimestamp() };
    if (name !== undefined) updates.name = String(name).trim();
    if (iataCode !== undefined) updates.iata_code = String(iataCode).trim().toUpperCase();
    if (country !== undefined) updates.country = String(country).trim();
    if (typeof isActive === 'boolean') updates.is_active = isActive;
    try {
      await updateDoc(doc(db, 'airlines', id), updates);
      return { success: true } as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `airlines/${id}`);
    }
  }

  if (pathOnly === '/admin/groups' && method === 'POST') {
    assertPerm(user, 'manage_groups');
    const b = parseBody(options.body);
    if (!b.groupName || !b.category || !b.airlineId || !b.originCode || !b.destinationCode || !b.departureDate || !b.totalSeats || !b.adultFare) {
      throw new Error('Missing required group allocation fields.');
    }
    const cleanGroupName = String(b.groupName).trim();
    const cleanOriginCode = String(b.originCode).trim().toUpperCase();
    const cleanOriginCity = String(b.originCity || b.originCode).trim();
    const cleanDestCode = String(b.destinationCode).trim().toUpperCase();
    const cleanDestCity = String(b.destinationCity || b.destinationCode).trim();
    const totalSeats = Number(b.totalSeats);
    const availableSeats = b.availableSeats !== undefined ? Number(b.availableSeats) : totalSeats;
    const adultFare = Number(b.adultFare);
    const childFare = Number(b.childFare ?? Math.round(adultFare * 0.85));
    const infantFare = Number(b.infantFare ?? Math.round(adultFare * 0.25));

    if (cleanGroupName.length < 3) throw new Error('Group name must be at least 3 characters.');
    if (cleanOriginCode.length < 3 || cleanDestCode.length < 3) throw new Error('Airport IATA codes must be at least 3 characters.');
    if (cleanOriginCity.length < 2 || cleanDestCity.length < 2) throw new Error('Origin and destination cities must be at least 2 characters.');
    if (!Number.isFinite(totalSeats) || totalSeats < 1) throw new Error('Total seats must be at least 1.');
    if (!Number.isFinite(availableSeats) || availableSeats < 0 || availableSeats > totalSeats) {
      throw new Error('Available seats must be between 0 and total seats.');
    }
    if (adultFare < 0 || childFare < 0 || infantFare < 0) throw new Error('Fares cannot be negative.');

    const airSnap = await getDoc(doc(db, 'airlines', String(b.airlineId)));
    if (!airSnap.exists()) throw new Error('Selected airline does not exist.');
    const air = airSnap.data();

    const id = makeId('grp');
    const ts = nowIso();

    try {
      await setDoc(doc(db, 'group_allocations', id), {
        group_name: cleanGroupName,
        category: b.category,
        airline_id: airSnap.id,
        airline_name: air.name,
        airline_iata: air.iata_code,
        origin_code: cleanOriginCode,
        origin_city: cleanOriginCity,
        destination_code: cleanDestCode,
        destination_city: cleanDestCity,
        departure_date: b.departureDate,
        return_date: b.returnDate || null,
        total_seats: totalSeats,
        available_seats: availableSeats,
        reserved_seats: Math.max(0, totalSeats - availableSeats),
        adult_fare: adultFare,
        child_fare: childFare,
        infant_fare: infantFare,
        baggage_allowance: String(b.baggageAllowance || '30 KG + 7 KG Hand'),
        booking_deadline: b.bookingDeadline || addHoursIso(24 * 7),
        status: b.status || 'active',
        description: b.description ? String(b.description).trim() : null,
        is_demo: false,
        created_at: ts,
        updated_at: ts,
        created_ts: serverTimestamp(),
        updated_ts: serverTimestamp(),
      });
      await writeAuditLog(user, 'GROUP_CREATED', 'group', id, `Created group ${cleanGroupName}`);
      return { id, serverNow } as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `group_allocations/${id}`);
    }
  }

  const groupAdminMatch = pathOnly.match(/^\/admin\/groups\/([^/]+)$/);
  if (groupAdminMatch && method === 'PATCH') {
    assertPerm(user, 'manage_groups');
    const id = groupAdminMatch[1];
    const b = parseBody(options.body);
    const updates: any = { updated_at: nowIso(), updated_ts: serverTimestamp() };
    if (b.groupName !== undefined) updates.group_name = String(b.groupName).trim();
    if (b.category !== undefined) updates.category = b.category;
    if (b.airlineId !== undefined) {
      const airSnap = await getDoc(doc(db, 'airlines', String(b.airlineId)));
      if (airSnap.exists()) {
        updates.airline_id = airSnap.id;
        updates.airline_name = airSnap.data().name;
        updates.airline_iata = airSnap.data().iata_code;
      }
    }
    if (b.originCode !== undefined) updates.origin_code = String(b.originCode).toUpperCase();
    if (b.originCity !== undefined) updates.origin_city = b.originCity;
    if (b.destinationCode !== undefined) updates.destination_code = String(b.destinationCode).toUpperCase();
    if (b.destinationCity !== undefined) updates.destination_city = b.destinationCity;
    if (b.departureDate !== undefined) updates.departure_date = b.departureDate;
    if (b.returnDate !== undefined) updates.return_date = b.returnDate || null;
    if (b.totalSeats !== undefined) updates.total_seats = Number(b.totalSeats);
    if (b.availableSeats !== undefined) updates.available_seats = Number(b.availableSeats);
    if (b.adultFare !== undefined) updates.adult_fare = Number(b.adultFare);
    if (b.childFare !== undefined) updates.child_fare = Number(b.childFare);
    if (b.infantFare !== undefined) updates.infant_fare = Number(b.infantFare);
    if (b.baggageAllowance !== undefined) updates.baggage_allowance = b.baggageAllowance;
    if (b.bookingDeadline !== undefined) updates.booking_deadline = b.bookingDeadline;
    if (b.status !== undefined) updates.status = b.status;
    if (b.description !== undefined) updates.description = b.description || null;

    try {
      const grpRef = doc(db, 'group_allocations', id);
      if (updates.total_seats !== undefined || updates.available_seats !== undefined) {
        const curSnap = await getDoc(grpRef);
        if (!curSnap.exists()) throw new Error('Group allocation not found.');
        const cur = curSnap.data();
        const nextTotal = Math.max(0, Number(updates.total_seats ?? cur.total_seats ?? 0));
        const nextAvail = Math.min(nextTotal, Math.max(0, Number(updates.available_seats ?? cur.available_seats ?? 0)));
        updates.total_seats = nextTotal;
        updates.available_seats = nextAvail;
        updates.reserved_seats = Math.max(0, nextTotal - nextAvail);
      }
      await updateDoc(grpRef, updates);
      await writeAuditLog(user, 'GROUP_UPDATED', 'group', id, `Updated group ${id}`);
      return { success: true } as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `group_allocations/${id}`);
    }
  }

  if (groupAdminMatch && method === 'DELETE') {
    assertPerm(user, 'manage_groups');
    const id = groupAdminMatch[1];
    try {
      const bSnap = await getDocs(query(collection(db, 'bookings'), where('group_id', '==', id)));
      const hasActive = bSnap.docs.some((d) =>
        ['pending', 'confirmed', 'ticketed'].includes(d.data().booking_status)
      );
      if (hasActive) {
        throw new Error('Cannot delete a group that has active, confirmed, or ticketed bookings.');
      }
      await deleteDoc(doc(db, 'group_allocations', id));
      await writeAuditLog(user, 'GROUP_DELETED', 'group', id, 'Deleted group allocation');
      return { success: true } as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `group_allocations/${id}`);
    }
  }

  if (pathOnly === '/admin/flights' && method === 'POST') {
    assertPerm(user, 'manage_flights');
    const b = parseBody(options.body);
    if (!b.groupId || !b.airlineId || !b.flightNumber || !b.departureAirport || !b.arrivalAirport || !b.departureDate || !b.departureTime) {
      throw new Error('Group allocation, airline, flight number, airports, and departure schedule are required.');
    }
    const cleanFlightNo = String(b.flightNumber).trim().toUpperCase();
    if (cleanFlightNo.length < 2 || cleanFlightNo.length > 24) {
      throw new Error('Flight number must be 2–24 characters.');
    }
    const [grpSnap, airSnap] = await Promise.all([
      getDoc(doc(db, 'group_allocations', String(b.groupId))),
      getDoc(doc(db, 'airlines', String(b.airlineId))),
    ]);
    if (!grpSnap.exists()) throw new Error('Selected group allocation was not found. Create a group first.');
    if (!airSnap.exists()) throw new Error('Selected airline not found.');
    const air = airSnap.data();

    const id = makeId('flt');
    const ts = nowIso();
    try {
      await setDoc(doc(db, 'flights', id), {
        group_id: grpSnap.id,
        airline_id: airSnap.id,
        airline_name: air.name,
        airline_iata: air.iata_code,
        flight_number: cleanFlightNo,
        departure_airport: String(b.departureAirport).trim().toUpperCase(),
        arrival_airport: String(b.arrivalAirport).trim().toUpperCase(),
        departure_terminal: b.departureTerminal || 'Main',
        arrival_terminal: b.arrivalTerminal || 'Main',
        departure_date: b.departureDate,
        departure_time: b.departureTime,
        arrival_date: b.arrivalDate || b.departureDate,
        arrival_time: b.arrivalTime || b.departureTime,
        baggage_allowance: b.baggageAllowance || '30 KG + 7 KG Hand',
        flight_status: b.flightStatus || 'scheduled',
        available_seats: Math.max(0, Number(b.availableSeats ?? 20)),
        adult_fare: Math.max(0, Number(b.adultFare)),
        child_fare: Math.max(0, Number(b.childFare ?? 0)),
        infant_fare: Math.max(0, Number(b.infantFare ?? 0)),
        is_demo: false,
        created_at: ts,
        updated_at: ts,
        created_ts: serverTimestamp(),
        updated_ts: serverTimestamp(),
      });
      await writeAuditLog(user, 'FLIGHT_CREATED', 'flight', id, `Added flight ${cleanFlightNo}`);
      return { id, serverNow } as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `flights/${id}`);
    }
  }

  const flightAdminMatch = pathOnly.match(/^\/admin\/flights\/([^/]+)$/);
  if (flightAdminMatch && method === 'PATCH') {
    assertPerm(user, 'manage_flights');
    const id = flightAdminMatch[1];
    const b = parseBody(options.body);
    const updates: any = { updated_at: nowIso(), updated_ts: serverTimestamp() };
    if (b.groupId !== undefined) updates.group_id = b.groupId;
    if (b.airlineId !== undefined) {
      const airSnap = await getDoc(doc(db, 'airlines', String(b.airlineId)));
      if (airSnap.exists()) {
        updates.airline_id = airSnap.id;
        updates.airline_name = airSnap.data().name;
        updates.airline_iata = airSnap.data().iata_code;
      }
    }
    if (b.flightNumber !== undefined) updates.flight_number = String(b.flightNumber).toUpperCase();
    if (b.departureAirport !== undefined) updates.departure_airport = String(b.departureAirport).toUpperCase();
    if (b.arrivalAirport !== undefined) updates.arrival_airport = String(b.arrivalAirport).toUpperCase();
    if (b.departureTerminal !== undefined) updates.departure_terminal = b.departureTerminal;
    if (b.arrivalTerminal !== undefined) updates.arrival_terminal = b.arrivalTerminal;
    if (b.departureDate !== undefined) updates.departure_date = b.departureDate;
    if (b.departureTime !== undefined) updates.departure_time = b.departureTime;
    if (b.arrivalDate !== undefined) updates.arrival_date = b.arrivalDate;
    if (b.arrivalTime !== undefined) updates.arrival_time = b.arrivalTime;
    if (b.baggageAllowance !== undefined) updates.baggage_allowance = b.baggageAllowance;
    if (b.flightStatus !== undefined) updates.flight_status = b.flightStatus;
    if (b.availableSeats !== undefined) updates.available_seats = Number(b.availableSeats);
    if (b.adultFare !== undefined) updates.adult_fare = Number(b.adultFare);
    if (b.childFare !== undefined) updates.child_fare = Number(b.childFare);
    if (b.infantFare !== undefined) updates.infant_fare = Number(b.infantFare);

    try {
      await updateDoc(doc(db, 'flights', id), updates);
      return { success: true } as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `flights/${id}`);
    }
  }

  // --------------------------------------------------------------------------
  // ADMIN AGENTS & STAFF
  // --------------------------------------------------------------------------
  if (pathOnly === '/admin/agents' && method === 'GET') {
    assertAdmin(user);
    try {
      const [agSnap, bSnap] = await Promise.all([
        getDocs(collection(db, 'agencies')),
        getDocs(collection(db, 'bookings')),
      ]);
      const countMap = new Map<string, number>();
      const balMap = new Map<string, number>();
      bSnap.forEach((d) => {
        const b = d.data();
        countMap.set(b.agency_id, (countMap.get(b.agency_id) || 0) + 1);
        if (['pending', 'confirmed', 'ticketed'].includes(b.booking_status)) {
          balMap.set(b.agency_id, (balMap.get(b.agency_id) || 0) + Number(b.remaining_balance || 0));
        }
      });

      const orderMap: Record<string, number> = { pending: 0, approved: 1, suspended: 2, rejected: 3 };
      const agencies: AgencyAccount[] = agSnap.docs
        .map((d) => {
          const a = d.data();
          return {
            id: d.id,
            agency_name: a.agency_name,
            owner_name: a.owner_name,
            email: a.email,
            phone: a.phone,
            whatsapp: a.whatsapp,
            business_address: a.business_address,
            status: a.status,
            credit_limit: Number(a.credit_limit ?? 0),
            username: a.username,
            booking_count: countMap.get(d.id) || 0,
            outstanding_balance: balMap.get(d.id) || 0,
            created_at: a.created_at,
          };
        })
        .sort((a, b) => (orderMap[a.status] ?? 9) - (orderMap[b.status] ?? 9) || b.created_at.localeCompare(a.created_at));

      return { agencies, serverNow } as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'agencies');
    }
  }

  const adminAgentMatch = pathOnly.match(/^\/admin\/agents\/([^/]+)$/);
  if (adminAgentMatch && method === 'PATCH') {
    assertPerm(user, 'manage_agents');
    const agencyId = adminAgentMatch[1];
    const { status, creditLimit } = parseBody(options.body);

    try {
      const agRef = doc(db, 'agencies', agencyId);
      const agSnap = await getDoc(agRef);
      if (!agSnap.exists()) throw new Error('Agency not found.');
      const ag = agSnap.data();

      const nextStatus =
        status && ['pending', 'approved', 'rejected', 'suspended'].includes(status) ? status : ag.status;
      const nextLimit = creditLimit !== undefined ? Math.max(0, Number(creditLimit)) : Number(ag.credit_limit || 0);
      const ts = nowIso();

      const batch = writeBatch(db);
      batch.update(agRef, {
        status: nextStatus,
        credit_limit: nextLimit,
        updated_at: ts,
        updated_ts: serverTimestamp(),
      });

      if (nextStatus !== ag.status) {
        batch.set(doc(db, 'notifications', makeId('ntf')), {
          agency_id: agencyId,
          user_id: ag.owner_uid,
          booking_id: null,
          notification_type: 'agent_status',
          title: `Agency Status Updated: ${nextStatus.toUpperCase()}`,
          message: `Your agency registration status is now ${nextStatus}.`,
          is_read: false,
          created_at: ts,
          created_ts: serverTimestamp(),
        });
      }

      batch.set(doc(db, 'audit_logs', makeId('aud')), {
        actor_id: user.id,
        actor_name: user.fullName,
        actor_role: user.role,
        action: 'AGENCY_UPDATED',
        entity_type: 'agency',
        entity_id: agencyId,
        details: `Status: ${nextStatus}, Credit Limit: ${nextLimit}`,
        created_at: ts,
        created_ts: serverTimestamp(),
      });

      await batch.commit();
      return { success: true } as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `agencies/${agencyId}`);
    }
  }

  if (pathOnly === '/admin/staff' && method === 'GET') {
    assertAdmin(user);
    if (user.role !== 'super_admin') throw new Error('Only Super Admin can manage staff permissions.');
    try {
      const snap = await getDocs(collection(db, 'users'));
      const mapped: StaffAccount[] = snap.docs.map((d) => ({
        id: d.id,
        username: d.data().username,
        full_name: d.data().full_name,
        email: d.data().email,
        role: d.data().role,
        staff_permissions: sanitizePermissions(d.data().staff_permissions, d.data().role),
        is_active: Boolean(d.data().is_active),
        created_at: d.data().created_at,
      }));
      const staff = mapped
        .filter((u) => u.role === 'super_admin' || u.role === 'staff_admin')
        .sort((a, b) => (a.role === 'super_admin' ? -1 : 1) || a.full_name.localeCompare(b.full_name));
      const promotableUsers = mapped
        .filter((u) => u.role === 'agent')
        .sort((a, b) => a.full_name.localeCompare(b.full_name));
      return { staff, promotableUsers } as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'users');
    }
  }

  const staffMatch = pathOnly.match(/^\/admin\/staff\/([^/]+)$/);
  if (staffMatch && method === 'PATCH') {
    if (user.role !== 'super_admin') throw new Error('Only Super Admin can update staff permissions.');
    const staffId = staffMatch[1];
    const { staffPermissions, isActive, role } = parseBody(options.body);
    try {
      const targetRef = doc(db, 'users', staffId);
      const snap = await getDoc(targetRef);
      if (!snap.exists()) {
        throw new Error('User account not found.');
      }
      const curData = snap.data();
      if (curData.role === 'super_admin') {
        throw new Error('Super Admin role cannot be modified here.');
      }
      const nextRole: UserRole =
        role === 'staff_admin' || role === 'agent'
          ? role
          : curData.role === 'staff_admin'
          ? 'staff_admin'
          : 'staff_admin';
      const ts = nowIso();
      await updateDoc(targetRef, {
        role: nextRole,
        staff_permissions:
          nextRole === 'staff_admin'
            ? sanitizePermissions(staffPermissions ?? curData.staff_permissions, 'staff_admin')
            : {},
        is_active: typeof isActive === 'boolean' ? isActive : Boolean(curData.is_active),
        updated_at: ts,
        updated_ts: serverTimestamp(),
      });
      await writeAuditLog(
        user,
        'STAFF_PERMISSIONS_UPDATED',
        'user',
        staffId,
        `Set ${curData.full_name} role=${nextRole}`
      );
      return { success: true } as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${staffId}`);
    }
  }

  // --------------------------------------------------------------------------
  // ADMIN BOOKING STATUS, EXPIRY, TICKET PDF UPLOAD & PAYMENTS
  // --------------------------------------------------------------------------
  const bookingStatusMatch = pathOnly.match(/^\/admin\/bookings\/([^/]+)\/status$/);
  if (bookingStatusMatch && method === 'PATCH') {
    assertPerm(user, 'manage_bookings');
    const bookingId = bookingStatusMatch[1];
    const { status, airlinePnr, reason } = parseBody(options.body);
    if (!status || !['pending', 'confirmed', 'ticketed', 'cancelled'].includes(status)) {
      throw new Error('Invalid booking status transition.');
    }

    try {
      await runTransaction(db, async (tx) => {
        const bRef = doc(db, 'bookings', bookingId);
        const bSnap = await tx.get(bRef);
        if (!bSnap.exists()) throw new Error('Booking not found.');
        const booking = bSnap.data();
        if (booking.booking_status === 'expired' || booking.booking_status === 'cancelled') {
          throw new Error(
            `This booking is already ${booking.booking_status} and its seats were released. Please submit a new booking instead.`
          );
        }

        const ts = nowIso();
        if (status === 'cancelled' && ['pending', 'confirmed'].includes(booking.booking_status)) {
          const fRef = doc(db, 'flights', booking.flight_id);
          const gRef = doc(db, 'group_allocations', booking.group_id);
          const fSnap = await tx.get(fRef);
          const gSnap = await tx.get(gRef);
          const seated = Number(booking.seated_passengers || 0);

          if (fSnap.exists()) {
            const f = fSnap.data();
            const nextSeats = Number(f.available_seats || 0) + seated;
            tx.update(fRef, {
              available_seats: nextSeats,
              flight_status: f.flight_status === 'closed' && nextSeats > 0 ? 'scheduled' : f.flight_status,
              updated_at: ts,
              updated_ts: serverTimestamp(),
            });
          }

          if (gSnap.exists()) {
            const g = gSnap.data();
            const nextGroupSeats = Math.min(Number(g.total_seats || 0), Number(g.available_seats || 0) + seated);
            tx.update(gRef, {
              available_seats: nextGroupSeats,
              reserved_seats: Math.max(0, Number(g.reserved_seats || 0) - seated),
              status: g.status === 'sold_out' && nextGroupSeats > 0 ? 'active' : g.status,
              updated_at: ts,
              updated_ts: serverTimestamp(),
            });
          }

          const unpaid = Math.max(0, Number(booking.total_fare || 0) - Number(booking.amount_paid || 0));
          if (unpaid > 0) {
            tx.set(doc(db, 'agent_ledger', makeId('ldg')), {
              agency_id: booking.agency_id,
              agency_name: booking.agency_name,
              agent_id: booking.agent_id,
              booking_id: bookingId,
              booking_reference: booking.booking_reference,
              payment_id: null,
              entry_type: 'adjustment',
              amount: unpaid,
              balance_after: 0,
              description: `Cancellation Reversal: ${booking.booking_reference}`,
              created_by: user.id,
              created_at: ts,
              created_ts: serverTimestamp(),
            });
          }
        }

        const nextRemaining = status === 'cancelled' ? 0 : Number(booking.remaining_balance || 0);
        tx.update(bRef, {
          booking_status: status as BookingStatus,
          airline_pnr: airlinePnr ? String(airlinePnr).trim().toUpperCase() : booking.airline_pnr ?? null,
          remaining_balance: nextRemaining,
          updated_at: ts,
          updated_ts: serverTimestamp(),
        });

        tx.set(doc(db, 'booking_status_history', makeId('bsh')), {
          booking_id: bookingId,
          agent_id: booking.agent_id,
          agency_id: booking.agency_id,
          previous_status: booking.booking_status,
          new_status: status,
          changed_by: user.id,
          changed_by_name: user.fullName,
          reason: reason || `Status updated to ${status}`,
          created_at: ts,
          created_ts: serverTimestamp(),
        });

        const notifType =
          status === 'confirmed' ? 'booking_confirmed' : status === 'cancelled' ? 'booking_rejected' : 'ticket_uploaded';
        tx.set(doc(db, 'notifications', makeId('ntf')), {
          agency_id: booking.agency_id,
          user_id: booking.agent_id,
          booking_id: bookingId,
          notification_type: notifType,
          title: `Booking ${String(status).toUpperCase()}: ${booking.booking_reference}`,
          message: `Booking ${booking.booking_reference} status changed to ${status}.`,
          is_read: false,
          created_at: ts,
          created_ts: serverTimestamp(),
        });

        tx.set(doc(db, 'audit_logs', makeId('aud')), {
          actor_id: user.id,
          actor_name: user.fullName,
          actor_role: user.role,
          action: 'BOOKING_STATUS_CHANGED',
          entity_type: 'booking',
          entity_id: bookingId,
          details: `${booking.booking_reference}: ${booking.booking_status} -> ${status}`,
          created_at: ts,
          created_ts: serverTimestamp(),
        });
      });

      return { success: true, serverNow } as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `bookings/${bookingId}`);
    }
  }

  const bookingExpiryMatch = pathOnly.match(/^\/admin\/bookings\/([^/]+)\/expiry$/);
  if (bookingExpiryMatch && method === 'PATCH') {
    assertPerm(user, 'manage_bookings');
    const bookingId = bookingExpiryMatch[1];
    const { addHours, expiresAt } = parseBody(options.body);
    let newExpiryIso: string;
    if (expiresAt) {
      const d = new Date(expiresAt);
      if (Number.isNaN(d.getTime())) throw new Error('Invalid expiry timestamp.');
      newExpiryIso = d.toISOString();
    } else {
      const hrs = Number(addHours);
      if (Number.isNaN(hrs) || hrs <= 0) throw new Error('Specify positive hours or valid timestamp.');
      newExpiryIso = addHoursIso(hrs);
    }

    try {
      const bRef = doc(db, 'bookings', bookingId);
      const bSnap = await getDoc(bRef);
      if (!bSnap.exists()) throw new Error('Booking not found.');
      const booking = bSnap.data();
      if (booking.booking_status !== 'pending') {
        throw new Error('Expiry deadline only applies to pending bookings.');
      }
      const ts = nowIso();
      const batch = writeBatch(db);
      batch.update(bRef, {
        expires_at: newExpiryIso,
        expiring_notified: false,
        updated_at: ts,
        updated_ts: serverTimestamp(),
      });
      batch.set(doc(db, 'booking_status_history', makeId('bsh')), {
        booking_id: bookingId,
        agent_id: booking.agent_id,
        agency_id: booking.agency_id,
        previous_status: 'pending',
        new_status: 'pending',
        changed_by: user.id,
        changed_by_name: user.fullName,
        reason: `Expiry deadline updated to ${newExpiryIso}`,
        created_at: ts,
        created_ts: serverTimestamp(),
      });
      batch.set(doc(db, 'audit_logs', makeId('aud')), {
        actor_id: user.id,
        actor_name: user.fullName,
        actor_role: user.role,
        action: 'BOOKING_EXPIRY_UPDATED',
        entity_type: 'booking',
        entity_id: bookingId,
        details: `${booking.booking_reference} expiry set to ${newExpiryIso}`,
        created_at: ts,
        created_ts: serverTimestamp(),
      });
      await batch.commit();
      return { expiresAt: newExpiryIso, serverNow: ts } as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `bookings/${bookingId}`);
    }
  }

  const uploadTicketMatch = pathOnly.match(/^\/admin\/bookings\/([^/]+)\/ticket$/);
  if (uploadTicketMatch && method === 'POST') {
    assertPerm(user, 'manage_tickets');
    const bookingId = uploadTicketMatch[1];
    if (!(options.body instanceof FormData)) {
      throw new Error('Ticket upload requires multipart FormData.');
    }
    const ticketFile = options.body.get('ticketFile') as File | null;
    const airlinePnr = String(options.body.get('airlinePnr') || '').trim().toUpperCase();
    const ticketNumber = String(options.body.get('ticketNumber') || '').trim();
    const passengerId = String(options.body.get('passengerId') || '').trim();

    if (!ticketFile) throw new Error('Please attach an airline-issued e-ticket PDF file.');
    if (!airlinePnr) throw new Error('Airline PNR is required when uploading an issued e-ticket.');
    if (!ticketFile.name.toLowerCase().endsWith('.pdf') && ticketFile.type !== 'application/pdf') {
      throw new Error('Only PDF airline e-ticket documents are permitted.');
    }

    const bSnap = await getDoc(doc(db, 'bookings', bookingId));
    if (!bSnap.exists()) throw new Error('Booking not found.');
    const booking = bSnap.data();

    const safeName = ticketFile.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const storagePath = `tickets/${booking.agency_id}/${bookingId}/${Date.now()}-${safeName}`;
    let downloadUrl = '';

    if (airlinePnr.length < 3 || airlinePnr.length > 24) {
      throw new Error('Airline PNR must be between 3 and 24 characters.');
    }

    try {
      const fileRef = storageRef(storage, storagePath);
      await uploadBytes(fileRef, ticketFile, { contentType: 'application/pdf' });
      downloadUrl = await getDownloadURL(fileRef);
    } catch (err: any) {
      const code = String(err?.code || '');
      const hint =
        code.includes('unauthorized') || code.includes('retry-limit-exceeded') || code.includes('unknown')
          ? 'Open Firebase Console → Storage → Get Started to activate the default bucket and publish storage.rules.'
          : 'Check Firebase Storage rules and network connectivity.';
      throw new Error(`Firebase Storage upload failed (${code || err?.message}). ${hint}`);
    }

    const ts = nowIso();
    const ticketId = makeId('tkt');
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'tickets', ticketId), {
        booking_id: bookingId,
        booking_reference: booking.booking_reference,
        agent_id: booking.agent_id,
        agency_id: booking.agency_id,
        agency_name: booking.agency_name,
        passenger_id: passengerId || null,
        flight_number: booking.flight_number,
        departure_airport: booking.departure_airport,
        arrival_airport: booking.arrival_airport,
        airline_pnr: airlinePnr,
        ticket_number: ticketNumber || null,
        file_name: ticketFile.name,
        storage_path: storagePath,
        download_url: downloadUrl,
        file_size: ticketFile.size,
        uploaded_by: user.id,
        uploaded_by_name: user.fullName,
        issued_at: ts,
        created_at: ts,
        created_ts: serverTimestamp(),
      });

      if (passengerId && ticketNumber) {
        batch.update(doc(db, 'booking_passengers', passengerId), { ticket_number: ticketNumber });
      }

      batch.update(doc(db, 'bookings', bookingId), {
        airline_pnr: airlinePnr,
        booking_status: 'ticketed',
        updated_at: ts,
        updated_ts: serverTimestamp(),
      });

      if (booking.booking_status !== 'ticketed') {
        batch.set(doc(db, 'booking_status_history', makeId('bsh')), {
          booking_id: bookingId,
          agent_id: booking.agent_id,
          agency_id: booking.agency_id,
          previous_status: booking.booking_status,
          new_status: 'ticketed',
          changed_by: user.id,
          changed_by_name: user.fullName,
          reason: `Airline e-ticket uploaded (PNR: ${airlinePnr})`,
          created_at: ts,
          created_ts: serverTimestamp(),
        });
      }

      batch.set(doc(db, 'notifications', makeId('ntf')), {
        agency_id: booking.agency_id,
        user_id: booking.agent_id,
        booking_id: bookingId,
        notification_type: 'ticket_uploaded',
        title: `Airline E-Ticket Ready: ${booking.booking_reference}`,
        message: `Airline e-ticket PDF uploaded with PNR ${airlinePnr}.`,
        is_read: false,
        created_at: ts,
        created_ts: serverTimestamp(),
      });

      batch.set(doc(db, 'audit_logs', makeId('aud')), {
        actor_id: user.id,
        actor_name: user.fullName,
        actor_role: user.role,
        action: 'TICKET_UPLOADED',
        entity_type: 'ticket',
        entity_id: ticketId,
        details: `Uploaded ${ticketFile.name} for ${booking.booking_reference}`,
        created_at: ts,
        created_ts: serverTimestamp(),
      });

      await batch.commit();
      return { ticketId, airlinePnr, downloadUrl, serverNow } as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `tickets/${ticketId}`);
    }
  }

  if (pathOnly === '/admin/payments' && method === 'POST') {
    assertPerm(user, 'manage_payments');
    const { bookingId, amount, paymentMethod, transactionReference, notes, paymentDate } = parseBody(options.body);
    const amt = Number(amount);
    const cleanRef = String(transactionReference || '').trim();
    if (!bookingId || !Number.isFinite(amt) || amt <= 0 || !paymentMethod || cleanRef.length < 2) {
      throw new Error('Booking, positive amount, payment method, and transaction reference (min 2 chars) are required.');
    }

    const paymentId = makeId('pay');
    try {
      // Read booking first to get agency_id for running balance calculation
      const preBookingSnap = await getDoc(doc(db, 'bookings', String(bookingId)));
      let agencyPriorBalance: number | null = null;
      if (preBookingSnap.exists()) {
        const agId = preBookingSnap.data().agency_id;
        const agLedgerSnap = await getDocs(query(collection(db, 'agent_ledger'), where('agency_id', '==', agId)));
        if (!agLedgerSnap.empty) {
          const latest = agLedgerSnap.docs
            .map((d) => d.data())
            .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))[0];
          agencyPriorBalance = Number(latest?.balance_after ?? 0);
        }
      }

      await runTransaction(db, async (tx) => {
        const bRef = doc(db, 'bookings', String(bookingId));
        const bSnap = await tx.get(bRef);
        if (!bSnap.exists()) throw new Error('Booking not found.');
        const booking = bSnap.data();
        if (['expired', 'cancelled'].includes(booking.booking_status)) {
          throw new Error(`Cannot record payment against a ${booking.booking_status} booking.`);
        }

        const ts = nowIso();
        const pDate = paymentDate ? new Date(paymentDate).toISOString() : ts;
        const newAmountPaid = Number(booking.amount_paid || 0) + amt;
        const newRemaining = Math.max(0, Number(booking.total_fare || 0) - newAmountPaid);
        const nextPayStatus = newRemaining <= 0 ? 'paid' : 'partially_paid';
        const ledgerBalanceAfter =
          agencyPriorBalance !== null ? Math.max(0, agencyPriorBalance - amt) : newRemaining;

        tx.set(doc(db, 'payments', paymentId), {
          agency_id: booking.agency_id,
          agency_name: booking.agency_name,
          agent_id: booking.agent_id,
          booking_id: bookingId,
          booking_reference: booking.booking_reference,
          payment_date: pDate,
          payment_method: paymentMethod,
          amount: amt,
          transaction_reference: cleanRef,
          notes: notes ? String(notes).trim() : null,
          recorded_by: user.id,
          recorded_by_name: user.fullName,
          created_at: ts,
          created_ts: serverTimestamp(),
        });

        tx.update(bRef, {
          amount_paid: newAmountPaid,
          remaining_balance: newRemaining,
          payment_status: nextPayStatus,
          updated_at: ts,
          updated_ts: serverTimestamp(),
        });

        tx.set(doc(db, 'agent_ledger', makeId('ldg')), {
          agency_id: booking.agency_id,
          agency_name: booking.agency_name,
          agent_id: booking.agent_id,
          booking_id: bookingId,
          booking_reference: booking.booking_reference,
          payment_id: paymentId,
          entry_type: 'credit',
          amount: amt,
          balance_after: ledgerBalanceAfter,
          description: `Payment (${paymentMethod} · ${cleanRef}) for ${booking.booking_reference}`,
          created_by: user.id,
          created_at: ts,
          created_ts: serverTimestamp(),
        });

        tx.set(doc(db, 'notifications', makeId('ntf')), {
          agency_id: booking.agency_id,
          user_id: booking.agent_id,
          booking_id: bookingId,
          notification_type: 'payment_received',
          title: `Payment Recorded: ${booking.booking_reference}`,
          message: `Payment of PKR ${amt.toLocaleString()} recorded. Remaining balance: PKR ${newRemaining.toLocaleString()}.`,
          is_read: false,
          created_at: ts,
          created_ts: serverTimestamp(),
        });

        tx.set(doc(db, 'audit_logs', makeId('aud')), {
          actor_id: user.id,
          actor_name: user.fullName,
          actor_role: user.role,
          action: 'PAYMENT_RECORDED',
          entity_type: 'payment',
          entity_id: paymentId,
          details: `PKR ${amt} for ${booking.booking_reference}`,
          created_at: ts,
          created_ts: serverTimestamp(),
        });
      });

      return { paymentId, serverNow } as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `payments/${paymentId}`);
    }
  }

  // --------------------------------------------------------------------------
  // REPORTS, TICKETS LIST, SETTINGS & AUDIT LOGS
  // --------------------------------------------------------------------------
  if (pathOnly === '/admin/reports' && method === 'GET') {
    assertPerm(user, 'view_reports');
    try {
      const [gSnap, aSnap, bSnap, agSnap] = await Promise.all([
        getDocs(collection(db, 'group_allocations')),
        getDocs(collection(db, 'airlines')),
        getDocs(collection(db, 'bookings')),
        getDocs(collection(db, 'agencies')),
      ]);
      const activeBookings = bSnap.docs
        .map((d) => d.data())
        .filter((b) => ['pending', 'confirmed', 'ticketed'].includes(b.booking_status));

      const catMap = new Map<string, { category: string; bookings: number; seatsSold: number; grossRevenue: number; collected: number }>();
      gSnap.forEach((d) => {
        const cat = d.data().category;
        if (!catMap.has(cat)) catMap.set(cat, { category: cat, bookings: 0, seatsSold: 0, grossRevenue: 0, collected: 0 });
      });
      for (const b of activeBookings) {
        const row = catMap.get(b.category) || { category: b.category, bookings: 0, seatsSold: 0, grossRevenue: 0, collected: 0 };
        row.bookings++;
        row.seatsSold += Number(b.seated_passengers || 0);
        row.grossRevenue += Number(b.total_fare || 0);
        row.collected += Number(b.amount_paid || 0);
        catMap.set(b.category, row);
      }

      const airMap = new Map<string, { airlineName: string; iataCode: string; bookings: number; seatsSold: number; grossRevenue: number }>();
      aSnap.forEach((d) => {
        const a = d.data();
        airMap.set(a.iata_code, { airlineName: a.name, iataCode: a.iata_code, bookings: 0, seatsSold: 0, grossRevenue: 0 });
      });
      for (const b of activeBookings) {
        const key = b.airline_iata;
        const row = airMap.get(key) || { airlineName: b.airline_name, iataCode: key, bookings: 0, seatsSold: 0, grossRevenue: 0 };
        row.bookings++;
        row.seatsSold += Number(b.seated_passengers || 0);
        row.grossRevenue += Number(b.total_fare || 0);
        airMap.set(key, row);
      }

      const allBookings = bSnap.docs.map((d) => d.data());
      const byAgency = agSnap.docs.map((d) => {
        const ag = d.data();
        const agBookings = allBookings.filter((b) => b.agency_id === d.id);
        const activeAg = agBookings.filter((b) => ['pending', 'confirmed', 'ticketed'].includes(b.booking_status));
        return {
          id: d.id,
          agencyName: ag.agency_name,
          status: ag.status,
          bookings: agBookings.length,
          totalVolume: activeAg.reduce((s, b) => s + Number(b.total_fare || 0), 0),
          totalPaid: agBookings.reduce((s, b) => s + Number(b.amount_paid || 0), 0),
          outstanding: activeAg.reduce((s, b) => s + Number(b.remaining_balance || 0), 0),
        };
      });

      return {
        byCategory: Array.from(catMap.values()).sort((a, b) => b.grossRevenue - a.grossRevenue),
        byAirline: Array.from(airMap.values()).sort((a, b) => b.grossRevenue - a.grossRevenue),
        byAgency: byAgency.sort((a, b) => b.totalVolume - a.totalVolume),
        serverNow,
      } as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'bookings');
    }
  }

  if (pathOnly === '/admin/tickets' && method === 'GET') {
    assertAdmin(user);
    try {
      const snap = await getDocs(collection(db, 'tickets'));
      const tickets: TicketDocument[] = snap.docs
        .map((d) => ({
          id: d.id,
          booking_id: d.data().booking_id,
          booking_reference: d.data().booking_reference,
          agency_name: d.data().agency_name,
          flight_number: d.data().flight_number,
          departure_airport: d.data().departure_airport,
          arrival_airport: d.data().arrival_airport,
          airline_pnr: d.data().airline_pnr,
          ticket_number: d.data().ticket_number ?? null,
          file_name: d.data().file_name,
          storage_path: d.data().storage_path,
          download_url: d.data().download_url,
          file_size: Number(d.data().file_size ?? 0),
          issued_at: d.data().issued_at,
          uploaded_by_name: d.data().uploaded_by_name,
        }))
        .sort((a, b) => b.issued_at.localeCompare(a.issued_at));
      return { tickets, serverNow } as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'tickets');
    }
  }

  if (pathOnly === '/admin/settings' && method === 'GET') {
    assertAdmin(user);
    const map = await getSystemSettingsMap();
    return {
      settings: Object.entries(map).map(([key, value]) => ({ key, value })),
      firebaseConfigured: true,
      missingEnvVars: [],
      serverNow,
    } as T;
  }

  if (pathOnly === '/admin/settings' && method === 'PATCH') {
    assertPerm(user, 'manage_settings');
    const { settings } = parseBody(options.body);
    if (!settings || typeof settings !== 'object') throw new Error('Invalid settings payload.');
    const ts = nowIso();
    const batch = writeBatch(db);
    for (const [key, value] of Object.entries(settings)) {
      batch.set(doc(db, 'system_settings', String(key)), {
        key: String(key),
        value: String(value),
        updated_at: ts,
        updated_ts: serverTimestamp(),
      });
    }
    try {
      await batch.commit();
      await writeAuditLog(user, 'SETTINGS_UPDATED', 'system_settings', 'portal', 'Updated portal settings');
      return { success: true } as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'system_settings');
    }
  }

  if (pathOnly === '/admin/seed-starter-inventory' && method === 'POST') {
    return (await seedSampleInventoryForAdmin(user)) as T;
  }

  if (pathOnly === '/admin/audit-logs' && method === 'GET') {
    assertAdmin(user);
    try {
      const snap = await getDocs(query(collection(db, 'audit_logs'), orderBy('created_at', 'desc'), limit(150)));
      const logs = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      return { logs, serverNow } as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'audit_logs');
    }
  }

  throw new Error(`Unsupported portal endpoint: ${method} ${pathOnly}`);
}
