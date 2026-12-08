import { useEffect, useState } from 'react';
import { apiFetch, formatCurrency, formatDateTime } from '../../lib/api.ts';
import type { LedgerEntry, PaymentRecord } from '../../types/portal.ts';

export function AgentLedgerView() {
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [summary, setSummary] = useState({
    totalBookedAmount: 0,
    totalPaid: 0,
    outstandingBalance: 0,
    creditLimit: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'ledger' | 'payments'>('ledger');

  useEffect(() => {
    Promise.all([
      apiFetch<{ ledger: LedgerEntry[]; summary: typeof summary }>('/ledger'),
      apiFetch<{ payments: PaymentRecord[] }>('/payments'),
    ])
      .then(([lRes, pRes]) => {
        setLedger(lRes.ledger);
        setSummary(lRes.summary);
        setPayments(pRes.payments);
        setError(null);
      })
      .catch((err: any) => setError(err.message || 'Unable to load agency ledger.'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <div className="h-64 bg-white border border-[#E2E8F0] rounded-lg animate-pulse" />;
  }

  return (
    <div className="space-y-5">
      {error && (
        <div className="p-3 rounded border border-[#FECACA] bg-[#FEF2F2] text-xs text-[#991B1B]">{error}</div>
      )}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E2E8F0] rounded-lg p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">Total Booking Amount</div>
          <div className="mt-1.5 text-xl font-bold font-mono tabular-nums text-[#0B192C]">
            {formatCurrency(summary.totalBookedAmount)}
          </div>
        </div>
        <div className="bg-white border border-[#E2E8F0] rounded-lg p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">Total Paid</div>
          <div className="mt-1.5 text-xl font-bold font-mono tabular-nums text-[#059669]">
            {formatCurrency(summary.totalPaid)}
          </div>
        </div>
        <div className="bg-white border border-[#E2E8F0] rounded-lg p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">Outstanding Balance</div>
          <div className="mt-1.5 text-xl font-bold font-mono tabular-nums text-[#D42026]">
            {formatCurrency(summary.outstandingBalance)}
          </div>
        </div>
        <div className="bg-white border border-[#E2E8F0] rounded-lg p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">Approved Credit Limit</div>
          <div className="mt-1.5 text-xl font-bold font-mono tabular-nums text-[#1E3E62]">
            {formatCurrency(summary.creditLimit)}
          </div>
        </div>
      </div>

      <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
        <div className="px-4 border-b border-[#E2E8F0] flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setActiveTab('ledger')}
              className={`py-3 text-xs font-semibold border-b-2 cursor-pointer ${
                activeTab === 'ledger'
                  ? 'border-[#0B192C] text-[#0B192C]'
                  : 'border-transparent text-[#64748B] hover:text-[#0B192C]'
              }`}
            >
              Statement of Account (Ledger)
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('payments')}
              className={`py-3 text-xs font-semibold border-b-2 cursor-pointer ${
                activeTab === 'payments'
                  ? 'border-[#0B192C] text-[#0B192C]'
                  : 'border-transparent text-[#64748B] hover:text-[#0B192C]'
              }`}
            >
              Payment Receipts ({payments.length})
            </button>
          </div>
          <span className="text-[11px] text-[#64748B]">Read-only verified agency ledger</span>
        </div>

        {activeTab === 'ledger' ? (
          ledger.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#64748B]">No ledger entries recorded yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#CBD5E1] text-[11px] text-[#64748B] uppercase">
                    <th className="py-2.5 px-3 text-left font-semibold">Timestamp</th>
                    <th className="py-2.5 px-3 text-left font-semibold">Booking Ref</th>
                    <th className="py-2.5 px-3 text-left font-semibold">Description</th>
                    <th className="py-2.5 px-3 text-right font-semibold">Debit</th>
                    <th className="py-2.5 px-3 text-right font-semibold">Credit / Adj</th>
                    <th className="py-2.5 px-3 text-right font-semibold">Balance After</th>
                  </tr>
                </thead>
                <tbody>
                  {ledger.map((e) => (
                    <tr key={e.id} className="border-b border-[#E2E8F0] hover:bg-[#F8FAFC]">
                      <td className="py-2.5 px-3 tabular-nums whitespace-nowrap text-[#475569]">
                        {formatDateTime(e.created_at)}
                      </td>
                      <td className="py-2.5 px-3 font-mono font-semibold text-[#0B192C] whitespace-nowrap">
                        {e.booking_reference || '—'}
                      </td>
                      <td className="py-2.5 px-3 text-[#0B192C]">{e.description}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#D42026] whitespace-nowrap">
                        {e.entry_type === 'debit' ? formatCurrency(e.amount) : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#059669] whitespace-nowrap">
                        {e.entry_type !== 'debit' ? formatCurrency(e.amount) : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold tabular-nums text-[#0B192C] whitespace-nowrap">
                        {formatCurrency(e.balance_after)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : payments.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#64748B]">No payment receipts recorded yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#CBD5E1] text-[11px] text-[#64748B] uppercase">
                  <th className="py-2.5 px-3 text-left font-semibold">Payment Date</th>
                  <th className="py-2.5 px-3 text-left font-semibold">Booking Ref</th>
                  <th className="py-2.5 px-3 text-left font-semibold">Method</th>
                  <th className="py-2.5 px-3 text-left font-semibold">Transaction Ref</th>
                  <th className="py-2.5 px-3 text-left font-semibold">Recorded By</th>
                  <th className="py-2.5 px-3 text-right font-semibold">Amount</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((p) => (
                  <tr key={p.id} className="border-b border-[#E2E8F0] hover:bg-[#F8FAFC]">
                    <td className="py-2.5 px-3 tabular-nums whitespace-nowrap">{formatDateTime(p.payment_date)}</td>
                    <td className="py-2.5 px-3 font-mono font-semibold text-[#0B192C]">{p.booking_reference}</td>
                    <td className="py-2.5 px-3">{p.payment_method}</td>
                    <td className="py-2.5 px-3 font-mono">{p.transaction_reference}</td>
                    <td className="py-2.5 px-3 text-[#475569]">{p.recorded_by_name || 'Desk Admin'}</td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold text-[#059669] whitespace-nowrap">
                      {formatCurrency(p.amount)}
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
