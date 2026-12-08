import { useState, useMemo, type FormEvent } from 'react';
import { X, Plus, Trash2, CheckCircle2, AlertTriangle, Plane, ShieldCheck } from 'lucide-react';
import { apiFetch, formatCurrency, formatDateShort } from '../../lib/api.ts';
import type { Flight, GroupAllocation, PortalUser } from '../../types/portal.ts';

interface BookingWizardModalProps {
  user: PortalUser;
  group: GroupAllocation;
  flight: Flight;
  portalSettings: Record<string, string>;
  onClose: () => void;
  onSuccess: (bookingId: string) => void;
}

interface PassengerInput {
  key: string;
  passengerType: 'adult' | 'child' | 'infant';
  firstName: string;
  lastName: string;
  gender: 'Male' | 'Female';
  dateOfBirth: string;
  nationality: string;
  passportNumber: string;
  passportExpiry: string;
}

function makePassenger(type: 'adult' | 'child' | 'infant'): PassengerInput {
  return {
    key: Math.random().toString(36).slice(2),
    passengerType: type,
    firstName: '',
    lastName: '',
    gender: 'Male',
    dateOfBirth: type === 'adult' ? '1990-01-01' : type === 'child' ? '2018-01-01' : '2025-06-01',
    nationality: 'Pakistani',
    passportNumber: '',
    passportExpiry: '2030-01-01',
  };
}

export function BookingWizardModal({
  user,
  group,
  flight,
  portalSettings,
  onClose,
  onSuccess,
}: BookingWizardModalProps) {
  const [step, setStep] = useState<'passengers' | 'review'>('passengers');
  const [passengers, setPassengers] = useState<PassengerInput[]>([makePassenger('adult')]);
  const [notes, setNotes] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [idempotencyKey] = useState(() => `bkg-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`);

  const counts = useMemo(() => {
    const adults = passengers.filter((p) => p.passengerType === 'adult').length;
    const children = passengers.filter((p) => p.passengerType === 'child').length;
    const infants = passengers.filter((p) => p.passengerType === 'infant').length;
    const seated = adults + children;
    const estimatedTotal =
      adults * flight.adult_fare + children * flight.child_fare + infants * flight.infant_fare;
    return { adults, children, infants, seated, total: passengers.length, estimatedTotal };
  }, [passengers, flight]);

  const addPassenger = (type: 'adult' | 'child' | 'infant') => {
    if (type !== 'infant' && counts.seated + 1 > flight.available_seats) {
      setError(`Only ${flight.available_seats} seat(s) available on flight ${flight.flight_number}.`);
      return;
    }
    setError(null);
    setPassengers((prev) => [...prev, makePassenger(type)]);
  };

  const removePassenger = (key: string) => {
    const target = passengers.find((p) => p.key === key);
    if (target?.passengerType === 'adult' && counts.adults <= 1) {
      setError('At least 1 adult passenger is required per group booking.');
      return;
    }
    setError(null);
    setPassengers((prev) => prev.filter((p) => p.key !== key));
  };

  const updatePassenger = (key: string, field: keyof PassengerInput, value: string) => {
    setPassengers((prev) => prev.map((p) => (p.key === key ? { ...p, [field]: value } : p)));
  };

  const handleContinueToReview = (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (counts.adults < 1) {
      setError('At least 1 adult passenger is mandatory.');
      return;
    }
    if (counts.seated > flight.available_seats) {
      setError(`Requested seats (${counts.seated}) exceed available seats (${flight.available_seats}).`);
      return;
    }
    for (let i = 0; i < passengers.length; i++) {
      const p = passengers[i];
      if (!p.firstName.trim() || !p.lastName.trim() || !p.passportNumber.trim() || !p.dateOfBirth || !p.passportExpiry || !p.nationality.trim()) {
        setError(`Please complete all mandatory fields for Passenger #${i + 1}.`);
        return;
      }
      if (p.nationality.trim().length < 2) {
        setError(`Passenger #${i + 1}: Nationality must be at least 2 characters.`);
        return;
      }
      if (p.passportNumber.trim().length < 4) {
        setError(`Passenger #${i + 1}: Passport number must be at least 4 characters.`);
        return;
      }
    }
    if (notes.trim().length > 1000) {
      setError('Booking notes must not exceed 1000 characters.');
      return;
    }
    setStep('review');
  };

  const handleConfirmBooking = async () => {
    if (!acceptedTerms) {
      setError('Please accept the group booking terms and conditions before confirming.');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const res = await apiFetch<{ bookingId: string }>('/bookings', {
        method: 'POST',
        body: JSON.stringify({
          flightId: flight.id,
          adults: counts.adults,
          children: counts.children,
          infants: counts.infants,
          passengers: passengers.map((p) => ({
            passengerType: p.passengerType,
            firstName: p.firstName.trim(),
            lastName: p.lastName.trim(),
            gender: p.gender,
            dateOfBirth: p.dateOfBirth,
            nationality: p.nationality.trim(),
            passportNumber: p.passportNumber.trim(),
            passportExpiry: p.passportExpiry,
          })),
          idempotencyKey,
          notes,
        }),
      });
      onSuccess(res.bookingId);
    } catch (err: any) {
      setError(err.message || 'Booking submission failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#0B192C]/60 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
      <div className="bg-white border border-[#CBD5E1] rounded-lg max-w-4xl w-full shadow-2xl overflow-hidden my-auto">
        {/* Header */}
        <div className="bg-[#0B192C] text-white px-5 py-4 flex items-center justify-between gap-4">
          <div>
            <div className="text-[11px] font-mono uppercase tracking-wider text-[#10B981]">
              {step === 'passengers' ? 'STEP 1 OF 2 · PASSENGER MANIFEST' : 'STEP 2 OF 2 · BOOKING REVIEW & CONFIRMATION'}
            </div>
            <h3 className="text-base font-bold font-display mt-0.5">
              Reserve Group Seats · {flight.flight_number} ({flight.departure_airport} → {flight.arrival_airport})
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded border border-white/20 hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Selected Flight Summary Bar */}
        <div className="bg-[#F8FAFC] border-b border-[#E2E8F0] px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5">
            <Plane className="w-4 h-4 text-[#009DC5]" />
            <div>
              <span className="font-bold text-[#0B192C]">
                {flight.airline_name} ({flight.flight_number})
              </span>
              <span className="text-[#64748B] ml-2">
                {formatDateShort(flight.departure_date)} · {flight.departure_time} → {flight.arrival_time}
              </span>
            </div>
          </div>
          <div className="font-mono text-[#1E3E62] font-semibold">
            Available: {flight.available_seats} Seats · Baggage: {flight.baggage_allowance}
          </div>
        </div>

        {error && (
          <div className="mx-5 mt-4 p-3 rounded border border-[#FECACA] bg-[#FEF2F2] text-xs text-[#991B1B] flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {step === 'passengers' ? (
          <form onSubmit={handleContinueToReview} className="p-5 space-y-5 max-h-[75vh] overflow-y-auto">
            {/* Passenger Quantity Controls */}
            <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded border border-[#E2E8F0] bg-[#F8FAFC]">
              <div className="text-xs">
                <div className="font-bold text-[#0B192C]">
                  Passenger Composition ({counts.adults} Adult · {counts.children} Child · {counts.infants} Infant)
                </div>
                <div className="text-[#64748B] mt-0.5">
                  Seats Consumed: <strong className="font-mono text-[#0B192C]">{counts.seated}</strong> / {flight.available_seats} available
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => addPassenger('adult')}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#0B192C] text-white text-xs font-semibold hover:bg-[#1E3E62] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Adult
                </button>
                <button
                  type="button"
                  onClick={() => addPassenger('child')}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-[#CBD5E1] bg-white text-[#1E3E62] text-xs font-semibold hover:bg-[#F1F5F9] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Child
                </button>
                <button
                  type="button"
                  onClick={() => addPassenger('infant')}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-[#CBD5E1] bg-white text-[#1E3E62] text-xs font-semibold hover:bg-[#F1F5F9] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Infant
                </button>
              </div>
            </div>

            {/* Passenger Detail Forms */}
            <div className="space-y-3">
              {passengers.map((p, idx) => (
                <div key={p.key} className="border border-[#E2E8F0] rounded-lg p-4 bg-white">
                  <div className="flex items-center justify-between pb-2.5 mb-3 border-b border-[#E2E8F0]">
                    <div className="flex items-center gap-2 text-xs font-bold text-[#0B192C]">
                      <span>Passenger #{idx + 1}</span>
                      <span className="px-2 py-0.5 rounded bg-[#F1F5F9] border border-[#CBD5E1] text-[10px] uppercase">
                        {p.passengerType}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => removePassenger(p.key)}
                      className="text-xs text-[#D42026] hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Remove
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                    <div>
                      <label className="block font-semibold text-[#475569] mb-1">First Name (Passport) *</label>
                      <input
                        type="text"
                        required
                        value={p.firstName}
                        onChange={(e) => updatePassenger(p.key, 'firstName', e.target.value)}
                        placeholder="MUHAMMAD"
                        className="w-full h-9 px-2.5 rounded border border-[#CBD5E1] uppercase"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-[#475569] mb-1">Last Name (Passport) *</label>
                      <input
                        type="text"
                        required
                        value={p.lastName}
                        onChange={(e) => updatePassenger(p.key, 'lastName', e.target.value)}
                        placeholder="ALI"
                        className="w-full h-9 px-2.5 rounded border border-[#CBD5E1] uppercase"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-[#475569] mb-1">Gender *</label>
                      <select
                        value={p.gender}
                        onChange={(e) => updatePassenger(p.key, 'gender', e.target.value)}
                        className="w-full h-9 px-2.5 rounded border border-[#CBD5E1] bg-white"
                      >
                        <option value="Male">Male</option>
                        <option value="Female">Female</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-[#475569] mb-1">Date of Birth *</label>
                      <input
                        type="date"
                        required
                        value={p.dateOfBirth}
                        onChange={(e) => updatePassenger(p.key, 'dateOfBirth', e.target.value)}
                        className="w-full h-9 px-2.5 rounded border border-[#CBD5E1]"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-[#475569] mb-1">Nationality *</label>
                      <input
                        type="text"
                        required
                        value={p.nationality}
                        onChange={(e) => updatePassenger(p.key, 'nationality', e.target.value)}
                        className="w-full h-9 px-2.5 rounded border border-[#CBD5E1]"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-[#475569] mb-1">Passport Number *</label>
                      <input
                        type="text"
                        required
                        value={p.passportNumber}
                        onChange={(e) => updatePassenger(p.key, 'passportNumber', e.target.value)}
                        placeholder="PK1234567"
                        className="w-full h-9 px-2.5 rounded border border-[#CBD5E1] font-mono uppercase"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-[#475569] mb-1">Passport Expiry *</label>
                      <input
                        type="date"
                        required
                        value={p.passportExpiry}
                        onChange={(e) => updatePassenger(p.key, 'passportExpiry', e.target.value)}
                        className="w-full h-9 px-2.5 rounded border border-[#CBD5E1]"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-[#475569] mb-1">Pax Type</label>
                      <select
                        value={p.passengerType}
                        onChange={(e) => updatePassenger(p.key, 'passengerType', e.target.value as any)}
                        className="w-full h-9 px-2.5 rounded border border-[#CBD5E1] bg-white"
                      >
                        <option value="adult">Adult ({formatCurrency(flight.adult_fare)})</option>
                        <option value="child">Child ({formatCurrency(flight.child_fare)})</option>
                        <option value="infant">Infant ({formatCurrency(flight.infant_fare)})</option>
                      </select>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0B192C] mb-1">Booking Notes (Optional)</label>
              <input
                type="text"
                maxLength={1000}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Wheelchair request, group leader contact, or remark..."
                className="w-full h-9 px-3 rounded border border-[#CBD5E1] text-xs"
              />
            </div>

            {/* Footer */}
            <div className="pt-3 border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="text-[11px] text-[#64748B]">Estimated Total (Validated Server-Side)</div>
                <div className="text-lg font-bold font-mono tabular-nums text-[#0B192C]">
                  {formatCurrency(counts.estimatedTotal)}
                </div>
              </div>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded border border-[#CBD5E1] text-xs font-semibold text-[#1E3E62] hover:bg-[#F1F5F9] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded bg-[#0B192C] text-white text-xs font-semibold hover:bg-[#1E3E62] cursor-pointer"
                >
                  Review Booking Request →
                </button>
              </div>
            </div>
          </form>
        ) : (
          <div className="p-5 space-y-5 max-h-[75vh] overflow-y-auto text-xs">
            {/* Review Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="border border-[#E2E8F0] rounded p-3.5 bg-[#F8FAFC]">
                <div className="text-[11px] font-semibold uppercase text-[#64748B] mb-2">Flight &amp; Group Allocation</div>
                <div className="font-bold text-sm text-[#0B192C]">{group.group_name}</div>
                <div className="mt-1 text-[#475569]">
                  {flight.airline_name} · Flight <strong className="font-mono">{flight.flight_number}</strong>
                </div>
                <div className="mt-1 text-[#475569]">
                  {flight.departure_airport} ({flight.departure_terminal}) → {flight.arrival_airport} ({flight.arrival_terminal})
                </div>
                <div className="mt-1 font-mono text-[#0B192C]">
                  {formatDateShort(flight.departure_date)} · {flight.departure_time} – {flight.arrival_time}
                </div>
              </div>

              <div className="border border-[#E2E8F0] rounded p-3.5 bg-[#F8FAFC]">
                <div className="text-[11px] font-semibold uppercase text-[#64748B] mb-2">Booking Agency</div>
                <div className="font-bold text-sm text-[#0B192C]">{user.agencyName}</div>
                <div className="mt-1 text-[#475569]">Agent: {user.fullName}</div>
                <div className="mt-1 text-[#475569]">Phone: {user.phone} · Email: {user.email}</div>
                <div className="mt-1 text-[#059669] font-semibold flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Fare &amp; expiry hold computed on backend
                </div>
              </div>
            </div>

            {/* Passenger Review Table */}
            <div className="border border-[#E2E8F0] rounded overflow-hidden">
              <table className="w-full border-collapse">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#CBD5E1] text-[11px] text-[#64748B] uppercase">
                    <th className="py-2 px-3 text-left">#</th>
                    <th className="py-2 px-3 text-left">Passenger Name</th>
                    <th className="py-2 px-3 text-left">Type</th>
                    <th className="py-2 px-3 text-left">Gender / DOB</th>
                    <th className="py-2 px-3 text-left">Passport</th>
                  </tr>
                </thead>
                <tbody>
                  {passengers.map((p, idx) => (
                    <tr key={p.key} className="border-b border-[#E2E8F0] last:border-b-0">
                      <td className="py-2 px-3 font-mono">{idx + 1}</td>
                      <td className="py-2 px-3 font-semibold uppercase">
                        {p.firstName} {p.lastName}
                      </td>
                      <td className="py-2 px-3 uppercase">{p.passengerType}</td>
                      <td className="py-2 px-3">
                        {p.gender} · {p.dateOfBirth}
                      </td>
                      <td className="py-2 px-3 font-mono uppercase">
                        {p.passportNumber} (Exp: {p.passportExpiry})
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Fare Breakdown */}
            <div className="border border-[#CBD5E1] rounded p-4 bg-[#F8FAFC] space-y-1.5 font-mono tabular-nums">
              {counts.adults > 0 && (
                <div className="flex justify-between">
                  <span>Adults ({counts.adults} × {formatCurrency(flight.adult_fare)})</span>
                  <strong>{formatCurrency(counts.adults * flight.adult_fare)}</strong>
                </div>
              )}
              {counts.children > 0 && (
                <div className="flex justify-between">
                  <span>Children ({counts.children} × {formatCurrency(flight.child_fare)})</span>
                  <strong>{formatCurrency(counts.children * flight.child_fare)}</strong>
                </div>
              )}
              {counts.infants > 0 && (
                <div className="flex justify-between">
                  <span>Infants ({counts.infants} × {formatCurrency(flight.infant_fare)})</span>
                  <strong>{formatCurrency(counts.infants * flight.infant_fare)}</strong>
                </div>
              )}
              <div className="pt-2 border-t border-[#CBD5E1] flex justify-between text-sm font-bold text-[#0B192C]">
                <span>TOTAL PAYABLE AMOUNT</span>
                <span>{formatCurrency(counts.estimatedTotal)}</span>
              </div>
            </div>

            {/* Terms & Conditions */}
            <div className="p-3.5 rounded border border-[#E2E8F0] bg-white space-y-2">
              <div className="font-semibold text-[#0B192C]">Terms &amp; Conditions</div>
              <p className="text-[#64748B] leading-relaxed">
                {portalSettings.booking_terms ||
                  'Group fares are non-refundable once ticketed. Pending holds expire automatically if unpaid by the server expiry timestamp.'}
              </p>
              <label className="flex items-center gap-2 pt-1 cursor-pointer select-none font-semibold text-[#0B192C]">
                <input
                  type="checkbox"
                  checked={acceptedTerms}
                  onChange={(e) => setAcceptedTerms(e.target.checked)}
                  className="w-4 h-4 accent-[#0B192C]"
                />
                <span>I confirm passenger passport accuracy and accept the group ticketing terms.</span>
              </label>
            </div>

            {/* Actions */}
            <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setStep('passengers')}
                className="px-4 py-2 rounded border border-[#CBD5E1] font-semibold text-[#1E3E62] hover:bg-[#F1F5F9] cursor-pointer"
              >
                ← Edit Passengers
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleConfirmBooking}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded bg-[#10B981] text-white font-semibold hover:bg-[#059669] disabled:opacity-60 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                {submitting ? 'Submitting Atomic Hold...' : 'CONFIRM BOOKING REQUEST'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
