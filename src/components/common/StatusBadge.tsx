import { CheckCircle2, Clock, AlertTriangle, XCircle, Ticket } from 'lucide-react';
import type { BookingStatus, PaymentStatus, AgencyStatus } from '../../types/portal.ts';

export function BookingStatusBadge({ status }: { status: BookingStatus }) {
  const styles: Record<BookingStatus, { cls: string; label: string; Icon: typeof Clock }> = {
    pending: {
      cls: 'bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]',
      label: 'Pending Hold',
      Icon: Clock,
    },
    confirmed: {
      cls: 'bg-[#EFF6FF] text-[#1E3E62] border-[#BFDBFE]',
      label: 'Confirmed',
      Icon: CheckCircle2,
    },
    ticketed: {
      cls: 'bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]',
      label: 'Ticketed',
      Icon: Ticket,
    },
    expired: {
      cls: 'bg-[#FEF2F2] text-[#991B1B] border-[#FECACA]',
      label: 'Expired',
      Icon: AlertTriangle,
    },
    cancelled: {
      cls: 'bg-[#F1F5F9] text-[#475569] border-[#CBD5E1]',
      label: 'Cancelled',
      Icon: XCircle,
    },
  };

  const cfg = styles[status] || styles.pending;
  const Icon = cfg.Icon;

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded border text-[11px] font-semibold tracking-wide uppercase whitespace-nowrap shrink-0 ${cfg.cls}`}
    >
      <Icon className="w-3 h-3 shrink-0" />
      <span>{cfg.label}</span>
    </span>
  );
}

export function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  const map: Record<PaymentStatus, { cls: string; label: string }> = {
    paid: { cls: 'bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]', label: 'Paid' },
    partially_paid: { cls: 'bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]', label: 'Partially Paid' },
    unpaid: { cls: 'bg-[#FEF2F2] text-[#991B1B] border-[#FECACA]', label: 'Unpaid' },
  };
  const cfg = map[status] || map.unpaid;
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded border text-[11px] font-semibold tracking-wide uppercase whitespace-nowrap shrink-0 ${cfg.cls}`}
    >
      {cfg.label}
    </span>
  );
}

export function AgencyStatusBadge({ status }: { status: AgencyStatus }) {
  const map: Record<AgencyStatus, { cls: string; label: string }> = {
    approved: { cls: 'bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]', label: 'Approved' },
    pending: { cls: 'bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]', label: 'Pending Approval' },
    suspended: { cls: 'bg-[#FEF2F2] text-[#991B1B] border-[#FECACA]', label: 'Suspended' },
    rejected: { cls: 'bg-[#F1F5F9] text-[#475569] border-[#CBD5E1]', label: 'Rejected' },
  };
  const cfg = map[status] || map.pending;
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded border text-[11px] font-semibold tracking-wide uppercase whitespace-nowrap shrink-0 ${cfg.cls}`}
    >
      {cfg.label}
    </span>
  );
}
