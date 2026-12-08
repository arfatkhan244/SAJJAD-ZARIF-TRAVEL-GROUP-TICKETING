interface CapacityMeterProps {
  available: number;
  total: number;
}

export function CapacityMeter({ available, total }: CapacityMeterProps) {
  const safeTotal = Math.max(1, total);
  const pct = Math.min(100, Math.max(0, Math.round((available / safeTotal) * 100)));
  const barColor = available === 0 ? 'bg-[#D42026]' : available <= 10 ? 'bg-[#F59E0B]' : 'bg-[#009DC5]';

  return (
    <div className="min-w-[112px]">
      <div className="flex items-center justify-between text-[11px] font-mono font-semibold tabular-nums text-[#0B192C] mb-1">
        <span>
          {available}/{total} SEATS
        </span>
        <span className="text-[#64748B]">{pct}%</span>
      </div>
      <div className="h-1.5 w-full bg-[#F1F5F9] rounded-sm overflow-hidden border border-[#E2E8F0]">
        <div className={`h-full ${barColor}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
