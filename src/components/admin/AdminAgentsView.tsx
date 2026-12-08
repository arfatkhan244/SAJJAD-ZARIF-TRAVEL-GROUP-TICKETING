import { useEffect, useState, useCallback } from 'react';
import { CheckCircle2, XCircle, Ban, ShieldCheck } from 'lucide-react';
import { apiFetch, formatCurrency, formatDateShort } from '../../lib/api.ts';
import type { AgencyAccount } from '../../types/portal.ts';
import { AgencyStatusBadge } from '../common/StatusBadge.tsx';

export function AdminAgentsView() {
  const [agencies, setAgencies] = useState<AgencyAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editingLimitId, setEditingLimitId] = useState<string | null>(null);
  const [limitValue, setLimitValue] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setError(null);
      const res = await apiFetch<{ agencies: AgencyAccount[] }>('/admin/agents');
      setAgencies(res.agencies);
    } catch (err: any) {
      setError(err.message || 'Unable to load agencies.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const updateStatus = async (id: string, status: string) => {
    setError(null);
    try {
      await apiFetch(`/admin/agents/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await load();
    } catch (err: any) {
      setError(err.message || 'Failed to update agency status.');
    }
  };

  const saveCreditLimit = async (id: string) => {
    setError(null);
    try {
      await apiFetch(`/admin/agents/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ creditLimit: Number(limitValue || 0) }),
      });
      setEditingLimitId(null);
      await load();
    } catch (err: any) {
      setError(err.message || 'Failed to update credit limit.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border border-[#E2E8F0] rounded-lg p-4">
        <h2 className="text-base font-bold text-[#0B192C] font-display">Manage Travel Agencies &amp; Agents</h2>
        <p className="text-xs text-[#64748B]">
          Approve or reject pending registrations, suspend accounts, and assign agency credit limits.
        </p>
      </div>

      {error && <div className="p-3 rounded border border-[#FECACA] bg-[#FEF2F2] text-xs text-[#991B1B]">{error}</div>}

      <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-xs text-[#64748B]">Loading agencies...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#CBD5E1] text-[11px] text-[#64748B] uppercase">
                  <th className="py-2.5 px-3 text-left">Agency &amp; Owner</th>
                  <th className="py-2.5 px-3 text-left">Contacts</th>
                  <th className="py-2.5 px-3 text-left">Status</th>
                  <th className="py-2.5 px-3 text-right">Bookings / Outstanding</th>
                  <th className="py-2.5 px-3 text-right">Credit Limit</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {agencies.map((ag) => (
                  <tr key={ag.id} className="border-b border-[#E2E8F0] hover:bg-[#F8FAFC]">
                    <td className="py-3 px-3">
                      <div className="font-bold text-[#0B192C]">{ag.agency_name}</div>
                      <div className="text-[11px] text-[#475569]">
                        {ag.owner_name} · <span className="font-mono">{ag.username}</span>
                      </div>
                      <div className="text-[11px] text-[#64748B]">Registered {formatDateShort(ag.created_at)}</div>
                    </td>
                    <td className="py-3 px-3">
                      <div>{ag.email}</div>
                      <div className="text-[11px] text-[#64748B]">
                        Ph: {ag.phone} · WA: {ag.whatsapp}
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <AgencyStatusBadge status={ag.status} />
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums">
                      <div>{ag.booking_count} booking(s)</div>
                      <div className="text-[11px] text-[#D42026]">
                        Bal: {formatCurrency(ag.outstanding_balance)}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums">
                      {editingLimitId === ag.id ? (
                        <div className="inline-flex items-center gap-1">
                          <input
                            type="number"
                            value={limitValue}
                            onChange={(e) => setLimitValue(e.target.value)}
                            className="w-28 h-7 px-2 rounded border border-[#1E3E62] text-right"
                          />
                          <button
                            type="button"
                            onClick={() => saveCreditLimit(ag.id)}
                            className="px-2 py-1 rounded bg-[#10B981] text-white text-[11px] font-semibold cursor-pointer"
                          >
                            Save
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingLimitId(ag.id);
                            setLimitValue(String(ag.credit_limit));
                          }}
                          className="text-[#1E3E62] hover:underline font-semibold cursor-pointer"
                        >
                          {formatCurrency(ag.credit_limit)}
                        </button>
                      )}
                    </td>
                    <td className="py-3 px-3 text-right whitespace-nowrap space-x-1">
                      {ag.status !== 'approved' && (
                        <button
                          type="button"
                          onClick={() => updateStatus(ag.id, 'approved')}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#10B981] text-white font-semibold hover:bg-[#059669] cursor-pointer"
                        >
                          <CheckCircle2 className="w-3 h-3" />
                          Approve
                        </button>
                      )}
                      {ag.status === 'pending' && (
                        <button
                          type="button"
                          onClick={() => updateStatus(ag.id, 'rejected')}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#FECACA] text-[#D42026] hover:bg-[#FEF2F2] cursor-pointer"
                        >
                          <XCircle className="w-3 h-3" />
                          Reject
                        </button>
                      )}
                      {ag.status === 'approved' && (
                        <button
                          type="button"
                          onClick={() => updateStatus(ag.id, 'suspended')}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#FDE68A] text-[#92400E] hover:bg-[#FFFBEB] cursor-pointer"
                        >
                          <Ban className="w-3 h-3" />
                          Suspend
                        </button>
                      )}
                      {ag.status === 'suspended' && (
                        <button
                          type="button"
                          onClick={() => updateStatus(ag.id, 'approved')}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#A7F3D0] text-[#065F46] hover:bg-[#ECFDF5] cursor-pointer"
                        >
                          <ShieldCheck className="w-3 h-3" />
                          Activate
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
