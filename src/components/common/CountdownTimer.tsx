import { useEffect, useRef, useState } from 'react';
import { Clock, AlertTriangle } from 'lucide-react';
import { getAuthoritativeNowMs } from '../../lib/api.ts';

interface CountdownTimerProps {
  expiresAt: string;
  status: string;
  variant?: 'compact' | 'full';
  onExpire?: () => void;
}

function getRemainingParts(expiresAtIso: string) {
  const targetMs = new Date(expiresAtIso).getTime();
  const diffMs = Math.max(0, targetMs - getAuthoritativeNowMs());
  const totalSeconds = Math.floor(diffMs / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return { diffMs, days, hours, minutes, seconds };
}

export function CountdownTimer({ expiresAt, status, variant = 'compact', onExpire }: CountdownTimerProps) {
  const [parts, setParts] = useState(() => getRemainingParts(expiresAt));
  const firedExpireRef = useRef(false);

  useEffect(() => {
    firedExpireRef.current = false;
    setParts(getRemainingParts(expiresAt));
    if (status !== 'pending') return;

    const timer = setInterval(() => {
      const next = getRemainingParts(expiresAt);
      setParts(next);
      if (next.diffMs <= 0 && !firedExpireRef.current) {
        firedExpireRef.current = true;
        onExpire?.();
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [expiresAt, status, onExpire]);

  if (status !== 'pending') {
    return <span className="text-xs text-[#64748B] font-mono tabular-nums">—</span>;
  }

  const pad = (n: number) => String(n).padStart(2, '0');
  const isUrgent = parts.diffMs > 0 && parts.diffMs <= 3 * 3600 * 1000;
  const isElapsed = parts.diffMs <= 0;

  if (variant === 'full') {
    return (
      <div
        className={`rounded-lg border p-4 ${
          isElapsed || isUrgent
            ? 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
            : 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]'
        }`}
      >
        <div className="flex items-center gap-2 text-[11px] font-semibold tracking-wider uppercase mb-2">
          {isUrgent || isElapsed ? <AlertTriangle className="w-4 h-4 shrink-0" /> : <Clock className="w-4 h-4 shrink-0" />}
          <span>{isElapsed ? 'BOOKING EXPIRY DEADLINE REACHED' : 'YOUR BOOKING EXPIRES IN'}</span>
        </div>
        <div className="grid grid-cols-4 gap-2 sm:gap-3">
          {[
            { value: pad(parts.days), label: 'DAYS' },
            { value: pad(parts.hours), label: 'HOURS' },
            { value: pad(parts.minutes), label: 'MINUTES' },
            { value: pad(parts.seconds), label: 'SECONDS' },
          ].map((item) => (
            <div
              key={item.label}
              className="bg-white/90 border border-current/15 rounded px-2 py-2 text-center"
            >
              <div className="font-mono text-xl sm:text-2xl font-bold tabular-nums leading-none">
                {item.value}
              </div>
              <div className="text-[10px] font-semibold tracking-wider mt-1 opacity-80">{item.label}</div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded border font-mono text-[11px] font-semibold tabular-nums whitespace-nowrap ${
        isElapsed || isUrgent
          ? 'bg-[#FEF2F2] text-[#991B1B] border-[#FECACA]'
          : 'bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]'
      }`}
    >
      <Clock className="w-3 h-3 shrink-0" />
      {isElapsed
        ? 'EXPIRED (SYNCING)'
        : `${pad(parts.days)}D : ${pad(parts.hours)}H : ${pad(parts.minutes)}M : ${pad(parts.seconds)}S`}
    </span>
  );
}
