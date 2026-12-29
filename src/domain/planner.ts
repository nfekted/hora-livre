import { addDays, diffDays, endOfWeek, startOfWeek, weekday } from './dates';
import type { ISODate, LogEntry, Task } from './types';

/*
 * O plano de um dia é calculado a partir do estado no INÍCIO desse dia
 * (registros de dias anteriores). Assim, registrar tempo hoje não muda as
 * fatias de hoje: só mostra o progresso. O que muda o plano na hora é editar
 * uma tarefa, concluir uma tarefa ou mudar a janela do dia.
 *
 * Ordem de reserva:
 *  1. Obrigatórias: diárias, únicas do dia (ou atrasadas), com prazo
 *     (restante ÷ dias que faltam) e semanais que não podem mais esperar.
 *  2. Semanais que podem esperar, se couberem.
 *  3. Contínuas dividem o que sobrou, proporcional a peso × quanto falta na
 *     semana (quem está mais atrasado recebe mais), em blocos de 5 min,
 *     respeitando a sessão mínima.
 *
 * Semanais e "com prazo" em blocos seguem a mesma regra (planBlocks): o tempo
 * é feito em blocos inteiros, um por dia, e só vira obrigatório quando os
 * blocos que faltam não cabem mais nos dias que restam.
 *
 * "Hoje não" (skipped): a tarefa sai do plano só deste dia e o tempo dela
 * fica para as outras. Nos dias seguintes ela volta pelo que ainda falta.
 */

export type SliceReason = 'daily' | 'once' | 'deadline' | 'weekly' | 'ongoing' | 'interval';

export interface Slice {
  taskId: string;
  reason: SliceReason;
  /** Minutos reservados hoje. */
  minutes: number;
  /** Obrigatória: entra mesmo que estoure a janela. */
  mandatory: boolean;
  /** Prazo (ou dia marcado) já passou. */
  overdue: boolean;
  /** Quanto falta no período da tarefa, no início do dia. */
  remaining: number;
  /** Dias que faltam no período, contando hoje (0 se atrasada). */
  daysLeft: number;
  /** Só nas tarefas que contam entregas. */
  delivery?: {
    /** Entregas reservadas para hoje. */
    units: number;
    /** Minutos estimados de cada uma. */
    estimate: number;
    /** Meta da semana. */
    total: number;
  };
}

export interface Plan {
  date: ISODate;
  available: number;
  slices: Slice[];
  /** Soma das obrigatórias. */
  mandatoryTotal: number;
  /** Soma de todas as fatias. */
  planned: number;
  /** Tempo da janela que ficou sem nada. */
  free: number;
  /** Quanto as obrigatórias passam da janela. */
  overflow: number;
}

export interface PlanInput {
  date: ISODate;
  available: number;
  tasks: Task[];
  logs: LogEntry[];
  weekStartsOn?: 0 | 1;
  /** Tarefas marcadas como "hoje não" neste dia. */
  skipped?: ReadonlySet<string>;
}

export const STEP = 5;

export interface BlockPlan {
  /** Minutos para hoje. */
  today: number;
  mandatory: boolean;
}

/**
 * Tempo em blocos inteiros de `block` minutos, no máximo um bloco por dia
 * enquanto der. Se um bloco foi interrompido (fez 30 de 60), o pedaço que
 * sobrou vira o próximo bloco. Vira obrigatório quando os blocos que faltam
 * já não cabem um por dia nos dias que restam (contando hoje).
 */
export function planBlocks(remaining: number, block: number, daysLeft: number): BlockPlan {
  const partial = remaining % block;
  const blocksLeft = Math.ceil(remaining / block);
  const forced = Math.max(0, blocksLeft - Math.max(0, daysLeft - 1));
  if (forced === 0) return { today: partial || block, mandatory: false };
  return { today: Math.min(remaining, (partial || block) + (forced - 1) * block), mandatory: true };
}

export const countsDeliveries = (task: Task) => task.kind === 'weekly' && !!task.countDeliveries;

/** Quantas entregas medidas entram na média. */
const AVERAGE_OF = 7;

/**
 * Tempo estimado de uma entrega: média das últimas medidas até `date`
 * (inclusive: a de hoje já ajusta as que faltam). Sem medidas, o tempo da tarefa.
 */
export function estimateDelivery(task: Task, logs: LogEntry[], date: ISODate): number {
  const last = logs
    .filter((l) => l.taskId === task.id && l.delivery && l.measured && l.date <= date)
    .sort((a, b) => a.date.localeCompare(b.date) || a.at.localeCompare(b.at))
    .slice(-AVERAGE_OF);
  if (last.length === 0) return task.minutes;
  return Math.max(1, Math.round(last.reduce((acc, l) => acc + l.minutes, 0) / last.length));
}

/** Entregas de uma tarefa com data em [from, toExclusive). */
export function deliveriesBetween(logs: LogEntry[], taskId: string, from: ISODate, toExclusive: ISODate): number {
  return logs.filter((l) => l.taskId === taskId && l.delivery && l.date >= from && l.date < toExclusive).length;
}

/** O tempo "por vez" da tarefa, quando dá para ajustar pelo que se mediu. */
export function adjustableTime(task: Task): { field: 'minutes' | 'blockMinutes'; current: number } | null {
  // Quem conta entregas se ajusta sozinho pela média.
  if (countsDeliveries(task) || task.kind === 'ongoing') return null;
  if (task.kind !== 'deadline') return { field: 'minutes', current: task.minutes };
  return task.blockMinutes ? { field: 'blockMinutes', current: task.blockMinutes } : null;
}

/** Quantas vezes feitas são precisas para sugerir um novo tempo. */
const SUGGEST_AFTER = 3;

/**
 * Média das últimas vezes em que a tarefa foi terminada (um dia = uma vez),
 * quando ela se afasta do tempo atual em 20% e pelo menos 2 min. Dias só com
 * registro parcial ou sem medição não contam.
 */
export function suggestMinutes(task: Task, logs: LogEntry[]): { average: number; times: number } | null {
  const time = adjustableTime(task);
  if (!time || task.kind === 'once') return null;
  const days = new Map<ISODate, { minutes: number; closed: boolean; measured: boolean }>();
  for (const l of logs) {
    if (l.taskId !== task.id || (task.suggestFrom && l.at <= task.suggestFrom)) continue;
    const d = days.get(l.date) ?? { minutes: 0, closed: false, measured: false };
    d.minutes += l.minutes;
    d.closed ||= !!l.closed;
    d.measured ||= l.minutes > 0 && !l.estimated;
    days.set(l.date, d);
  }
  const last = [...days.entries()]
    .filter(([, d]) => d.measured && (d.closed || d.minutes >= time.current))
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-AVERAGE_OF);
  if (last.length < SUGGEST_AFTER) return null;
  const average = Math.round(last.reduce((acc, [, d]) => acc + d.minutes, 0) / last.length);
  if (Math.abs(average - time.current) < Math.max(2, time.current * 0.2)) return null;
  return { average, times: last.length };
}

export function isActiveOn(task: Task, date: ISODate): boolean {
  if (task.startDate > date) return false;
  if (task.completedAt && task.completedAt <= date) return false;
  if (isPausedOn(task, date)) return false;
  return true;
}

export function isPausedOn(task: Task, date: ISODate): boolean {
  if (!task.pausedFrom || task.pausedFrom > date) return false;
  return !task.pausedUntil || date < task.pausedUntil;
}

/** Dias de `from` a `to` (inclusive) cujo dia da semana está em `allowed`. */
export function countAllowedDays(from: ISODate, to: ISODate, allowed: readonly number[]): number {
  let n = 0;
  for (let d = from; d <= to; d = addDays(d, 1)) if (allowed.includes(weekday(d))) n++;
  return n;
}

/** Período atual de uma tarefa "a cada N dias": [start, end], contados a partir de startDate. */
export function intervalPeriod(task: Task, date: ISODate): { start: ISODate; end: ISODate } {
  const n = Math.max(1, task.everyDays ?? 1);
  const k = Math.floor(diffDays(task.startDate, date) / n);
  const start = addDays(task.startDate, k * n);
  return { start, end: addDays(start, n - 1) };
}

/** Soma dos registros de uma tarefa com data em [from, toExclusive). from null = desde sempre. */
export function loggedBetween(
  logs: LogEntry[],
  taskId: string,
  from: ISODate | null,
  toExclusive: ISODate,
): number {
  let sum = 0;
  for (const l of logs) {
    if (l.taskId !== taskId) continue;
    if (from !== null && l.date < from) continue;
    if (l.date >= toExclusive) continue;
    sum += l.minutes + (l.credit ?? 0);
  }
  return sum;
}

/**
 * Quanto creditar à tarefa quando a fatia é encerrada faltando `left` minutos.
 * Vale para o que é feito por vez (essa vez está cumprida). Onde a meta é o
 * próprio tempo (contínuas e prazos divididos por dia), o que não foi feito
 * continua faltando.
 */
export function closingCredit(task: Task, left: number): number {
  if (task.kind === 'ongoing' || (task.kind === 'deadline' && !task.blockMinutes)) return 0;
  return left;
}

export function buildPlan({ date, available, tasks, logs, weekStartsOn = 1, skipped }: PlanInput): Plan {
  const weekStart = startOfWeek(date, weekStartsOn);
  const daysLeftInWeek = diffDays(date, endOfWeek(date, weekStartsOn)) + 1;

  const mandatory: Slice[] = [];
  const optional: Slice[] = [];
  const ongoing: Claim[] = [];
  const ongoingInfo = new Map<string, number>();

  for (const task of tasks) {
    if (!isActiveOn(task, date)) continue;
    if (skipped?.has(task.id)) continue;

    switch (task.kind) {
      case 'daily': {
        if (task.minutes > 0) {
          mandatory.push(slice(task, 'daily', task.minutes, true, false, task.minutes, 1));
        }
        break;
      }

      case 'once': {
        if (!task.dueDate || task.dueDate > date) break;
        const remaining = task.minutes - loggedBetween(logs, task.id, null, date);
        if (remaining <= 0) break;
        const overdue = task.dueDate < date;
        mandatory.push(slice(task, 'once', remaining, true, overdue, remaining, overdue ? 0 : 1));
        break;
      }

      case 'deadline': {
        if (!task.dueDate) break;
        const allowed = task.allowedDays?.length ? task.allowedDays : null;
        if (allowed && !allowed.includes(weekday(date))) break;
        const remaining = task.minutes - loggedBetween(logs, task.id, null, date);
        if (remaining <= 0) break;
        if (date > task.dueDate) {
          mandatory.push(slice(task, 'deadline', remaining, true, true, remaining, 0));
        } else {
          const daysLeft = allowed ? countAllowedDays(date, task.dueDate, allowed) : diffDays(date, task.dueDate) + 1;
          const block = task.blockMinutes ?? 0;
          if (block > 0) {
            const p = planBlocks(remaining, block, daysLeft);
            (p.mandatory ? mandatory : optional).push(
              slice(task, 'deadline', p.today, p.mandatory, false, remaining, daysLeft),
            );
          } else {
            const today = Math.ceil(remaining / daysLeft);
            mandatory.push(slice(task, 'deadline', today, true, false, remaining, daysLeft));
          }
        }
        break;
      }

      case 'weekly': {
        const perSession = task.minutes;
        if (perSession <= 0) break;
        if (countsDeliveries(task)) {
          const goal = Math.max(1, task.timesPerWeek ?? 1);
          const missing = goal - deliveriesBetween(logs, task.id, weekStart, date);
          if (missing <= 0) break;
          // Mesma regra dos blocos, contando entregas: uma por dia enquanto der.
          const p = planBlocks(missing, 1, daysLeftInWeek);
          const estimate = estimateDelivery(task, logs, date);
          const s = slice(task, 'weekly', p.today * estimate, p.mandatory, false, missing * estimate, daysLeftInWeek);
          s.delivery = { units: p.today, estimate, total: goal };
          (p.mandatory ? mandatory : optional).push(s);
          break;
        }
        const total = perSession * Math.max(1, task.timesPerWeek ?? 1);
        const remaining = total - loggedBetween(logs, task.id, weekStart, date);
        if (remaining <= 0) break;
        const p = planBlocks(remaining, perSession, daysLeftInWeek);
        (p.mandatory ? mandatory : optional).push(
          slice(task, 'weekly', p.today, p.mandatory, false, remaining, daysLeftInWeek),
        );
        break;
      }

      case 'interval': {
        if (task.minutes <= 0) break;
        const period = intervalPeriod(task, date);
        const remaining = task.minutes - loggedBetween(logs, task.id, period.start, date);
        if (remaining <= 0) break;
        const daysLeft = diffDays(date, period.end) + 1;
        const p = planBlocks(remaining, task.minutes, daysLeft);
        (p.mandatory ? mandatory : optional).push(
          slice(task, 'interval', p.today, p.mandatory, false, remaining, daysLeft),
        );
        break;
      }

      case 'ongoing': {
        const remaining = task.minutes - loggedBetween(logs, task.id, weekStart, date);
        if (remaining <= 0) break;
        ongoing.push({
          id: task.id,
          weight: Math.max(1, task.weight ?? 2),
          remaining,
          minSession: Math.max(0, task.minSession ?? 0),
          maxPerDay: task.maxPerDay && task.maxPerDay > 0 ? task.maxPerDay : undefined,
        });
        ongoingInfo.set(task.id, remaining);
        break;
      }
    }
  }

  const mandatoryTotal = sum(mandatory);
  let left = Math.max(0, available - mandatoryTotal);

  // Blocos que podem esperar (semanais e prazos em blocos): entram se couberem,
  // os com menos dias de folga primeiro, depois os com mais trabalho pendente.
  const blocksToday: Slice[] = [];
  optional.sort((a, b) => a.daysLeft - b.daysLeft || b.remaining - a.remaining);
  for (const s of optional) {
    if (s.minutes <= left) {
      blocksToday.push(s);
      left -= s.minutes;
    }
  }

  const ongoingSlices: Slice[] = [];
  for (const [taskId, minutes] of distribute(left, ongoing)) {
    ongoingSlices.push({
      taskId,
      reason: 'ongoing',
      minutes,
      mandatory: false,
      overdue: false,
      remaining: ongoingInfo.get(taskId) ?? minutes,
      daysLeft: daysLeftInWeek,
    });
  }

  const slices = [...mandatory, ...blocksToday, ...ongoingSlices];
  const planned = sum(slices);

  return {
    date,
    available,
    slices,
    mandatoryTotal,
    planned,
    free: Math.max(0, available - planned),
    overflow: Math.max(0, mandatoryTotal - available),
  };
}

function slice(
  task: Task,
  reason: SliceReason,
  minutes: number,
  mandatory: boolean,
  overdue: boolean,
  remaining: number,
  daysLeft: number,
): Slice {
  return { taskId: task.id, reason, minutes, mandatory, overdue, remaining, daysLeft };
}

const sum = (slices: Slice[]) => slices.reduce((acc, s) => acc + s.minutes, 0);

export interface Claim {
  id: string;
  weight: number;
  remaining: number;
  minSession: number;
  /** Teto do dia. Ausente = sem teto. */
  maxPerDay?: number;
}

/**
 * Divide `minutes` entre as contínuas, em blocos de STEP, proporcional a
 * peso × quanto falta. Ninguém recebe mais do que falta nem mais que o teto
 * do dia (o que passa do teto vai para as outras). Se alguém receberia
 * menos que a sessão mínima, sai da divisão (o de menor pontuação primeiro)
 * e o tempo dele vai para os outros.
 */
export function distribute(minutes: number, claims: Claim[]): Map<string, number> {
  const units = Math.floor(minutes / STEP);
  let pool = claims.filter((c) => c.remaining > 0 && c.weight > 0);

  while (pool.length > 0 && units > 0) {
    const scores = pool.map((c) => c.weight * c.remaining);
    const limit = (c: Claim) => Math.min(c.remaining, c.maxPerDay ?? Infinity);
    const caps = pool.map((c) =>
      c.maxPerDay === undefined ? Math.ceil(c.remaining / STEP) : Math.floor(limit(c) / STEP) || Math.ceil(limit(c) / STEP),
    );
    const alloc = waterFill(units, scores, caps);

    let drop = -1;
    pool.forEach((c, i) => {
      const got = Math.min(alloc[i] * STEP, limit(c));
      const needed = Math.min(c.minSession, c.remaining);
      if (got < needed && (drop < 0 || scores[i] < scores[drop])) drop = i;
    });

    if (drop < 0) {
      const result = new Map<string, number>();
      pool.forEach((c, i) => {
        const got = Math.min(alloc[i] * STEP, limit(c));
        if (got > 0) result.set(c.id, got);
      });
      return result;
    }
    pool = pool.filter((_, i) => i !== drop);
  }

  return new Map();
}

/** Divisão proporcional com teto por item; arredonda pelo maior resto. */
function waterFill(units: number, scores: number[], caps: number[]): number[] {
  const n = scores.length;
  const real = new Array<number>(n).fill(0);
  let open = scores.map((_, i) => i).filter((i) => caps[i] > 0 && scores[i] > 0);
  let rest = units;

  while (open.length > 0 && rest > 1e-9) {
    const total = open.reduce((acc, i) => acc + scores[i], 0);
    const saturated = open.filter((i) => (rest * scores[i]) / total >= caps[i]);
    if (saturated.length === 0) {
      for (const i of open) real[i] = (rest * scores[i]) / total;
      rest = 0;
      break;
    }
    for (const i of saturated) {
      real[i] = caps[i];
      rest -= caps[i];
    }
    open = open.filter((i) => !saturated.includes(i));
  }

  const result = real.map(Math.floor);
  let leftover = Math.round(real.reduce((a, b) => a + b, 0)) - result.reduce((a, b) => a + b, 0);
  const byFraction = real
    .map((v, i) => ({ i, frac: v - Math.floor(v) }))
    .sort((a, b) => b.frac - a.frac);
  for (const { i } of byFraction) {
    if (leftover <= 0) break;
    if (result[i] < caps[i]) {
      result[i] += 1;
      leftover -= 1;
    }
  }
  return result;
}
