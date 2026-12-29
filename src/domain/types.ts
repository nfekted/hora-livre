/** Data no formato YYYY-MM-DD (sempre no fuso local do usuário). */
export type ISODate = string;

/**
 * - daily:    um tempo todo dia; se não fizer, não acumula.
 * - weekly:   N vezes por semana, cada vez com X minutos; tem que caber até domingo.
 * - deadline: um total de minutos até uma data; dividido por igual entre os dias que faltam,
 *             ou em blocos inteiros se tiver blockMinutes.
 * - ongoing:  sem prazo, com meta semanal; recebe o tempo que sobra.
 * - once:     acontece num dia marcado.
 * - interval: uma vez a cada N dias (períodos contados a partir de startDate).
 */
export type TaskKind = 'daily' | 'weekly' | 'deadline' | 'ongoing' | 'once' | 'interval';

/**
 * Cor da atividade: um hex (#RRGGBB). Atividades antigas podem ter o nome de
 * uma cor pronta ("lavanda", ...); a interface converte na hora de mostrar.
 */
export type CategoryColor = string;

/** Uma atividade que agrupa tarefas. Ex.: "Gacha 1", "Estudo de IA", "Jogos". */
export interface Group {
  id: string;
  name: string;
  color: CategoryColor;
  createdAt: string;
}

export interface Task {
  id: string;
  groupId: string;
  title: string;
  kind: TaskKind;
  /**
   * daily: minutos por dia; weekly e interval: minutos por vez; deadline: total;
   * ongoing: meta semanal; once: duração.
   */
  minutes: number;
  /** weekly: quantas vezes por semana (padrão 1). */
  timesPerWeek?: number;
  /**
   * weekly: conta entregas em vez de minutos. `minutes` é só a estimativa inicial;
   * depois vale a média das últimas entregas medidas.
   */
  countDeliveries?: boolean;
  /** interval: a cada quantos dias. */
  everyDays?: number;
  /** A partir de quando a tarefa vale. */
  startDate: ISODate;
  /** deadline: último dia; once: o dia marcado. */
  dueDate?: ISODate;
  /** ongoing: peso na divisão da sobra (1 baixa, 2 normal, 3 alta). */
  weight?: number;
  /** ongoing: abaixo disso não vale a pena sentar para fazer. */
  minSession?: number;
  /** ongoing: no máximo isto por dia. */
  maxPerDay?: number;
  /** deadline: fazer em blocos inteiros deste tamanho, em vez de dividir por igual. */
  blockMinutes?: number;
  /** deadline: dias da semana em que pode acontecer (0 = domingo). Ausente = todos. */
  allowedDays?: number[];
  /** "Onde parei": nota curta que aparece na fatia. */
  note?: string;
  /** Pausada a partir deste dia... */
  pausedFrom?: ISODate;
  /** ...até este dia (exclusivo: volta nele). Ausente = até retomar. */
  pausedUntil?: ISODate;
  /** Só registros depois deste instante entram na sugestão de novo tempo. */
  suggestFrom?: string;
  /** Dia em que foi concluída/encerrada. A partir desse dia sai do plano. */
  completedAt?: ISODate;
}

/** "Hoje não": a tarefa sai do plano só neste dia. id = `${taskId}|${date}`. */
export interface Skip {
  id: string;
  taskId: string;
  date: ISODate;
}

export interface LogEntry {
  id: string;
  taskId: string;
  date: ISODate;
  minutes: number;
  at: string;
  /** Vale como uma entrega concluída. */
  delivery?: boolean;
  /** O tempo foi medido ou informado: entra na média das entregas. */
  measured?: boolean;
  /** "Feito": a fatia do dia foi encerrada com o tempo já registrado. */
  closed?: boolean;
  /** Tempo previsto lançado pelo "Feito", sem medição: fora da média. */
  estimated?: boolean;
  /** Minutos poupados ao encerrar antes: contam no progresso da tarefa, não no tempo gasto. */
  credit?: number;
}

/** Tempo livre de um dia específico, no lugar do padrão da semana. */
export interface DayOverride {
  date: ISODate;
  minutes: number;
}

export interface Settings {
  id: 'settings';
  /** 0 = domingo, 1 = segunda. */
  weekStartsOn: 0 | 1;
  /** Índice = dia da semana do JS (0 = domingo). */
  weekMinutes: number[];
}
