import { db } from './db';
import { migrateDay, migrateSettings } from '../domain/migrate';
import type { DayOverride, Group, LogEntry, Settings, Skip, Task } from '../domain/types';

interface BackupFile {
  app: 'hora-livre';
  version: 1;
  exportedAt: string;
  data: {
    groups: Group[];
    tasks: Task[];
    logs: LogEntry[];
    days: DayOverride[];
    settings: Settings[];
    /** Desde a versão com "hoje não"; backups antigos não têm. */
    skips?: Skip[];
  };
}

export async function exportBackup(): Promise<Blob> {
  const file: BackupFile = {
    app: 'hora-livre',
    version: 1,
    exportedAt: new Date().toISOString(),
    data: {
      groups: await db.groups.toArray(),
      tasks: await db.tasks.toArray(),
      logs: await db.logs.toArray(),
      days: await db.days.toArray(),
      settings: await db.settings.toArray(),
      skips: await db.skips.toArray(),
    },
  };
  return new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' });
}

/** Substitui todos os dados pelos do arquivo. Lança erro com mensagem legível se o arquivo não servir. */
export async function importBackup(text: string) {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('O arquivo não é um JSON válido.');
  }
  const file = parsed as Partial<BackupFile>;
  if (file?.app !== 'hora-livre' || !file.data) {
    throw new Error('Este arquivo não é um backup do Hora Livre.');
  }
  const d = file.data;
  const lists = [d.groups, d.tasks, d.logs, d.days, d.settings];
  if (!lists.every(Array.isArray) || (d.skips !== undefined && !Array.isArray(d.skips))) {
    throw new Error('O backup está incompleto: faltam listas de dados.');
  }

  await db.transaction('rw', [db.groups, db.tasks, db.logs, db.days, db.settings, db.skips], async () => {
    await Promise.all([
      db.groups.clear(),
      db.tasks.clear(),
      db.logs.clear(),
      db.days.clear(),
      db.settings.clear(),
      db.skips.clear(),
    ]);
    await db.groups.bulkAdd(d.groups);
    await db.tasks.bulkAdd(d.tasks);
    await db.logs.bulkAdd(d.logs);
    await db.days.bulkAdd(d.days.map(migrateDay));
    await db.settings.bulkAdd(d.settings.map(migrateSettings));
    await db.skips.bulkAdd(d.skips ?? []);
  });
}
