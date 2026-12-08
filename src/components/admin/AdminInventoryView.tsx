import { useEffect, useState, useCallback, type FormEvent } from 'react';
import { Plus, Edit3, Trash2, X, CheckCircle2 } from 'lucide-react';
import { apiFetch, formatCurrency, formatDateShort } from '../../lib/api.ts';
import { GROUP_CATEGORIES, type Airline, type Flight, type GroupAllocation } from '../../types/portal.ts';
import { CapacityMeter } from '../common/CapacityMeter.tsx';

export function AdminGroupsView() {
  const [groups, setGroups] = useState<GroupAllocation[]>([]);
  const [airlines, setAirlines] = useState<Airline[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<GroupAllocation | null>(null);

  const [form, setForm] = useState({
    groupName: '',
    category: 'Umrah',
    airlineId: '',
    originCode: 'ISB',
    originCity: 'Islamabad',
    destinationCode: 'JED',
    destinationCity: 'Jeddah',
    departureDate: '2026-12-20',
    returnDate: '',
    totalSeats: '40',
    availableSeats: '40',
    adultFare: '160000',
    childFare: '136000',
    infantFare: '42000',
    baggageAllowance: '40 KG + 7 KG Hand',
    bookingDeadline: '2026-12-16T18:00',
    status: 'active',
    description: '',
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [gRes, aRes] = await Promise.all([
        apiFetch<{ groups: GroupAllocation[] }>('/groups?availability=all'),
        apiFetch<{ airlines: Airline[] }>('/airlines'),
      ]);
      setGroups(gRes.groups);
      setAirlines(aRes.airlines);
      if (!form.airlineId && aRes.airlines[0]) {
        setForm((prev) => ({ ...prev, airlineId: aRes.airlines[0].id }));
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [form.airlineId]);

  useEffect(() => {
    load();
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      groupName: '',
      category: 'Umrah',
      airlineId: airlines[0]?.id || '',
      originCode: 'ISB',
      originCity: 'Islamabad',
      destinationCode: 'JED',
      destinationCity: 'Jeddah',
      departureDate: '2026-12-20',
      returnDate: '',
      totalSeats: '40',
      availableSeats: '40',
      adultFare: '160000',
      childFare: '136000',
      infantFare: '42000',
      baggageAllowance: '40 KG + 7 KG Hand',
      bookingDeadline: '2026-12-16T18:00',
      status: 'active',
      description: '',
    });
    setModalOpen(true);
  };

  const openEdit = (g: GroupAllocation) => {
    setEditing(g);
    setForm({
      groupName: g.group_name,
      category: g.category,
      airlineId: g.airline_id,
      originCode: g.origin_code,
      originCity: g.origin_city,
      destinationCode: g.destination_code,
      destinationCity: g.destination_city,
      departureDate: g.departure_date,
      returnDate: g.return_date || '',
      totalSeats: String(g.total_seats),
      availableSeats: String(g.available_seats),
      adultFare: String(g.adult_fare),
      childFare: String(g.child_fare),
      infantFare: String(g.infant_fare),
      baggageAllowance: g.baggage_allowance,
      bookingDeadline: g.booking_deadline.slice(0, 16),
      status: g.status,
      description: g.description || '',
    });
    setModalOpen(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const payload = {
        ...form,
        totalSeats: Number(form.totalSeats),
        availableSeats: Number(form.availableSeats),
        adultFare: Number(form.adultFare),
        childFare: Number(form.childFare),
        infantFare: Number(form.infantFare),
        bookingDeadline: new Date(form.bookingDeadline).toISOString(),
        returnDate: form.returnDate || null,
      };
      if (editing) {
        await apiFetch(`/admin/groups/${editing.id}`, { method: 'PATCH', body: JSON.stringify(payload) });
      } else {
        await apiFetch('/admin/groups', { method: 'POST', body: JSON.stringify(payload) });
      }
      setModalOpen(false);
      load();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleDelete = async (id: string) => {
    setError(null);
    try {
      await apiFetch(`/admin/groups/${id}`, { method: 'DELETE' });
      load();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const toggleStatus = async (g: GroupAllocation) => {
    setError(null);
    try {
      const next = g.status === 'active' ? 'closed' : 'active';
      await apiFetch(`/admin/groups/${g.id}`, { method: 'PATCH', body: JSON.stringify({ status: next }) });
      await load();
    } catch (err: any) {
      setError(err.message || 'Failed to update group status.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border border-[#E2E8F0] rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-[#0B192C] font-display">Manage Group Allocations</h2>
          <p className="text-xs text-[#64748B]">Create, edit, activate/close group blocks and manage remaining seat allocations.</p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-[#0B192C] text-white text-xs font-semibold hover:bg-[#1E3E62] cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          New Group Allocation
        </button>
      </div>

      {error && <div className="p-3 rounded border border-[#FECACA] bg-[#FEF2F2] text-xs text-[#991B1B]">{error}</div>}

      <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-xs text-[#64748B]">Loading group inventory...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#CBD5E1] text-[11px] text-[#64748B] uppercase">
                  <th className="py-2.5 px-3 text-left">Group Name &amp; Category</th>
                  <th className="py-2.5 px-3 text-left">Airline &amp; Sector</th>
                  <th className="py-2.5 px-3 text-left">Departure</th>
                  <th className="py-2.5 px-3 text-left">Seats</th>
                  <th className="py-2.5 px-3 text-right">Adult Fare</th>
                  <th className="py-2.5 px-3 text-left">Status</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {groups.map((g) => (
                  <tr key={g.id} className="border-b border-[#E2E8F0] hover:bg-[#F8FAFC]">
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-[#0B192C]">{g.group_name}</div>
                      <div className="text-[11px] text-[#64748B]">{g.category}</div>
                    </td>
                    <td className="py-2.5 px-3 font-mono">
                      {g.airline_iata} · {g.origin_code}→{g.destination_code}
                    </td>
                    <td className="py-2.5 px-3 tabular-nums">{formatDateShort(g.departure_date)}</td>
                    <td className="py-2.5 px-3">
                      <CapacityMeter available={g.available_seats} total={g.total_seats} />
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-semibold tabular-nums">
                      {formatCurrency(g.adult_fare)}
                    </td>
                    <td className="py-2.5 px-3">
                      <button
                        type="button"
                        onClick={() => toggleStatus(g)}
                        className={`px-2 py-0.5 rounded border text-[11px] font-semibold uppercase cursor-pointer ${
                          g.status === 'active'
                            ? 'bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]'
                            : 'bg-[#F1F5F9] text-[#475569] border-[#CBD5E1]'
                        }`}
                      >
                        {g.status}
                      </button>
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap space-x-1.5">
                      <button
                        type="button"
                        onClick={() => openEdit(g)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#CBD5E1] text-[#1E3E62] hover:bg-[#F1F5F9] cursor-pointer"
                      >
                        <Edit3 className="w-3 h-3" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(g.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#FECACA] text-[#D42026] hover:bg-[#FEF2F2] cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-[#0B192C]/50 backdrop-blur-[2px] flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-[#CBD5E1] rounded-lg max-w-2xl w-full shadow-2xl overflow-hidden my-auto">
            <div className="bg-[#0B192C] text-white px-5 py-3.5 flex items-center justify-between">
              <h3 className="text-sm font-bold font-display">{editing ? 'Edit Group Allocation' : 'Create Group Allocation'}</h3>
              <button type="button" onClick={() => setModalOpen(false)} className="p-1 hover:bg-white/10 rounded cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              {airlines.length === 0 && (
                <div className="sm:col-span-2 p-2.5 rounded border border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]">
                  No airlines registered yet. Add an airline under Manage Airlines first before creating a group allocation.
                </div>
              )}
              <div className="sm:col-span-2">
                <label className="block font-semibold mb-1">Group Name *</label>
                <input
                  type="text"
                  required
                  value={form.groupName}
                  onChange={(e) => setForm({ ...form, groupName: e.target.value })}
                  className="w-full h-9 px-3 rounded border border-[#CBD5E1]"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Category *</label>
                <select
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  className="w-full h-9 px-2.5 rounded border border-[#CBD5E1] bg-white"
                >
                  {GROUP_CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Airline *</label>
                <select
                  value={form.airlineId}
                  onChange={(e) => setForm({ ...form, airlineId: e.target.value })}
                  className="w-full h-9 px-2.5 rounded border border-[#CBD5E1] bg-white"
                >
                  {airlines.map((a) => (
                    <option key={a.id} value={a.id}>{a.iata_code} · {a.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Origin Code &amp; City *</label>
                <div className="grid grid-cols-3 gap-1.5">
                  <input type="text" required maxLength={3} value={form.originCode} onChange={(e) => setForm({ ...form, originCode: e.target.value.toUpperCase() })} className="h-9 px-2 rounded border border-[#CBD5E1] font-mono uppercase" />
                  <input type="text" required value={form.originCity} onChange={(e) => setForm({ ...form, originCity: e.target.value })} className="col-span-2 h-9 px-2.5 rounded border border-[#CBD5E1]" />
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Destination Code &amp; City *</label>
                <div className="grid grid-cols-3 gap-1.5">
                  <input type="text" required maxLength={3} value={form.destinationCode} onChange={(e) => setForm({ ...form, destinationCode: e.target.value.toUpperCase() })} className="h-9 px-2 rounded border border-[#CBD5E1] font-mono uppercase" />
                  <input type="text" required value={form.destinationCity} onChange={(e) => setForm({ ...form, destinationCity: e.target.value })} className="col-span-2 h-9 px-2.5 rounded border border-[#CBD5E1]" />
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Departure Date *</label>
                <input type="date" required value={form.departureDate} onChange={(e) => setForm({ ...form, departureDate: e.target.value })} className="w-full h-9 px-3 rounded border border-[#CBD5E1]" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Return Date (Optional)</label>
                <input type="date" value={form.returnDate} onChange={(e) => setForm({ ...form, returnDate: e.target.value })} className="w-full h-9 px-3 rounded border border-[#CBD5E1]" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Total Allocated Seats *</label>
                <input type="number" required min={1} value={form.totalSeats} onChange={(e) => setForm({ ...form, totalSeats: e.target.value })} className="w-full h-9 px-3 rounded border border-[#CBD5E1]" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Available Seats *</label>
                <input type="number" required min={0} value={form.availableSeats} onChange={(e) => setForm({ ...form, availableSeats: e.target.value })} className="w-full h-9 px-3 rounded border border-[#CBD5E1]" />
              </div>
              <div className="sm:col-span-2 grid grid-cols-3 gap-2">
                <div>
                  <label className="block font-semibold mb-1">Adult Fare (PKR)</label>
                  <input type="number" required value={form.adultFare} onChange={(e) => setForm({ ...form, adultFare: e.target.value })} className="w-full h-9 px-2.5 rounded border border-[#CBD5E1]" />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Child Fare (PKR)</label>
                  <input type="number" required value={form.childFare} onChange={(e) => setForm({ ...form, childFare: e.target.value })} className="w-full h-9 px-2.5 rounded border border-[#CBD5E1]" />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Infant Fare (PKR)</label>
                  <input type="number" required value={form.infantFare} onChange={(e) => setForm({ ...form, infantFare: e.target.value })} className="w-full h-9 px-2.5 rounded border border-[#CBD5E1]" />
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Baggage Allowance</label>
                <input type="text" required value={form.baggageAllowance} onChange={(e) => setForm({ ...form, baggageAllowance: e.target.value })} className="w-full h-9 px-3 rounded border border-[#CBD5E1]" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Booking Deadline</label>
                <input type="datetime-local" required value={form.bookingDeadline} onChange={(e) => setForm({ ...form, bookingDeadline: e.target.value })} className="w-full h-9 px-3 rounded border border-[#CBD5E1]" />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold mb-1">Description</label>
                <input type="text" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="w-full h-9 px-3 rounded border border-[#CBD5E1]" />
              </div>
              <div className="sm:col-span-2 pt-2 flex justify-end gap-2">
                <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded border border-[#CBD5E1] font-semibold cursor-pointer">Cancel</button>
                <button
                  type="submit"
                  disabled={!editing && airlines.length === 0}
                  className="px-5 py-2 rounded bg-[#10B981] text-white font-semibold hover:bg-[#059669] disabled:opacity-50 cursor-pointer"
                >
                  {editing ? 'Update Group' : 'Create Group'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export function AdminFlightsView() {
  const [flights, setFlights] = useState<Flight[]>([]);
  const [groups, setGroups] = useState<GroupAllocation[]>([]);
  const [airlines, setAirlines] = useState<Airline[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Flight | null>(null);
  const [form, setForm] = useState({
    groupId: '',
    airlineId: '',
    flightNumber: '',
    departureAirport: 'ISB',
    arrivalAirport: 'JED',
    departureTerminal: 'Intl Terminal',
    arrivalTerminal: 'Terminal 1',
    departureDate: '2026-12-20',
    departureTime: '02:00',
    arrivalDate: '2026-12-20',
    arrivalTime: '06:00',
    baggageAllowance: '40 KG + 7 KG Hand',
    flightStatus: 'scheduled',
    availableSeats: '30',
    adultFare: '160000',
    childFare: '136000',
    infantFare: '42000',
  });

  const load = useCallback(async () => {
    try {
      setError(null);
      const [fRes, gRes, aRes] = await Promise.all([
        apiFetch<{ flights: Flight[] }>('/flights'),
        apiFetch<{ groups: GroupAllocation[] }>('/groups?availability=all'),
        apiFetch<{ airlines: Airline[] }>('/airlines'),
      ]);
      setFlights(fRes.flights);
      setGroups(gRes.groups);
      setAirlines(aRes.airlines);
    } catch (err: any) {
      setError(err.message || 'Unable to load flights.');
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setError(null);
    setForm((prev) => ({
      ...prev,
      groupId: groups[0]?.id || '',
      airlineId: airlines[0]?.id || '',
      flightNumber: '',
    }));
    setModalOpen(true);
  };

  const openEdit = (f: Flight) => {
    setEditing(f);
    setError(null);
    setForm({
      groupId: f.group_id,
      airlineId: f.airline_id,
      flightNumber: f.flight_number,
      departureAirport: f.departure_airport,
      arrivalAirport: f.arrival_airport,
      departureTerminal: f.departure_terminal,
      arrivalTerminal: f.arrival_terminal,
      departureDate: f.departure_date,
      departureTime: f.departure_time,
      arrivalDate: f.arrival_date,
      arrivalTime: f.arrival_time,
      baggageAllowance: f.baggage_allowance,
      flightStatus: f.flight_status,
      availableSeats: String(f.available_seats),
      adultFare: String(f.adult_fare),
      childFare: String(f.child_fare),
      infantFare: String(f.infant_fare),
    });
    setModalOpen(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const payload = {
        ...form,
        availableSeats: Number(form.availableSeats),
        adultFare: Number(form.adultFare),
        childFare: Number(form.childFare),
        infantFare: Number(form.infantFare),
      };
      if (editing) {
        await apiFetch(`/admin/flights/${editing.id}`, { method: 'PATCH', body: JSON.stringify(payload) });
      } else {
        await apiFetch('/admin/flights', { method: 'POST', body: JSON.stringify(payload) });
      }
      setModalOpen(false);
      await load();
    } catch (err: any) {
      setError(err.message || 'Failed to save flight.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border border-[#E2E8F0] rounded-lg p-4 flex items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-[#0B192C] font-display">Manage Flight Inventory</h2>
          <p className="text-xs text-[#64748B]">Configure flight numbers, terminals, schedules, fares, and available seats.</p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-[#0B192C] text-white text-xs font-semibold hover:bg-[#1E3E62] cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          Add Flight
        </button>
      </div>

      {error && <div className="p-3 rounded border border-[#FECACA] bg-[#FEF2F2] text-xs text-[#991B1B]">{error}</div>}

      <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-x-auto">
        <table className="w-full text-xs border-collapse">
          <thead>
            <tr className="bg-[#F8FAFC] border-b border-[#CBD5E1] text-[11px] text-[#64748B] uppercase">
              <th className="py-2.5 px-3 text-left">Flight &amp; Airline</th>
              <th className="py-2.5 px-3 text-left">Group Block</th>
              <th className="py-2.5 px-3 text-left">Sector &amp; Terminals</th>
              <th className="py-2.5 px-3 text-left">Schedule</th>
              <th className="py-2.5 px-3 text-right">Fares (Adt / Chd / Inf)</th>
              <th className="py-2.5 px-3 text-right">Seats</th>
              <th className="py-2.5 px-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody>
            {flights.map((f) => (
              <tr key={f.id} className="border-b border-[#E2E8F0] hover:bg-[#F8FAFC]">
                <td className="py-2.5 px-3">
                  <div className="font-mono font-bold text-[#0B192C]">{f.flight_number}</div>
                  <div className="text-[11px] text-[#64748B]">{f.airline_name}</div>
                </td>
                <td className="py-2.5 px-3">{f.group_name}</td>
                <td className="py-2.5 px-3">
                  <div className="font-mono font-semibold text-[#1E3E62]">
                    {f.departure_airport} → {f.arrival_airport}
                  </div>
                  <div className="text-[11px] text-[#64748B]">
                    {f.departure_terminal} / {f.arrival_terminal}
                  </div>
                </td>
                <td className="py-2.5 px-3 tabular-nums">
                  <div>{formatDateShort(f.departure_date)} · {f.departure_time}</div>
                  <div className="text-[11px] text-[#64748B]">Arr: {f.arrival_time}</div>
                </td>
                <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                  <div className="font-bold">{formatCurrency(f.adult_fare)}</div>
                  <div className="text-[11px] text-[#64748B]">
                    {formatCurrency(f.child_fare)} / {formatCurrency(f.infant_fare)}
                  </div>
                </td>
                <td className="py-2.5 px-3 text-right font-mono font-bold text-[#009DC5]">{f.available_seats}</td>
                <td className="py-2.5 px-3 text-right">
                  <button
                    type="button"
                    onClick={() => openEdit(f)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#CBD5E1] text-[#1E3E62] hover:bg-[#F1F5F9] cursor-pointer"
                  >
                    <Edit3 className="w-3 h-3" />
                    Edit
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-[#0B192C]/50 backdrop-blur-[2px] flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-[#CBD5E1] rounded-lg max-w-2xl w-full shadow-2xl overflow-hidden my-auto">
            <div className="bg-[#0B192C] text-white px-5 py-3.5 flex items-center justify-between">
              <h3 className="text-sm font-bold font-display">{editing ? 'Edit Flight Schedule' : 'Add Flight to Group'}</h3>
              <button type="button" onClick={() => setModalOpen(false)} className="p-1 hover:bg-white/10 rounded cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              {(groups.length === 0 || airlines.length === 0) && (
                <div className="sm:col-span-2 p-2.5 rounded border border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]">
                  Create at least one Airline and Group Allocation before adding a flight.
                </div>
              )}
              {error && (
                <div className="sm:col-span-2 p-2.5 rounded border border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]">
                  {error}
                </div>
              )}
              <div className="sm:col-span-2">
                <label className="block font-semibold mb-1">Group Allocation *</label>
                <select value={form.groupId} onChange={(e) => setForm({ ...form, groupId: e.target.value })} className="w-full h-9 px-2.5 rounded border border-[#CBD5E1] bg-white">
                  {groups.map((g) => (
                    <option key={g.id} value={g.id}>{g.group_name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Airline *</label>
                <select value={form.airlineId} onChange={(e) => setForm({ ...form, airlineId: e.target.value })} className="w-full h-9 px-2.5 rounded border border-[#CBD5E1] bg-white">
                  {airlines.map((a) => (
                    <option key={a.id} value={a.id}>{a.iata_code} · {a.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Flight Number *</label>
                <input type="text" required value={form.flightNumber} onChange={(e) => setForm({ ...form, flightNumber: e.target.value })} placeholder="SV-723" className="w-full h-9 px-3 rounded border border-[#CBD5E1] font-mono uppercase" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Departure Airport &amp; Terminal</label>
                <div className="grid grid-cols-2 gap-1.5">
                  <input type="text" required value={form.departureAirport} onChange={(e) => setForm({ ...form, departureAirport: e.target.value.toUpperCase() })} className="h-9 px-2.5 rounded border border-[#CBD5E1] font-mono uppercase" />
                  <input type="text" required value={form.departureTerminal} onChange={(e) => setForm({ ...form, departureTerminal: e.target.value })} className="h-9 px-2.5 rounded border border-[#CBD5E1]" />
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Arrival Airport &amp; Terminal</label>
                <div className="grid grid-cols-2 gap-1.5">
                  <input type="text" required value={form.arrivalAirport} onChange={(e) => setForm({ ...form, arrivalAirport: e.target.value.toUpperCase() })} className="h-9 px-2.5 rounded border border-[#CBD5E1] font-mono uppercase" />
                  <input type="text" required value={form.arrivalTerminal} onChange={(e) => setForm({ ...form, arrivalTerminal: e.target.value })} className="h-9 px-2.5 rounded border border-[#CBD5E1]" />
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Departure Date &amp; Time</label>
                <div className="grid grid-cols-2 gap-1.5">
                  <input type="date" required value={form.departureDate} onChange={(e) => setForm({ ...form, departureDate: e.target.value })} className="h-9 px-2 rounded border border-[#CBD5E1]" />
                  <input type="time" required value={form.departureTime} onChange={(e) => setForm({ ...form, departureTime: e.target.value })} className="h-9 px-2 rounded border border-[#CBD5E1]" />
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Arrival Date &amp; Time</label>
                <div className="grid grid-cols-2 gap-1.5">
                  <input type="date" required value={form.arrivalDate} onChange={(e) => setForm({ ...form, arrivalDate: e.target.value })} className="h-9 px-2 rounded border border-[#CBD5E1]" />
                  <input type="time" required value={form.arrivalTime} onChange={(e) => setForm({ ...form, arrivalTime: e.target.value })} className="h-9 px-2 rounded border border-[#CBD5E1]" />
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Available Seats</label>
                <input type="number" required value={form.availableSeats} onChange={(e) => setForm({ ...form, availableSeats: e.target.value })} className="w-full h-9 px-3 rounded border border-[#CBD5E1]" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Flight Status</label>
                <select value={form.flightStatus} onChange={(e) => setForm({ ...form, flightStatus: e.target.value })} className="w-full h-9 px-2.5 rounded border border-[#CBD5E1] bg-white">
                  <option value="scheduled">Scheduled</option>
                  <option value="limited">Limited</option>
                  <option value="closed">Closed</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>
              <div className="sm:col-span-2 grid grid-cols-3 gap-2">
                <div>
                  <label className="block font-semibold mb-1">Adult Fare</label>
                  <input type="number" required value={form.adultFare} onChange={(e) => setForm({ ...form, adultFare: e.target.value })} className="w-full h-9 px-2.5 rounded border border-[#CBD5E1]" />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Child Fare</label>
                  <input type="number" required value={form.childFare} onChange={(e) => setForm({ ...form, childFare: e.target.value })} className="w-full h-9 px-2.5 rounded border border-[#CBD5E1]" />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Infant Fare</label>
                  <input type="number" required value={form.infantFare} onChange={(e) => setForm({ ...form, infantFare: e.target.value })} className="w-full h-9 px-2.5 rounded border border-[#CBD5E1]" />
                </div>
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold mb-1">Baggage Allowance</label>
                <input type="text" required value={form.baggageAllowance} onChange={(e) => setForm({ ...form, baggageAllowance: e.target.value })} className="w-full h-9 px-3 rounded border border-[#CBD5E1]" />
              </div>
              <div className="sm:col-span-2 pt-2 flex justify-end gap-2">
                <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded border border-[#CBD5E1] font-semibold cursor-pointer">Cancel</button>
                <button
                  type="submit"
                  disabled={!editing && (groups.length === 0 || airlines.length === 0)}
                  className="px-5 py-2 rounded bg-[#10B981] text-white font-semibold hover:bg-[#059669] disabled:opacity-50 cursor-pointer"
                >
                  Save Flight
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export function AdminAirlinesView() {
  const [airlines, setAirlines] = useState<Airline[]>([]);
  const [name, setName] = useState('');
  const [iataCode, setIataCode] = useState('');
  const [country, setCountry] = useState('Pakistan');
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = async () => {
    try {
      setErr(null);
      const res = await apiFetch<{ airlines: Airline[] }>('/airlines');
      setAirlines(res.airlines);
    } catch (error: any) {
      setErr(error.message || 'Unable to load airlines.');
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    try {
      await apiFetch('/admin/airlines', {
        method: 'POST',
        body: JSON.stringify({ name, iataCode, country }),
      });
      setName('');
      setIataCode('');
      setMsg('Airline added.');
      await load();
    } catch (error: any) {
      setErr(error.message || 'Failed to add airline.');
    }
  };

  const toggleActive = async (a: Airline) => {
    setErr(null);
    try {
      await apiFetch(`/admin/airlines/${a.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !a.is_active }),
      });
      await load();
    } catch (error: any) {
      setErr(error.message || 'Failed to update airline status.');
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      <div className="lg:col-span-4 bg-white border border-[#E2E8F0] rounded-lg p-5">
        <h2 className="text-sm font-bold text-[#0B192C] font-display pb-3 border-b border-[#E2E8F0]">Add Carrier</h2>
        {msg && (
          <div className="mt-3 p-2.5 rounded border border-[#A7F3D0] bg-[#ECFDF5] text-xs text-[#065F46] flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4" />
            <span>{msg}</span>
          </div>
        )}
        {err && (
          <div className="mt-3 p-2.5 rounded border border-[#FECACA] bg-[#FEF2F2] text-xs text-[#991B1B]">
            {err}
          </div>
        )}
        <form onSubmit={handleAdd} className="mt-4 space-y-3 text-xs">
          <div>
            <label className="block font-semibold mb-1">Airline Name *</label>
            <input type="text" required value={name} onChange={(e) => setName(e.target.value)} placeholder="SereneAir" className="w-full h-9 px-3 rounded border border-[#CBD5E1]" />
          </div>
          <div>
            <label className="block font-semibold mb-1">IATA Code *</label>
            <input type="text" required maxLength={3} value={iataCode} onChange={(e) => setIataCode(e.target.value.toUpperCase())} placeholder="ER" className="w-full h-9 px-3 rounded border border-[#CBD5E1] font-mono uppercase" />
          </div>
          <div>
            <label className="block font-semibold mb-1">Country</label>
            <input type="text" value={country} onChange={(e) => setCountry(e.target.value)} className="w-full h-9 px-3 rounded border border-[#CBD5E1]" />
          </div>
          <button type="submit" className="w-full h-9 rounded bg-[#0B192C] text-white font-semibold hover:bg-[#1E3E62] cursor-pointer">
            Add Airline
          </button>
        </form>
      </div>

      <div className="lg:col-span-8 bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-[#E2E8F0]">
          <h2 className="text-sm font-bold text-[#0B192C] font-display">Registered Airlines ({airlines.length})</h2>
        </div>
        <table className="w-full text-xs border-collapse">
          <thead>
            <tr className="bg-[#F8FAFC] border-b border-[#CBD5E1] text-[11px] text-[#64748B] uppercase">
              <th className="py-2.5 px-3 text-left">IATA</th>
              <th className="py-2.5 px-3 text-left">Carrier Name</th>
              <th className="py-2.5 px-3 text-left">Country</th>
              <th className="py-2.5 px-3 text-right">Status</th>
            </tr>
          </thead>
          <tbody>
            {airlines.map((a) => (
              <tr key={a.id} className="border-b border-[#E2E8F0] last:border-b-0">
                <td className="py-2.5 px-3 font-mono font-bold text-[#0B192C]">{a.iata_code}</td>
                <td className="py-2.5 px-3 font-semibold">{a.name}</td>
                <td className="py-2.5 px-3 text-[#475569]">{a.country}</td>
                <td className="py-2.5 px-3 text-right">
                  <button
                    type="button"
                    onClick={() => toggleActive(a)}
                    className={`px-2 py-0.5 rounded border text-[11px] font-semibold uppercase cursor-pointer ${
                      a.is_active
                        ? 'bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]'
                        : 'bg-[#F1F5F9] text-[#475569] border-[#CBD5E1]'
                    }`}
                  >
                    {a.is_active ? 'Active' : 'Disabled'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
