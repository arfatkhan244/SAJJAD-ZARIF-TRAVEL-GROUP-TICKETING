import { useEffect, useState, useCallback, type FormEvent } from 'react';
import { Search, SlidersHorizontal, X, Upload, Clock, CheckCircle2, XCircle, DollarSign, Download } from 'lucide-react';
import { apiFetch, formatCurrency, formatDateShort, formatDateTime, downloadTicketDocument } from '../../lib/api.ts';
import type {
  Booking,
  BookingPassenger,
  BookingStatusHistory,
  PaymentRecord,
  TicketDocument,
} from '../../types/portal.ts';
import { BookingStatusBadge, PaymentStatusBadge } from '../common/StatusBadge.tsx';
import { CountdownTimer } from '../common/CountdownTimer.tsx';
import { Pagination } from '../common/Pagination.tsx';

interface AdminBookingsViewProps {
  initialStatus?: 'ALL' | 'pending' | 'confirmed' | 'ticketed';
  title: string;
  subtitle: string;
  externalInspectBookingId?: string | null;
  onClearExternalInspect?: () => void;
}

export function AdminBookingsView({
  initialStatus = 'ALL',
  title,
  subtitle,
  externalInspectBookingId,
  onClearExternalInspect,
}: AdminBookingsViewProps) {
  const [status, setStatus] = useState<string>(initialStatus);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Inspection Modal State
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<{
    booking: Booking;
    passengers: BookingPassenger[];
    statusHistory: BookingStatusHistory[];
    payments: PaymentRecord[];
    tickets: TicketDocument[];
  } | null>(null);
  const [pnrInput, setPnrInput] = useState('');
  const [expiryHoursInput, setExpiryHoursInput] = useState('24');
  const [ticketFile, setTicketFile] = useState<File | null>(null);
  const [ticketNumberInput, setTicketNumberInput] = useState('');
  const [paymentForm, setPaymentForm] = useState({
    amount: '',
    paymentMethod: 'Bank Transfer',
    transactionReference: '',
    notes: '',
  });
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [actionErr, setActionErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setStatus(initialStatus);
    setPage(1);
  }, [initialStatus]);

  useEffect(() => {
    if (externalInspectBookingId) {
      setSelectedId(externalInspectBookingId);
    }
  }, [externalInspectBookingId]);

  const loadBookings = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ status, page: String(page), pageSize: '15' });
      if (search.trim()) qs.set('search', search.trim());
      const res = await apiFetch<{ bookings: Booking[]; total: number }>(`/bookings?${qs.toString()}`);
      setBookings(res.bookings);
      setTotal(res.total);
      setError(null);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [status, search, page]);

  useEffect(() => {
    loadBookings();
  }, [loadBookings]);

  const loadDetail = useCallback(async (id: string) => {
    const res = await apiFetch<any>(`/bookings/${id}`);
    setDetail(res);
    setPnrInput(res.booking.airline_pnr || '');
    setPaymentForm((prev) => ({
      ...prev,
      amount: String(res.booking.remaining_balance || ''),
    }));
  }, []);

  useEffect(() => {
    if (selectedId) {
      setActionMsg(null);
      setActionErr(null);
      loadDetail(selectedId).catch((err: any) => {
        setError(err.message || 'Failed to load booking details.');
        setSelectedId(null);
        onClearExternalInspect?.();
      });
    } else {
      setDetail(null);
    }
  }, [selectedId, loadDetail, onClearExternalInspect]);

  const closeModal = () => {
    setSelectedId(null);
    onClearExternalInspect?.();
  };

  const handleStatusChange = async (nextStatus: 'confirmed' | 'ticketed' | 'cancelled') => {
    if (!detail) return;
    setBusy(true);
    setActionErr(null);
    setActionMsg(null);
    try {
      await apiFetch(`/admin/bookings/${detail.booking.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: nextStatus,
          airlinePnr: pnrInput.trim() || undefined,
          reason: `Admin marked booking as ${nextStatus}`,
        }),
      });
      setActionMsg(`Booking updated to ${nextStatus.toUpperCase()}.`);
      await loadDetail(detail.booking.id);
      loadBookings();
    } catch (err: any) {
      setActionErr(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleSetExpiry = async (e: FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    setBusy(true);
    setActionErr(null);
    try {
      await apiFetch(`/admin/bookings/${detail.booking.id}/expiry`, {
        method: 'PATCH',
        body: JSON.stringify({ addHours: Number(expiryHoursInput) }),
      });
      setActionMsg(`Pending expiry deadline reset to ${expiryHoursInput} hour(s) from now.`);
      await loadDetail(detail.booking.id);
      loadBookings();
    } catch (err: any) {
      setActionErr(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleUploadTicket = async (e: FormEvent) => {
    e.preventDefault();
    if (!detail || !ticketFile) {
      setActionErr('Select an airline-issued e-ticket PDF file first.');
      return;
    }
    if (!pnrInput.trim()) {
      setActionErr('Enter the Airline PNR before uploading the ticket.');
      return;
    }
    setBusy(true);
    setActionErr(null);
    try {
      const fd = new FormData();
      fd.append('ticketFile', ticketFile);
      fd.append('airlinePnr', pnrInput.trim().toUpperCase());
      if (ticketNumberInput.trim()) fd.append('ticketNumber', ticketNumberInput.trim());

      await apiFetch(`/admin/bookings/${detail.booking.id}/ticket`, {
        method: 'POST',
        body: fd,
      });
      setTicketFile(null);
      setTicketNumberInput('');
      setActionMsg('Airline-issued e-ticket PDF uploaded and booking marked Ticketed.');
      await loadDetail(detail.booking.id);
      loadBookings();
    } catch (err: any) {
      setActionErr(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleRecordPayment = async (e: FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    setBusy(true);
    setActionErr(null);
    try {
      await apiFetch('/admin/payments', {
        method: 'POST',
        body: JSON.stringify({
          bookingId: detail.booking.id,
          amount: Number(paymentForm.amount),
          paymentMethod: paymentForm.paymentMethod,
          transactionReference: paymentForm.transactionReference,
          notes: paymentForm.notes,
        }),
      });
      setPaymentForm((p) => ({ ...p, transactionReference: '', notes: '' }));
      setActionMsg('Payment recorded and agent ledger credited.');
      await loadDetail(detail.booking.id);
      loadBookings();
    } catch (err: any) {
      setActionErr(err.message);
    } finally {
      setBusy(false);
    }
  };

  const downloadTicket = (t: TicketDocument) => {
    downloadTicketDocument(t);
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border border-[#E2E8F0] rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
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
              placeholder="Ref, PNR, agency, flight..."
              className="h-9 pl-8 pr-3 rounded border border-[#CBD5E1] text-xs w-56"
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
            <option value="confirmed">Confirmed</option>
            <option value="ticketed">Ticketed</option>
            <option value="expired">Expired</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>
      </div>

      {error && <div className="p-3 rounded border border-[#FECACA] bg-[#FEF2F2] text-xs text-[#991B1B]">{error}</div>}

      <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-xs text-[#64748B]">Loading bookings...</div>
        ) : bookings.length === 0 ? (
          <div className="p-10 text-center text-xs text-[#64748B]">No bookings match this filter.</div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#CBD5E1] text-[11px] text-[#64748B] uppercase">
                    <th className="py-2.5 px-3 text-left">Booking Ref</th>
                    <th className="py-2.5 px-3 text-left">Agency</th>
                    <th className="py-2.5 px-3 text-left">Flight &amp; Date</th>
                    <th className="py-2.5 px-3 text-right">Fare / Balance</th>
                    <th className="py-2.5 px-3 text-left">Status</th>
                    <th className="py-2.5 px-3 text-left">Payment</th>
                    <th className="py-2.5 px-3 text-left">Countdown</th>
                    <th className="py-2.5 px-3 text-right">Manage</th>
                  </tr>
                </thead>
                <tbody>
                  {bookings.map((b) => (
                    <tr key={b.id} className="border-b border-[#E2E8F0] hover:bg-[#F8FAFC]">
                      <td className="py-2.5 px-3 font-mono font-bold text-[#0B192C] whitespace-nowrap">
                        <div>{b.booking_reference}</div>
                        {b.airline_pnr && <div className="text-[11px] text-[#059669]">PNR: {b.airline_pnr}</div>}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-[#0B192C]">{b.agency_name}</div>
                        <div className="text-[11px] text-[#64748B]">{b.total_passengers} Pax</div>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className="font-mono font-semibold text-[#1E3E62]">
                          {b.departure_airport}→{b.arrival_airport} ({b.flight_number})
                        </div>
                        <div className="text-[11px] text-[#64748B]">{formatDateShort(b.departure_date)}</div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        <div className="font-bold">{formatCurrency(b.total_fare)}</div>
                        <div className="text-[11px] text-[#D42026]">Bal: {formatCurrency(b.remaining_balance)}</div>
                      </td>
                      <td className="py-2.5 px-3">
                        <BookingStatusBadge status={b.booking_status} />
                      </td>
                      <td className="py-2.5 px-3">
                        <PaymentStatusBadge status={b.payment_status} />
                      </td>
                      <td className="py-2.5 px-3">
                        <CountdownTimer expiresAt={b.expires_at} status={b.booking_status} onExpire={loadBookings} />
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => setSelectedId(b.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-[#0B192C] text-white font-semibold hover:bg-[#1E3E62] cursor-pointer whitespace-nowrap"
                        >
                          <SlidersHorizontal className="w-3.5 h-3.5" />
                          Manage
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={page} pageSize={15} total={total} onPageChange={setPage} />
          </>
        )}
      </div>

      {/* Admin Booking Management Modal */}
      {selectedId && detail && (
        <div className="fixed inset-0 z-50 bg-[#0B192C]/60 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
          <div className="bg-white border border-[#CBD5E1] rounded-lg max-w-5xl w-full shadow-2xl overflow-hidden my-auto">
            <div className="bg-[#0B192C] text-white px-5 py-4 flex items-center justify-between gap-4">
              <div>
                <div className="text-[11px] font-mono text-[#6FFBB0]">
                  ADMIN BOOKING CONTROL · {detail.booking.agency_name}
                </div>
                <h3 className="text-base font-bold font-display">
                  {detail.booking.booking_reference} · {detail.booking.departure_airport}→{detail.booking.arrival_airport} ({detail.booking.flight_number})
                </h3>
              </div>
              <button type="button" onClick={closeModal} className="p-1.5 rounded border border-white/20 hover:bg-white/10 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-5 max-h-[80vh] overflow-y-auto text-xs">
              {actionMsg && (
                <div className="p-3 rounded border border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46] font-semibold">
                  {actionMsg}
                </div>
              )}
              {actionErr && (
                <div className="p-3 rounded border border-[#FECACA] bg-[#FEF2F2] text-[#991B1B] font-semibold">
                  {actionErr}
                </div>
              )}

              {/* Status + Countdown */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg p-4">
                <div className="lg:col-span-5 space-y-1.5">
                  <div className="flex items-center gap-2">
                    <BookingStatusBadge status={detail.booking.booking_status} />
                    <PaymentStatusBadge status={detail.booking.payment_status} />
                  </div>
                  <div className="text-[#475569]">
                    Total: <strong className="font-mono text-[#0B192C]">{formatCurrency(detail.booking.total_fare)}</strong>
                    {' · '}Paid: <strong className="font-mono text-[#059669]">{formatCurrency(detail.booking.amount_paid)}</strong>
                    {' · '}Bal: <strong className="font-mono text-[#D42026]">{formatCurrency(detail.booking.remaining_balance)}</strong>
                  </div>
                  <div className="text-[11px] text-[#64748B]">Created: {formatDateTime(detail.booking.created_at)}</div>
                </div>
                <div className="lg:col-span-7">
                  {detail.booking.booking_status === 'pending' ? (
                    <CountdownTimer
                      expiresAt={detail.booking.expires_at}
                      status={detail.booking.booking_status}
                      variant="full"
                      onExpire={() => loadDetail(detail.booking.id)}
                    />
                  ) : (
                    <div className="text-right font-mono text-[#475569]">
                      Airline PNR: <strong className="text-[#0B192C]">{detail.booking.airline_pnr || 'Not Assigned'}</strong>
                    </div>
                  )}
                </div>
              </div>

              {/* Action Panels */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                {/* 1. Status & Expiry */}
                <div className="border border-[#E2E8F0] rounded-lg p-4 space-y-3">
                  <div className="font-bold text-[#0B192C] font-display">Status &amp; PNR Control</div>
                  <div>
                    <label className="block font-semibold text-[#475569] mb-1">Airline PNR (Optional until Ticketed)</label>
                    <input
                      type="text"
                      value={pnrInput}
                      onChange={(e) => setPnrInput(e.target.value.toUpperCase())}
                      placeholder="e.g. SV8K4M"
                      className="w-full h-9 px-3 rounded border border-[#CBD5E1] font-mono uppercase"
                    />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busy || ['expired', 'cancelled'].includes(detail.booking.booking_status)}
                      onClick={() => handleStatusChange('confirmed')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-[#0B192C] text-white font-semibold hover:bg-[#1E3E62] disabled:opacity-40 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Confirm
                    </button>
                    <button
                      type="button"
                      disabled={busy || ['expired', 'cancelled'].includes(detail.booking.booking_status)}
                      onClick={() => handleStatusChange('ticketed')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-[#10B981] text-white font-semibold hover:bg-[#059669] disabled:opacity-40 cursor-pointer"
                    >
                      Mark Ticketed
                    </button>
                    <button
                      type="button"
                      disabled={busy || detail.booking.booking_status === 'cancelled'}
                      onClick={() => handleStatusChange('cancelled')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-[#FECACA] text-[#D42026] font-semibold hover:bg-[#FEF2F2] disabled:opacity-40 cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Cancel
                    </button>
                  </div>

                  {detail.booking.booking_status === 'pending' && (
                    <form onSubmit={handleSetExpiry} className="pt-3 border-t border-[#E2E8F0] space-y-2">
                      <label className="block font-semibold text-[#475569]">Set Expiry Duration (Hours from Now)</label>
                      <div className="flex gap-2">
                        <input
                          type="number"
                          min={1}
                          required
                          value={expiryHoursInput}
                          onChange={(e) => setExpiryHoursInput(e.target.value)}
                          className="w-24 h-8 px-2.5 rounded border border-[#CBD5E1] font-mono"
                        />
                        <button
                          type="submit"
                          disabled={busy}
                          className="flex-1 h-8 rounded border border-[#CBD5E1] bg-[#F8FAFC] text-[#1E3E62] font-semibold hover:bg-[#F1F5F9] inline-flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Clock className="w-3.5 h-3.5" />
                          Update Expiry
                        </button>
                      </div>
                    </form>
                  )}
                </div>

                {/* 2. Upload Airline-Issued E-Ticket PDF */}
                <form onSubmit={handleUploadTicket} className="border border-[#E2E8F0] rounded-lg p-4 space-y-3">
                  <div className="font-bold text-[#0B192C] font-display">Upload Airline-Issued E-Ticket</div>
                  <p className="text-[11px] text-[#64748B]">
                    Attach the actual airline PDF e-ticket. This keeps agency confirmation separate from the carrier ticket.
                  </p>
                  <div>
                    <label className="block font-semibold text-[#475569] mb-1">Ticket Number(s) (Optional)</label>
                    <input
                      type="text"
                      value={ticketNumberInput}
                      onChange={(e) => setTicketNumberInput(e.target.value)}
                      placeholder="065-2489102341"
                      className="w-full h-9 px-3 rounded border border-[#CBD5E1] font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#475569] mb-1">Airline E-Ticket PDF *</label>
                    <input
                      type="file"
                      accept="application/pdf,.pdf"
                      onChange={(e) => setTicketFile(e.target.files?.[0] || null)}
                      className="w-full text-[11px] file:mr-2 file:py-1.5 file:px-3 file:rounded file:border file:border-[#CBD5E1] file:bg-[#F8FAFC] file:font-semibold"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full h-9 rounded bg-[#10B981] text-white font-semibold hover:bg-[#059669] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Upload PDF &amp; Mark Ticketed
                  </button>
                  {detail.tickets.length > 0 && (
                    <div className="pt-2 border-t border-[#E2E8F0] space-y-1">
                      {detail.tickets.map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => downloadTicket(t)}
                          className="w-full text-left flex items-center justify-between text-[11px] text-[#059669] hover:underline cursor-pointer"
                        >
                          <span className="truncate">{t.file_name}</span>
                          <Download className="w-3 h-3 shrink-0" />
                        </button>
                      ))}
                    </div>
                  )}
                </form>

                {/* 3. Record Payment */}
                <form onSubmit={handleRecordPayment} className="border border-[#E2E8F0] rounded-lg p-4 space-y-2.5">
                  <div className="font-bold text-[#0B192C] font-display">Record Payment</div>
                  <div>
                    <label className="block font-semibold text-[#475569] mb-1">Amount (PKR) *</label>
                    <input
                      type="number"
                      min={1}
                      required
                      value={paymentForm.amount}
                      onChange={(e) => setPaymentForm({ ...paymentForm, amount: e.target.value })}
                      className="w-full h-8 px-2.5 rounded border border-[#CBD5E1] font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#475569] mb-1">Method *</label>
                    <select
                      value={paymentForm.paymentMethod}
                      onChange={(e) => setPaymentForm({ ...paymentForm, paymentMethod: e.target.value })}
                      className="w-full h-8 px-2 rounded border border-[#CBD5E1] bg-white"
                    >
                      <option value="Bank Transfer">Bank Transfer</option>
                      <option value="Online Transfer">Online Transfer</option>
                      <option value="Cash Deposit">Cash Deposit</option>
                      <option value="Cheque">Cheque</option>
                      <option value="Credit Balance">Credit Balance</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-[#475569] mb-1">Transaction Ref *</label>
                    <input
                      type="text"
                      required
                      value={paymentForm.transactionReference}
                      onChange={(e) => setPaymentForm({ ...paymentForm, transactionReference: e.target.value })}
                      placeholder="IBFT / Slip #"
                      className="w-full h-8 px-2.5 rounded border border-[#CBD5E1] font-mono"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full h-9 rounded bg-[#0B192C] text-white font-semibold hover:bg-[#1E3E62] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <DollarSign className="w-3.5 h-3.5" />
                    Record Payment
                  </button>
                </form>
              </div>

              {/* Passenger Manifest */}
              <div className="border border-[#E2E8F0] rounded-lg overflow-hidden">
                <div className="bg-[#F8FAFC] px-4 py-2 border-b border-[#CBD5E1] font-bold text-[#0B192C]">
                  Passenger Manifest ({detail.passengers.length})
                </div>
                <table className="w-full border-collapse">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] text-[11px] text-[#64748B] uppercase">
                      <th className="py-2 px-3 text-left">Name</th>
                      <th className="py-2 px-3 text-left">Type / Gender</th>
                      <th className="py-2 px-3 text-left">DOB</th>
                      <th className="py-2 px-3 text-left">Passport No.</th>
                      <th className="py-2 px-3 text-left">Expiry</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detail.passengers.map((p) => (
                      <tr key={p.id} className="border-b border-[#E2E8F0] last:border-b-0">
                        <td className="py-2 px-3 font-semibold">{p.first_name} {p.last_name}</td>
                        <td className="py-2 px-3 uppercase">{p.passenger_type} · {p.gender}</td>
                        <td className="py-2 px-3 tabular-nums">{p.date_of_birth}</td>
                        <td className="py-2 px-3 font-mono">{p.passport_number}</td>
                        <td className="py-2 px-3 tabular-nums">{p.passport_expiry}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
