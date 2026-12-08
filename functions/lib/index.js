"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.setUserRoleAndClaims = exports.expirePendingBookings = exports.submitBooking = void 0;
const app_1 = require("firebase-admin/app");
const auth_1 = require("firebase-admin/auth");
const firestore_1 = require("firebase-admin/firestore");
const https_1 = require("firebase-functions/v2/https");
const scheduler_1 = require("firebase-functions/v2/scheduler");
const crypto = __importStar(require("crypto"));
const app = (0, app_1.initializeApp)();
const DATABASE_ID = process.env.FIRESTORE_DATABASE_ID || 'ai-studio-sajjadzarifgroup-030ce19b-ce5c-4cb6-9daa-0ff5c51ae879';
const db = (0, firestore_1.getFirestore)(app, DATABASE_ID);
const adminAuth = (0, auth_1.getAuth)(app);
const REGION = 'asia-east1';
function makeId(prefix) {
    return `${prefix}_${crypto.randomBytes(10).toString('hex')}`;
}
function nowIso() {
    return new Date().toISOString();
}
async function getSetting(key, fallback) {
    const snap = await db.collection('system_settings').doc(key).get();
    if (!snap.exists)
        return fallback;
    const val = snap.data()?.value;
    return typeof val === 'string' ? val : fallback;
}
async function assertAdminPermission(uid, perm) {
    const userSnap = await db.collection('users').doc(uid).get();
    if (!userSnap.exists) {
        throw new https_1.HttpsError('permission-denied', 'User profile not found.');
    }
    const user = userSnap.data();
    if (!user.is_active) {
        throw new https_1.HttpsError('permission-denied', 'User account is inactive.');
    }
    if (user.role === 'super_admin')
        return user;
    if (user.role === 'staff_admin') {
        if (!perm || user.staff_permissions?.[perm] === true)
            return user;
        throw new https_1.HttpsError('permission-denied', `Missing required staff permission: ${perm}`);
    }
    throw new https_1.HttpsError('permission-denied', 'Administrator privileges required.');
}
/**
 * Server-side atomic booking creation with fare integrity & idempotency protection.
 */
exports.submitBooking = (0, https_1.onCall)({ region: REGION }, async (request) => {
    if (!request.auth) {
        throw new https_1.HttpsError('unauthenticated', 'Authentication is required to create bookings.');
    }
    const uid = request.auth.uid;
    const { flightId, adults, children = 0, infants = 0, passengers, idempotencyKey, notes } = request.data || {};
    const adultsCount = Number(adults);
    const childrenCount = Number(children);
    const infantsCount = Number(infants);
    if (!flightId ||
        !Number.isInteger(adultsCount) ||
        adultsCount < 1 ||
        !Number.isInteger(childrenCount) ||
        childrenCount < 0 ||
        !Number.isInteger(infantsCount) ||
        infantsCount < 0) {
        throw new https_1.HttpsError('invalid-argument', 'Invalid flightId or passenger quantities.');
    }
    const seatedPassengers = adultsCount + childrenCount;
    const totalPassengers = seatedPassengers + infantsCount;
    if (!Array.isArray(passengers) || passengers.length !== totalPassengers) {
        throw new https_1.HttpsError('invalid-argument', 'Passenger manifest count does not match quantities.');
    }
    const userSnap = await db.collection('users').doc(uid).get();
    if (!userSnap.exists)
        throw new https_1.HttpsError('permission-denied', 'User profile missing.');
    const user = userSnap.data();
    if (user.role !== 'agent' || !user.is_active || !user.agency_id) {
        throw new https_1.HttpsError('permission-denied', 'Only approved travel agents can submit bookings.');
    }
    const agencySnap = await db.collection('agencies').doc(user.agency_id).get();
    if (!agencySnap.exists || agencySnap.data()?.status !== 'approved') {
        throw new https_1.HttpsError('permission-denied', 'Your travel agency must be approved before booking.');
    }
    const agency = agencySnap.data();
    const cleanIdem = typeof idempotencyKey === 'string' && idempotencyKey.trim().length >= 6
        ? idempotencyKey.trim()
        : makeId('idem');
    const dupSnap = await db
        .collection('bookings')
        .where('agent_id', '==', uid)
        .where('idempotency_key', '==', cleanIdem)
        .limit(1)
        .get();
    if (!dupSnap.empty) {
        const existingDoc = dupSnap.docs[0];
        return {
            duplicate: true,
            bookingId: existingDoc.id,
            bookingReference: existingDoc.data().booking_reference,
        };
    }
    const defaultExpiryHours = Math.max(1, Number(await getSetting('default_expiry_hours', '48')));
    const bookingId = makeId('bkg');
    const bookingReference = `SZGT-${new Date().getUTCFullYear()}-${Math.floor(100000 + Math.random() * 899999)}`;
    const result = await db.runTransaction(async (tx) => {
        const flightRef = db.collection('flights').doc(String(flightId));
        const flightSnap = await tx.get(flightRef);
        if (!flightSnap.exists)
            throw new https_1.HttpsError('not-found', 'Selected flight not found.');
        const flight = flightSnap.data();
        const groupRef = db.collection('group_allocations').doc(flight.group_id);
        const groupSnap = await tx.get(groupRef);
        if (!groupSnap.exists)
            throw new https_1.HttpsError('not-found', 'Group allocation not found.');
        const group = groupSnap.data();
        if (group.status !== 'active' || flight.flight_status === 'closed' || flight.flight_status === 'cancelled') {
            throw new https_1.HttpsError('failed-precondition', 'Selected group or flight is closed for bookings.');
        }
        if (new Date(group.booking_deadline).getTime() <= Date.now()) {
            throw new https_1.HttpsError('failed-precondition', 'Group booking deadline has passed.');
        }
        if (Number(flight.available_seats) < seatedPassengers || Number(group.available_seats) < seatedPassengers) {
            throw new https_1.HttpsError('failed-precondition', 'Insufficient seats available.');
        }
        const unitAdult = Number(flight.adult_fare);
        const unitChild = Number(flight.child_fare);
        const unitInfant = Number(flight.infant_fare);
        const totalFare = adultsCount * unitAdult + childrenCount * unitChild + infantsCount * unitInfant;
        const ts = nowIso();
        const deadlineMs = new Date(group.booking_deadline).getTime();
        const expiresAt = new Date(Math.max(Date.now() + 3600 * 1000, Math.min(Date.now() + defaultExpiryHours * 3600 * 1000, deadlineMs))).toISOString();
        const nextFlightSeats = Number(flight.available_seats) - seatedPassengers;
        const nextGroupSeats = Number(group.available_seats) - seatedPassengers;
        tx.update(flightRef, {
            available_seats: nextFlightSeats,
            flight_status: nextFlightSeats === 0 ? 'closed' : flight.flight_status,
            updated_at: ts,
            updated_ts: firestore_1.FieldValue.serverTimestamp(),
        });
        tx.update(groupRef, {
            available_seats: nextGroupSeats,
            reserved_seats: Number(group.reserved_seats || 0) + seatedPassengers,
            status: nextGroupSeats === 0 ? 'sold_out' : group.status,
            updated_at: ts,
            updated_ts: firestore_1.FieldValue.serverTimestamp(),
        });
        tx.set(db.collection('bookings').doc(bookingId), {
            booking_reference: bookingReference,
            idempotency_key: cleanIdem,
            agent_id: uid,
            agency_id: user.agency_id,
            agency_name: agency.agency_name,
            agency_phone: agency.phone,
            agency_email: agency.email,
            agency_address: agency.business_address,
            owner_name: agency.owner_name,
            group_id: flight.group_id,
            group_name: group.group_name,
            category: group.category,
            flight_id: flightSnap.id,
            flight_number: flight.flight_number,
            airline_name: flight.airline_name,
            airline_iata: flight.airline_iata,
            departure_airport: flight.departure_airport,
            arrival_airport: flight.arrival_airport,
            departure_terminal: flight.departure_terminal,
            arrival_terminal: flight.arrival_terminal,
            departure_date: flight.departure_date,
            departure_time: flight.departure_time,
            arrival_date: flight.arrival_date,
            arrival_time: flight.arrival_time,
            return_date: group.return_date ?? null,
            baggage_allowance: flight.baggage_allowance,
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
            notes: notes ? String(notes).trim() : null,
            is_demo: Boolean(flight.is_demo),
            expires_at: expiresAt,
            expiring_notified: false,
            created_at: ts,
            updated_at: ts,
            created_ts: firestore_1.FieldValue.serverTimestamp(),
            updated_ts: firestore_1.FieldValue.serverTimestamp(),
        });
        for (const p of passengers) {
            tx.set(db.collection('booking_passengers').doc(makeId('pax')), {
                booking_id: bookingId,
                agent_id: uid,
                agency_id: user.agency_id,
                passenger_type: ['adult', 'child', 'infant'].includes(p.passengerType) ? p.passengerType : 'adult',
                first_name: String(p.firstName).trim().toUpperCase(),
                last_name: String(p.lastName).trim().toUpperCase(),
                gender: p.gender,
                date_of_birth: String(p.dateOfBirth),
                nationality: String(p.nationality).trim(),
                passport_number: String(p.passportNumber).trim().toUpperCase(),
                passport_expiry: String(p.passportExpiry),
                ticket_number: null,
                created_at: ts,
                created_ts: firestore_1.FieldValue.serverTimestamp(),
            });
        }
        tx.set(db.collection('booking_status_history').doc(makeId('bsh')), {
            booking_id: bookingId,
            agent_id: uid,
            agency_id: user.agency_id,
            previous_status: null,
            new_status: 'pending',
            changed_by: uid,
            changed_by_name: user.full_name,
            reason: 'Server-validated group booking request submitted',
            created_at: ts,
            created_ts: firestore_1.FieldValue.serverTimestamp(),
        });
        tx.set(db.collection('agent_ledger').doc(makeId('ldg')), {
            agency_id: user.agency_id,
            agency_name: agency.agency_name,
            agent_id: uid,
            booking_id: bookingId,
            booking_reference: bookingReference,
            payment_id: null,
            entry_type: 'debit',
            amount: totalFare,
            balance_after: totalFare,
            description: `Booking Hold: ${bookingReference}`,
            created_by: uid,
            created_at: ts,
            created_ts: firestore_1.FieldValue.serverTimestamp(),
        });
        tx.set(db.collection('notifications').doc(makeId('ntf')), {
            agency_id: user.agency_id,
            user_id: uid,
            booking_id: bookingId,
            notification_type: 'booking_submitted',
            title: `Booking Request Submitted: ${bookingReference}`,
            message: `Hold active until ${new Date(expiresAt).toUTCString()}.`,
            is_read: false,
            created_at: ts,
            created_ts: firestore_1.FieldValue.serverTimestamp(),
        });
        tx.set(db.collection('audit_logs').doc(makeId('aud')), {
            actor_id: uid,
            actor_name: user.full_name,
            actor_role: user.role,
            action: 'BOOKING_CREATED',
            entity_type: 'booking',
            entity_id: bookingId,
            details: `Created ${bookingReference} (${totalPassengers} pax, PKR ${totalFare})`,
            created_at: ts,
            created_ts: firestore_1.FieldValue.serverTimestamp(),
        });
        return { duplicate: false, bookingId, bookingReference, totalFare, expiresAt };
    });
    return result;
});
/**
 * Scheduled every 1 minute to automatically expire pending bookings past expires_at,
 * releasing reserved seats exactly once inside a Firestore transaction.
 * Never expires confirmed or ticketed bookings.
 */
exports.expirePendingBookings = (0, scheduler_1.onSchedule)({ schedule: 'every 1 minutes', region: REGION }, async () => {
    const now = nowIso();
    const pendingSnap = await db
        .collection('bookings')
        .where('booking_status', '==', 'pending')
        .get();
    for (const docSnap of pendingSnap.docs) {
        const b = docSnap.data();
        if (new Date(b.expires_at).getTime() > Date.now()) {
            // Check expiring-soon warning window
            const warnHours = Math.max(1, Number(await getSetting('expiring_soon_alert_hours', '3')));
            const warnCutoffMs = Date.now() + warnHours * 3600 * 1000;
            if (!b.expiring_notified && new Date(b.expires_at).getTime() <= warnCutoffMs) {
                await db.runTransaction(async (tx) => {
                    const cur = await tx.get(docSnap.ref);
                    if (!cur.exists || cur.data()?.booking_status !== 'pending' || cur.data()?.expiring_notified)
                        return;
                    tx.update(docSnap.ref, { expiring_notified: true, updated_at: now, updated_ts: firestore_1.FieldValue.serverTimestamp() });
                    tx.set(db.collection('notifications').doc(makeId('ntf')), {
                        agency_id: b.agency_id,
                        user_id: b.agent_id,
                        booking_id: docSnap.id,
                        notification_type: 'booking_expiring_soon',
                        title: `Hold Expiring Soon: ${b.booking_reference}`,
                        message: `Your pending hold ${b.booking_reference} expires at ${new Date(b.expires_at).toUTCString()}.`,
                        is_read: false,
                        created_at: now,
                        created_ts: firestore_1.FieldValue.serverTimestamp(),
                    });
                });
            }
            continue;
        }
        await db.runTransaction(async (tx) => {
            const curSnap = await tx.get(docSnap.ref);
            if (!curSnap.exists)
                return;
            const cur = curSnap.data();
            // Guard against confirming/ticketing race condition
            if (cur.booking_status !== 'pending')
                return;
            const fRef = db.collection('flights').doc(cur.flight_id);
            const gRef = db.collection('group_allocations').doc(cur.group_id);
            const fSnap = await tx.get(fRef);
            const gSnap = await tx.get(gRef);
            const ts = nowIso();
            const seated = Number(cur.seated_passengers || 0);
            if (fSnap.exists) {
                const f = fSnap.data();
                const nextSeats = Number(f.available_seats || 0) + seated;
                tx.update(fRef, {
                    available_seats: nextSeats,
                    flight_status: f.flight_status === 'closed' && nextSeats > 0 ? 'scheduled' : f.flight_status,
                    updated_at: ts,
                    updated_ts: firestore_1.FieldValue.serverTimestamp(),
                });
            }
            if (gSnap.exists) {
                const g = gSnap.data();
                const nextGroupSeats = Math.min(Number(g.total_seats || 0), Number(g.available_seats || 0) + seated);
                tx.update(gRef, {
                    available_seats: nextGroupSeats,
                    reserved_seats: Math.max(0, Number(g.reserved_seats || 0) - seated),
                    status: g.status === 'sold_out' && nextGroupSeats > 0 ? 'active' : g.status,
                    updated_at: ts,
                    updated_ts: firestore_1.FieldValue.serverTimestamp(),
                });
            }
            const unpaid = Math.max(0, Number(cur.total_fare || 0) - Number(cur.amount_paid || 0));
            tx.update(docSnap.ref, {
                booking_status: 'expired',
                remaining_balance: 0,
                updated_at: ts,
                updated_ts: firestore_1.FieldValue.serverTimestamp(),
            });
            tx.set(db.collection('booking_status_history').doc(makeId('bsh')), {
                booking_id: docSnap.id,
                agent_id: cur.agent_id,
                agency_id: cur.agency_id,
                previous_status: 'pending',
                new_status: 'expired',
                changed_by: null,
                changed_by_name: 'Cloud Scheduler Expiry Worker',
                reason: 'Pending hold deadline elapsed; seats automatically released.',
                created_at: ts,
                created_ts: firestore_1.FieldValue.serverTimestamp(),
            });
            if (unpaid > 0) {
                tx.set(db.collection('agent_ledger').doc(makeId('ldg')), {
                    agency_id: cur.agency_id,
                    agency_name: cur.agency_name,
                    agent_id: cur.agent_id,
                    booking_id: docSnap.id,
                    booking_reference: cur.booking_reference,
                    payment_id: null,
                    entry_type: 'adjustment',
                    amount: unpaid,
                    balance_after: 0,
                    description: `Expiry Reversal: ${cur.booking_reference}`,
                    created_by: null,
                    created_at: ts,
                    created_ts: firestore_1.FieldValue.serverTimestamp(),
                });
            }
            tx.set(db.collection('notifications').doc(makeId('ntf')), {
                agency_id: cur.agency_id,
                user_id: cur.agent_id,
                booking_id: docSnap.id,
                notification_type: 'booking_expired',
                title: `Booking Expired: ${cur.booking_reference}`,
                message: `Pending booking ${cur.booking_reference} expired and ${seated} seat(s) were released.`,
                is_read: false,
                created_at: ts,
                created_ts: firestore_1.FieldValue.serverTimestamp(),
            });
            tx.set(db.collection('audit_logs').doc(makeId('aud')), {
                actor_id: null,
                actor_name: 'Cloud Scheduler Expiry Worker',
                actor_role: 'system',
                action: 'BOOKING_AUTO_EXPIRED',
                entity_type: 'booking',
                entity_id: docSnap.id,
                details: `Expired ${cur.booking_reference}; released ${seated} seat(s).`,
                created_at: ts,
                created_ts: firestore_1.FieldValue.serverTimestamp(),
            });
        });
    }
});
/**
 * Super Admin server-side custom claims & role assignment.
 */
exports.setUserRoleAndClaims = (0, https_1.onCall)({ region: REGION }, async (request) => {
    if (!request.auth)
        throw new https_1.HttpsError('unauthenticated', 'Authentication required.');
    const caller = await assertAdminPermission(request.auth.uid);
    if (caller.role !== 'super_admin') {
        throw new https_1.HttpsError('permission-denied', 'Only Super Admin may modify user roles and custom claims.');
    }
    const { targetUid, role, staffPermissions, isActive } = request.data || {};
    if (!targetUid || !['super_admin', 'staff_admin', 'agent'].includes(role)) {
        throw new https_1.HttpsError('invalid-argument', 'Valid targetUid and role are required.');
    }
    const userRef = db.collection('users').doc(String(targetUid));
    const targetSnap = await userRef.get();
    if (!targetSnap.exists)
        throw new https_1.HttpsError('not-found', 'Target user document not found.');
    await adminAuth.setCustomUserClaims(String(targetUid), {
        role,
        agencyId: targetSnap.data()?.agency_id || null,
    });
    const ts = nowIso();
    await userRef.update({
        role,
        staff_permissions: staffPermissions || targetSnap.data()?.staff_permissions || {},
        is_active: typeof isActive === 'boolean' ? isActive : targetSnap.data()?.is_active ?? true,
        updated_at: ts,
        updated_ts: firestore_1.FieldValue.serverTimestamp(),
    });
    await db.collection('audit_logs').doc(makeId('aud')).set({
        actor_id: request.auth.uid,
        actor_name: caller.full_name,
        actor_role: caller.role,
        action: 'USER_ROLE_CLAIMS_UPDATED',
        entity_type: 'user',
        entity_id: String(targetUid),
        details: `Role set to ${role}`,
        created_at: ts,
        created_ts: firestore_1.FieldValue.serverTimestamp(),
    });
    return { success: true };
});
//# sourceMappingURL=index.js.map