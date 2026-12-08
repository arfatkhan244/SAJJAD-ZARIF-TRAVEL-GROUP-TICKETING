import { useEffect, useState, type FormEvent } from 'react';
import { Download, CheckCircle2, FileDown, Shield, AlertTriangle } from 'lucide-react';
import { apiFetch, formatCurrency, formatDateTime, downloadTicketDocument } from '../../lib/api.ts';
import type {
  AgencyAccount,
  LedgerEntry,
  PaymentRecord,
  StaffAccount,
  StaffPermissionKey,
  StaffPermissions,
  TicketDocument,
  UserRole,
} from '../../types/portal.ts';

export function AdminTicketsView() {
  const [tickets, setTickets] = useState<TicketDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{ tickets: TicketDocument[] }>('/admin/tickets')
      .then((res) => {
        setTickets(res.tickets);
        setError(null);
      })
      .catch((err: any) => setError(err.message || 'Unable to load uploaded tickets.'))
      .finally(() => setLoading(false));
  }, []);

  const downloadFile = (t: TicketDocument) => {
    downloadTicketDocument(t);
  };

  return (
    <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
      <div className="px-4 py-3 border-b border-[#E2E8F0]">
        <h2 className="text-base font-bold text-[#0B192C] font-display">Airline-Issued Ticket Management</h2>
        <p className="text-xs text-[#64748B]">
          All uploaded airline e-ticket PDFs associated with bookings. Upload new tickets from any booking&apos;s Manage drawer.
        </p>
      </div>
      {error ? (
        <div className="m-4 p-3 rounded border border-[#FECACA] bg-[#FEF2F2] text-xs text-[#991B1B]">{error}</div>
      ) : loading ? (
        <div className="p-8 text-center text-xs text-[#64748B]">Loading uploaded tickets...</div>
      ) : tickets.length === 0 ? (
        <div className="p-8 text-center text-xs text-[#64748B]">No airline e-ticket PDFs uploaded yet.</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-[#CBD5E1] text-[11px] text-[#64748B] uppercase">
                <th className="py-2.5 px-3 text-left">Booking Ref</th>
                <th className="py-2.5 px-3 text-left">Agency</th>
                <th className="py-2.5 px-3 text-left">Airline PNR</th>
                <th className="py-2.5 px-3 text-left">Flight &amp; Sector</th>
                <th className="py-2.5 px-3 text-left">Document</th>
                <th className="py-2.5 px-3 text-left">Issued At</th>
                <th className="py-2.5 px-3 text-right">Download</th>
              </tr>
            </thead>
            <tbody>
              {tickets.map((t) => (
                <tr key={t.id} className="border-b border-[#E2E8F0] hover:bg-[#F8FAFC]">
                  <td className="py-2.5 px-3 font-mono font-bold text-[#0B192C]">{t.booking_reference}</td>
                  <td className="py-2.5 px-3">{t.agency_name}</td>
                  <td className="py-2.5 px-3 font-mono font-bold text-[#059669]">{t.airline_pnr}</td>
                  <td className="py-2.5 px-3 font-mono">
                    {t.flight_number} ({t.departure_airport}→{t.arrival_airport})
                  </td>
                  <td className="py-2.5 px-3">{t.file_name}</td>
                  <td className="py-2.5 px-3 tabular-nums text-[#64748B]">{formatDateTime(t.issued_at)}</td>
                  <td className="py-2.5 px-3 text-right">
                    <button
                      type="button"
                      onClick={() => downloadFile(t)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#0B192C] text-white font-semibold hover:bg-[#1E3E62] cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      PDF
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function AdminPaymentsAndLedgerView({ mode }: { mode: 'payments' | 'ledger' }) {
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [agencies, setAgencies] = useState<AgencyAccount[]>([]);
  const [selectedAgencyId, setSelectedAgencyId] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState({ totalBookedAmount: 0, totalPaid: 0, outstandingBalance: 0, creditLimit: 0 });

  useEffect(() => {
    apiFetch<{ agencies: AgencyAccount[] }>('/admin/agents')
      .then((res) => setAgencies(res.agencies))
      .catch((err: any) => setError(err.message || 'Unable to load agencies filter.'));
  }, []);

  useEffect(() => {
    const q = selectedAgencyId ? `?agencyId=${selectedAgencyId}` : '';
    setError(null);
    if (mode === 'payments') {
      apiFetch<{ payments: PaymentRecord[] }>(`/payments${q}`)
        .then((res) => setPayments(res.payments))
        .catch((err: any) => setError(err.message || 'Unable to load payments.'));
    } else {
      apiFetch<{ ledger: LedgerEntry[]; summary: typeof summary }>(`/ledger${q}`)
        .then((res) => {
          setLedger(res.ledger);
          setSummary(res.summary);
        })
        .catch((err: any) => setError(err.message || 'Unable to load ledger.'));
    }
  }, [mode, selectedAgencyId]);

  return (
    <div className="space-y-4">
      <div className="bg-white border border-[#E2E8F0] rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-[#0B192C] font-display">
            {mode === 'payments' ? 'Payments & Receipts Registry' : 'Agent Financial Ledger'}
          </h2>
          <p className="text-xs text-[#64748B]">
            {mode === 'payments'
              ? 'All full and partial booking payments recorded by authorized desk personnel.'
              : 'Double-entry style debit/credit statement per travel agency.'}
          </p>
        </div>
        <select
          value={selectedAgencyId}
          onChange={(e) => setSelectedAgencyId(e.target.value)}
          className="h-9 px-3 rounded border border-[#CBD5E1] text-xs bg-white min-w-[240px]"
        >
          <option value="">All Travel Agencies</option>
          {agencies.map((ag) => (
            <option key={ag.id} value={ag.id}>{ag.agency_name}</option>
          ))}
        </select>
      </div>

      {error && <div className="p-3 rounded border border-[#FECACA] bg-[#FEF2F2] text-xs text-[#991B1B]">{error}</div>}

      {mode === 'ledger' && selectedAgencyId && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-[#E2E8F0] rounded-lg p-3.5 text-xs">
            <div className="text-[#64748B] uppercase font-semibold text-[11px]">Booked Volume</div>
            <div className="font-mono font-bold text-lg mt-1">{formatCurrency(summary.totalBookedAmount)}</div>
          </div>
          <div className="bg-white border border-[#E2E8F0] rounded-lg p-3.5 text-xs">
            <div className="text-[#64748B] uppercase font-semibold text-[11px]">Total Paid</div>
            <div className="font-mono font-bold text-lg text-[#059669] mt-1">{formatCurrency(summary.totalPaid)}</div>
          </div>
          <div className="bg-white border border-[#E2E8F0] rounded-lg p-3.5 text-xs">
            <div className="text-[#64748B] uppercase font-semibold text-[11px]">Outstanding</div>
            <div className="font-mono font-bold text-lg text-[#D42026] mt-1">{formatCurrency(summary.outstandingBalance)}</div>
          </div>
          <div className="bg-white border border-[#E2E8F0] rounded-lg p-3.5 text-xs">
            <div className="text-[#64748B] uppercase font-semibold text-[11px]">Credit Limit</div>
            <div className="font-mono font-bold text-lg text-[#1E3E62] mt-1">{formatCurrency(summary.creditLimit)}</div>
          </div>
        </div>
      )}

      <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-x-auto">
        {mode === 'payments' ? (
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-[#CBD5E1] text-[11px] text-[#64748B] uppercase">
                <th className="py-2.5 px-3 text-left">Payment Date</th>
                <th className="py-2.5 px-3 text-left">Agency</th>
                <th className="py-2.5 px-3 text-left">Booking Ref</th>
                <th className="py-2.5 px-3 text-left">Method &amp; Reference</th>
                <th className="py-2.5 px-3 text-left">Recorded By</th>
                <th className="py-2.5 px-3 text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {payments.map((p) => (
                <tr key={p.id} className="border-b border-[#E2E8F0] hover:bg-[#F8FAFC]">
                  <td className="py-2.5 px-3 tabular-nums">{formatDateTime(p.payment_date)}</td>
                  <td className="py-2.5 px-3 font-semibold">{p.agency_name}</td>
                  <td className="py-2.5 px-3 font-mono font-bold">{p.booking_reference}</td>
                  <td className="py-2.5 px-3">
                    {p.payment_method} · <span className="font-mono">{p.transaction_reference}</span>
                  </td>
                  <td className="py-2.5 px-3 text-[#475569]">{p.recorded_by_name}</td>
                  <td className="py-2.5 px-3 text-right font-mono font-bold text-[#059669]">
                    {formatCurrency(p.amount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-[#CBD5E1] text-[11px] text-[#64748B] uppercase">
                <th className="py-2.5 px-3 text-left">Timestamp</th>
                <th className="py-2.5 px-3 text-left">Agency</th>
                <th className="py-2.5 px-3 text-left">Booking Ref</th>
                <th className="py-2.5 px-3 text-left">Description</th>
                <th className="py-2.5 px-3 text-right">Debit</th>
                <th className="py-2.5 px-3 text-right">Credit / Adj</th>
                <th className="py-2.5 px-3 text-right">Balance After</th>
              </tr>
            </thead>
            <tbody>
              {ledger.map((l) => (
                <tr key={l.id} className="border-b border-[#E2E8F0] hover:bg-[#F8FAFC]">
                  <td className="py-2.5 px-3 tabular-nums whitespace-nowrap">{formatDateTime(l.created_at)}</td>
                  <td className="py-2.5 px-3 font-semibold">{l.agency_name}</td>
                  <td className="py-2.5 px-3 font-mono">{l.booking_reference || '—'}</td>
                  <td className="py-2.5 px-3">{l.description}</td>
                  <td className="py-2.5 px-3 text-right font-mono text-[#D42026]">
                    {l.entry_type === 'debit' ? formatCurrency(l.amount) : '—'}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono text-[#059669]">
                    {l.entry_type !== 'debit' ? formatCurrency(l.amount) : '—'}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono font-bold">{formatCurrency(l.balance_after)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

export function AdminReportsView() {
  const [data, setData] = useState<{ byCategory: any[]; byAirline: any[]; byAgency: any[] } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<any>('/admin/reports')
      .then((res) => {
        setData(res);
        setError(null);
      })
      .catch((err: any) => setError(err.message || 'Unable to load financial reports.'));
  }, []);

  const exportCsv = () => {
    if (!data) return;
    const rows = [
      ['Agency', 'Status', 'Bookings', 'Total Volume (PKR)', 'Paid (PKR)', 'Outstanding (PKR)'],
      ...data.byAgency.map((r) => [r.agencyName, r.status, r.bookings, r.totalVolume, r.totalPaid, r.outstanding]),
    ];
    const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sajjad-zarif-agency-report-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (error) {
    return <div className="p-4 rounded-lg border border-[#FECACA] bg-[#FEF2F2] text-xs text-[#991B1B]">{error}</div>;
  }

  if (!data) return <div className="h-64 bg-white border border-[#E2E8F0] rounded-lg animate-pulse" />;

  return (
    <div className="space-y-5">
      <div className="bg-white border border-[#E2E8F0] rounded-lg p-4 flex items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-[#0B192C] font-display">Financial &amp; Inventory Reports</h2>
          <p className="text-xs text-[#64748B]">Performance breakdown by group category, carrier, and travel agency.</p>
        </div>
        <button
          type="button"
          onClick={exportCsv}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-[#0B192C] text-white text-xs font-semibold hover:bg-[#1E3E62] cursor-pointer"
        >
          <FileDown className="w-3.5 h-3.5" />
          Export Agency CSV
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-[#E2E8F0] text-sm font-bold font-display">By Group Category</div>
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-[#CBD5E1] text-[11px] text-[#64748B] uppercase">
                <th className="py-2 px-3 text-left">Category</th>
                <th className="py-2 px-3 text-right">Bookings</th>
                <th className="py-2 px-3 text-right">Seats Sold</th>
                <th className="py-2 px-3 text-right">Gross Volume</th>
              </tr>
            </thead>
            <tbody>
              {data.byCategory.map((c) => (
                <tr key={c.category} className="border-b border-[#E2E8F0] last:border-b-0">
                  <td className="py-2 px-3 font-semibold">{c.category}</td>
                  <td className="py-2 px-3 text-right font-mono">{c.bookings}</td>
                  <td className="py-2 px-3 text-right font-mono">{c.seatsSold}</td>
                  <td className="py-2 px-3 text-right font-mono font-bold">{formatCurrency(c.grossRevenue)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-[#E2E8F0] text-sm font-bold font-display">By Airline</div>
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-[#CBD5E1] text-[11px] text-[#64748B] uppercase">
                <th className="py-2 px-3 text-left">Carrier</th>
                <th className="py-2 px-3 text-right">Bookings</th>
                <th className="py-2 px-3 text-right">Seats Sold</th>
                <th className="py-2 px-3 text-right">Gross Volume</th>
              </tr>
            </thead>
            <tbody>
              {data.byAirline.map((a) => (
                <tr key={a.iataCode} className="border-b border-[#E2E8F0] last:border-b-0">
                  <td className="py-2 px-3 font-semibold">{a.iataCode} · {a.airlineName}</td>
                  <td className="py-2 px-3 text-right font-mono">{a.bookings}</td>
                  <td className="py-2 px-3 text-right font-mono">{a.seatsSold}</td>
                  <td className="py-2 px-3 text-right font-mono font-bold">{formatCurrency(a.grossRevenue)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-[#E2E8F0] text-sm font-bold font-display">Agency Revenue &amp; Outstanding Balances</div>
        <table className="w-full text-xs border-collapse">
          <thead>
            <tr className="bg-[#F8FAFC] border-b border-[#CBD5E1] text-[11px] text-[#64748B] uppercase">
              <th className="py-2 px-3 text-left">Agency</th>
              <th className="py-2 px-3 text-left">Status</th>
              <th className="py-2 px-3 text-right">Bookings</th>
              <th className="py-2 px-3 text-right">Total Volume</th>
              <th className="py-2 px-3 text-right">Paid</th>
              <th className="py-2 px-3 text-right">Outstanding</th>
            </tr>
          </thead>
          <tbody>
            {data.byAgency.map((ag) => (
              <tr key={ag.id} className="border-b border-[#E2E8F0] last:border-b-0">
                <td className="py-2.5 px-3 font-semibold">{ag.agencyName}</td>
                <td className="py-2.5 px-3 uppercase">{ag.status}</td>
                <td className="py-2.5 px-3 text-right font-mono">{ag.bookings}</td>
                <td className="py-2.5 px-3 text-right font-mono">{formatCurrency(ag.totalVolume)}</td>
                <td className="py-2.5 px-3 text-right font-mono text-[#059669]">{formatCurrency(ag.totalPaid)}</td>
                <td className="py-2.5 px-3 text-right font-mono font-bold text-[#D42026]">{formatCurrency(ag.outstanding)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const STAFF_PERMISSION_LABELS: Array<{ key: StaffPermissionKey; label: string }> = [
  { key: 'manage_groups', label: 'Manage Groups' },
  { key: 'manage_flights', label: 'Manage Flights' },
  { key: 'manage_airlines', label: 'Manage Airlines' },
  { key: 'manage_agents', label: 'Manage Agents' },
  { key: 'manage_bookings', label: 'Manage Bookings' },
  { key: 'manage_tickets', label: 'Manage Tickets' },
  { key: 'manage_payments', label: 'Manage Payments' },
  { key: 'view_reports', label: 'View Reports' },
  { key: 'manage_settings', label: 'Manage Settings' },
];

export function AdminSettingsView({
  onSaved,
  currentUserRole,
  missingEnvVars: initialMissingEnv = [],
}: {
  onSaved: () => void;
  currentUserRole?: UserRole;
  missingEnvVars?: string[];
}) {
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [firebaseConfigured, setFirebaseConfigured] = useState(true);
  const [missingEnvVars, setMissingEnvVars] = useState<string[]>(initialMissingEnv);
  const [saving, setSaving] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const [staffAccounts, setStaffAccounts] = useState<StaffAccount[]>([]);
  const [promotableUsers, setPromotableUsers] = useState<StaffAccount[]>([]);
  const [selectedPromoteId, setSelectedPromoteId] = useState('');
  const [staffLoading, setStaffLoading] = useState(false);
  const [savingStaffId, setSavingStaffId] = useState<string | null>(null);
  const [staffNotice, setStaffNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    apiFetch<{
      settings: Array<{ key: string; value: string }>;
      firebaseConfigured?: boolean;
      missingEnvVars?: string[];
    }>('/admin/settings')
      .then((res) => {
        const map: Record<string, string> = {};
        for (const s of res.settings) map[s.key] = s.value;
        setSettings(map);
        setFirebaseConfigured(res.firebaseConfigured !== false);
        if (res.missingEnvVars) setMissingEnvVars(res.missingEnvVars);
      })
      .catch((err: any) => setErrMsg(err.message || 'Unable to load portal settings.'));
  }, []);

  const handleSeedStarterInventory = async () => {
    setSeeding(true);
    setMsg(null);
    setErrMsg(null);
    try {
      const res = await apiFetch<{ message: string }>('/admin/seed-starter-inventory', {
        method: 'POST',
      });
      setMsg(res.message);
      onSaved();
    } catch (err: any) {
      setErrMsg(err.message || 'Failed to initialize starter inventory.');
    } finally {
      setSeeding(false);
    }
  };

  const loadStaffDirectory = () => {
    if (currentUserRole !== 'super_admin') return;
    setStaffLoading(true);
    apiFetch<{ staff: StaffAccount[]; promotableUsers?: StaffAccount[] }>('/admin/staff')
      .then((res) => {
        setStaffAccounts(res.staff || []);
        setPromotableUsers(res.promotableUsers || []);
        if (res.promotableUsers?.[0]?.id) {
          setSelectedPromoteId((prev) => prev || res.promotableUsers![0].id);
        } else {
          setSelectedPromoteId('');
        }
      })
      .catch((err: any) => setStaffNotice({ type: 'err', text: err.message || 'Unable to load staff directory.' }))
      .finally(() => setStaffLoading(false));
  };

  useEffect(() => {
    loadStaffDirectory();
  }, [currentUserRole]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    setErrMsg(null);
    try {
      await apiFetch('/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify({ settings }),
      });
      setMsg('Portal configuration saved.');
      onSaved();
    } catch (err: any) {
      setErrMsg(err.message || 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  const toggleStaffPerm = (staffId: string, permKey: StaffPermissionKey) => {
    setStaffAccounts((prev) =>
      prev.map((acc) => {
        if (acc.id !== staffId) return acc;
        return {
          ...acc,
          staff_permissions: {
            ...acc.staff_permissions,
            [permKey]: !acc.staff_permissions?.[permKey],
          } as StaffPermissions,
        };
      })
    );
  };

  const toggleStaffActive = (staffId: string) => {
    setStaffAccounts((prev) =>
      prev.map((acc) => (acc.id === staffId ? { ...acc, is_active: !Boolean(acc.is_active) } : acc))
    );
  };

  const handleSaveStaff = async (acc: StaffAccount) => {
    setSavingStaffId(acc.id);
    setStaffNotice(null);
    try {
      await apiFetch(`/admin/staff/${acc.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          role: 'staff_admin',
          staffPermissions: acc.staff_permissions,
          isActive: Boolean(acc.is_active),
        }),
      });
      setStaffNotice({ type: 'ok', text: `Permissions updated for ${acc.full_name}.` });
    } catch (err: any) {
      setStaffNotice({ type: 'err', text: err.message || 'Failed to update staff permissions.' });
    } finally {
      setSavingStaffId(null);
    }
  };

  const handlePromoteToStaff = async () => {
    if (!selectedPromoteId) return;
    setSavingStaffId(selectedPromoteId);
    setStaffNotice(null);
    try {
      await apiFetch(`/admin/staff/${selectedPromoteId}`, {
        method: 'PATCH',
        body: JSON.stringify({ role: 'staff_admin', isActive: true }),
      });
      setStaffNotice({ type: 'ok', text: 'User promoted to Staff Admin with default desk permissions.' });
      loadStaffDirectory();
    } catch (err: any) {
      setStaffNotice({ type: 'err', text: err.message || 'Failed to promote user.' });
    } finally {
      setSavingStaffId(null);
    }
  };

  const handleDemoteStaff = async (acc: StaffAccount) => {
    setSavingStaffId(acc.id);
    setStaffNotice(null);
    try {
      await apiFetch(`/admin/staff/${acc.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ role: 'agent' }),
      });
      setStaffNotice({ type: 'ok', text: `${acc.full_name} reassigned to standard agent role.` });
      loadStaffDirectory();
    } catch (err: any) {
      setStaffNotice({ type: 'err', text: err.message || 'Failed to reassign user role.' });
    } finally {
      setSavingStaffId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <form onSubmit={handleSave} className="lg:col-span-8 bg-white border border-[#E2E8F0] rounded-lg p-5 space-y-4 text-xs">
          <h2 className="text-base font-bold text-[#0B192C] font-display border-b border-[#E2E8F0] pb-3">
            Portal &amp; Booking Expiry Settings
          </h2>
          {msg && (
            <div className="p-2.5 rounded border border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46] flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" />
              <span>{msg}</span>
            </div>
          )}
          {errMsg && (
            <div className="p-2.5 rounded border border-[#FECACA] bg-[#FEF2F2] text-[#991B1B] flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4" />
              <span>{errMsg}</span>
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-semibold mb-1">Default Pending Booking Expiry (Hours)</label>
              <input
                type="number"
                min={1}
                value={settings.default_expiry_hours || '48'}
                onChange={(e) => setSettings({ ...settings, default_expiry_hours: e.target.value })}
                className="w-full h-9 px-3 rounded border border-[#CBD5E1] font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Expiring Soon Notification Window (Hours)</label>
              <input
                type="number"
                min={1}
                value={settings.expiring_soon_alert_hours || '3'}
                onChange={(e) => setSettings({ ...settings, expiring_soon_alert_hours: e.target.value })}
                className="w-full h-9 px-3 rounded border border-[#CBD5E1] font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Voucher Desk Phone</label>
              <input
                type="text"
                value={settings.company_phone || ''}
                onChange={(e) => setSettings({ ...settings, company_phone: e.target.value })}
                className="w-full h-9 px-3 rounded border border-[#CBD5E1]"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Voucher Desk Email</label>
              <input
                type="email"
                value={settings.company_email || ''}
                onChange={(e) => setSettings({ ...settings, company_email: e.target.value })}
                className="w-full h-9 px-3 rounded border border-[#CBD5E1]"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-semibold mb-1">Office Address on Confirmation Vouchers</label>
              <input
                type="text"
                value={settings.company_address || ''}
                onChange={(e) => setSettings({ ...settings, company_address: e.target.value })}
                className="w-full h-9 px-3 rounded border border-[#CBD5E1]"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-semibold mb-1">Booking Terms &amp; Conditions</label>
              <textarea
                rows={3}
                value={settings.booking_terms || ''}
                onChange={(e) => setSettings({ ...settings, booking_terms: e.target.value })}
                className="w-full p-3 rounded border border-[#CBD5E1]"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2 rounded bg-[#0B192C] text-white font-semibold hover:bg-[#1E3E62] cursor-pointer"
          >
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </form>

        <div className="lg:col-span-4 bg-white border border-[#E2E8F0] rounded-lg p-5 space-y-3 text-xs">
          <h3 className="text-sm font-bold text-[#0B192C] font-display border-b border-[#E2E8F0] pb-3">
            Firebase Database &amp; Storage Integration
          </h3>
          <div className="p-3 rounded border border-[#E2E8F0] bg-[#F8FAFC] space-y-2">
            <div className="font-semibold text-[#0B192C]">
              Active Engine: {firebaseConfigured ? 'Google Firebase (Auth + Firestore + Storage)' : 'Configuration Pending'}
            </div>
            <p className="text-[#065F46] leading-relaxed">
              Connected to Cloud Firestore (atomic seat transactions), Firebase Authentication, hardened security rules,
              and Firebase Storage (<span className="font-mono">tickets/</span>).
            </p>
            {missingEnvVars.length > 0 && (
              <div className="pt-2 border-t border-[#E2E8F0]">
                <div className="font-semibold text-[#92400E] mb-1">Optional Override Env Vars:</div>
                <ul className="space-y-1 font-mono text-[11px] text-[#1E3E62]">
                  {missingEnvVars.map((v) => (
                    <li key={v}>• {v}</li>
                  ))}
                </ul>
              </div>
            )}
            {currentUserRole === 'super_admin' && (
              <div className="pt-2 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  disabled={seeding}
                  onClick={handleSeedStarterInventory}
                  className="w-full py-2 px-3 rounded bg-[#10B981] text-white font-semibold hover:bg-[#059669] disabled:opacity-60 cursor-pointer"
                >
                  {seeding ? 'Initializing Inventory...' : 'Initialize Starter Airlines & Groups (If Empty)'}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {currentUserRole === 'super_admin' && (
        <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden text-xs">
          <div className="px-5 py-3.5 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Shield className="w-4 h-4 text-[#1E3E62]" />
              <div>
                <h3 className="text-sm font-bold text-[#0B192C] font-display">Staff Permissions Control</h3>
                <p className="text-[11px] text-[#64748B]">
                  Super Admin controls granular operational permissions and active access for Staff/Admin accounts.
                </p>
              </div>
            </div>
          </div>

          {staffNotice && (
            <div
              className={`mx-5 mt-4 p-2.5 rounded border flex items-center gap-1.5 ${
                staffNotice.type === 'ok'
                  ? 'border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]'
                  : 'border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]'
              }`}
            >
              {staffNotice.type === 'ok' ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
              <span>{staffNotice.text}</span>
            </div>
          )}

          <div className="p-5 space-y-4">
            {promotableUsers.length > 0 && (
              <div className="p-3.5 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="font-semibold text-[#0B192C]">Assign Staff Admin Role</div>
                  <div className="text-[11px] text-[#64748B]">
                    Promote an existing registered account to Staff Admin and configure desk permissions below.
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={selectedPromoteId}
                    onChange={(e) => setSelectedPromoteId(e.target.value)}
                    className="h-9 px-2.5 rounded border border-[#CBD5E1] bg-white min-w-[240px]"
                  >
                    {promotableUsers.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.full_name} ({u.email})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={!selectedPromoteId || Boolean(savingStaffId)}
                    onClick={handlePromoteToStaff}
                    className="h-9 px-3.5 rounded bg-[#10B981] text-white font-semibold hover:bg-[#059669] disabled:opacity-60 cursor-pointer"
                  >
                    Promote to Staff
                  </button>
                </div>
              </div>
            )}

            {staffLoading ? (
              <div className="text-center py-6 text-[#64748B]">Loading staff accounts...</div>
            ) : staffAccounts.length === 0 ? (
              <div className="text-center py-6 text-[#64748B]">No admin or staff accounts found.</div>
            ) : (
              staffAccounts.map((acc) => (
                <div key={acc.id} className="border border-[#E2E8F0] rounded-lg p-4 space-y-3 bg-[#F8FAFC]">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="font-bold text-[#0B192C] text-sm">
                        {acc.full_name}{' '}
                        <span className="font-mono text-xs font-normal text-[#64748B]">({acc.username})</span>
                      </div>
                      <div className="text-[11px] text-[#64748B]">{acc.email}</div>
                    </div>

                    {acc.role === 'super_admin' ? (
                      <span className="px-2.5 py-1 rounded border border-[#BFDBFE] bg-[#EFF6FF] text-[#1E3E62] text-[11px] font-semibold uppercase">
                        Super Admin · Full Access
                      </span>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2.5">
                        <label className="inline-flex items-center gap-1.5 cursor-pointer font-semibold text-[#0B192C]">
                          <input
                            type="checkbox"
                            checked={Boolean(acc.is_active)}
                            onChange={() => toggleStaffActive(acc.id)}
                            className="rounded border-[#CBD5E1]"
                          />
                          <span>Account Active</span>
                        </label>
                        <button
                          type="button"
                          disabled={savingStaffId === acc.id}
                          onClick={() => handleSaveStaff(acc)}
                          className="px-3.5 py-1.5 rounded bg-[#0B192C] text-white font-semibold hover:bg-[#1E3E62] disabled:opacity-60 cursor-pointer"
                        >
                          {savingStaffId === acc.id ? 'Saving...' : 'Save Permissions'}
                        </button>
                        <button
                          type="button"
                          disabled={savingStaffId === acc.id}
                          onClick={() => handleDemoteStaff(acc)}
                          className="px-2.5 py-1.5 rounded border border-[#FECACA] text-[#D42026] font-semibold hover:bg-[#FEF2F2] disabled:opacity-60 cursor-pointer"
                        >
                          Revoke Staff
                        </button>
                      </div>
                    )}
                  </div>

                  {acc.role === 'staff_admin' && (
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 pt-2 border-t border-[#E2E8F0]">
                      {STAFF_PERMISSION_LABELS.map((perm) => (
                        <label
                          key={perm.key}
                          className="flex items-center gap-2 p-2 rounded bg-white border border-[#E2E8F0] cursor-pointer hover:border-[#1E3E62]"
                        >
                          <input
                            type="checkbox"
                            checked={Boolean(acc.staff_permissions?.[perm.key])}
                            onChange={() => toggleStaffPerm(acc.id, perm.key)}
                            className="rounded border-[#CBD5E1]"
                          />
                          <span className="text-[11px] font-medium text-[#0B192C]">{perm.label}</span>
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
