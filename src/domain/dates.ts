import type { ISODate, TimeWindow } from './types';

const DAY_MS = 86_400_000;

const pad = (n: number) => String(n).padStart(2, '0');

export function toISODate(d: Date): ISODate {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function todayISO(): ISODate {
  return toISODate(new Date());
}

/** Aritmética em UTC para não sofrer com horário de verão. */
function toUTC(iso: ISODate): number {
  const [y, m, d] = iso.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

function fromUTC(ms: number): ISODate {
  const t = new Date(ms);
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}

export function addDays(iso: ISODate, n: number): ISODate {
  return fromUTC(toUTC(iso) + n * DAY_MS);
}

/** Quantos dias de `from` até `to` (to - from). */
export function diffDays(from: ISODate, to: ISODate): number {
  return Math.round((toUTC(to) - toUTC(from)) / DAY_MS);
}

/** 0 = domingo ... 6 = sábado. */
export function weekday(iso: ISODate): number {
  return new Date(toUTC(iso)).getUTCDay();
}

export function startOfWeek(iso: ISODate, weekStartsOn: 0 | 1 = 1): ISODate {
  const back = (weekday(iso) - weekStartsOn + 7) % 7;
  return addDays(iso, -back);
}

export function endOfWeek(iso: ISODate, weekStartsOn: 0 | 1 = 1): ISODate {
  return addDays(startOfWeek(iso, weekStartsOn), 6);
}

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

/** Minutos de uma janela. 21:00–00:00 = 180; 22:00–02:00 = 240; igual = 0. */
export function windowMinutes(w: TimeWindow): number {
  const s = toMinutes(w.start);
  const e = toMinutes(w.end);
  if (s === e) return 0;
  return e > s ? e - s : 24 * 60 - s + e;
}

/** 45 → "45 min"; 60 → "1h"; 90 → "1h30". */
export function formatDuration(min: number): string {
  const m = Math.max(0, Math.round(min));
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h}h${pad(r)}` : `${h}h`;
}

export function formatLongDate(iso: ISODate): string {
  return new Date(toUTC(iso)).toLocaleDateString('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  });
}

export function formatShortDate(iso: ISODate): string {
  return new Date(toUTC(iso)).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    timeZone: 'UTC',
  });
}

export const WEEKDAY_NAMES = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
