import { useEffect, useState, useCallback } from 'react';
import { Search, Eye, RefreshCw } from 'lucide-react';
import { apiFetch, formatCurrency, formatDateShort, formatDateTime } from '../../lib/api.ts';
import type { Booking } from '../../types/portal.ts';
import { BookingStatusBadge, PaymentStatusBadge } from '../common/StatusBadge.tsx';
import { CountdownTimer } from '../common/CountdownTimer.tsx';
import { Pagination } from '../common/Pagination.tsx';

interface AgentBookingsViewProps {
  initialStatusFilter?: 'ALL' | 'pending' | 'confirmed' | 'ticketed' | 'confirmed_or_ticketed' | 'expired' | 'cancelled';
  title: string;
  subtitle: string;
  onOpenBooking: (bookingId: string) => void;
}

export function AgentBookingsView({
  initialStatusFilter = 'ALL',
  title,
  subtitle,
  onOpenBooking,
}: AgentBookingsViewProps) {
  const [status, setStatus] = useState<string>(initialStatusFilter);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize] = useState(12);
  const [total, setTotal] = useState(0);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setStatus(initialStatusFilter);
    setPage(1);
  }, [initialStatusFilter]);

  const loadBookings = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        status,
        page: String(page),
        pageSize: String(pageSize),
      });
      if (search.trim()) qs.set('search', search.trim());
      const res = await apiFetch<{ bookings: Booking[]; total: number }>(`/bookings?${qs.toString()}`);
      setBookings(res.bookings);
      setTotal(res.total);
      setError(null);
    } catch (err: any) {
      setError(err.message || 'Failed to load bookings.');
    } finally {
      setLoading(false);
    }
  }, [status, search, page, pageSize]);

  useEffect(() => {
    loadBookings();
  }, [loadBookings]);

  return (
    <div className="space-y-4">
      <div className="bg-white border border-[#E2E8F0] rounded-lg p-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-[#0B192C] font-display">{title}</h2>
          <p className="text-xs text-[#64748B]">{subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search ref, PNR, flight..."
              className="h-9 pl-8 pr-3 rounded border border-[#CBD5E1] text-xs w-52"
            />
          </div>
          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
            className="h-9 px-2.5 rounded border border-[#CBD5E1] text-xs bg-white"
          >
            <option value="ALL">All Statuses</option>
            <option value="pending">Pending</option>
            <option value="confirmed_or_ticketed">Confirmed &amp; Ticketed</option>
            <option value="confirmed">Confirmed</option>
            <option value="ticketed">Ticketed</option>
            <option value="expired">Expired</option>
            <option value="cancelled">Cancelled</option>
          </select>
          <button
            type="button"
            onClick={loadBookings}
            className="h-9 px-3 rounded border border-[#CBD5E1] bg-white text-xs font-semibold text-[#1E3E62] hover:bg-[#F1F5F9] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded border border-[#FECACA] bg-[#FEF2F2] text-xs text-[#991B1B]">{error}</div>
      )}

      <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="h-12 bg-[#F8FAFC] rounded animate-pulse" />
            ))}
          </div>
        ) : bookings.length === 0 ? (
          <div className="p-10 text-center text-xs text-[#64748B]">
            No bookings found for the selected filter criteria.
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#CBD5E1] text-[11px] text-[#64748B] uppercase">
                    <th className="py-2.5 px-3 text-left font-semibold">Reference &amp; Created</th>
                    <th className="py-2.5 px-3 text-left font-semibold">Sector &amp; Flight</th>
                    <th className="py-2.5 px-3 text-left font-semibold">Pax</th>
                    <th className="py-2.5 px-3 text-right font-semibold">Total / Balance</th>
                    <th className="py-2.5 px-3 text-left font-semibold">Booking Status</th>
                    <th className="py-2.5 px-3 text-left font-semibold">Payment</th>
                    <th className="py-2.5 px-3 text-left font-semibold">Expiry Countdown</th>
                    <th className="py-2.5 px-3 text-right font-semibold">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {bookings.map((b) => (
                    <tr key={b.id} className="border-b border-[#E2E8F0] hover:bg-[#F8FAFC]">
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="font-mono font-bold text-[#0B192C]">{b.booking_reference}</div>
                        <div className="text-[11px] text-[#64748B] tabular-nums">{formatDateTime(b.created_at)}</div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-[#0B192C]">
                          {b.departure_airport} → {b.arrival_airport} ({b.flight_number})
                        </div>
                        <div className="text-[11px] text-[#64748B]">
                          {b.airline_name} · {formatDateShort(b.departure_date)}
                          {b.airline_pnr ? ` · PNR: ${b.airline_pnr}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-3 font-mono tabular-nums whitespace-nowrap">
                        {b.total_passengers} ({b.adults_count}A/{b.children_count}C/{b.infants_count}I)
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        <div className="font-bold text-[#0B192C]">{formatCurrency(b.total_fare)}</div>
                        <div className="text-[11px] text-[#D42026]">Bal: {formatCurrency(b.remaining_balance)}</div>
                      </td>
                      <td className="py-3 px-3">
                        <BookingStatusBadge status={b.booking_status} />
                      </td>
                      <td className="py-3 px-3">
                        <PaymentStatusBadge status={b.payment_status} />
                      </td>
                      <td className="py-3 px-3">
                        <CountdownTimer
                          expiresAt={b.expires_at}
                          status={b.booking_status}
                          variant="compact"
                          onExpire={loadBookings}
                        />
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onOpenBooking(b.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#0B192C] text-white font-semibold hover:bg-[#1E3E62] cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Details
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={page} pageSize={pageSize} total={total} onPageChange={setPage} />
          </>
        )}
      </div>
    </div>
  );
}
