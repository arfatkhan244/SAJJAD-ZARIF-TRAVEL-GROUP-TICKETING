import { useEffect, useState, useCallback } from 'react';
import { apiFetch, formatCurrency, formatDateTime } from '../../lib/api.ts';
import type { Booking } from '../../types/portal.ts';
import { CountdownTimer } from '../common/CountdownTimer.tsx';

interface AdminOverviewProps {
  onNavigate: (tab: string) => void;
  onInspectBooking: (bookingId: string) => void;
}

export function AdminOverview({ onNavigate, onInspectBooking }: AdminOverviewProps) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);
  const [seedNotice, setSeedNotice] = useState<string | null>(null);
  const [seedError, setSeedError] = useState<string | null>(null);
  const [data, setData] = useState<{
    kpis: Record<string, number>;
    expiringSoon: Booking[];
    recentAudit: Array<{
      id: string;
      actor_name: string;
      action: string;
      entity_type: string;
      details: string;
      created_at: string;
    }>;
  } | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      const res = await apiFetch<any>('/admin/overview');
      setData(res);
    } catch (err: any) {
      setError(err.message || 'Unable to load admin overview.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleQuickSeed = async () => {
    setSeeding(true);
    setSeedNotice(null);
    setSeedError(null);
    try {
      const res = await apiFetch<{ message: string }>('/admin/seed-starter-inventory', {
        method: 'POST',
      });
      setSeedNotice(res.message);
      await load();
    } catch (err: any) {
      setSeedError(err.message || 'Unable to initialize starter inventory.');
    } finally {
      setSeeding(false);
    }
  };

  if (loading && !data) {
    return <div className="h-80 bg-white border border-[#E2E8F0] rounded-lg animate-pulse" />;
  }

  if (!data) {
    return (
      <div className="p-4 rounded-lg border border-[#FECACA] bg-[#FEF2F2] text-xs text-[#991B1B]">
        {error || 'Unable to load admin overview.'}
      </div>
    );
  }

  const k = data.kpis;
  const kpiCards = [
    { label: 'Active Groups / Seats', value: `${k.activeGroups} / ${k.availableSeats}`, sub: `of ${k.totalSeats} allocated`, tab: 'admin-groups' },
    { label: 'Pending Bookings', value: k.pendingBookings ?? 0, sub: `${k.totalBookings ?? 0} total bookings`, tab: 'admin-pending' },
    { label: 'Confirmed / Ticketed', value: `${k.confirmedBookings ?? 0} / ${k.ticketedBookings ?? 0}`, sub: `${k.expiredBookings ?? 0} expired`, tab: 'admin-confirmed' },
    { label: 'Pending Agencies', value: k.pendingAgencies ?? 0, sub: `${k.totalAgencies ?? 0} total agencies`, tab: 'admin-agents' },
    { label: 'Gross Booking Volume', value: formatCurrency(k.totalRevenue ?? 0), sub: 'Active reservations', tab: 'admin-reports' },
    { label: 'Collected Revenue', value: formatCurrency(k.totalCollected ?? 0), sub: 'Verified receipts', tab: 'admin-payments' },
    { label: 'Outstanding Receivable', value: formatCurrency(k.totalReceivable ?? 0), sub: 'Pending settlement', tab: 'admin-ledger' },
    { label: 'Seat Utilization', value: `${k.totalSeats ? Math.round(((k.totalSeats - k.availableSeats) / k.totalSeats) * 100) : 0}%`, sub: 'Allocated capacity sold', tab: 'admin-groups' },
  ];

  return (
    <div className="space-y-6">
      {error && (
        <div className="p-3 rounded border border-[#FECACA] bg-[#FEF2F2] text-xs text-[#991B1B]">{error}</div>
      )}
      {k.activeGroups === 0 && k.totalBookings === 0 && (
        <div className="bg-white border border-[#BFDBFE] rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs">
            <div className="font-bold text-[#0B192C] text-sm">Fresh Firestore Database Connected</div>
            <p className="text-[#475569] mt-0.5">
              No airline group blocks exist in Cloud Firestore yet. Initialize starter airlines &amp; sample group blocks or create your own allocations.
            </p>
            {seedNotice && <p className="text-[#059669] font-semibold mt-1">{seedNotice}</p>}
            {seedError && <p className="text-[#D42026] font-semibold mt-1">{seedError}</p>}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={seeding}
              onClick={handleQuickSeed}
              className="px-3.5 py-2 rounded bg-[#10B981] text-white text-xs font-semibold hover:bg-[#059669] disabled:opacity-60 cursor-pointer"
            >
              {seeding ? 'Initializing...' : 'Initialize Starter Inventory'}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('admin-groups')}
              className="px-3.5 py-2 rounded border border-[#CBD5E1] text-[#1E3E62] text-xs font-semibold hover:bg-[#F1F5F9] cursor-pointer"
            >
              Create Custom Group
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {kpiCards.map((c) => (
          <button
            key={c.label}
            type="button"
            onClick={() => onNavigate(c.tab)}
            className="text-left bg-white border border-[#E2E8F0] hover:border-[#1E3E62] rounded-lg p-4 transition-colors cursor-pointer"
          >
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">{c.label}</div>
            <div className="mt-1.5 text-xl font-bold font-display tabular-nums text-[#0B192C]">{c.value}</div>
            <div className="text-[11px] text-[#64748B] mt-1">{c.sub}</div>
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-7 bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-[#E2E8F0] flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-[#0B192C] font-display">Pending Holds Nearest Expiry</h2>
              <p className="text-xs text-[#64748B]">Automatic backend expiry sweep releases unpaid seats</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('admin-pending')}
              className="text-xs font-semibold text-[#1E3E62] hover:underline cursor-pointer"
            >
              Manage Pending →
            </button>
          </div>
          {data.expiringSoon.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#64748B]">No pending holds currently active.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#CBD5E1] text-[11px] text-[#64748B] uppercase">
                    <th className="py-2 px-3 text-left">Booking Ref</th>
                    <th className="py-2 px-3 text-left">Agency</th>
                    <th className="py-2 px-3 text-left">Sector</th>
                    <th className="py-2 px-3 text-left">Countdown</th>
                    <th className="py-2 px-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {data.expiringSoon.map((b) => (
                    <tr key={b.id} className="border-b border-[#E2E8F0] hover:bg-[#F8FAFC]">
                      <td className="py-2.5 px-3 font-mono font-bold text-[#0B192C]">{b.booking_reference}</td>
                      <td className="py-2.5 px-3">{b.agency_name}</td>
                      <td className="py-2.5 px-3 font-mono">
                        {b.departure_airport}-{b.arrival_airport} ({b.flight_number})
                      </td>
                      <td className="py-2.5 px-3">
                        <CountdownTimer expiresAt={b.expires_at} status={b.booking_status} onExpire={load} />
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => onInspectBooking(b.id)}
                          className="px-2.5 py-1 rounded bg-[#0B192C] text-white font-semibold hover:bg-[#1E3E62] cursor-pointer"
                        >
                          Manage
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="xl:col-span-5 bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-[#E2E8F0]">
            <h2 className="text-sm font-bold text-[#0B192C] font-display">Recent Audit Trail</h2>
          </div>
          <div className="divide-y divide-[#E2E8F0] max-h-96 overflow-y-auto text-xs">
            {data.recentAudit.map((log) => (
              <div key={log.id} className="p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-bold text-[#1E3E62]">{log.action}</span>
                  <span className="text-[11px] text-[#64748B] tabular-nums">{formatDateTime(log.created_at)}</span>
                </div>
                <div className="text-[#0B192C] mt-0.5">{log.details}</div>
                <div className="text-[11px] text-[#64748B] mt-0.5">Actor: {log.actor_name || 'System'}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
