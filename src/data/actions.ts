import { db, uid } from './db';
import { adjustableTime } from '../domain/planner';
import type { Group, ISODate, Settings, Task } from '../domain/types';

export async function addLog(taskId: string, date: ISODate, minutes: number, estimated = false) {
  if (!(minutes > 0)) return;
  const at = new Date().toISOString();
  await db.logs.add({ id: uid(), taskId, date, minutes: Math.round(minutes), at, ...(estimated && { estimated }) });
}

/** Encerra a fatia do dia com o que já foi registrado. */
export async function closeDay(taskId: string, date: ISODate, credit: number) {
  const at = new Date().toISOString();
  await db.logs.add({ id: uid(), taskId, date, minutes: 0, at, closed: true, credit });
}

/** Uma entrega concluída. `measured`: o tempo entra na média. */
export async function addDelivery(taskId: string, date: ISODate, minutes: number, measured: boolean) {
  if (!(minutes > 0)) return;
  const at = new Date().toISOString();
  await db.logs.add({ id: uid(), taskId, date, minutes: Math.round(minutes), at, delivery: true, measured });
}

/** Apaga todos os registros de uma tarefa num dia. */
export async function undoDay(taskId: string, date: ISODate) {
  await db.logs.where('taskId').equals(taskId).filter((l) => l.date === date).delete();
}

/** "Hoje não": tira a tarefa do plano só neste dia. */
export async function skipDay(taskId: string, date: ISODate) {
  await db.skips.put({ id: `${taskId}|${date}`, taskId, date });
}

export async function unskipDay(taskId: string, date: ISODate) {
  await db.skips.delete(`${taskId}|${date}`);
}

export async function completeTask(id: string, date: ISODate) {
  await db.tasks.update(id, { completedAt: date });
}

export async function reopenTask(id: string) {
  const task = await db.tasks.get(id);
  if (!task) return;
  const { completedAt: _drop, ...rest } = task;
  await db.tasks.put(rest);
}

/** Pausa a partir de `from`; volta em `until` (ou só quando retomar, se ausente). */
export async function pauseTask(id: string, from: ISODate, until?: ISODate) {
  const task = await db.tasks.get(id);
  if (!task) return;
  const { pausedUntil: _drop, ...rest } = task;
  await db.tasks.put(until ? { ...rest, pausedFrom: from, pausedUntil: until } : { ...rest, pausedFrom: from });
}

export async function resumeTask(id: string) {
  const task = await db.tasks.get(id);
  if (!task) return;
  const { pausedFrom: _a, pausedUntil: _b, ...rest } = task;
  await db.tasks.put(rest);
}

export async function setTaskNote(id: string, note: string) {
  const task = await db.tasks.get(id);
  if (!task) return;
  const { note: _drop, ...rest } = task;
  await db.tasks.put(note.trim() ? { ...rest, note: note.trim() } : rest);
}

/** Ajusta o tempo de uma tarefa (ex.: pelo que o cronômetro mediu). */
export async function updateTaskMinutes(id: string, field: 'minutes' | 'blockMinutes', minutes: number) {
  if (!(minutes > 0)) return;
  await db.tasks.update(id, { [field]: Math.round(minutes) });
}

/**
 * Resposta à sugestão de novo tempo. Aceitando ou não, a média recomeça daqui.
 * Ao aceitar, a fatia já terminada de `date` é encerrada para não reabrir.
 */
export async function answerSuggestion(task: Task, date: ISODate, minutes?: number) {
  const time = adjustableTime(task);
  if (!time) return;
  await db.transaction('rw', db.tasks, db.logs, async () => {
    if (minutes) {
      const today = await db.logs.where('taskId').equals(task.id).filter((l) => l.date === date).toArray();
      const spent = today.reduce((acc, l) => acc + l.minutes, 0);
      if (spent >= time.current && !today.some((l) => l.closed)) await closeDay(task.id, date, 0);
    }
    await db.tasks.update(task.id, {
      suggestFrom: new Date().toISOString(),
      ...(minutes && { [time.field]: minutes }),
    });
  });
}

export async function saveTask(task: Task) {
  await db.tasks.put(task);
}

export async function deleteTask(id: string) {
  await db.transaction('rw', db.tasks, db.logs, db.skips, async () => {
    await db.logs.where('taskId').equals(id).delete();
    await db.skips.where('taskId').equals(id).delete();
    await db.tasks.delete(id);
  });
}

export async function saveGroup(group: Group) {
  await db.groups.put(group);
}

export async function deleteGroup(id: string) {
  await db.transaction('rw', db.groups, db.tasks, db.logs, db.skips, async () => {
    const taskIds = (await db.tasks.where('groupId').equals(id).toArray()).map((t) => t.id);
    if (taskIds.length) {
      await db.logs.where('taskId').anyOf(taskIds).delete();
      await db.skips.where('taskId').anyOf(taskIds).delete();
    }
    await db.tasks.where('groupId').equals(id).delete();
    await db.groups.delete(id);
  });
}

export async function setDayMinutes(date: ISODate, minutes: number) {
  await db.days.put({ date, minutes });
}

export async function clearDayMinutes(date: ISODate) {
  await db.days.delete(date);
}

export async function saveSettings(settings: Settings) {
  await db.settings.put(settings);
}
