import { useLiveQuery } from 'dexie-react-hooks';
import { db, DEFAULT_SETTINGS } from './db';
import type { DayOverride, Group, LogEntry, Settings, Skip, Task } from '../domain/types';

export interface AppData {
  groups: Group[];
  tasks: Task[];
  logs: LogEntry[];
  days: DayOverride[];
  settings: Settings;
  skips: Skip[];
}

/** Lê tudo do IndexedDB e re-renderiza quando algo muda. undefined enquanto carrega. */
export function useAppData(): AppData | undefined {
  return useLiveQuery(async () => {
    const [groups, tasks, logs, days, settings, skips] = await Promise.all([
      db.groups.toArray(),
      db.tasks.toArray(),
      db.logs.toArray(),
      db.days.toArray(),
      db.settings.get('settings'),
      db.skips.toArray(),
    ]);
    groups.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
    return { groups, tasks, logs, days, settings: settings ?? DEFAULT_SETTINGS, skips };
  });
}
