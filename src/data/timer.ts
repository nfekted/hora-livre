import { useSyncExternalStore } from 'react';
import type { ISODate } from '../domain/types';

/*
 * Um cronômetro só por vez, guardado no localStorage: continua contando se a
 * página for recarregada ou se trocar de aba.
 */

export interface TimerState {
  taskId: string;
  /** Dia em que o tempo vai ser registrado. */
  date: ISODate;
  /** Quando começou o trecho atual (ms). null = pausado ou parado. */
  startedAt: number | null;
  /** Tempo dos trechos anteriores (ms). */
  accumulatedMs: number;
  /** Parado: o cronômetro terminou e espera você decidir o que fazer. */
  stopped: boolean;
  /** Tempo que dispara o alarme (min). Ausente = tarefa sem tempo definido. */
  targetMinutes?: number;
  /** Alarme ligado. Começa desligado. */
  sound?: boolean;
  registered?: boolean;
  applied?: boolean;
}

const KEY = 'hora-livre:timer';
const listeners = new Set<() => void>();
let cache: TimerState | null = read();

function read(): TimerState | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as TimerState) : null;
  } catch {
    return null;
  }
}

function write(next: TimerState | null) {
  cache = next;
  if (next) localStorage.setItem(KEY, JSON.stringify(next));
  else localStorage.removeItem(KEY);
  listeners.forEach((l) => l());
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key !== KEY) return;
    cache = read();
    listeners.forEach((l) => l());
  });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useTimer(): TimerState | null {
  return useSyncExternalStore(subscribe, () => cache);
}

export function elapsedMs(t: TimerState, now = Date.now()): number {
  return t.accumulatedMs + (t.startedAt !== null ? now - t.startedAt : 0);
}

/** Minutos medidos, arredondados, no mínimo 1. */
export function elapsedMinutes(t: TimerState): number {
  return Math.max(1, Math.round(elapsedMs(t) / 60_000));
}

export function startTimer(taskId: string, date: ISODate, targetMinutes?: number) {
  write({ taskId, date, targetMinutes, startedAt: Date.now(), accumulatedMs: 0, stopped: false });
}

export function toggleSound() {
  if (!cache) return;
  write({ ...cache, sound: !cache.sound });
}

export function pauseTimer() {
  if (!cache || cache.startedAt === null) return;
  write({ ...cache, accumulatedMs: elapsedMs(cache), startedAt: null });
}

export function resumeTimer() {
  if (!cache || cache.startedAt !== null || cache.stopped) return;
  write({ ...cache, startedAt: Date.now() });
}

export function stopTimer() {
  if (!cache) return;
  write({ ...cache, accumulatedMs: elapsedMs(cache), startedAt: null, stopped: true });
}

export function markTimer(patch: Pick<TimerState, 'registered' | 'applied'>) {
  if (!cache) return;
  write({ ...cache, ...patch });
}

export function clearTimer() {
  write(null);
}
