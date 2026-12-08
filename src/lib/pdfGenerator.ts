import { jsPDF } from 'jspdf';
import type { Booking, BookingPassenger } from '../types/portal.ts';
import { formatDateShort, formatDateTime } from './api.ts';

export function downloadBookingConfirmationPdf(
  booking: Booking,
  passengers: BookingPassenger[],
  portalContact: { companyName?: string; phone?: string; email?: string; address?: string }
): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = 210;
  let y = 14;

  // Header Navy Bar
  doc.setFillColor(11, 25, 44);
  doc.rect(12, y, pageWidth - 24, 24, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('SAJJAD ZARIF GROUP TICKETING PORTAL', 18, y + 10);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(portalContact.address || 'Blue Area Aviation Plaza, Islamabad, Pakistan', 18, y + 16);
  doc.text(`Desk: ${portalContact.phone || '+92 51 2804411'} | ${portalContact.email || 'desk@sajjadzarifgroup.com'}`, 18, y + 20.5);

  // Document Type Tag (Right)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('AGENCY BOOKING CONFIRMATION', pageWidth - 18, y + 10, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(booking.is_demo ? 'DEMO DATA RECORD' : 'OFFICIAL RECORD', pageWidth - 18, y + 16, { align: 'right' });

  y += 30;

  // Disclaimer Banner distinguishing Agency Confirmation vs Airline E-Ticket
  doc.setDrawColor(203, 213, 225);
  doc.setFillColor(248, 250, 252);
  doc.rect(12, y, pageWidth - 24, 12, 'FD');
  doc.setTextColor(30, 62, 98);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  const ticketNotice = booking.airline_pnr
    ? `AIRLINE PNR ASSIGNED: ${booking.airline_pnr} — Refer to uploaded Airline-Issued E-Ticket PDF for boarding.`
    : 'DOCUMENT NOTICE: This is an Agency Booking Confirmation / Allocation Voucher. It is NOT an airline-issued e-ticket.';
  doc.text(ticketNotice, 16, y + 7.2);

  y += 18;

  // Booking Reference & Summary Grid
  doc.setTextColor(11, 25, 44);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(`Booking Reference: ${booking.booking_reference}`, 12, y);
  doc.text(`Status: ${booking.booking_status.toUpperCase()}`, pageWidth - 12, y, { align: 'right' });

  y += 6;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(`Agency: ${booking.agency_name}`, 12, y);
  doc.text(`Issue / Created Date: ${formatDateTime(booking.created_at)}`, pageWidth - 12, y, { align: 'right' });

  y += 5;
  doc.text(`Payment Status: ${booking.payment_status.replace('_', ' ').toUpperCase()}`, 12, y);
  doc.text(`Airline PNR: ${booking.airline_pnr || 'Not Yet Issued by Airline'}`, pageWidth - 12, y, { align: 'right' });

  y += 8;

  // Flight Itinerary Box
  doc.setFillColor(241, 245, 249);
  doc.rect(12, y, pageWidth - 24, 7, 'F');
  doc.setTextColor(11, 25, 44);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('FLIGHT ITINERARY & ALLOCATION DETAILS', 15, y + 4.8);
  y += 7;

  doc.setDrawColor(226, 232, 240);
  doc.rect(12, y, pageWidth - 24, 24, 'S');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text(`${booking.airline_name} (${booking.flight_number})`, 15, y + 6.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(`Sector: ${booking.departure_airport} (${booking.departure_terminal})  --->  ${booking.arrival_airport} (${booking.arrival_terminal})`, 15, y + 12.5);
  doc.text(`Departure: ${formatDateShort(booking.departure_date)} at ${booking.departure_time}`, 15, y + 18);
  doc.text(`Arrival: ${formatDateShort(booking.arrival_date)} at ${booking.arrival_time}`, 110, y + 18);
  doc.text(`Baggage Allowance: ${booking.baggage_allowance}`, 15, y + 22.5);

  y += 31;

  // Passenger Manifest Header
  doc.setFillColor(241, 245, 249);
  doc.rect(12, y, pageWidth - 24, 7, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('PASSENGER MANIFEST', 15, y + 4.8);
  y += 10;

  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text('#', 14, y);
  doc.text('PASSENGER NAME', 22, y);
  doc.text('TYPE', 86, y);
  doc.text('GENDER', 105, y);
  doc.text('PASSPORT NO.', 126, y);
  doc.text('E-TICKET NO.', 160, y);
  y += 2;
  doc.line(12, y, pageWidth - 12, y);
  y += 5;

  doc.setTextColor(11, 25, 44);
  doc.setFont('helvetica', 'normal');
  passengers.forEach((p, idx) => {
    if (y > 260) {
      doc.addPage();
      y = 20;
    }
    doc.text(String(idx + 1), 14, y);
    doc.text(`${p.first_name} ${p.last_name}`.slice(0, 32), 22, y);
    doc.text(p.passenger_type.toUpperCase(), 86, y);
    doc.text(p.gender, 105, y);
    doc.text(p.passport_number, 126, y);
    doc.text(p.ticket_number || 'Pending Issue', 160, y);
    y += 6;
  });

  y += 4;
  // Footer Separator & Conditions Notice
  doc.setDrawColor(203, 213, 225);
  doc.setLineDashPattern([2, 2], 0);
  doc.line(12, y, pageWidth - 12, y);
  doc.setLineDashPattern([], 0);
  y += 7;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(11, 25, 44);
  doc.text('IMPORTANT NOTICE: Group tickets are non-refundable and non-changeable.', 12, y);

  y += 5.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    'Generated by Sajjad Zarif Group Ticketing Portal. Passports must hold minimum 6 months validity from travel date.',
    12,
    y
  );

  doc.save(`${booking.booking_reference}-confirmation.pdf`);
}
