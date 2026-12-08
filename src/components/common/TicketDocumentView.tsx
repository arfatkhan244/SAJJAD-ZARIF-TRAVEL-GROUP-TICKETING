import { Printer, Download, FileCheck2, AlertCircle, X, Plane } from 'lucide-react';
import type { Booking, BookingPassenger, TicketDocument } from '../../types/portal.ts';
import { formatDateShort, formatDateTime, downloadTicketDocument } from '../../lib/api.ts';
import { downloadBookingConfirmationPdf } from '../../lib/pdfGenerator.ts';

interface TicketDocumentViewProps {
  booking: Booking;
  passengers: BookingPassenger[];
  tickets: TicketDocument[];
  portalSettings: Record<string, string>;
  onClose: () => void;
}

export function TicketDocumentView({
  booking,
  passengers,
  tickets,
  portalSettings,
  onClose,
}: TicketDocumentViewProps) {
  const handlePrint = () => {
    window.print();
  };

  const handleDownloadConfirmation = () => {
    downloadBookingConfirmationPdf(booking, passengers, {
      companyName: portalSettings.company_name,
      phone: portalSettings.company_phone,
      email: portalSettings.company_email,
      address: portalSettings.company_address,
    });
  };

  const handleDownloadUploadedTicket = (ticket: TicketDocument) => {
    downloadTicketDocument(ticket);
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#0B192C]/60 backdrop-blur-[2px] overflow-y-auto p-3 sm:p-6 print:static print:bg-white print:p-0">
      <div className="max-w-[820px] mx-auto">
        {/* Action Bar (Hidden in Print) */}
        <div className="no-print flex flex-wrap items-center justify-between gap-3 bg-[#0B192C] text-white px-4 py-3 rounded-t-lg border border-[#1E3E62]">
          <div>
            <div className="text-sm font-semibold font-display">
              Booking Confirmation &amp; Ticket Document
            </div>
            <div className="text-xs text-[#94A3B8]">
              Reference <span className="font-mono text-white">{booking.booking_reference}</span>
              {' · '}
              {tickets.length > 0 ? `${tickets.length} Airline E-Ticket PDF(s) Attached` : 'Agency Confirmation Only'}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-white text-[#0B192C] text-xs font-semibold hover:bg-[#F1F5F9] cursor-pointer whitespace-nowrap shrink-0"
            >
              <Printer className="w-3.5 h-3.5" />
              PRINT TICKET
            </button>
            <button
              type="button"
              onClick={handleDownloadConfirmation}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#10B981] text-white text-xs font-semibold hover:bg-[#059669] cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              DOWNLOAD PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close ticket view"
              className="inline-flex items-center justify-center w-8 h-8 rounded border border-white/20 text-white hover:bg-white/10 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Attached Airline-Issued E-Tickets Section (Hidden in Print) */}
        {tickets.length > 0 && (
          <div className="no-print bg-[#ECFDF5] border-x border-b border-[#A7F3D0] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 text-xs text-[#065F46]">
              <FileCheck2 className="w-4 h-4 mt-0.5 shrink-0" />
              <div>
                <div className="font-semibold">Airline-Issued E-Ticket PDF Available</div>
                <div className="text-[#047857]">
                  The actual airline e-ticket issued under PNR <span className="font-mono font-bold">{booking.airline_pnr}</span> is ready for download below.
                </div>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {tickets.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => handleDownloadUploadedTicket(t)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#059669] text-white text-xs font-semibold hover:bg-[#047857] cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  {t.file_name}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* A4 Printable Sheet */}
        <div className="print-sheet bg-white border border-[#CBD5E1] rounded-b-lg p-6 sm:p-8 text-[#0B192C] shadow-lg">
          {/* Header */}
          <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-[#CBD5E1]">
            <div>
              <div className="text-lg font-bold tracking-tight font-display text-[#0B192C]">
                SAJJAD ZARIF GROUP TICKETING PORTAL
              </div>
              <div className="text-xs text-[#475569] mt-1">
                {portalSettings.company_address || 'Suite 14, Blue Area Aviation Plaza, Jinnah Avenue, Islamabad'}
              </div>
              <div className="text-xs text-[#475569] mt-0.5">
                Tel: {portalSettings.company_phone || '+92 51 2804411'} · Email: {portalSettings.company_email || 'desk@sajjadzarifgroup.com'}
              </div>
            </div>
            <div className="text-right">
              <div className="inline-block px-2.5 py-1 rounded border border-[#0B192C] bg-[#0B192C] text-white text-[11px] font-semibold tracking-wider uppercase">
                AGENCY BOOKING CONFIRMATION
              </div>
              <div className="text-xs text-[#64748B] mt-2 font-mono">
                REF: <strong className="text-[#0B192C]">{booking.booking_reference}</strong>
              </div>
              <div className="text-[11px] text-[#64748B] mt-0.5">
                Issued: {formatDateTime(booking.created_at)}
              </div>
            </div>
          </div>

          {/* Explicit Distinction Banner */}
          <div className="mt-4 p-3 rounded border border-[#CBD5E1] bg-[#F8FAFC] flex items-start gap-2.5 text-xs">
            <AlertCircle className="w-4 h-4 text-[#1E3E62] shrink-0 mt-0.5" />
            <div>
              <strong className="text-[#0B192C]">Document Classification:</strong>{' '}
              {booking.airline_pnr ? (
                <span>
                  This confirmation reflects confirmed group seat allocation under Airline PNR{' '}
                  <strong className="font-mono">{booking.airline_pnr}</strong>. Airport check-in requires the uploaded
                  Airline-Issued E-Ticket PDF when ticketed.
                </span>
              ) : (
                <span>
                  This is an <strong>Agency Booking Confirmation</strong> for a reserved group seat allocation. It is{' '}
                  <strong>not</strong> an airline-issued e-ticket. Airline PNR and e-ticket PDF will be attached by the desk upon ticketing.
                </span>
              )}
              {booking.is_demo ? (
                <span className="ml-1 font-semibold text-[#92400E]">[DEMO DATA — Sample Allocation]</span>
              ) : null}
            </div>
          </div>

          {/* Booking & Agency Metadata */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-5 text-xs">
            <div className="border border-[#E2E8F0] rounded p-3.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] mb-2">
                Issuing Travel Agency
              </div>
              <div className="font-semibold text-sm text-[#0B192C]">{booking.agency_name}</div>
              {booking.owner_name && <div className="text-[#475569] mt-0.5">Attn: {booking.owner_name}</div>}
              {booking.agency_phone && <div className="text-[#475569] mt-0.5">Phone: {booking.agency_phone}</div>}
              {booking.agency_email && <div className="text-[#475569] mt-0.5">Email: {booking.agency_email}</div>}
            </div>
            <div className="border border-[#E2E8F0] rounded p-3.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] mb-2">
                Reservation &amp; PNR Status
              </div>
              <div className="grid grid-cols-2 gap-y-1.5">
                <span className="text-[#64748B]">Booking Status:</span>
                <span className="font-semibold uppercase text-right">{booking.booking_status}</span>
                <span className="text-[#64748B]">Airline PNR:</span>
                <span className="font-mono font-bold text-right">
                  {booking.airline_pnr || 'PENDING AIRLINE ISSUE'}
                </span>
                <span className="text-[#64748B]">Payment Status:</span>
                <span className="font-semibold uppercase text-right">
                  {booking.payment_status.replace('_', ' ')}
                </span>
                <span className="text-[#64748B]">Group Category:</span>
                <span className="font-medium text-right">{booking.category}</span>
              </div>
            </div>
          </div>

          {/* Flight Sector Box */}
          <div className="mt-5 border border-[#CBD5E1] rounded overflow-hidden">
            <div className="bg-[#F1F5F9] px-4 py-2 border-b border-[#CBD5E1] flex items-center justify-between text-xs font-semibold">
              <span className="flex items-center gap-2 text-[#0B192C]">
                <Plane className="w-3.5 h-3.5 text-[#009DC5]" />
                {booking.airline_name} ({booking.airline_iata}) · Flight {booking.flight_number}
              </span>
              <span className="font-mono text-[#1E3E62]">Baggage: {booking.baggage_allowance}</span>
            </div>
            <div className="grid grid-cols-3 gap-4 p-4 text-xs items-center">
              <div>
                <div className="text-[11px] text-[#64748B] uppercase">Departure</div>
                <div className="text-lg font-bold font-mono text-[#0B192C] mt-0.5">{booking.departure_airport}</div>
                <div className="font-semibold text-[#0B192C] tabular-nums">
                  {formatDateShort(booking.departure_date)} · {booking.departure_time}
                </div>
                <div className="text-[#64748B]">Terminal: {booking.departure_terminal}</div>
              </div>
              <div className="text-center">
                <div className="text-[10px] font-mono uppercase tracking-wider text-[#64748B]">GROUP SECTOR</div>
                <div className="my-1.5 border-t border-dashed border-[#94A3B8]" />
                <div className="font-mono text-[11px] text-[#009DC5] font-semibold">
                  {booking.adults_count} ADT · {booking.children_count} CHD · {booking.infants_count} INF
                </div>
              </div>
              <div className="text-right">
                <div className="text-[11px] text-[#64748B] uppercase">Arrival</div>
                <div className="text-lg font-bold font-mono text-[#0B192C] mt-0.5">{booking.arrival_airport}</div>
                <div className="font-semibold text-[#0B192C] tabular-nums">
                  {formatDateShort(booking.arrival_date)} · {booking.arrival_time}
                </div>
                <div className="text-[#64748B]">Terminal: {booking.arrival_terminal}</div>
              </div>
            </div>
          </div>

          {/* Passenger Manifest */}
          <div className="mt-5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] mb-2">
              Passenger Manifest ({passengers.length})
            </div>
            <div className="border border-[#E2E8F0] rounded overflow-hidden">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#CBD5E1] text-[11px] text-[#64748B] uppercase">
                    <th className="py-2 px-3 text-left font-semibold">#</th>
                    <th className="py-2 px-3 text-left font-semibold">Full Name (As Per Passport)</th>
                    <th className="py-2 px-3 text-left font-semibold">Type</th>
                    <th className="py-2 px-3 text-left font-semibold">Gender</th>
                    <th className="py-2 px-3 text-left font-semibold">Passport No.</th>
                    <th className="py-2 px-3 text-left font-semibold">E-Ticket No.</th>
                  </tr>
                </thead>
                <tbody>
                  {passengers.map((p, index) => (
                    <tr key={p.id} className="border-b border-[#E2E8F0] last:border-b-0">
                      <td className="py-2 px-3 font-mono tabular-nums text-[#64748B]">{index + 1}</td>
                      <td className="py-2 px-3 font-semibold text-[#0B192C]">
                        {p.first_name} {p.last_name}
                      </td>
                      <td className="py-2 px-3 uppercase">{p.passenger_type}</td>
                      <td className="py-2 px-3">{p.gender}</td>
                      <td className="py-2 px-3 font-mono">{p.passport_number}</td>
                      <td className="py-2 px-3 font-mono text-[#065F46]">
                        {p.ticket_number || 'Pending Issue'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Perforation Line */}
          <div className="my-6 border-t border-dashed border-[#94A3B8]" />

          {/* Verification Block */}
          <div className="flex flex-wrap items-center justify-between gap-4 text-xs">
            <div className="text-[#475569] leading-relaxed max-w-md">
              <strong className="text-[#0B192C]">Important Notice:</strong> Group tickets are non-refundable and
              non-changeable. Please verify all passenger names and passport details prior to travel.
            </div>

            <div className="border border-[#E2E8F0] rounded p-3 text-center bg-white min-w-[210px]">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                Verification Code
              </div>
              <div className="font-mono text-sm font-bold tracking-widest text-[#0B192C] mt-1">
                {booking.booking_reference}
              </div>
              <div className="mt-1.5 h-5 bg-[repeating-linear-gradient(90deg,#0B192C_0,#0B192C_2px,transparent_2px,transparent_5px)] opacity-80" />
            </div>
          </div>

          <div className="mt-5 pt-3 border-t border-[#E2E8F0] text-[11px] text-[#475569] leading-relaxed">
            <div className="font-semibold text-[#0B192C]">
              Group tickets are non-refundable and non-changeable.
            </div>
            <div className="mt-0.5 text-[#64748B]">
              <strong>Terms &amp; Conditions:</strong>{' '}
              {portalSettings.booking_terms ||
                'Group tickets are non-refundable and non-changeable. Passport must be valid for at least 6 months from travel date.'}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
