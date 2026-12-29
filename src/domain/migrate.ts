import type { DayOverride, Settings } from './types';

/*
 * Antes o tempo livre era um intervalo "HH:MM" a "HH:MM"; hoje são minutos.
 * Converte dados antigos (do banco ou de um backup) e devolve os novos como estão.
 */

interface OldWindow {
  start: string;
  end: string;
}

type OldSettings = Omit<Settings, 'weekMinutes'> & { weekWindows: OldWindow[] };
type OldDay = OldWindow & { date: string };

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

/** 21:00–00:00 = 180; 22:00–02:00 = 240 (passa da meia-noite); início igual ao fim = 0. */
function windowMinutes({ start, end }: OldWindow): number {
  return (toMinutes(end) - toMinutes(start) + 24 * 60) % (24 * 60);
}

export function migrateSettings(settings: Settings | OldSettings): Settings {
  if (!('weekWindows' in settings)) return settings;
  const { weekWindows, ...rest } = settings;
  return { ...rest, weekMinutes: weekWindows.map(windowMinutes) };
}

export function migrateDay(day: DayOverride | OldDay): DayOverride {
  if (!('start' in day)) return day;
  return { date: day.date, minutes: windowMinutes(day) };
}
