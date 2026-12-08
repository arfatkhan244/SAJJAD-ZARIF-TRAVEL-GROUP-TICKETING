import { useEffect, useState, type FormEvent } from 'react';
import { Bell, CheckCheck, CheckCircle2 } from 'lucide-react';
import { apiFetch, formatCurrency, formatDateTime } from '../../lib/api.ts';
import type { PortalNotification, PortalUser } from '../../types/portal.ts';
import { AgencyStatusBadge } from '../common/StatusBadge.tsx';

export function NotificationsView({
  onOpenBooking,
  onUnreadUpdated,
}: {
  onOpenBooking: (bookingId: string) => void;
  onUnreadUpdated: () => void;
}) {
  const [items, setItems] = useState<PortalNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      setError(null);
      const res = await apiFetch<{ notifications: PortalNotification[] }>('/notifications');
      setItems(res.notifications);
    } catch (err: any) {
      setError(err.message || 'Unable to load notifications.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const markRead = async (id: string) => {
    setError(null);
    try {
      await apiFetch(`/notifications/${id}/read`, { method: 'PATCH' });
      setItems((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: 1 } : n)));
      onUnreadUpdated();
    } catch (err: any) {
      setError(err.message || 'Unable to mark notification as read.');
    }
  };

  const markAllRead = async () => {
    setError(null);
    try {
      await apiFetch('/notifications/read-all', { method: 'POST' });
      setItems((prev) => prev.map((n) => ({ ...n, is_read: 1 })));
      onUnreadUpdated();
    } catch (err: any) {
      setError(err.message || 'Unable to mark notifications as read.');
    }
  };

  return (
    <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
      <div className="px-4 py-3 border-b border-[#E2E8F0] flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Bell className="w-4 h-4 text-[#1E3E62]" />
          <h2 className="text-sm font-bold text-[#0B192C] font-display">Portal Notifications</h2>
        </div>
        <button
          type="button"
          onClick={markAllRead}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-[#CBD5E1] text-xs font-semibold text-[#1E3E62] hover:bg-[#F1F5F9] cursor-pointer"
        >
          <CheckCheck className="w-3.5 h-3.5" />
          Mark All Read
        </button>
      </div>

      {error && <div className="m-4 p-3 rounded border border-[#FECACA] bg-[#FEF2F2] text-xs text-[#991B1B]">{error}</div>}

      {loading ? (
        <div className="p-6 space-y-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-14 bg-[#F8FAFC] rounded animate-pulse" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="p-10 text-center text-xs text-[#64748B]">No notifications recorded.</div>
      ) : (
        <div className="divide-y divide-[#E2E8F0]">
          {items.map((n) => (
            <div
              key={n.id}
              className={`p-4 flex flex-wrap items-start justify-between gap-3 text-xs ${
                n.is_read ? 'bg-white' : 'bg-[#EFF6FF]/60'
              }`}
            >
              <div className="max-w-2xl">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-[#0B192C]">{n.title}</span>
                  {!n.is_read && (
                    <span className="px-1.5 py-0.5 rounded bg-[#0B192C] text-white text-[10px] font-semibold uppercase">
                      Unread
                    </span>
                  )}
                </div>
                <p className="text-[#475569] mt-1">{n.message}</p>
                <div className="text-[11px] text-[#64748B] mt-1 tabular-nums">{formatDateTime(n.created_at)}</div>
              </div>
              <div className="flex items-center gap-2">
                {n.booking_id && (
                  <button
                    type="button"
                    onClick={() => onOpenBooking(n.booking_id!)}
                    className="px-2.5 py-1 rounded bg-[#0B192C] text-white font-semibold hover:bg-[#1E3E62] cursor-pointer"
                  >
                    Open Booking
                  </button>
                )}
                {!n.is_read && (
                  <button
                    type="button"
                    onClick={() => markRead(n.id)}
                    className="px-2.5 py-1 rounded border border-[#CBD5E1] text-[#1E3E62] font-semibold hover:bg-[#F1F5F9] cursor-pointer"
                  >
                    Mark Read
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function AgentProfileView({ user, onProfileUpdated }: { user: PortalUser; onProfileUpdated: () => void }) {
  const [form, setForm] = useState({
    fullName: user.fullName,
    phone: user.phone,
    whatsapp: user.whatsapp,
    businessAddress: user.businessAddress,
  });
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(null);
    setErrorMsg(null);
    try {
      await apiFetch('/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify(form),
      });
      setSavedMsg('Contact profile updated.');
      onProfileUpdated();
    } catch (err: any) {
      setErrorMsg(err.message || 'Unable to update contact profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <div className="lg:col-span-5 bg-white border border-[#E2E8F0] rounded-lg p-5 space-y-3 text-xs">
        <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
          <h2 className="text-sm font-bold text-[#0B192C] font-display">Agency Account Summary</h2>
          {user.agencyStatus && <AgencyStatusBadge status={user.agencyStatus} />}
        </div>
        <div className="space-y-2">
          <div className="flex justify-between">
            <span className="text-[#64748B]">Agency Name</span>
            <strong className="text-[#0B192C]">{user.agencyName || 'Staff Account'}</strong>
          </div>
          <div className="flex justify-between">
            <span className="text-[#64748B]">Username</span>
            <span className="font-mono text-[#0B192C]">{user.username}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#64748B]">Email</span>
            <span className="text-[#0B192C]">{user.email}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#64748B]">Portal Role</span>
            <span className="uppercase font-semibold text-[#1E3E62]">{user.role.replace('_', ' ')}</span>
          </div>
          {user.role === 'agent' && (
            <div className="flex justify-between">
              <span className="text-[#64748B]">Approved Credit Limit</span>
              <strong className="font-mono text-[#059669]">{formatCurrency(user.creditLimit)}</strong>
            </div>
          )}
        </div>
      </div>

      <form onSubmit={handleSubmit} className="lg:col-span-7 bg-white border border-[#E2E8F0] rounded-lg p-5 space-y-4 text-xs">
        <h2 className="text-sm font-bold text-[#0B192C] font-display border-b border-[#E2E8F0] pb-3">
          Update Contact Information
        </h2>
        {savedMsg && (
          <div className="p-2.5 rounded border border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46] flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" />
            <span>{savedMsg}</span>
          </div>
        )}
        {errorMsg && (
          <div className="p-2.5 rounded border border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]">
            {errorMsg}
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block font-semibold text-[#0B192C] mb-1">Owner / Contact Name</label>
            <input
              type="text"
              required
              value={form.fullName}
              onChange={(e) => setForm({ ...form, fullName: e.target.value })}
              className="w-full h-9 px-3 rounded border border-[#CBD5E1]"
            />
          </div>
          <div>
            <label className="block font-semibold text-[#0B192C] mb-1">Phone Number</label>
            <input
              type="text"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="w-full h-9 px-3 rounded border border-[#CBD5E1]"
            />
          </div>
          <div>
            <label className="block font-semibold text-[#0B192C] mb-1">WhatsApp Number</label>
            <input
              type="text"
              value={form.whatsapp}
              onChange={(e) => setForm({ ...form, whatsapp: e.target.value })}
              className="w-full h-9 px-3 rounded border border-[#CBD5E1]"
            />
          </div>
          <div>
            <label className="block font-semibold text-[#0B192C] mb-1">Business Address</label>
            <input
              type="text"
              value={form.businessAddress}
              onChange={(e) => setForm({ ...form, businessAddress: e.target.value })}
              className="w-full h-9 px-3 rounded border border-[#CBD5E1]"
            />
          </div>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="px-4 py-2 rounded bg-[#0B192C] text-white font-semibold hover:bg-[#1E3E62] cursor-pointer"
        >
          {saving ? 'Saving...' : 'Save Contact Details'}
        </button>
      </form>
    </div>
  );
}
