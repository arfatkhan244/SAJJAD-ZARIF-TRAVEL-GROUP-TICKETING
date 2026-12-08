import { useEffect, useState, useCallback } from 'react';
import { Search, Plane, Calendar, X, ArrowRight, RefreshCw } from 'lucide-react';
import { apiFetch, formatCurrency, formatDateShort } from '../../lib/api.ts';
import { GROUP_CATEGORIES, type Airline, type Flight, type GroupAllocation, type PortalUser } from '../../types/portal.ts';
import { CapacityMeter } from '../common/CapacityMeter.tsx';
import { BookingWizardModal } from './BookingWizardModal.tsx';

interface AvailableGroupsViewProps {
  user: PortalUser;
  portalSettings: Record<string, string>;
  onBookingCreated: (bookingId: string) => void;
}

export function AvailableGroupsView({ user, portalSettings, onBookingCreated }: AvailableGroupsViewProps) {
  const [airlines, setAirlines] = useState<Airline[]>([]);
  const [groups, setGroups] = useState<GroupAllocation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [origin, setOrigin] = useState('');
  const [destination, setDestination] = useState('');
  const [airlineId, setAirlineId] = useState('');
  const [departureDate, setDepartureDate] = useState('');
  const [category, setCategory] = useState('ALL');
  const [availability, setAvailability] = useState('available');

  // Selected Group & Flights Drawer
  const [selectedGroup, setSelectedGroup] = useState<GroupAllocation | null>(null);
  const [groupFlights, setGroupFlights] = useState<Flight[]>([]);
  const [loadingFlights, setLoadingFlights] = useState(false);

  // Selected Flight for Booking Wizard
  const [bookingFlight, setBookingFlight] = useState<{ group: GroupAllocation; flight: Flight } | null>(null);

  const loadAirlines = useCallback(async () => {
    const res = await apiFetch<{ airlines: Airline[] }>('/airlines');
    setAirlines(res.airlines);
  }, []);

  const loadGroups = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (origin.trim()) qs.set('origin', origin.trim());
      if (destination.trim()) qs.set('destination', destination.trim());
      if (airlineId) qs.set('airlineId', airlineId);
      if (departureDate) qs.set('departureDate', departureDate);
      if (category !== 'ALL') qs.set('category', category);
      if (availability) qs.set('availability', availability);

      const res = await apiFetch<{ groups: GroupAllocation[] }>(`/groups?${qs.toString()}`);
      setGroups(res.groups);
      setError(null);
    } catch (err: any) {
      setError(err.message || 'Failed to load group inventory.');
    } finally {
      setLoading(false);
    }
  }, [origin, destination, airlineId, departureDate, category, availability]);

  useEffect(() => {
    loadAirlines();
  }, [loadAirlines]);

  useEffect(() => {
    loadGroups();
  }, [loadGroups]);

  const openGroupFlights = async (group: GroupAllocation) => {
    setSelectedGroup(group);
    setLoadingFlights(true);
    try {
      const res = await apiFetch<{ group: GroupAllocation; flights: Flight[] }>(`/groups/${group.id}`);
      setSelectedGroup(res.group);
      setGroupFlights(res.flights);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoadingFlights(false);
    }
  };

  const resetFilters = () => {
    setOrigin('');
    setDestination('');
    setAirlineId('');
    setDepartureDate('');
    setCategory('ALL');
    setAvailability('available');
  };

  return (
    <div className="space-y-5">
      {/* Category Filter Strip */}
      <div className="bg-white border border-[#E2E8F0] rounded-lg p-3 overflow-x-auto">
        <div className="flex items-center gap-1.5 min-w-max">
          {['ALL', ...GROUP_CATEGORIES].map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`px-3 py-1.5 rounded text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                category === cat
                  ? 'bg-[#0B192C] text-white'
                  : 'bg-[#F8FAFC] text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0B192C] border border-[#E2E8F0]'
              }`}
            >
              {cat === 'ALL' ? 'All Categories' : cat}
            </button>
          ))}
        </div>
      </div>

      {/* Multi-Parameter Search & Filter Bar */}
      <div className="bg-white border border-[#E2E8F0] rounded-lg p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#64748B] mb-1">
              Origin
            </label>
            <input
              type="text"
              value={origin}
              onChange={(e) => setOrigin(e.target.value)}
              placeholder="ISB, PEW, KHI, LHE"
              className="w-full h-9 px-3 rounded border border-[#CBD5E1] text-xs uppercase"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#64748B] mb-1">
              Destination
            </label>
            <input
              type="text"
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
              placeholder="JED, RUH, DXB, DOH"
              className="w-full h-9 px-3 rounded border border-[#CBD5E1] text-xs uppercase"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#64748B] mb-1">
              Airline
            </label>
            <select
              value={airlineId}
              onChange={(e) => setAirlineId(e.target.value)}
              className="w-full h-9 px-2.5 rounded border border-[#CBD5E1] text-xs bg-white"
            >
              <option value="">All Airlines</option>
              {airlines.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.iata_code} · {a.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#64748B] mb-1">
              Departure Date
            </label>
            <input
              type="date"
              value={departureDate}
              onChange={(e) => setDepartureDate(e.target.value)}
              className="w-full h-9 px-3 rounded border border-[#CBD5E1] text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#64748B] mb-1">
              Availability
            </label>
            <select
              value={availability}
              onChange={(e) => setAvailability(e.target.value)}
              className="w-full h-9 px-2.5 rounded border border-[#CBD5E1] text-xs bg-white"
            >
              <option value="available">Available Seats Only</option>
              <option value="low">Low Stock (≤ 15 Seats)</option>
              <option value="all">Show All (Including Closed)</option>
            </select>
          </div>
          <div className="flex items-end gap-2">
            <button
              type="button"
              onClick={loadGroups}
              className="flex-1 h-9 px-3 rounded bg-[#0B192C] text-white text-xs font-semibold hover:bg-[#1E3E62] inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Search className="w-3.5 h-3.5" />
              Search
            </button>
            <button
              type="button"
              onClick={resetFilters}
              title="Reset Filters"
              className="h-9 px-3 rounded border border-[#CBD5E1] text-xs font-semibold text-[#1E3E62] hover:bg-[#F1F5F9] cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded border border-[#FECACA] bg-[#FEF2F2] text-xs text-[#991B1B]">{error}</div>
      )}

      {/* Inventory Table */}
      <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-[#0B192C] font-display">Available Airline Group Blocks</h2>
            <p className="text-xs text-[#64748B]">
              Select a group allocation and click VIEW FLIGHTS to inspect schedules, terminals, and reserve seats.
            </p>
          </div>
          {groups.some((g) => g.is_demo) && (
            <span className="px-2 py-0.5 rounded border border-[#FDE68A] bg-[#FFFBEB] text-[#92400E] text-[11px] font-semibold">
              SAMPLE INVENTORY · DEMO DATA
            </span>
          )}
        </div>

        {loading ? (
          <div className="p-6 space-y-3">
            {Array.from({ length: 5 }).map((_, idx) => (
              <div key={idx} className="h-12 bg-[#F8FAFC] rounded animate-pulse" />
            ))}
          </div>
        ) : groups.length === 0 ? (
          <div className="p-10 text-center text-xs text-[#64748B]">
            No group allocations match your current filters. Clear filters to view all active blocks.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#CBD5E1] text-[11px] text-[#64748B] uppercase">
                  <th className="py-2.5 px-3 text-left font-semibold">Group &amp; Category</th>
                  <th className="py-2.5 px-3 text-left font-semibold">Airline</th>
                  <th className="py-2.5 px-3 text-left font-semibold">Sector</th>
                  <th className="py-2.5 px-3 text-left font-semibold">Travel Dates</th>
                  <th className="py-2.5 px-3 text-left font-semibold">Seat Capacity</th>
                  <th className="py-2.5 px-3 text-right font-semibold">Adult / Child / Inf</th>
                  <th className="py-2.5 px-3 text-left font-semibold">Baggage &amp; Deadline</th>
                  <th className="py-2.5 px-3 text-right font-semibold">Action</th>
                </tr>
              </thead>
              <tbody>
                {groups.map((g) => (
                  <tr key={g.id} className="border-b border-[#E2E8F0] hover:bg-[#F8FAFC]">
                    <td className="py-3 px-3">
                      <div className="font-semibold text-[#0B192C]">{g.group_name}</div>
                      <div className="text-[11px] text-[#64748B] mt-0.5">
                        {g.category} · {g.flight_count || 1} Flight(s)
                        {g.is_demo ? ' · DEMO DATA' : ''}
                      </div>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span className="font-mono font-bold text-[#0B192C]">{g.airline_iata}</span>
                      <span className="text-[#475569] ml-1.5">{g.airline_name}</span>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <div className="font-mono font-bold text-[#1E3E62]">
                        {g.origin_code} → {g.destination_code}
                      </div>
                      <div className="text-[11px] text-[#64748B]">
                        {g.origin_city} to {g.destination_city}
                      </div>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap tabular-nums">
                      <div className="font-medium text-[#0B192C]">{formatDateShort(g.departure_date)}</div>
                      <div className="text-[11px] text-[#64748B]">
                        {g.return_date ? `Ret: ${formatDateShort(g.return_date)}` : 'One-Way Sector'}
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <CapacityMeter available={g.available_seats} total={g.total_seats} />
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                      <div className="font-bold text-[#0B192C]">{formatCurrency(g.adult_fare)}</div>
                      <div className="text-[11px] text-[#64748B]">
                        CHD {formatCurrency(g.child_fare)} · INF {formatCurrency(g.infant_fare)}
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="text-[#0B192C]">{g.baggage_allowance}</div>
                      <div className="text-[11px] text-[#92400E] tabular-nums">
                        Cutoff: {formatDateShort(g.booking_deadline)}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openGroupFlights(g)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#0B192C] text-white text-xs font-semibold hover:bg-[#1E3E62] cursor-pointer"
                      >
                        VIEW FLIGHTS
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Group Flights Modal */}
      {selectedGroup && (
        <div className="fixed inset-0 z-40 bg-[#0B192C]/50 backdrop-blur-[2px] flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-[#CBD5E1] rounded-lg max-w-5xl w-full shadow-2xl overflow-hidden my-auto">
            <div className="bg-[#0B192C] text-white px-5 py-4 flex items-start justify-between gap-4">
              <div>
                <div className="text-[11px] font-mono uppercase tracking-wider text-[#6FFBB0]">
                  {selectedGroup.category} · {selectedGroup.origin_code} → {selectedGroup.destination_code}
                </div>
                <h3 className="text-base font-bold font-display mt-0.5">{selectedGroup.group_name}</h3>
                {selectedGroup.description && (
                  <p className="text-xs text-[#CBD5E1] mt-1">{selectedGroup.description}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSelectedGroup(null)}
                className="p-1.5 rounded border border-white/20 hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {loadingFlights ? (
                <div className="h-32 bg-[#F8FAFC] rounded animate-pulse" />
              ) : groupFlights.length === 0 ? (
                <div className="p-8 text-center text-xs text-[#64748B]">
                  No flights configured under this group block yet.
                </div>
              ) : (
                <div className="space-y-3">
                  {groupFlights.map((f) => {
                    const canBook =
                      user.role === 'agent' &&
                      user.agencyStatus === 'approved' &&
                      f.available_seats > 0 &&
                      f.flight_status !== 'closed' &&
                      f.flight_status !== 'cancelled' &&
                      selectedGroup.status === 'active';

                    return (
                      <div
                        key={f.id}
                        className="border border-[#E2E8F0] rounded-lg p-4 bg-[#F8FAFC]/60 grid grid-cols-1 lg:grid-cols-12 gap-4 items-center"
                      >
                        <div className="lg:col-span-3">
                          <div className="flex items-center gap-2">
                            <Plane className="w-4 h-4 text-[#009DC5]" />
                            <span className="font-mono font-bold text-sm text-[#0B192C]">{f.flight_number}</span>
                            <span className="px-2 py-0.5 rounded border border-[#E2E8F0] bg-white text-[10px] font-semibold uppercase text-[#1E3E62]">
                              {f.flight_status}
                            </span>
                          </div>
                          <div className="text-xs text-[#475569] mt-1">{f.airline_name}</div>
                          <div className="text-[11px] text-[#64748B] mt-0.5">Baggage: {f.baggage_allowance}</div>
                        </div>

                        <div className="lg:col-span-4 grid grid-cols-2 gap-3 text-xs">
                          <div>
                            <div className="text-[11px] text-[#64748B]">Departure</div>
                            <div className="font-mono font-bold text-[#0B192C]">
                              {f.departure_airport} · {f.departure_time}
                            </div>
                            <div className="text-[11px] text-[#475569] flex items-center gap-1 mt-0.5">
                              <Calendar className="w-3 h-3" />
                              {formatDateShort(f.departure_date)}
                            </div>
                            <div className="text-[11px] text-[#64748B]">Term: {f.departure_terminal}</div>
                          </div>
                          <div>
                            <div className="text-[11px] text-[#64748B]">Arrival</div>
                            <div className="font-mono font-bold text-[#0B192C]">
                              {f.arrival_airport} · {f.arrival_time}
                            </div>
                            <div className="text-[11px] text-[#475569] mt-0.5">
                              {formatDateShort(f.arrival_date)}
                            </div>
                            <div className="text-[11px] text-[#64748B]">Term: {f.arrival_terminal}</div>
                          </div>
                        </div>

                        <div className="lg:col-span-3 text-xs font-mono tabular-nums">
                          <div className="text-[#0B192C]">
                            Adult: <strong className="text-sm">{formatCurrency(f.adult_fare)}</strong>
                          </div>
                          <div className="text-[#475569] text-[11px]">
                            Child: {formatCurrency(f.child_fare)} · Infant: {formatCurrency(f.infant_fare)}
                          </div>
                          <div className="text-[11px] font-semibold text-[#009DC5] mt-1">
                            {f.available_seats} seats remaining
                          </div>
                        </div>

                        <div className="lg:col-span-2 text-right">
                          <button
                            type="button"
                            disabled={!canBook}
                            onClick={() => {
                              setBookingFlight({ group: selectedGroup, flight: f });
                            }}
                            title={
                              user.role !== 'agent'
                                ? 'Switch to an Agent account to submit agent bookings'
                                : user.agencyStatus !== 'approved'
                                ? 'Agency pending admin approval'
                                : f.available_seats <= 0
                                ? 'No seats available'
                                : 'Book seats on this flight'
                            }
                            className="w-full lg:w-auto px-4 py-2 rounded bg-[#10B981] text-white text-xs font-semibold hover:bg-[#059669] disabled:bg-[#CBD5E1] disabled:text-[#64748B] disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
                          >
                            BOOK NOW
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Booking Wizard Modal */}
      {bookingFlight && (
        <BookingWizardModal
          user={user}
          group={bookingFlight.group}
          flight={bookingFlight.flight}
          portalSettings={portalSettings}
          onClose={() => setBookingFlight(null)}
          onSuccess={(bookingId) => {
            setBookingFlight(null);
            setSelectedGroup(null);
            loadGroups();
            onBookingCreated(bookingId);
          }}
        />
      )}
    </div>
  );
}
