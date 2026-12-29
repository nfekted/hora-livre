import type { AppData } from './useAppData';
import { buildPlan } from '../domain/planner';
import { weekday } from '../domain/dates';
import type { ISODate } from '../domain/types';

/** O plano de um dia a partir dos dados salvos. */
export function planFor(data: AppData, date: ISODate) {
  const override = data.days.find((d) => d.date === date);
  const available = override?.minutes ?? data.settings.weekMinutes[weekday(date)];
  const skipped = new Set(data.skips.filter((s) => s.date === date).map((s) => s.taskId));
  return buildPlan({
    date,
    available,
    tasks: data.tasks,
    logs: data.logs,
    weekStartsOn: data.settings.weekStartsOn,
    skipped,
  });
}
