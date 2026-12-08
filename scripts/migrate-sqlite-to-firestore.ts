import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';

/**
 * Non-destructive inspection & export tool for legacy SQLite database (/data/portal.db).
 * Opens /data/portal.db in strict READ-ONLY mode and writes Firestore-mapped JSON
 * to /data/sqlite-export.json without altering or deleting any original SQLite rows.
 *
 * Usage:
 *   npx tsx scripts/migrate-sqlite-to-firestore.ts --export-only
 *   GOOGLE_APPLICATION_CREDENTIALS=/path/to/serviceAccount.json npx tsx scripts/migrate-sqlite-to-firestore.ts --apply
 */

const DB_PATH = path.resolve(process.cwd(), 'data', 'portal.db');
const EXPORT_PATH = path.resolve(process.cwd(), 'data', 'sqlite-export.json');

interface ExportPayload {
  exportedAt: string;
  sourcePath: string;
  targetFirestoreDatabaseId: string;
  counts: Record<string, number>;
  collections: {
    agencies: any[];
    users: any[];
    airlines: any[];
    group_allocations: any[];
    flights: any[];
    bookings: any[];
    booking_passengers: any[];
    booking_status_history: any[];
    payments: any[];
    agent_ledger: any[];
    tickets: any[];
    notifications: any[];
    audit_logs: any[];
    system_settings: any[];
  };
}

function readAppletDatabaseId(): string {
  try {
    const cfg = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'firebase-applet-config.json'), 'utf8'));
    return cfg.firestoreDatabaseId || '(default)';
  } catch {
    return '(default)';
  }
}

function safeAll(db: Database.Database, sql: string): any[] {
  try {
    return db.prepare(sql).all();
  } catch {
    return [];
  }
}

export function exportSqliteToFirestoreJson(): ExportPayload {
  if (!fs.existsSync(DB_PATH)) {
    throw new Error(`SQLite database not found at ${DB_PATH}`);
  }

  const sqlite = new Database(DB_PATH, { readonly: true });

  const agenciesRaw = safeAll(sqlite, 'SELECT * FROM agencies');
  const profilesRaw = safeAll(sqlite, 'SELECT * FROM profiles');
  const airlinesRaw = safeAll(sqlite, 'SELECT * FROM airlines');
  const groupsRaw = safeAll(sqlite, 'SELECT * FROM group_allocations');
  const flightsRaw = safeAll(sqlite, 'SELECT * FROM flights');
  const bookingsRaw = safeAll(sqlite, 'SELECT * FROM bookings');
  const passengersRaw = safeAll(sqlite, 'SELECT * FROM booking_passengers');
  const historyRaw = safeAll(sqlite, 'SELECT * FROM booking_status_history');
  const paymentsRaw = safeAll(sqlite, 'SELECT * FROM payments');
  const ledgerRaw = safeAll(sqlite, 'SELECT * FROM agent_ledger');
  const ticketsRaw = safeAll(sqlite, 'SELECT * FROM tickets');
  const notificationsRaw = safeAll(sqlite, 'SELECT * FROM notifications');
  const auditRaw = safeAll(sqlite, 'SELECT * FROM audit_logs');
  const settingsRaw = safeAll(sqlite, 'SELECT * FROM portal_settings');

  sqlite.close();

  const airlineMap = new Map<string, any>(airlinesRaw.map((a) => [a.id, a]));
  const agencyMap = new Map<string, any>(agenciesRaw.map((a) => [a.id, a]));
  const groupMap = new Map<string, any>(groupsRaw.map((g) => [g.id, g]));
  const flightMap = new Map<string, any>(flightsRaw.map((f) => [f.id, f]));
  const bookingMap = new Map<string, any>(bookingsRaw.map((b) => [b.id, b]));
  const profileMap = new Map<string, any>(profilesRaw.map((p) => [p.id, p]));

  const payload: ExportPayload = {
    exportedAt: new Date().toISOString(),
    sourcePath: DB_PATH,
    targetFirestoreDatabaseId: readAppletDatabaseId(),
    counts: {
      agencies: agenciesRaw.length,
      users: profilesRaw.length,
      airlines: airlinesRaw.length,
      group_allocations: groupsRaw.length,
      flights: flightsRaw.length,
      bookings: bookingsRaw.length,
      booking_passengers: passengersRaw.length,
      booking_status_history: historyRaw.length,
      payments: paymentsRaw.length,
      agent_ledger: ledgerRaw.length,
      tickets: ticketsRaw.length,
      notifications: notificationsRaw.length,
      audit_logs: auditRaw.length,
      system_settings: settingsRaw.length,
    },
    collections: {
      agencies: agenciesRaw.map((a) => {
        const ownerProf = profilesRaw.find((p) => p.agency_id === a.id);
        return {
          id: a.id,
          owner_uid: ownerProf?.id || a.id,
          username: ownerProf?.username || a.email.split('@')[0],
          agency_name: a.agency_name,
          owner_name: a.owner_name,
          email: a.email,
          phone: a.phone,
          whatsapp: a.whatsapp,
          business_address: a.business_address,
          status: a.status,
          credit_limit: Number(a.credit_limit || 0),
          created_at: a.created_at,
          updated_at: a.updated_at,
        };
      }),
      users: profilesRaw.map((p) => ({
        id: p.id,
        uid: p.id,
        username: p.username,
        full_name: p.full_name,
        email: p.email,
        role: p.role,
        agency_id: p.agency_id ?? null,
        staff_permissions:
          typeof p.staff_permissions === 'string'
            ? JSON.parse(p.staff_permissions || '{}')
            : p.staff_permissions || {},
        is_active: Boolean(p.is_active),
        created_at: p.created_at,
        updated_at: p.updated_at,
      })),
      airlines: airlinesRaw.map((a) => ({
        id: a.id,
        name: a.name,
        iata_code: a.iata_code,
        country: a.country,
        is_active: Boolean(a.is_active),
        created_at: a.created_at,
        updated_at: a.updated_at,
      })),
      group_allocations: groupsRaw.map((g) => {
        const air = airlineMap.get(g.airline_id);
        return {
          id: g.id,
          group_name: g.group_name,
          category: g.category,
          airline_id: g.airline_id,
          airline_name: air?.name || 'Airline',
          airline_iata: air?.iata_code || 'XX',
          origin_code: g.origin_code,
          origin_city: g.origin_city,
          destination_code: g.destination_code,
          destination_city: g.destination_city,
          departure_date: g.departure_date,
          return_date: g.return_date ?? null,
          total_seats: Number(g.total_seats),
          available_seats: Number(g.available_seats),
          reserved_seats: Math.max(0, Number(g.total_seats) - Number(g.available_seats)),
          adult_fare: Number(g.adult_fare),
          child_fare: Number(g.child_fare),
          infant_fare: Number(g.infant_fare),
          baggage_allowance: g.baggage_allowance,
          booking_deadline: g.booking_deadline,
          status: g.status,
          description: g.description ?? null,
          is_demo: Boolean(g.is_demo),
          created_at: g.created_at,
          updated_at: g.updated_at,
        };
      }),
      flights: flightsRaw.map((f) => {
        const air = airlineMap.get(f.airline_id);
        return {
          id: f.id,
          group_id: f.group_id,
          airline_id: f.airline_id,
          airline_name: air?.name || 'Airline',
          airline_iata: air?.iata_code || 'XX',
          flight_number: f.flight_number,
          departure_airport: f.departure_airport,
          arrival_airport: f.arrival_airport,
          departure_terminal: f.departure_terminal,
          arrival_terminal: f.arrival_terminal,
          departure_date: f.departure_date,
          departure_time: f.departure_time,
          arrival_date: f.arrival_date,
          arrival_time: f.arrival_time,
          baggage_allowance: f.baggage_allowance,
          flight_status: f.flight_status,
          available_seats: Number(f.available_seats),
          adult_fare: Number(f.adult_fare),
          child_fare: Number(f.child_fare),
          infant_fare: Number(f.infant_fare),
          is_demo: Boolean(f.is_demo),
          created_at: f.created_at,
          updated_at: f.updated_at,
        };
      }),
      bookings: bookingsRaw.map((b) => {
        const ag = agencyMap.get(b.agency_id);
        const grp = groupMap.get(b.group_id);
        const flt = flightMap.get(b.flight_id);
        const air = flt ? airlineMap.get(flt.airline_id) : null;
        return {
          id: b.id,
          booking_reference: b.booking_reference,
          idempotency_key: b.idempotency_key || `migrated_${b.id}`,
          agent_id: b.agent_id,
          agency_id: b.agency_id,
          agency_name: ag?.agency_name || 'Agency',
          agency_phone: ag?.phone || '',
          agency_email: ag?.email || '',
          agency_address: ag?.business_address || '',
          owner_name: ag?.owner_name || '',
          group_id: b.group_id,
          group_name: grp?.group_name || 'Group',
          category: grp?.category || 'Umrah',
          flight_id: b.flight_id,
          flight_number: flt?.flight_number || '',
          airline_name: air?.name || '',
          airline_iata: air?.iata_code || '',
          departure_airport: flt?.departure_airport || '',
          arrival_airport: flt?.arrival_airport || '',
          departure_terminal: flt?.departure_terminal || '',
          arrival_terminal: flt?.arrival_terminal || '',
          departure_date: flt?.departure_date || '',
          departure_time: flt?.departure_time || '',
          arrival_date: flt?.arrival_date || '',
          arrival_time: flt?.arrival_time || '',
          return_date: grp?.return_date ?? null,
          baggage_allowance: flt?.baggage_allowance || '',
          adults_count: Number(b.adults_count),
          children_count: Number(b.children_count),
          infants_count: Number(b.infants_count),
          seated_passengers: Number(b.seated_passengers),
          total_passengers: Number(b.total_passengers),
          unit_adult_fare: Number(b.unit_adult_fare),
          unit_child_fare: Number(b.unit_child_fare),
          unit_infant_fare: Number(b.unit_infant_fare),
          total_fare: Number(b.total_fare),
          amount_paid: Number(b.amount_paid),
          remaining_balance: Number(b.remaining_balance),
          booking_status: b.booking_status,
          payment_status: b.payment_status,
          airline_pnr: b.airline_pnr ?? null,
          notes: b.notes ?? null,
          is_demo: Boolean(b.is_demo),
          expires_at: b.expires_at,
          expiring_notified: Boolean(b.expiring_notified),
          created_at: b.created_at,
          updated_at: b.updated_at,
        };
      }),
      booking_passengers: passengersRaw.map((p) => {
        const b = bookingMap.get(p.booking_id);
        return {
          id: p.id,
          booking_id: p.booking_id,
          agent_id: b?.agent_id || '',
          agency_id: b?.agency_id || '',
          passenger_type: p.passenger_type,
          first_name: p.first_name,
          last_name: p.last_name,
          gender: p.gender,
          date_of_birth: p.date_of_birth,
          nationality: p.nationality,
          passport_number: p.passport_number,
          passport_expiry: p.passport_expiry,
          ticket_number: p.ticket_number ?? null,
          created_at: p.created_at,
        };
      }),
      booking_status_history: historyRaw.map((h) => {
        const b = bookingMap.get(h.booking_id);
        return {
          id: h.id,
          booking_id: h.booking_id,
          agent_id: b?.agent_id || '',
          agency_id: b?.agency_id || '',
          previous_status: h.previous_status ?? null,
          new_status: h.new_status,
          changed_by: h.changed_by ?? null,
          changed_by_name: h.changed_by_name ?? null,
          reason: h.reason ?? null,
          created_at: h.created_at,
        };
      }),
      payments: paymentsRaw.map((p) => {
        const ag = agencyMap.get(p.agency_id);
        const b = bookingMap.get(p.booking_id);
        const rec = profileMap.get(p.recorded_by);
        return {
          id: p.id,
          agency_id: p.agency_id,
          agency_name: ag?.agency_name || '',
          agent_id: b?.agent_id || '',
          booking_id: p.booking_id,
          booking_reference: b?.booking_reference || '',
          payment_date: p.payment_date,
          payment_method: p.payment_method,
          amount: Number(p.amount),
          transaction_reference: p.transaction_reference,
          notes: p.notes ?? null,
          recorded_by: p.recorded_by,
          recorded_by_name: rec?.full_name || 'Admin',
          created_at: p.created_at,
        };
      }),
      agent_ledger: ledgerRaw.map((l) => {
        const ag = agencyMap.get(l.agency_id);
        const b = l.booking_id ? bookingMap.get(l.booking_id) : null;
        return {
          id: l.id,
          agency_id: l.agency_id,
          agency_name: ag?.agency_name || '',
          agent_id: b?.agent_id || ag?.id || '',
          booking_id: l.booking_id ?? null,
          booking_reference: b?.booking_reference ?? null,
          payment_id: l.payment_id ?? null,
          entry_type: l.entry_type,
          amount: Number(l.amount),
          balance_after: Number(l.balance_after),
          description: l.description,
          created_by: l.created_by ?? null,
          created_at: l.created_at,
        };
      }),
      tickets: ticketsRaw.map((t) => {
        const b = bookingMap.get(t.booking_id);
        const flt = b ? flightMap.get(b.flight_id) : null;
        const ag = b ? agencyMap.get(b.agency_id) : null;
        const up = profileMap.get(t.uploaded_by);
        return {
          id: t.id,
          booking_id: t.booking_id,
          booking_reference: b?.booking_reference || '',
          agent_id: b?.agent_id || '',
          agency_id: b?.agency_id || '',
          agency_name: ag?.agency_name || '',
          passenger_id: t.passenger_id ?? null,
          flight_number: flt?.flight_number || '',
          departure_airport: flt?.departure_airport || '',
          arrival_airport: flt?.arrival_airport || '',
          airline_pnr: t.airline_pnr,
          ticket_number: t.ticket_number ?? null,
          file_name: t.file_name,
          storage_path: `tickets/${b?.agency_id || 'migrated'}/${t.booking_id}/${t.file_name}`,
          download_url: '',
          file_size: Number(t.file_size || 0),
          uploaded_by: t.uploaded_by,
          uploaded_by_name: up?.full_name || 'Admin',
          issued_at: t.issued_at,
          created_at: t.created_at,
        };
      }),
      notifications: notificationsRaw.map((n) => ({
        id: n.id,
        agency_id: n.agency_id ?? null,
        user_id: n.user_id || n.agency_id || 'system',
        booking_id: n.booking_id ?? null,
        notification_type: n.notification_type,
        title: n.title,
        message: n.message,
        is_read: Boolean(n.is_read),
        created_at: n.created_at,
      })),
      audit_logs: auditRaw.map((a) => ({
        id: a.id,
        actor_id: a.actor_id ?? null,
        actor_name: a.actor_name ?? null,
        actor_role: a.actor_role ?? null,
        action: a.action,
        entity_type: a.entity_type,
        entity_id: a.entity_id ?? null,
        details: a.details ?? null,
        created_at: a.created_at,
      })),
      system_settings: settingsRaw.map((s) => ({
        id: s.key,
        key: s.key,
        value: String(s.value),
        updated_at: s.updated_at || new Date().toISOString(),
      })),
    },
  };

  fs.writeFileSync(EXPORT_PATH, JSON.stringify(payload, null, 2), 'utf8');
  return payload;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const payload = exportSqliteToFirestoreJson();
  console.log('[SQLite Read-Only Inspection Complete]');
  console.log('Target Firestore Database:', payload.targetFirestoreDatabaseId);
  console.log('Exported JSON Path:', EXPORT_PATH);
  console.table(payload.counts);
}
