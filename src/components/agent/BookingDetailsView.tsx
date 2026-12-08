import { useEffect, useState, useCallback } from 'react';
import { ArrowLeft, Printer, Download, Eye, AlertTriangle, Plane, FileCheck2 } from 'lucide-react';
import { apiFetch, formatCurrency, formatDateShort, formatDateTime, downloadTicketDocument } from '../../lib/api.ts';
import { downloadBookingConfirmationPdf } from '../../lib/pdfGenerator.ts';
import type {
  Booking,
  BookingPassenger,
  BookingStatusHistory,
  PaymentRecord,
  TicketDocument,
} from '../../types/portal.ts';
import { BookingStatusBadge, PaymentStatusBadge } from '../common/StatusBadge.tsx';
import { CountdownTimer } from '../common/CountdownTimer.tsx';
import { TicketDocumentView } from '../common/TicketDocumentView.tsx';

interface BookingDetailsViewProps {
  bookingId: string;
  portalSettings: Record<string, string>;
  onBack: () => void;
}

export function BookingDetailsView({ bookingId, portalSettings, onBack }: BookingDetailsViewProps) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [booking, setBooking] = useState<Booking | null>(null);
  const [passengers, setPassengers] = useState<BookingPassenger[]>([]);
  const [statusHistory, setStatusHistory] = useState<BookingStatusHistory[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [tickets, setTickets] = useState<TicketDocument[]>([]);
  const [showTicketModal, setShowTicketModal] = useState(false);

  const loadDetails = useCallback(async () => {
    try {
      const res = await apiFetch<{
        booking: Booking;
        passengers: BookingPassenger[];
        statusHistory: BookingStatusHistory[];
        payments: PaymentRecord[];
        tickets: TicketDocument[];
      }>(`/bookings/${bookingId}`);
      setBooking(res.booking);
      setPassengers(res.passengers);
      setStatusHistory(res.statusHistory);
      setPayments(res.payments);
      setTickets(res.tickets);
      setError(null);
    } catch (err: any) {
      setError(err.message || 'Failed to load booking details.');
    } finally {
      setLoading(false);
    }
  }, [bookingId]);

  useEffect(() => {
    loadDetails();
  }, [loadDetails]);

  if (loading) {
    return <div className="h-96 bg-white border border-[#E2E8F0] rounded-lg animate-pulse" />;
  }

  if (error || !booking) {
    return (
      <div className="bg-white border border-[#E2E8F0] rounded-lg p-6 space-y-4">
        <div className="text-sm text-[#D42026] font-semibold">{error || 'Booking not found.'}</div>
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-[#CBD5E1] text-xs font-semibold text-[#1E3E62] cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          BACK TO BOOKINGS
        </button>
      </div>
    );
  }

  const handleDownloadPdf = () => {
    downloadBookingConfirmationPdf(booking, passengers, {
      companyName: portalSettings.company_name,
      phone: portalSettings.company_phone,
      email: portalSettings.company_email,
      address: portalSettings.company_address,
    });
  };

  const handlePrint = () => {
    setShowTicketModal(true);
    setTimeout(() => window.print(), 250);
  };

  const handleDownloadAirlineTicket = (ticket: TicketDocument) => {
    downloadTicketDocument(ticket);
  };

  return (
    <div className="space-y-5">
      {/* Action Header */}
      <div className="bg-white border border-[#E2E8F0] rounded-lg p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-[#CBD5E1] bg-white text-xs font-semibold text-[#1E3E62] hover:bg-[#F1F5F9] cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            BACK TO BOOKINGS
          </button>
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="text-base font-bold font-mono text-[#0B192C]">{booking.booking_reference}</h2>
              <BookingStatusBadge status={booking.booking_status} />
              <PaymentStatusBadge status={booking.payment_status} />
            </div>
            <div className="text-xs text-[#64748B] mt-0.5 tabular-nums">
              Created {formatDateTime(booking.created_at)}
              {booking.airline_pnr ? ` · Airline PNR: ${booking.airline_pnr}` : ' · Airline PNR not yet issued'}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowTicketModal(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#0B192C] text-white text-xs font-semibold hover:bg-[#1E3E62] cursor-pointer whitespace-nowrap"
          >
            <Eye className="w-3.5 h-3.5" />
            VIEW TICKET
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-[#CBD5E1] bg-white text-[#1E3E62] text-xs font-semibold hover:bg-[#F1F5F9] cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            PRINT TICKET
          </button>
          <button
            type="button"
            onClick={handleDownloadPdf}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#10B981] text-white text-xs font-semibold hover:bg-[#059669] cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            DOWNLOAD PDF
          </button>
        </div>
      </div>

      {/* Expiry Countdown & Warning for Pending Bookings */}
      {booking.booking_status === 'pending' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          <div className="lg:col-span-7">
            <CountdownTimer
              expiresAt={booking.expires_at}
              status={booking.booking_status}
              variant="full"
              onExpire={loadDetails}
            />
          </div>
          <div className="lg:col-span-5 bg-[#FFFBEB] border border-[#FDE68A] rounded-lg p-4 text-xs text-[#92400E] flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold uppercase tracking-wide">Pending Hold Expiry Warning</div>
              <p className="mt-1 leading-relaxed">
                This reservation holds {booking.seated_passengers} seat(s) temporarily. Full or agreed deposit payment
                must be recorded by the desk before <strong>{formatDateTime(booking.expires_at)}</strong>, or the system
                will automatically mark this booking EXPIRED and release seats back to inventory.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Uploaded Airline-Issued E-Tickets */}
      {tickets.length > 0 && (
        <div className="bg-[#ECFDF5] border border-[#A7F3D0] rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs text-[#065F46]">
            <FileCheck2 className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold">Airline-Issued E-Ticket Documents Attached</div>
              <div className="text-[#047857] mt-0.5">
                Official airline e-ticket PDF(s) uploaded for PNR <strong className="font-mono">{booking.airline_pnr}</strong>.
              </div>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {tickets.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => handleDownloadAirlineTicket(t)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#059669] text-white text-xs font-semibold hover:bg-[#047857] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Download {t.file_name}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Flight & Financial Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white border border-[#E2E8F0] rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
            <div className="flex items-center gap-2">
              <Plane className="w-4 h-4 text-[#009DC5]" />
              <h3 className="text-sm font-bold text-[#0B192C] font-display">Flight &amp; Allocation Details</h3>
            </div>
            <span className="text-xs font-semibold text-[#1E3E62]">{booking.category}</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
            <div>
              <div className="text-[#64748B]">Airline</div>
              <div className="font-semibold text-[#0B192C] mt-0.5">{booking.airline_name}</div>
            </div>
            <div>
              <div className="text-[#64748B]">Flight No.</div>
              <div className="font-mono font-bold text-[#0B192C] mt-0.5">{booking.flight_number}</div>
            </div>
            <div>
              <div className="text-[#64748B]">Origin → Dest</div>
              <div className="font-mono font-bold text-[#1E3E62] mt-0.5">
                {booking.departure_airport} → {booking.arrival_airport}
              </div>
            </div>
            <div>
              <div className="text-[#64748B]">Baggage</div>
              <div className="font-semibold text-[#0B192C] mt-0.5">{booking.baggage_allowance}</div>
            </div>
            <div>
              <div className="text-[#64748B]">Departure</div>
              <div className="font-semibold text-[#0B192C] mt-0.5 tabular-nums">
                {formatDateShort(booking.departure_date)} · {booking.departure_time}
              </div>
              <div className="text-[11px] text-[#64748B]">Term: {booking.departure_terminal}</div>
            </div>
            <div>
              <div className="text-[#64748B]">Arrival</div>
              <div className="font-semibold text-[#0B192C] mt-0.5 tabular-nums">
                {formatDateShort(booking.arrival_date)} · {booking.arrival_time}
              </div>
              <div className="text-[11px] text-[#64748B]">Term: {booking.arrival_terminal}</div>
            </div>
            <div className="col-span-2">
              <div className="text-[#64748B]">Group Block</div>
              <div className="font-semibold text-[#0B192C] mt-0.5">{booking.group_name}</div>
            </div>
          </div>
        </div>

        {/* Fare Breakdown */}
        <div className="lg:col-span-5 bg-white border border-[#E2E8F0] rounded-lg p-5 space-y-3 text-xs">
          <h3 className="text-sm font-bold text-[#0B192C] font-display border-b border-[#E2E8F0] pb-3">
            Fare &amp; Payment Summary
          </h3>
          <div className="space-y-1.5 font-mono tabular-nums">
            <div className="flex justify-between">
              <span className="text-[#475569]">
                Adults ({booking.adults_count} × {formatCurrency(booking.unit_adult_fare)})
              </span>
              <strong>{formatCurrency(booking.adults_count * booking.unit_adult_fare)}</strong>
            </div>
            {booking.children_count > 0 && (
              <div className="flex justify-between">
                <span className="text-[#475569]">
                  Children ({booking.children_count} × {formatCurrency(booking.unit_child_fare)})
                </span>
                <strong>{formatCurrency(booking.children_count * booking.unit_child_fare)}</strong>
              </div>
            )}
            {booking.infants_count > 0 && (
              <div className="flex justify-between">
                <span className="text-[#475569]">
                  Infants ({booking.infants_count} × {formatCurrency(booking.unit_infant_fare)})
                </span>
                <strong>{formatCurrency(booking.infants_count * booking.unit_infant_fare)}</strong>
              </div>
            )}
            <div className="pt-2 border-t border-[#E2E8F0] flex justify-between text-sm font-bold text-[#0B192C]">
              <span>Total Amount</span>
              <span>{formatCurrency(booking.total_fare)}</span>
            </div>
            <div className="flex justify-between text-[#059669] font-semibold">
              <span>Amount Paid</span>
              <span>{formatCurrency(booking.amount_paid)}</span>
            </div>
            <div className="flex justify-between text-[#D42026] font-bold">
              <span>Remaining Balance</span>
              <span>{formatCurrency(booking.remaining_balance)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Passenger Manifest */}
      <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-[#E2E8F0]">
          <h3 className="text-sm font-bold text-[#0B192C] font-display">
            Passenger Manifest ({passengers.length} Passenger{passengers.length === 1 ? '' : 's'})
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-[#CBD5E1] text-[11px] text-[#64748B] uppercase">
                <th className="py-2.5 px-3 text-left font-semibold">#</th>
                <th className="py-2.5 px-3 text-left font-semibold">Passenger Name</th>
                <th className="py-2.5 px-3 text-left font-semibold">Type</th>
                <th className="py-2.5 px-3 text-left font-semibold">Gender</th>
                <th className="py-2.5 px-3 text-left font-semibold">Date of Birth</th>
                <th className="py-2.5 px-3 text-left font-semibold">Nationality</th>
                <th className="py-2.5 px-3 text-left font-semibold">Passport No.</th>
                <th className="py-2.5 px-3 text-left font-semibold">Passport Expiry</th>
                <th className="py-2.5 px-3 text-left font-semibold">E-Ticket No.</th>
              </tr>
            </thead>
            <tbody>
              {passengers.map((p, i) => (
                <tr key={p.id} className="border-b border-[#E2E8F0] last:border-b-0">
                  <td className="py-2.5 px-3 font-mono text-[#64748B]">{i + 1}</td>
                  <td className="py-2.5 px-3 font-semibold text-[#0B192C]">
                    {p.first_name} {p.last_name}
                  </td>
                  <td className="py-2.5 px-3 uppercase">{p.passenger_type}</td>
                  <td className="py-2.5 px-3">{p.gender}</td>
                  <td className="py-2.5 px-3 tabular-nums">{p.date_of_birth}</td>
                  <td className="py-2.5 px-3">{p.nationality}</td>
                  <td className="py-2.5 px-3 font-mono">{p.passport_number}</td>
                  <td className="py-2.5 px-3 tabular-nums">{p.passport_expiry}</td>
                  <td className="py-2.5 px-3 font-mono text-[#065F46]">
                    {p.ticket_number || 'Not Issued'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Payment History & Status Audit Trail */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-[#E2E8F0]">
            <h3 className="text-sm font-bold text-[#0B192C] font-display">Recorded Payments</h3>
          </div>
          {payments.length === 0 ? (
            <div className="p-6 text-center text-xs text-[#64748B]">No payments recorded for this booking yet.</div>
          ) : (
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#CBD5E1] text-[11px] text-[#64748B] uppercase">
                  <th className="py-2 px-3 text-left">Date</th>
                  <th className="py-2 px-3 text-left">Method &amp; Ref</th>
                  <th className="py-2 px-3 text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((pay) => (
                  <tr key={pay.id} className="border-b border-[#E2E8F0] last:border-b-0">
                    <td className="py-2 px-3 tabular-nums">{formatDateShort(pay.payment_date)}</td>
                    <td className="py-2 px-3">
                      <div className="font-semibold text-[#0B192C]">{pay.payment_method}</div>
                      <div className="text-[11px] font-mono text-[#64748B]">{pay.transaction_reference}</div>
                    </td>
                    <td className="py-2 px-3 text-right font-mono font-bold text-[#059669]">
                      {formatCurrency(pay.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-[#E2E8F0]">
            <h3 className="text-sm font-bold text-[#0B192C] font-display">Booking Status History</h3>
          </div>
          <div className="divide-y divide-[#E2E8F0] text-xs">
            {statusHistory.map((h) => (
              <div key={h.id} className="p-3 flex items-start justify-between gap-3">
                <div>
                  <div className="font-semibold text-[#0B192C]">
                    {h.previous_status ? `${h.previous_status.toUpperCase()} → ` : ''}
                    {h.new_status.toUpperCase()}
                  </div>
                  <div className="text-[#475569] mt-0.5">{h.reason}</div>
                  <div className="text-[11px] text-[#64748B] mt-0.5">By: {h.changed_by_name || 'System'}</div>
                </div>
                <div className="text-[11px] text-[#64748B] tabular-nums whitespace-nowrap">
                  {formatDateTime(h.created_at)}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {showTicketModal && (
        <TicketDocumentView
          booking={booking}
          passengers={passengers}
          tickets={tickets}
          portalSettings={portalSettings}
          onClose={() => setShowTicketModal(false)}
        />
      )}
    </div>
  );
}
