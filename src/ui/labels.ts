import type { CSSProperties } from 'react';
import type { CategoryColor, TaskKind } from '../domain/types';
import type { Slice } from '../domain/planner';
import { formatDuration, formatShortDate } from '../domain/dates';
import type { Task } from '../domain/types';

export const KIND_LABEL: Record<TaskKind, string> = {
  daily: 'Diária',
  weekly: 'Semanal',
  deadline: 'Com prazo',
  ongoing: 'Sobrando tempo',
  once: 'Única',
  interval: 'Periódica',
};

export const KIND_HELP: Record<TaskKind, string> = {
  daily: 'Um tempo todo dia. Se não fizer, não acumula para o dia seguinte.',
  weekly: 'Precisa acontecer na semana. Entra quando sobra espaço e é garantida até domingo.',
  deadline: 'Um total de tempo até uma data. Dividido por igual entre os dias que faltam, ou em blocos inteiros, um por dia, se você definir o tamanho do bloco.',
  ongoing: 'Sem prazo, com meta por semana. Divide o tempo que sobra; quem está mais atrasado recebe mais.',
  once: 'Acontece num dia marcado. Se ficar para trás, continua no plano até ser feita.',
  interval: 'Uma vez a cada tantos dias (regar plantas, limpar o PC). Entra quando sobra espaço e é garantida até o fim do período.',
};

/** Dias da semana na ordem de exibição (segunda primeiro). */
export const WEEKDAY_SHORT: { day: number; label: string }[] = [
  { day: 1, label: 'Seg' },
  { day: 2, label: 'Ter' },
  { day: 3, label: 'Qua' },
  { day: 4, label: 'Qui' },
  { day: 5, label: 'Sex' },
  { day: 6, label: 'Sáb' },
  { day: 0, label: 'Dom' },
];

/** Cores prontas: atalhos no seletor. Qualquer outra cor vale. */
export const PRESET_COLORS: { name: string; key: string; hex: string }[] = [
  { name: 'Azul neon', key: 'azul', hex: '#0080ff' },
  { name: 'Rosa choque', key: 'rosa', hex: '#ff006e' },
  { name: 'Ciano', key: 'ciano', hex: '#00ffff' },
  { name: 'Violeta', key: 'roxo', hex: '#8b5cff' },
  { name: 'Dourado', key: 'dourado', hex: '#ffd700' },
  { name: 'Magenta', key: 'magenta', hex: '#ff10f0' },
];

/** Nomes de cores prontas de versões antigas, levados para o tom neon mais próximo. */
const LEGACY_COLORS: Record<string, string> = {
  lavanda: '#8b5cff',
  menta: '#00ffff',
  pessego: '#ffd700',
  rosa: '#ff006e',
  areia: '#ffd700',
  luar: '#0080ff',
};

/** Converte o nome de uma cor pronta (dados antigos) em hex. */
export function resolveColor(color: CategoryColor): string {
  if (color.startsWith('#')) return color.toLowerCase();
  return PRESET_COLORS.find((p) => p.key === color)?.hex ?? LEGACY_COLORS[color] ?? '#00ffff';
}

/** Texto escuro sobre cores claras, claro sobre cores escuras. */
function inkFor(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const lin = (c: number) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  const lum = 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
  return lum > 0.18 ? '#1a1a2e' : '#f3f0ff';
}

export function catStyle(color: CategoryColor): CSSProperties {
  const hex = resolveColor(color);
  return { ['--cat' as string]: hex, ['--cat-ink' as string]: inkFor(hex) } as CSSProperties;
}

/** Resumo do que a tarefa pede, para a tela de atividades. */
export function describeTask(t: Task): string {
  const d = formatDuration(t.minutes);
  switch (t.kind) {
    case 'daily':
      return `${d} por dia`;
    case 'weekly': {
      const n = Math.max(1, t.timesPerWeek ?? 1);
      if (t.countDeliveries) return `${n} ${n === 1 ? 'entrega' : 'entregas'} por semana, estimativa inicial de ${d}`;
      return n === 1 ? `${d}, 1 vez por semana` : `${d}, ${n} vezes por semana`;
    }
    case 'deadline':
      return `${d} no total, até ${t.dueDate ? formatShortDate(t.dueDate) : '?'}${
        t.blockMinutes ? `, em blocos de ${formatDuration(t.blockMinutes)}` : ''
      }${t.allowedDays?.length ? `, só ${daysText(t.allowedDays)}` : ''}`;
    case 'ongoing':
      return `Meta de ${d} por semana${t.maxPerDay ? `, até ${formatDuration(t.maxPerDay)} por dia` : ''}`;
    case 'once':
      return `${d} em ${t.dueDate ? formatShortDate(t.dueDate) : '?'}`;
    case 'interval':
      return `${d} a cada ${t.everyDays ?? '?'} dias`;
  }
}

function daysText(days: number[]): string {
  return WEEKDAY_SHORT.filter((w) => days.includes(w.day))
    .map((w) => w.label.toLowerCase())
    .join(', ');
}

/** Por que essa fatia está no plano de hoje. */
export function explainSlice(s: Slice, t: Task): string {
  switch (s.reason) {
    case 'daily':
      return 'Todo dia';
    case 'once':
      return s.overdue && t.dueDate ? `Marcada para ${formatShortDate(t.dueDate)}, ainda pendente` : 'Marcada para hoje';
    case 'deadline':
      if (s.overdue) return `O prazo passou; faltam ${formatDuration(s.remaining)}`;
      if (s.daysLeft === 1) return `Último dia; faltam ${formatDuration(s.remaining)}`;
      if (!s.mandatory) return `Faltam ${formatDuration(s.remaining)} em ${s.daysLeft} dias; pode ficar para outro dia`;
      return `Faltam ${formatDuration(s.remaining)} em ${s.daysLeft} dias`;
    case 'weekly':
      return s.mandatory ? 'Precisa ser hoje para fechar a semana' : 'Da semana; pode ficar para outro dia';
    case 'ongoing':
      return `Faltam ${formatDuration(s.remaining)} da meta da semana`;
    case 'interval':
      if (s.mandatory) return `Último dia do período de ${t.everyDays} dias`;
      return `A cada ${t.everyDays} dias; pode ficar para outro dia do período`;
  }
}
