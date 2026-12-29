import Dexie, { type Table } from 'dexie';
import { migrateDay, migrateSettings } from '../domain/migrate';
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
    // Intervalos "das/às" viraram minutos livres por dia.
    this.version(3).upgrade(async (tx) => {
      await tx.table('settings').toCollection().modify((value, ref) => {
        ref.value = migrateSettings(value);
      });
      await tx.table('days').toCollection().modify((value, ref) => {
        ref.value = migrateDay(value);
      });
    });
  }
}

export const db = new HoraLivreDB();

export const DEFAULT_SETTINGS: Settings = {
  id: 'settings',
  weekStartsOn: 1,
  weekMinutes: Array.from({ length: 7 }, () => 180),
};

export const uid = () => crypto.randomUUID();
