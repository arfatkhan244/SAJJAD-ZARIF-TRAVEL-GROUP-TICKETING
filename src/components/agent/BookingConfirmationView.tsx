import { useEffect, useState, useCallback } from 'react';
import {
  CheckCircle2,
  Printer,
  Download,
  Eye,
  Plane,
  Copy,
  Check,
  ArrowRight,
  ClipboardList,
  Phone,
  Mail,
  MapPin,
  Clock,
} from 'lucide-react';
import { apiFetch, formatCurrency, formatDateShort, formatDateTime } from '../../lib/api.ts';
import { downloadBookingConfirmationPdf } from '../../lib/pdfGenerator.ts';
import type {
  Booking,
  BookingPassenger,
  TicketDocument,
} from '../../types/portal.ts';
import { CountdownTimer } from '../common/CountdownTimer.tsx';
import { TicketDocumentView } from '../common/TicketDocumentView.tsx';

interface BookingConfirmationViewProps {
  bookingId: string;
  portalSettings: Record<string, string>;
  onViewFullDetails: (bookingId: string) => void;
  onBackToGroups: () => void;
  onGoToMyBookings: () => void;
}

export function BookingConfirmationView({
  bookingId,
  portalSettings,
  onViewFullDetails,
  onBackToGroups,
  onGoToMyBookings,
}: BookingConfirmationViewProps) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [booking, setBooking] = useState<Booking | null>(null);
  const [passengers, setPassengers] = useState<BookingPassenger[]>([]);
  const [tickets, setTickets] = useState<TicketDocument[]>([]);
  const [showTicketModal, setShowTicketModal] = useState(false);
  const [copiedRef, setCopiedRef] = useState(false);

  const loadConfirmation = useCallback(async () => {
    try {
      const res = await apiFetch<{
        booking: Booking;
        passengers: BookingPassenger[];
        tickets: TicketDocument[];
      }>(`/bookings/${bookingId}`);
      setBooking(res.booking);
      setPassengers(res.passengers);
      setTickets(res.tickets);
      setError(null);
    } catch (err: any) {
      setError(err?.message || 'Unable to load booking confirmation details.');
    } finally {
      setLoading(false);
    }
  }, [bookingId]);

  useEffect(() => {
    loadConfirmation();
  }, [loadConfirmation]);

  const handleCopyReference = async () => {
    if (!booking?.booking_reference) return;
    try {
      await navigator.clipboard.writeText(booking.booking_reference);
      setCopiedRef(true);
      setTimeout(() => setCopiedRef(false), 2000);
    } catch {
      // Clipboard fallback ignored if blocked by iframe policy
    }
  };

  const handleDownloadPdf = () => {
    if (!booking) return;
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

  if (loading) {
    return (
      <div className="bg-white border border-[#E2E8F0] rounded-lg p-8 space-y-6">
        <div className="h-24 bg-[#F1F5F9] rounded animate-pulse" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 h-64 bg-[#F8FAFC] rounded animate-pulse" />
          <div className="lg:col-span-5 h-64 bg-[#F8FAFC] rounded animate-pulse" />
        </div>
      </div>
    );
  }

  if (error || !booking) {
    return (
      <div className="bg-white border border-[#E2E8F0] rounded-lg p-6 space-y-4">
        <h2 className="text-base font-bold font-display text-[#0B192C]">Booking Confirmation Unavailable</h2>
        <p className="text-xs text-[#D42026]">{error || 'Booking record could not be loaded.'}</p>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={onGoToMyBookings}
            className="px-4 py-2 rounded bg-[#0B192C] text-white text-xs font-semibold hover:bg-[#1E3E62] cursor-pointer"
          >
            Go to My Bookings
          </button>
          <button
            type="button"
            onClick={onBackToGroups}
            className="px-4 py-2 rounded border border-[#CBD5E1] text-xs font-semibold text-[#1E3E62] hover:bg-[#F1F5F9] cursor-pointer"
          >
            Browse Available Groups
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-[1200px] mx-auto">
      {/* Primary Confirmation Banner */}
      <section className="bg-[#0B192C] text-white rounded-lg border border-[#1E3E62] p-6 sm:p-7">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="space-y-2.5 max-w-2xl">
            <div className="flex items-center gap-2.5 text-[#10B981] text-xs font-semibold tracking-wide">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Reservation Recorded &amp; Seats Reserved</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-bold font-display tracking-tight text-white">
              Group Seat Hold Confirmed
            </h2>
            <p className="text-xs sm:text-sm text-[#CBD5E1] leading-relaxed">
              Your temporary hold for{' '}
              <strong className="text-white tabular-nums">{booking.seated_passengers} seat(s)</strong> (
              {booking.total_passengers} passenger{booking.total_passengers === 1 ? '' : 's'}) on{' '}
              <strong className="text-white">{booking.airline_name}</strong> flight{' '}
              <strong className="font-mono text-white">{booking.flight_number}</strong> is active.
              Complete deposit settlement before the expiry cutoff to confirm and lock this booking permanently.
            </p>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#94A3B8] pt-1 tabular-nums">
              <span>Status: Pending Deposit</span>
              <span aria-hidden="true">·</span>
              <span>Payment: {booking.payment_status.replace('_', ' ')}</span>
              <span aria-hidden="true">·</span>
              <span>Created {formatDateTime(booking.created_at)}</span>
            </div>
          </div>

          {/* Booking Reference & Copy Action */}
          <div className="bg-[#070F1A] border border-[#1E3E62] rounded-lg px-5 py-4 shrink-0 min-w-[250px]">
            <div className="text-xs text-[#94A3B8]">Agency Booking Reference</div>
            <div className="mt-1 flex items-center justify-between gap-3">
              <span className="font-mono text-lg font-bold tracking-wider text-white tabular-nums">
                {booking.booking_reference}
              </span>
              <button
                type="button"
                onClick={handleCopyReference}
                aria-label="Copy booking reference"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-[#1E3E62] text-xs font-medium text-[#CBD5E1] hover:bg-[#1E3E62]/60 hover:text-white cursor-pointer"
              >
                {copiedRef ? <Check className="w-3.5 h-3.5 text-[#10B981]" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedRef ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
            <div className="mt-2.5 pt-2.5 border-t border-[#1E3E62] text-xs text-[#94A3B8] flex items-center justify-between gap-2">
              <span>Airline PNR</span>
              <span className="font-mono font-semibold text-white">
                {booking.airline_pnr || 'Pending Issuance'}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Primary Action Strip & Hold Expiry Countdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-6">
          <CountdownTimer
            expiresAt={booking.expires_at}
            status={booking.booking_status}
            variant="full"
            onExpire={loadConfirmation}
          />
        </div>

        <div className="lg:col-span-6 bg-white border border-[#E2E8F0] rounded-lg p-5 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h3 className="text-sm font-bold text-[#0B192C] font-display">Confirmation Documents</h3>
              <p className="text-xs text-[#64748B] mt-0.5">
                Download or print your agency seat-hold confirmation slip for your travel desk records.
              </p>
            </div>
            <Clock className="w-4 h-4 text-[#009DC5] shrink-0 mt-0.5" />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleDownloadPdf}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-[#10B981] text-white text-xs font-semibold hover:bg-[#059669] cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Download PDF
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded border border-[#CBD5E1] bg-white text-[#1E3E62] text-xs font-semibold hover:bg-[#F1F5F9] cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              Print A4
            </button>
            <button
              type="button"
              onClick={() => setShowTicketModal(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-[#0B192C] text-white text-xs font-semibold hover:bg-[#1E3E62] cursor-pointer whitespace-nowrap"
            >
              <Eye className="w-3.5 h-3.5" />
              Preview Document
            </button>
          </div>
        </div>
      </div>

      {/* Main Itinerary & Payment Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Flight & Passenger Manifest (7 columns) */}
        <div className="lg:col-span-7 bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Plane className="w-4 h-4 text-[#009DC5]" />
              <h3 className="text-sm font-bold text-[#0B192C] font-display">Reserved Flight Sector</h3>
            </div>
            <span className="text-xs text-[#64748B]">
              {booking.category} · {booking.group_name}
            </span>
          </div>

          <div className="p-5 grid grid-cols-1 sm:grid-cols-3 gap-5 items-center border-b border-[#E2E8F0] bg-[#F8FAFC]">
            <div>
              <div className="text-xs text-[#64748B]">Departure</div>
              <div className="text-xl font-bold font-mono text-[#0B192C] mt-0.5">{booking.departure_airport}</div>
              <div className="text-xs font-semibold text-[#0B192C] mt-1 tabular-nums">
                {formatDateShort(booking.departure_date)} · {booking.departure_time}
              </div>
              <div className="text-xs text-[#64748B]">Terminal: {booking.departure_terminal}</div>
            </div>

            <div className="sm:text-center space-y-1">
              <div className="font-mono text-xs font-bold text-[#0B192C]">
                {booking.airline_name} · {booking.flight_number}
              </div>
              <div className="border-t border-dashed border-[#94A3B8] my-2" />
              <div className="text-xs text-[#475569]">{booking.baggage_allowance}</div>
              <div className="text-xs font-mono text-[#009DC5] font-semibold tabular-nums">
                {booking.adults_count} ADT · {booking.children_count} CHD · {booking.infants_count} INF
              </div>
            </div>

            <div className="sm:text-right">
              <div className="text-xs text-[#64748B]">Arrival</div>
              <div className="text-xl font-bold font-mono text-[#0B192C] mt-0.5">{booking.arrival_airport}</div>
              <div className="text-xs font-semibold text-[#0B192C] mt-1 tabular-nums">
                {formatDateShort(booking.arrival_date)} · {booking.arrival_time}
              </div>
              <div className="text-xs text-[#64748B]">Terminal: {booking.arrival_terminal}</div>
            </div>
          </div>

          {/* Passenger Manifest Table */}
          <div className="px-5 py-3.5 border-b border-[#E2E8F0] flex items-center justify-between">
            <h4 className="text-xs font-bold text-[#0B192C] font-display">
              Confirmed Passenger Manifest ({passengers.length})
            </h4>
            <span className="text-xs text-[#64748B]">
              {booking.seated_passengers} Seat{booking.seated_passengers === 1 ? '' : 's'} Held
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#64748B]">
                  <th className="py-2.5 px-4 text-left font-semibold">#</th>
                  <th className="py-2.5 px-4 text-left font-semibold">Passenger Name</th>
                  <th className="py-2.5 px-4 text-left font-semibold">Type</th>
                  <th className="py-2.5 px-4 text-left font-semibold">Passport No.</th>
                  <th className="py-2.5 px-4 text-left font-semibold">Passport Expiry</th>
                </tr>
              </thead>
              <tbody>
                {passengers.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 px-4 text-center text-[#64748B]">
                      Passenger records saved under booking {booking.booking_reference}.
                    </td>
                  </tr>
                ) : (
                  passengers.map((p, idx) => (
                    <tr key={p.id} className="border-b border-[#E2E8F0] last:border-b-0">
                      <td className="py-2.5 px-4 font-mono tabular-nums text-[#64748B]">{idx + 1}</td>
                      <td className="py-2.5 px-4 font-semibold text-[#0B192C]">
                        {p.first_name} {p.last_name}
                      </td>
                      <td className="py-2.5 px-4 capitalize text-[#475569]">{p.passenger_type}</td>
                      <td className="py-2.5 px-4 font-mono text-[#0B192C]">{p.passport_number}</td>
                      <td className="py-2.5 px-4 tabular-nums text-[#475569]">{p.passport_expiry}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Financial Summary & Next Steps (5 columns) */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white border border-[#E2E8F0] rounded-lg p-5 space-y-4">
            <h3 className="text-sm font-bold text-[#0B192C] font-display pb-3 border-b border-[#E2E8F0]">
              Fare &amp; Balance Summary
            </h3>
            <div className="space-y-2 text-xs font-mono tabular-nums">
              <div className="flex justify-between gap-2">
                <span className="text-[#475569]">
                  Adults ({booking.adults_count} × {formatCurrency(booking.unit_adult_fare)})
                </span>
                <strong className="text-[#0B192C]">
                  {formatCurrency(booking.adults_count * booking.unit_adult_fare)}
                </strong>
              </div>
              {booking.children_count > 0 && (
                <div className="flex justify-between gap-2">
                  <span className="text-[#475569]">
                    Children ({booking.children_count} × {formatCurrency(booking.unit_child_fare)})
                  </span>
                  <strong className="text-[#0B192C]">
                    {formatCurrency(booking.children_count * booking.unit_child_fare)}
                  </strong>
                </div>
              )}
              {booking.infants_count > 0 && (
                <div className="flex justify-between gap-2">
                  <span className="text-[#475569]">
                    Infants ({booking.infants_count} × {formatCurrency(booking.unit_infant_fare)})
                  </span>
                  <strong className="text-[#0B192C]">
                    {formatCurrency(booking.infants_count * booking.unit_infant_fare)}
                  </strong>
                </div>
              )}
              <div className="pt-3 mt-1 border-t border-[#E2E8F0] flex justify-between text-sm font-bold text-[#0B192C]">
                <span>Total Booking Amount</span>
                <span>{formatCurrency(booking.total_fare)}</span>
              </div>
              <div className="flex justify-between text-[#059669] font-semibold">
                <span>Amount Paid</span>
                <span>{formatCurrency(booking.amount_paid)}</span>
              </div>
              <div className="pt-2 border-t border-[#E2E8F0] flex justify-between text-sm font-bold text-[#D42026]">
                <span>Balance Due Before Expiry</span>
                <span>{formatCurrency(booking.remaining_balance)}</span>
              </div>
            </div>
          </div>

          <div className="bg-white border border-[#E2E8F0] rounded-lg p-5 space-y-3.5 text-xs">
            <h3 className="text-sm font-bold text-[#0B192C] font-display pb-3 border-b border-[#E2E8F0]">
              Next Steps for Ticket Issuance
            </h3>
            <ol className="space-y-2 text-[#475569] leading-relaxed list-decimal list-inside">
              <li>
                Submit payment quoting reference{' '}
                <strong className="font-mono text-[#0B192C]">{booking.booking_reference}</strong> to the{' '}
                {portalSettings.company_name || 'Sajjad Zarif Group Ticketing Desk'} before{' '}
                <strong className="text-[#0B192C] tabular-nums">{formatDateTime(booking.expires_at)}</strong>.
              </li>
              <li>
                Once administration records your payment and confirms the booking, your seats are locked and will not expire.
              </li>
              <li>
                Your official Airline PNR and airline-issued e-ticket PDF will appear in Confirmed Tickets for download.
              </li>
            </ol>

            <div className="pt-3 border-t border-[#E2E8F0] space-y-1.5 text-[#475569]">
              <div className="flex items-center gap-2">
                <Phone className="w-3.5 h-3.5 text-[#009DC5] shrink-0" />
                <span>{portalSettings.company_phone || '+92 51 2804411'}</span>
              </div>
              <div className="flex items-center gap-2">
                <Mail className="w-3.5 h-3.5 text-[#009DC5] shrink-0" />
                <span>{portalSettings.company_email || 'desk@sajjadzarifgroup.com'}</span>
              </div>
              <div className="flex items-start gap-2">
                <MapPin className="w-3.5 h-3.5 text-[#009DC5] shrink-0 mt-0.5" />
                <span>
                  {portalSettings.company_address || 'Suite 14, Blue Area Aviation Plaza, Jinnah Avenue, Islamabad'}
                </span>
              </div>
            </div>
          </div>

          {/* Navigation Footer Actions */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => onViewFullDetails(booking.id)}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded bg-[#0B192C] text-white text-xs font-semibold hover:bg-[#1E3E62] cursor-pointer whitespace-nowrap"
            >
              <span>Full Booking Details</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onGoToMyBookings}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded border border-[#CBD5E1] bg-white text-[#1E3E62] text-xs font-semibold hover:bg-[#F1F5F9] cursor-pointer whitespace-nowrap"
            >
              <ClipboardList className="w-3.5 h-3.5" />
              <span>My Bookings</span>
            </button>
            <button
              type="button"
              onClick={onBackToGroups}
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded border border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] text-xs font-medium hover:bg-[#F1F5F9] hover:text-[#0B192C] cursor-pointer"
            >
              Browse More Available Groups
            </button>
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
