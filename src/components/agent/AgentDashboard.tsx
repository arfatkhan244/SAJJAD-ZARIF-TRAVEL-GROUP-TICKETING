import { useEffect, useState, useCallback } from 'react';
import { Bell, ArrowRight, AlertTriangle } from 'lucide-react';
import { apiFetch, formatCurrency, formatDateShort, formatDateTime } from '../../lib/api.ts';
import type { Booking, PortalNotification, PortalUser } from '../../types/portal.ts';
import { BookingStatusBadge } from '../common/StatusBadge.tsx';
import { CountdownTimer } from '../common/CountdownTimer.tsx';

interface AgentDashboardProps {
  user: PortalUser;
  onNavigate: (tab: string) => void;
  onOpenBooking: (bookingId: string) => void;
}

interface DashboardStats {
  availableGroups: number;
  availableSeats: number;
  totalBookings: number;
  pendingBookings: number;
  confirmedBookings: number;
  ticketedBookings: number;
  expiringBookings: number;
  outstandingBalance: number;
}

export function AgentDashboard({ user, onNavigate, onOpenBooking }: AgentDashboardProps) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [recentBookings, setRecentBookings] = useState<Booking[]>([]);
  const [notifications, setNotifications] = useState<PortalNotification[]>([]);

  const loadDashboard = useCallback(async () => {
    try {
      const data = await apiFetch<{
        stats: DashboardStats;
        recentBookings: Booking[];
        notifications: PortalNotification[];
      }>('/agent/dashboard');
      setStats(data.stats);
      setRecentBookings(data.recentBookings);
      setNotifications(data.notifications);
      setError(null);
    } catch (err: any) {
      setError(err.message || 'Failed to load dashboard data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-24 bg-white border border-[#E2E8F0] rounded-lg animate-pulse" />
          ))}
        </div>
        <div className="h-64 bg-white border border-[#E2E8F0] rounded-lg animate-pulse" />
      </div>
    );
  }

  const statCards = [
    { label: 'Available Groups', value: stats?.availableGroups ?? 0, sub: 'Active group blocks', accent: 'text-[#0B192C]' },
    { label: 'Available Seats', value: stats?.availableSeats ?? 0, sub: 'Total open allocation', accent: 'text-[#009DC5]' },
    { label: 'Total Bookings', value: stats?.totalBookings ?? 0, sub: 'All agency reservations', accent: 'text-[#0B192C]' },
    { label: 'Pending Bookings', value: stats?.pendingBookings ?? 0, sub: 'Awaiting confirmation', accent: 'text-[#92400E]' },
    { label: 'Confirmed Bookings', value: stats?.confirmedBookings ?? 0, sub: 'Confirmed allocations', accent: 'text-[#1E3E62]' },
    { label: 'Ticketed Bookings', value: stats?.ticketedBookings ?? 0, sub: 'E-tickets issued', accent: 'text-[#059669]' },
    { label: 'Expiring Bookings', value: stats?.expiringBookings ?? 0, sub: 'Within alert window', accent: 'text-[#D42026]' },
    { label: 'Outstanding Balance', value: formatCurrency(stats?.outstandingBalance ?? 0), sub: `Credit limit: ${formatCurrency(user.creditLimit)}`, accent: 'text-[#0B192C]' },
  ];

  return (
    <div className="space-y-6">
      {user.agencyStatus !== 'approved' && (
        <div className="p-4 rounded-lg border border-[#FDE68A] bg-[#FFFBEB] text-[#92400E] text-xs flex items-start gap-3">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            <div className="font-bold uppercase tracking-wide">Account Status: {user.agencyStatus}</div>
            <p className="mt-0.5">
              Your agency registration is pending administrator approval. You may browse available group inventory, but
              booking submissions remain locked until your agency is approved.
            </p>
          </div>
        </div>
      )}

      {error && (
        <div className="p-3 rounded border border-[#FECACA] bg-[#FEF2F2] text-xs text-[#991B1B]">{error}</div>
      )}

      {/* 8 KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {statCards.map((card) => (
          <div key={card.label} className="bg-white border border-[#E2E8F0] rounded-lg p-4">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">{card.label}</div>
            <div className={`mt-1.5 text-xl sm:text-2xl font-bold font-display tabular-nums ${card.accent}`}>
              {card.value}
            </div>
            <div className="text-[11px] text-[#64748B] mt-1">{card.sub}</div>
          </div>
        ))}
      </div>

      {/* Main Split: Recent Bookings & Notifications */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-8 bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-[#E2E8F0] flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-[#0B192C] font-display">Recent Agency Bookings</h2>
              <p className="text-xs text-[#64748B]">Live expiry countdowns synchronized with server UTC time</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('groups')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#0B192C] text-white text-xs font-semibold hover:bg-[#1E3E62] cursor-pointer whitespace-nowrap shrink-0"
            >
              Browse Groups
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {recentBookings.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#64748B]">
              No bookings created yet. Browse Available Groups to reserve group seats.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#CBD5E1] text-[11px] text-[#64748B] uppercase">
                    <th className="py-2.5 px-3 text-left font-semibold">Reference</th>
                    <th className="py-2.5 px-3 text-left font-semibold">Sector &amp; Flight</th>
                    <th className="py-2.5 px-3 text-left font-semibold">Pax</th>
                    <th className="py-2.5 px-3 text-right font-semibold">Total Fare</th>
                    <th className="py-2.5 px-3 text-left font-semibold">Status</th>
                    <th className="py-2.5 px-3 text-left font-semibold">Expiry Countdown</th>
                    <th className="py-2.5 px-3 text-right font-semibold">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {recentBookings.map((b) => (
                    <tr key={b.id} className="border-b border-[#E2E8F0] hover:bg-[#F8FAFC]">
                      <td className="py-2.5 px-3 font-mono font-semibold text-[#0B192C] whitespace-nowrap">
                        {b.booking_reference}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-[#0B192C] whitespace-nowrap">
                          {b.departure_airport}-{b.arrival_airport} · {b.flight_number}
                        </div>
                        <div className="text-[11px] text-[#64748B] tabular-nums">
                          {formatDateShort(b.departure_date)}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums whitespace-nowrap">{b.total_passengers}</td>
                      <td className="py-2.5 px-3 text-right font-mono font-semibold tabular-nums whitespace-nowrap">
                        {formatCurrency(b.total_fare)}
                      </td>
                      <td className="py-2.5 px-3">
                        <BookingStatusBadge status={b.booking_status} />
                      </td>
                      <td className="py-2.5 px-3">
                        <CountdownTimer
                          expiresAt={b.expires_at}
                          status={b.booking_status}
                          variant="compact"
                          onExpire={loadDashboard}
                        />
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => onOpenBooking(b.id)}
                          className="px-2.5 py-1 rounded border border-[#CBD5E1] bg-white text-[#1E3E62] font-semibold hover:bg-[#F1F5F9] cursor-pointer whitespace-nowrap"
                        >
                          View
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Notifications Panel */}
        <div className="xl:col-span-4 bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-[#E2E8F0] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#1E3E62]" />
              <h2 className="text-sm font-bold text-[#0B192C] font-display">Alerts &amp; Updates</h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('notifications')}
              className="text-xs font-semibold text-[#1E3E62] hover:underline cursor-pointer"
            >
              View All
            </button>
          </div>
          <div className="divide-y divide-[#E2E8F0]">
            {notifications.length === 0 ? (
              <div className="p-6 text-center text-xs text-[#64748B]">No recent notifications.</div>
            ) : (
              notifications.slice(0, 6).map((n) => (
                <div key={n.id} className={`p-3.5 text-xs ${n.is_read ? 'bg-white' : 'bg-[#EFF6FF]/50'}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#0B192C]">{n.title}</span>
                    {!n.is_read && (
                      <span className="px-1.5 py-0.5 rounded bg-[#0B192C] text-white text-[10px] font-semibold uppercase">
                        New
                      </span>
                    )}
                  </div>
                  <p className="text-[#475569] mt-1 leading-relaxed">{n.message}</p>
                  <div className="text-[10px] text-[#64748B] mt-1.5 tabular-nums">{formatDateTime(n.created_at)}</div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
