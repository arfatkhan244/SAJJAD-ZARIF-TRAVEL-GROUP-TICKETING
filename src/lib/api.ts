import { auth } from './firebase.ts';
import { dispatchPortalRequest } from '../services/firebasePortal.ts';
import type { TicketDocument } from '../types/portal.ts';

export function getAuthToken(): string | null {
  return null;
}

export function setAuthToken(_token: string | null): void {
  // Firebase Auth manages session tokens internally via browserLocalPersistence
}

export async function getActiveAccessToken(): Promise<string | null> {
  if (auth.currentUser) {
    return auth.currentUser.getIdToken().catch(() => null);
  }
  return null;
}

// Track server-to-client clock offset so expiry countdowns remain strictly server-authoritative
let serverClockOffsetMs = 0;
let lastClockSyncMs = 0;

export function syncServerClock(serverNowIso?: string): void {
  if (!serverNowIso) return;
  const serverMs = new Date(serverNowIso).getTime();
  if (!Number.isNaN(serverMs)) {
    serverClockOffsetMs = serverMs - Date.now();
  }
}

export function getAuthoritativeNowMs(): number {
  return Date.now() + serverClockOffsetMs;
}

async function ensureServerClockSynced(): Promise<void> {
  if (Date.now() - lastClockSyncMs < 60_000) return;
  lastClockSyncMs = Date.now();
  try {
    const res = await fetch('/api/system/time');
    if (res.ok) {
      const data = await res.json();
      if (data?.serverNow) syncServerClock(data.serverNow);
    }
  } catch {
    // Non-blocking fallback to local clock offset
  }
}

export async function apiFetch<T = any>(path: string, options: RequestInit = {}): Promise<T> {
  void ensureServerClockSynced();
  const data = await dispatchPortalRequest<any>(path, options);
  if (data?.serverNow) {
    syncServerClock(data.serverNow);
  }
  return data as T;
}

export function downloadTicketDocument(ticket: TicketDocument): void {
  if (!ticket.download_url) {
    throw new Error('Ticket PDF download URL is not available in Firebase Storage.');
  }
  const link = document.createElement('a');
  link.href = ticket.download_url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.download = ticket.file_name || 'airline-eticket.pdf';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export function formatCurrency(amount: number): string {
  return `PKR ${Number(amount || 0).toLocaleString('en-PK', { maximumFractionDigits: 0 })}`;
}

export function formatDateShort(isoOrDate: string | null | undefined): string {
  if (!isoOrDate) return '—';
  const d = new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) return isoOrDate;
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
