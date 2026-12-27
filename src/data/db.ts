import Dexie, { type Table } from 'dexie';
import type { DayOverride, Group, LogEntry, Settings, Skip, Task } from '../domain/types';

export class HoraLivreDB extends Dexie {
  groups!: Table<Group, string>;
  tasks!: Table<Task, string>;
  logs!: Table<LogEntry, string>;
  days!: Table<DayOverride, string>;
  settings!: Table<Settings, string>;
  skips!: Table<Skip, string>;

  constructor() {
    super('hora-livre');
    this.version(1).stores({
      groups: 'id',
      tasks: 'id, groupId',
      logs: 'id, taskId, date',
      days: 'date',
      settings: 'id',
    });
    this.version(2).stores({
      skips: 'id, taskId, date',
    });
  }
}

export const db = new HoraLivreDB();

export const DEFAULT_SETTINGS: Settings = {
  id: 'settings',
  weekStartsOn: 1,
  weekWindows: Array.from({ length: 7 }, () => ({ start: '21:00', end: '00:00' })),
};

export const uid = () => crypto.randomUUID();
