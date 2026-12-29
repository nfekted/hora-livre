import { describe, expect, it } from 'vitest';
import { buildPlan, closingCredit, distribute, planBlocks, suggestMinutes } from './planner';
import { migrateDay, migrateSettings } from './migrate';
import type { LogEntry, Task } from './types';

// Semana de referência: seg 2026-12-07 ... dom 2026-12-13.
const MON = '2026-12-07';
const WED = '2026-12-09';
const SAT = '2026-12-12';
const SUN = '2026-12-13';

let seq = 0;
function task(partial: Partial<Task> & Pick<Task, 'kind' | 'minutes'>): Task {
  seq += 1;
  return { id: `t${seq}`, groupId: 'g', title: `Tarefa ${seq}`, startDate: '2026-12-01', ...partial };
}
function log(taskId: string, date: string, minutes: number): LogEntry {
  return { id: `${taskId}-${date}-${minutes}`, taskId, date, minutes, at: date };
}
const minutesOf = (plan: ReturnType<typeof buildPlan>, id: string) =>
  plan.slices.find((s) => s.taskId === id)?.minutes ?? 0;

describe('migração dos intervalos para horas', () => {
  it('converte janelas normais e que passam da meia-noite', () => {
    const day = (start: string, end: string) => migrateDay({ date: MON, start, end }).minutes;
    expect(day('21:00', '00:00')).toBe(180);
    expect(day('08:00', '20:00')).toBe(720);
    expect(day('22:00', '02:00')).toBe(240);
    expect(day('00:00', '00:00')).toBe(0);
  });

  it('converte os ajustes e não mexe no que já está no formato novo', () => {
    const old = { id: 'settings' as const, weekStartsOn: 1 as const, weekWindows: [{ start: '21:00', end: '00:00' }] };
    const migrated = migrateSettings(old);
    expect(migrated).toEqual({ id: 'settings', weekStartsOn: 1, weekMinutes: [180] });
    expect(migrateSettings(migrated)).toEqual(migrated);
    expect(migrateDay({ date: MON, minutes: 90 })).toEqual({ date: MON, minutes: 90 });
  });
});

describe('diárias', () => {
  it('reserva o tempo todo dia, sem acumular o que não foi feito', () => {
    const daily = task({ kind: 'daily', minutes: 10 });
    const plan = buildPlan({ date: WED, available: 180, tasks: [daily], logs: [] });
    expect(minutesOf(plan, daily.id)).toBe(10);
  });
});

describe('com prazo', () => {
  const event = task({ kind: 'deadline', minutes: 140, startDate: MON, dueDate: '2026-12-20' });

  it('divide por igual entre os dias que faltam', () => {
    const plan = buildPlan({ date: MON, available: 180, tasks: [event], logs: [] });
    expect(minutesOf(plan, event.id)).toBe(10);
  });

  it('dilui nos dias seguintes o que não foi feito', () => {
    // Nada feito seg e ter: na qua faltam 140 em 12 dias.
    const plan = buildPlan({ date: WED, available: 180, tasks: [event], logs: [] });
    expect(minutesOf(plan, event.id)).toBe(12);
  });

  it('registrar hoje não muda a fatia de hoje', () => {
    const plan = buildPlan({ date: MON, available: 180, tasks: [event], logs: [log(event.id, MON, 10)] });
    expect(minutesOf(plan, event.id)).toBe(10);
  });

  it('concluir antes libera o tempo para as contínuas', () => {
    const game = task({ kind: 'ongoing', minutes: 600 });
    const before = buildPlan({ date: WED, available: 60, tasks: [event, game], logs: [] });
    const done = { ...event, completedAt: WED };
    const after = buildPlan({ date: WED, available: 60, tasks: [done, game], logs: [] });
    expect(minutesOf(after, game.id)).toBeGreaterThan(minutesOf(before, game.id));
    expect(minutesOf(after, game.id)).toBe(60);
  });

  it('depois do prazo vira obrigatória com tudo o que falta', () => {
    const late = task({ kind: 'deadline', minutes: 60, startDate: MON, dueDate: '2026-12-08' });
    const plan = buildPlan({ date: WED, available: 180, tasks: [late], logs: [log(late.id, MON, 20)] });
    const s = plan.slices.find((x) => x.taskId === late.id)!;
    expect(s.minutes).toBe(40);
    expect(s.overdue).toBe(true);
  });
});

describe('semanais', () => {
  it('entram no começo da semana se sobrar espaço', () => {
    const weekly = task({ kind: 'weekly', minutes: 15 });
    const plan = buildPlan({ date: MON, available: 60, tasks: [weekly], logs: [] });
    expect(minutesOf(plan, weekly.id)).toBe(15);
    expect(plan.slices[0].mandatory).toBe(false);
  });

  it('esperam se não houver espaço, e no último dia viram obrigatórias', () => {
    const weekly = task({ kind: 'weekly', minutes: 15 });
    const busyMonday = buildPlan({ date: MON, available: 0, tasks: [weekly], logs: [] });
    expect(minutesOf(busyMonday, weekly.id)).toBe(0);

    const sunday = buildPlan({ date: SUN, available: 0, tasks: [weekly], logs: [] });
    expect(minutesOf(sunday, weekly.id)).toBe(15);
    expect(sunday.overflow).toBe(15);
  });

  it('2x por semana: no sábado sem nada feito, uma vez precisa ser hoje', () => {
    const weekly = task({ kind: 'weekly', minutes: 15, timesPerWeek: 2 });
    const plan = buildPlan({ date: SAT, available: 0, tasks: [weekly], logs: [] });
    expect(minutesOf(plan, weekly.id)).toBe(15);
  });

  it('somem depois de feitas na semana', () => {
    const weekly = task({ kind: 'weekly', minutes: 15 });
    const plan = buildPlan({ date: WED, available: 60, tasks: [weekly], logs: [log(weekly.id, MON, 15)] });
    expect(minutesOf(plan, weekly.id)).toBe(0);
  });
});

describe('únicas', () => {
  it('aparecem no dia marcado e continuam se ficarem para trás', () => {
    const haircut = task({ kind: 'once', minutes: 60, dueDate: MON });
    expect(minutesOf(buildPlan({ date: MON, available: 180, tasks: [haircut], logs: [] }), haircut.id)).toBe(60);
    const late = buildPlan({ date: WED, available: 180, tasks: [haircut], logs: [] });
    expect(late.slices[0].overdue).toBe(true);
    expect(minutesOf(buildPlan({ date: WED, available: 180, tasks: [haircut], logs: [log(haircut.id, MON, 60)] }), haircut.id)).toBe(0);
  });
});

describe('contínuas', () => {
  it('dividem a sobra por peso × quanto falta', () => {
    const a = task({ kind: 'ongoing', minutes: 300, weight: 2 });
    const b = task({ kind: 'ongoing', minutes: 300, weight: 1 });
    const plan = buildPlan({ date: MON, available: 120, tasks: [a, b], logs: [] });
    expect(minutesOf(plan, a.id)).toBe(80);
    expect(minutesOf(plan, b.id)).toBe(40);
  });

  it('quem está mais atrasado na semana recebe mais', () => {
    const study = task({ kind: 'ongoing', minutes: 300 });
    const game = task({ kind: 'ongoing', minutes: 300 });
    const logs = [log(study.id, MON, 240)];
    const plan = buildPlan({ date: WED, available: 120, tasks: [study, game], logs });
    expect(minutesOf(plan, game.id)).toBeGreaterThan(minutesOf(plan, study.id));
  });

  it('não recebem mais do que falta na semana', () => {
    const almost = task({ kind: 'ongoing', minutes: 10 });
    const big = task({ kind: 'ongoing', minutes: 500 });
    const plan = buildPlan({ date: MON, available: 600, tasks: [almost, big], logs: [] });
    expect(minutesOf(plan, almost.id)).toBe(10);
    expect(minutesOf(plan, big.id)).toBe(500);
    expect(plan.free).toBe(90);
  });

  it('não recebem fatia menor que a sessão mínima', () => {
    const result = distribute(60, [
      { id: 'a', weight: 3, remaining: 600, minSession: 30 },
      { id: 'b', weight: 1, remaining: 100, minSession: 30 },
    ]);
    expect(result.get('a')).toBe(60);
    expect(result.has('b')).toBe(false);
  });

  it('editar o tempo de uma diária para menos libera minutos para as contínuas', () => {
    const daily = task({ kind: 'daily', minutes: 10 });
    const game = task({ kind: 'ongoing', minutes: 600 });
    const before = buildPlan({ date: MON, available: 60, tasks: [daily, game], logs: [] });
    const after = buildPlan({ date: MON, available: 60, tasks: [{ ...daily, minutes: 5 }, game], logs: [] });
    expect(minutesOf(before, game.id)).toBe(50);
    expect(minutesOf(after, game.id)).toBe(55);
  });
});

describe('blocos', () => {
  it('um bloco por dia enquanto der; obrigatório quando não cabe mais', () => {
    expect(planBlocks(60, 60, 7)).toEqual({ today: 60, mandatory: false });
    expect(planBlocks(60, 60, 1)).toEqual({ today: 60, mandatory: true });
    expect(planBlocks(180, 60, 2)).toEqual({ today: 120, mandatory: true });
  });

  it('o pedaço de um bloco interrompido vira o próximo bloco', () => {
    expect(planBlocks(30, 60, 5)).toEqual({ today: 30, mandatory: false });
    expect(planBlocks(90, 60, 5)).toEqual({ today: 30, mandatory: false });
    expect(planBlocks(90, 60, 1)).toEqual({ today: 90, mandatory: true });
  });

  it('semanal de 1h: fez 30 na segunda, na quarta entra um bloco de 30', () => {
    const cake = task({ kind: 'weekly', minutes: 60 });
    const plan = buildPlan({ date: WED, available: 180, tasks: [cake], logs: [log(cake.id, MON, 30)] });
    expect(minutesOf(plan, cake.id)).toBe(30);
  });

  it('com prazo em blocos: entra um bloco inteiro, sem dividir por dia', () => {
    const course = task({ kind: 'deadline', minutes: 240, startDate: MON, dueDate: SUN, blockMinutes: 60 });
    const plan = buildPlan({ date: MON, available: 180, tasks: [course], logs: [] });
    const s = plan.slices.find((x) => x.taskId === course.id)!;
    expect(s.minutes).toBe(60);
    expect(s.mandatory).toBe(false);
  });

  it('com prazo em blocos: espera se não couber, e aperta perto do prazo', () => {
    const course = task({ kind: 'deadline', minutes: 240, startDate: MON, dueDate: SUN, blockMinutes: 60 });
    expect(minutesOf(buildPlan({ date: MON, available: 30, tasks: [course], logs: [] }), course.id)).toBe(0);
    // Sábado, nada feito: 4 blocos em 2 dias, 3 precisam ser hoje.
    const sat = buildPlan({ date: SAT, available: 60, tasks: [course], logs: [] });
    expect(minutesOf(sat, course.id)).toBe(180);
    expect(sat.overflow).toBe(120);
  });

  it('com prazo sem blocos continua dividindo por igual', () => {
    const course = task({ kind: 'deadline', minutes: 140, startDate: MON, dueDate: '2026-12-20' });
    expect(minutesOf(buildPlan({ date: MON, available: 180, tasks: [course], logs: [] }), course.id)).toBe(10);
  });
});

describe('hoje não', () => {
  it('diária pulada sai do dia e o tempo vai para as contínuas', () => {
    const daily = task({ kind: 'daily', minutes: 20 });
    const game = task({ kind: 'ongoing', minutes: 600 });
    const plan = buildPlan({ date: MON, available: 60, tasks: [daily, game], logs: [], skipped: new Set([daily.id]) });
    expect(minutesOf(plan, daily.id)).toBe(0);
    expect(minutesOf(plan, game.id)).toBe(60);
  });

  it('única pulada volta no dia seguinte', () => {
    const haircut = task({ kind: 'once', minutes: 60, dueDate: MON });
    const skipped = new Set([haircut.id]);
    expect(minutesOf(buildPlan({ date: MON, available: 180, tasks: [haircut], logs: [], skipped }), haircut.id)).toBe(0);
    expect(minutesOf(buildPlan({ date: '2026-12-08', available: 180, tasks: [haircut], logs: [] }), haircut.id)).toBe(60);
  });

  it('com prazo pulada: o que falta se divide pelos dias seguintes', () => {
    const event = task({ kind: 'deadline', minutes: 140, startDate: MON, dueDate: '2026-12-20' });
    const plan = buildPlan({ date: MON, available: 180, tasks: [event], logs: [], skipped: new Set([event.id]) });
    expect(minutesOf(plan, event.id)).toBe(0);
    expect(minutesOf(buildPlan({ date: '2026-12-08', available: 180, tasks: [event], logs: [] }), event.id)).toBe(11);
  });
});

describe('teto por dia nas contínuas', () => {
  it('não passa do teto, e o resto vai para as outras', () => {
    const gacha = task({ kind: 'ongoing', minutes: 600, weight: 3, maxPerDay: 40 });
    const game = task({ kind: 'ongoing', minutes: 600, weight: 1 });
    const plan = buildPlan({ date: MON, available: 180, tasks: [gacha, game], logs: [] });
    expect(minutesOf(plan, gacha.id)).toBe(40);
    expect(minutesOf(plan, game.id)).toBe(140);
  });

  it('se todas batem no teto, o resto fica livre', () => {
    const gacha = task({ kind: 'ongoing', minutes: 600, maxPerDay: 30 });
    const plan = buildPlan({ date: MON, available: 180, tasks: [gacha], logs: [] });
    expect(minutesOf(plan, gacha.id)).toBe(30);
    expect(plan.free).toBe(150);
  });
});

describe('pausa', () => {
  it('sai do plano durante a pausa e volta no dia marcado', () => {
    const course = task({ kind: 'daily', minutes: 30, pausedFrom: MON, pausedUntil: WED });
    expect(minutesOf(buildPlan({ date: MON, available: 180, tasks: [course], logs: [] }), course.id)).toBe(0);
    expect(minutesOf(buildPlan({ date: '2026-12-08', available: 180, tasks: [course], logs: [] }), course.id)).toBe(0);
    expect(minutesOf(buildPlan({ date: WED, available: 180, tasks: [course], logs: [] }), course.id)).toBe(30);
  });

  it('sem data de volta, fica pausada até retomar', () => {
    const course = task({ kind: 'daily', minutes: 30, pausedFrom: MON });
    expect(minutesOf(buildPlan({ date: '2027-03-01', available: 180, tasks: [course], logs: [] }), course.id)).toBe(0);
  });
});

describe('a cada N dias', () => {
  // Começa na segunda; a cada 3 dias: seg-qua, qui-sáb, dom-ter...
  const plants = () => task({ kind: 'interval', minutes: 20, everyDays: 3, startDate: MON });

  it('entra se couber no começo do período', () => {
    const t = plants();
    const plan = buildPlan({ date: MON, available: 60, tasks: [t], logs: [] });
    expect(minutesOf(plan, t.id)).toBe(20);
    expect(plan.slices[0].mandatory).toBe(false);
    expect(minutesOf(buildPlan({ date: MON, available: 0, tasks: [t], logs: [] }), t.id)).toBe(0);
  });

  it('no último dia do período vira obrigatória', () => {
    const t = plants();
    const plan = buildPlan({ date: WED, available: 0, tasks: [t], logs: [] });
    expect(minutesOf(plan, t.id)).toBe(20);
    expect(plan.slices[0].mandatory).toBe(true);
  });

  it('feita no período, só volta no próximo', () => {
    const t = plants();
    const logs = [log(t.id, MON, 20)];
    expect(minutesOf(buildPlan({ date: WED, available: 60, tasks: [t], logs }), t.id)).toBe(0);
    expect(minutesOf(buildPlan({ date: '2026-12-10', available: 60, tasks: [t], logs }), t.id)).toBe(20);
  });
});

describe('prazo em alguns dias da semana', () => {
  // Só sábado e domingo; prazo no domingo da semana seguinte.
  const weekendOnly = () =>
    task({ kind: 'deadline', minutes: 240, startDate: MON, dueDate: '2026-12-20', allowedDays: [6, 0] });

  it('não aparece nos outros dias', () => {
    const t = weekendOnly();
    expect(minutesOf(buildPlan({ date: WED, available: 180, tasks: [t], logs: [] }), t.id)).toBe(0);
  });

  it('divide só entre os dias permitidos', () => {
    const t = weekendOnly();
    // Sábado 12: faltam sáb 12, dom 13, sáb 19, dom 20 = 4 dias.
    expect(minutesOf(buildPlan({ date: SAT, available: 180, tasks: [t], logs: [] }), t.id)).toBe(60);
  });

  it('com blocos, aperta contando só os dias permitidos', () => {
    const t = { ...weekendOnly(), blockMinutes: 120 };
    // Sábado 19: 2 blocos e só 2 dias (sáb 19, dom 20): o primeiro já é obrigatório.
    const plan = buildPlan({ date: '2026-12-19', available: 60, tasks: [t], logs: [] });
    expect(minutesOf(plan, t.id)).toBe(120);
    expect(plan.slices[0].mandatory).toBe(true);
  });
});

describe('janela', () => {
  it('avisa quando as obrigatórias não cabem', () => {
    const a = task({ kind: 'daily', minutes: 40 });
    const b = task({ kind: 'daily', minutes: 30 });
    const plan = buildPlan({ date: MON, available: 60, tasks: [a, b], logs: [] });
    expect(plan.overflow).toBe(10);
    expect(plan.free).toBe(0);
  });

  it('tarefas que ainda não começaram ficam de fora', () => {
    const future = task({ kind: 'daily', minutes: 10, startDate: '2027-01-01' });
    expect(buildPlan({ date: MON, available: 60, tasks: [future], logs: [] }).slices).toHaveLength(0);
  });
});

describe('semanais que contam entregas', () => {
  const posts = task({ kind: 'weekly', minutes: 10, timesPerWeek: 7, countDeliveries: true, startDate: MON });
  const delivery = (date: string, minutes: number, measured = true, at = `${date}-${minutes}`): LogEntry => ({
    id: at,
    taskId: posts.id,
    date,
    minutes,
    at,
    delivery: true,
    measured,
  });
  const sliceOn = (date: string, logs: LogEntry[]) =>
    buildPlan({ date, available: 180, tasks: [posts], logs }).slices.find((s) => s.taskId === posts.id);

  it('usa a estimativa inicial enquanto não há medidas', () => {
    expect(sliceOn(MON, [])?.delivery).toEqual({ units: 1, estimate: 10, total: 7 });
  });

  it('ajusta pela média, inclusive com a entrega de hoje', () => {
    expect(sliceOn(MON, [delivery(MON, 5)])?.minutes).toBe(5);
    expect(sliceOn(WED, [delivery(MON, 5), delivery(WED, 10)])?.delivery?.estimate).toBe(8);
  });

  it('considera só as últimas 7 medidas', () => {
    const logs = [delivery(MON, 100, true, '0'), ...[1, 2, 3, 4, 5, 6, 7].map((n) => delivery(MON, 10, true, `${n}`))];
    expect(sliceOn(MON, logs)?.delivery?.estimate).toBe(10);
  });

  it('conta a entrega não medida sem usá-la na média', () => {
    const logs = [delivery(MON, 5), delivery(MON, 10, false)];
    const s = sliceOn(SUN, logs);
    expect(s?.delivery).toEqual({ units: 5, estimate: 5, total: 7 });
    expect(s?.minutes).toBe(25);
  });

  it('sai do plano quando a meta é cumprida ou passada', () => {
    const logs = Array.from({ length: 10 }, (_, i) => delivery(MON, 10, true, `${i}`));
    expect(sliceOn(WED, logs)).toBeUndefined();
  });
});

describe('encerrar antes do previsto', () => {
  it('cumpre a vez da semanal sem deixar o resto para outro dia', () => {
    const weekly = task({ kind: 'weekly', minutes: 30, timesPerWeek: 2 });
    const logs = [log(weekly.id, MON, 20), { ...log(weekly.id, MON, 0), credit: closingCredit(weekly, 10) }];
    expect(minutesOf(buildPlan({ date: SUN, available: 180, tasks: [weekly], logs }), weekly.id)).toBe(30);
  });

  it('não credita onde a meta é o próprio tempo', () => {
    expect(closingCredit(task({ kind: 'ongoing', minutes: 120 }), 10)).toBe(0);
    expect(closingCredit(task({ kind: 'deadline', minutes: 600 }), 10)).toBe(0);
    expect(closingCredit(task({ kind: 'deadline', minutes: 600, blockMinutes: 60 }), 10)).toBe(10);
  });
});

describe('sugestão de novo tempo', () => {
  const daily = task({ kind: 'daily', minutes: 10 });
  const days = [MON, WED, SAT];

  it('usa a média das vezes terminadas', () => {
    const logs = days.map((d) => log(daily.id, d, 15));
    expect(suggestMinutes(daily, logs)).toEqual({ average: 15, times: 3 });
    expect(suggestMinutes(daily, logs.slice(1))).toBeNull();
  });

  it('conta o que foi encerrado abaixo do tempo, e ignora parciais e não medidos', () => {
    const closed = days.flatMap((d) => [log(daily.id, d, 5), { ...log(daily.id, d, 0), closed: true }]);
    expect(suggestMinutes(daily, closed)?.average).toBe(5);
    expect(suggestMinutes(daily, days.map((d) => log(daily.id, d, 5)))).toBeNull();
    expect(suggestMinutes(daily, days.map((d) => ({ ...log(daily.id, d, 15), estimated: true })))).toBeNull();
  });

  it('recomeça depois de respondida', () => {
    const logs = days.map((d) => log(daily.id, d, 15));
    expect(suggestMinutes({ ...daily, suggestFrom: SUN }, logs)).toBeNull();
  });
});
