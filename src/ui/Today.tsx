import { useMemo, useState } from 'react';
import { Bookmark, CalendarArrowRight, Check, ChevronLeft, ChevronRight, Flag, Timer, Undo2 } from 'lucide-react';
import type { AppData } from '../data/useAppData';
import { closingCredit, countsDeliveries, estimateDelivery, isActiveOn, suggestMinutes, type Slice } from '../domain/planner';
import {
  addDays,
  endOfWeek,
  formatDuration,
  formatLongDate,
  todayISO,
  weekday,
  WEEKDAY_NAMES,
} from '../domain/dates';
import type { Group, LogEntry, Task } from '../domain/types';
import { addDelivery, addLog, answerSuggestion, clearDayMinutes, closeDay, completeTask, setDayMinutes, setTaskNote, skipDay, undoDay, unskipDay } from '../data/actions';
import { planFor } from '../data/planFor';
import { startTimer, useTimer } from '../data/timer';
import { catStyle, explainSlice } from './labels';
import { Groove } from './Groove';
import { HoursInput } from './HoursInput';

interface Props {
  data: AppData;
  onOpenActivities: () => void;
}

export function Today({ data, onOpenActivities }: Props) {
  const today = todayISO();
  const [date, setDate] = useState(today);

  const override = data.days.find((d) => d.date === date);

  const skipped = useMemo(
    () => new Set(data.skips.filter((s) => s.date === date).map((s) => s.taskId)),
    [data.skips, date],
  );

  const plan = useMemo(() => planFor(data, date), [data, date]);
  const { available } = plan;

  const tasks = useMemo(() => new Map(data.tasks.map((t) => [t.id, t])), [data.tasks]);
  const groups = useMemo(() => new Map(data.groups.map((g) => [g.id, g])), [data.groups]);
  const loggedToday = useMemo(() => {
    const m = new Map<string, number>();
    for (const l of data.logs) if (l.date === date) m.set(l.taskId, (m.get(l.taskId) ?? 0) + l.minutes);
    return m;
  }, [data.logs, date]);

  const closed = useMemo(
    () => new Set(data.logs.filter((l) => l.date === date && l.closed).map((l) => l.taskId)),
    [data.logs, date],
  );

  // Quanto de cada fatia já foi feito. Nas entregas conta a quantidade, não os minutos gastos.
  const progress = useMemo(() => {
    const m = new Map(loggedToday);
    for (const s of plan.slices) {
      if (!s.delivery) continue;
      const count = data.logs.filter((l) => l.taskId === s.taskId && l.delivery && l.date === date).length;
      m.set(s.taskId, Math.min(count, s.delivery.units) * s.delivery.estimate);
    }
    for (const s of plan.slices) if (closed.has(s.taskId)) m.set(s.taskId, s.minutes);
    return m;
  }, [loggedToday, plan.slices, data.logs, date, closed]);

  // Tempo gasto no dia e, nas fatias terminadas, a diferença para o previsto.
  const spentTotal = [...loggedToday.values()].reduce((a, m) => a + m, 0);
  const expected = useMemo(() => {
    const m = new Map<string, number>();
    for (const s of plan.slices) {
      const task = tasks.get(s.taskId);
      // Nas entregas, a estimativa de antes do dia: a de hoje já inclui o que foi medido hoje.
      m.set(
        s.taskId,
        s.delivery && task ? s.delivery.units * estimateDelivery(task, data.logs, addDays(date, -1)) : s.minutes,
      );
    }
    return m;
  }, [plan.slices, tasks, data.logs, date]);
  const balance = plan.slices
    .filter((s) => (progress.get(s.taskId) ?? 0) >= s.minutes)
    .reduce((acc, s) => acc + (loggedToday.get(s.taskId) ?? 0) - expected.get(s.taskId)!, 0);

  const ordered = useMemo(() => {
    const isDone = (s: Slice) => (progress.get(s.taskId) ?? 0) >= s.minutes;
    const key = (s: Slice) => {
      const t = tasks.get(s.taskId);
      return `${groups.get(t?.groupId ?? '')?.name ?? ''} ${t?.title ?? ''}`;
    };
    return [...plan.slices].sort(
      (a, b) => Number(isDone(a)) - Number(isDone(b)) || key(a).localeCompare(key(b), 'pt-BR'),
    );
  }, [plan.slices, progress, tasks, groups]);

  const inPlan = new Set(plan.slices.map((s) => s.taskId));
  const offPlan = [...loggedToday.entries()].filter(([id]) => !inPlan.has(id) && tasks.has(id));
  const loggableTasks = data.tasks.filter((t) => isActiveOn(t, date));
  const skippedTasks = data.tasks.filter((t) => skipped.has(t.id) && isActiveOn(t, date));

  if (data.tasks.length === 0) {
    return (
      <section className="empty raised">
        <h2>Nada para dividir ainda</h2>
        <p>Cadastre as atividades que disputam o seu tempo, e o plano de hoje aparece aqui.</p>
        <button className="btn primary" onClick={onOpenActivities}>
          Cadastrar atividades
        </button>
      </section>
    );
  }

  return (
    <div className="stack">
      <div className="day-nav">
        <button className="icon-btn" onClick={() => setDate(addDays(date, -1))} aria-label="Dia anterior">
          <ChevronLeft size={18} />
        </button>
        <h2 className="day-title">{date === today ? `Hoje, ${formatLongDate(date)}` : formatLongDate(date)}</h2>
        <button className="icon-btn" onClick={() => setDate(addDays(date, 1))} aria-label="Próximo dia">
          <ChevronRight size={18} />
        </button>
        {date !== today && (
          <button className="btn ghost small" onClick={() => setDate(today)}>
            Voltar para hoje
          </button>
        )}
      </div>

      {date > today && (
        <p className="note">Prévia: considera que nada do que falta até lá será feito.</p>
      )}

      <section className="raised window-card">
        <div className="window-row">
          <div className="window-fields">
            <label>
              Horas livres
              <HoursInput key={date} minutes={available} onChange={(m) => setDayMinutes(date, m)} />
            </label>
          </div>
          <dl className="day-stats">
            <div>
              <dt>Livres</dt>
              <dd className="num">{formatDuration(available)}</dd>
            </div>
            <div>
              <dt>Atividades</dt>
              <dd className="num">{formatDuration(plan.planned)}</dd>
            </div>
            <div className={toneOf(balance)}>
              <dt>Feito</dt>
              <dd className="num">{formatDuration(spentTotal)}</dd>
              {balance !== 0 && (
                <dd className="small-text">
                  {formatDuration(Math.abs(balance))} {balance < 0 ? 'abaixo' : 'acima'} do previsto
                </dd>
              )}
            </div>
          </dl>
        </div>

        <Groove plan={plan} tasks={tasks} groups={groups} loggedToday={progress} />

        <div className="window-foot">
          <span className="muted">
            {override ? 'Tempo só deste dia' : `Tempo padrão de ${WEEKDAY_NAMES[weekday(date)].toLowerCase()}`}
          </span>
          <div className="row-actions">
            {override && (
              <button className="btn ghost small" onClick={() => clearDayMinutes(date)}>
                Usar o padrão
              </button>
            )}
            {available > 0 && (
              <button className="btn ghost small" onClick={() => setDayMinutes(date, 0)}>
                Sem tempo neste dia
              </button>
            )}
          </div>
        </div>

        {plan.overflow > 0 ? (
          <p className="alert danger">
            Atividades somam {formatDuration(plan.mandatoryTotal)}, e passa {formatDuration(plan.overflow)} do
            tempo livre. Aumente as horas ou reduza o tempo de alguma tarefa.
          </p>
        ) : null}
      </section>

      {ordered.length === 0 && (
        <p className="note">Nenhuma fatia para este dia. Tudo em dia, ou não há tempo livre.</p>
      )}

      {[
        {
          title: 'Não pode esperar',
          help: 'Diárias, prazos e o que precisa ser hoje para fechar a semana.',
          slices: ordered.filter((s) => s.mandatory),
        },
        {
          title: 'Com o tempo que sobra',
          help: 'Blocos que ainda podem esperar e o que divide a sobra. Se o tempo apertar, ficam para outro dia.',
          slices: ordered.filter((s) => !s.mandatory),
        },
      ]
        .filter((block) => block.slices.length > 0)
        .map((block) => (
          <section key={block.title} className="slice-block" aria-label={block.title}>
            <header className="block-head">
              <h3 className="block-title">
                {block.title}
                <span className="num muted"> {formatDuration(block.slices.reduce((a, s) => a + s.minutes, 0))}</span>
              </h3>
              <p className="muted small-text">{block.help}</p>
            </header>
            <div className="slice-grid">
              {block.slices.map((s) => {
                const task = tasks.get(s.taskId);
                const group = task ? groups.get(task.groupId) : undefined;
                if (!task || !group) return null;
                return (
                  <SliceCard
                    key={s.taskId}
                    slice={s}
                    task={task}
                    group={group}
                    done={progress.get(s.taskId) ?? 0}
                    spent={loggedToday.get(s.taskId) ?? 0}
                    expected={expected.get(s.taskId) ?? s.minutes}
                    logs={data.logs}
                    date={date}
                  />
                );
              })}
            </div>
          </section>
        ))}

      {skippedTasks.length > 0 && (
        <section className="stack">
          <h3 className="section-title">Hoje não</h3>
          {skippedTasks.map((task) => {
            const group = groups.get(task.groupId);
            return (
              <div key={task.id} className="raised slim-card" style={group ? catStyle(group.color) : undefined}>
                <span className="dot" />
                <div className="grow">
                  {group && <p className="activity-label">{group.name}</p>}
                  <p>{task.title}</p>
                  <p className="muted small-text">{explainSkip(task, date, data.settings.weekStartsOn)}</p>
                </div>
                <button
                  className="icon-btn"
                  onClick={() => unskipDay(task.id, date)}
                  aria-label={`Voltar ${task.title} para o plano`}
                  title="Voltar para o plano"
                >
                  <Undo2 size={16} />
                </button>
              </div>
            );
          })}
        </section>
      )}

      {offPlan.length > 0 && (
        <section className="stack">
          <h3 className="section-title">Também registrado neste dia</h3>
          {offPlan.map(([id, minutes]) => {
            const task = tasks.get(id)!;
            const group = groups.get(task.groupId);
            return (
              <div key={id} className="raised slim-card" style={group ? catStyle(group.color) : undefined}>
                <span className="dot" />
                <div className="grow">
                  {group && <p className="activity-label">{group.name}</p>}
                  <p>{task.title}</p>
                </div>
                <span className="num">{formatDuration(minutes)}</span>
                <button className="icon-btn" onClick={() => undoDay(id, date)} aria-label={`Desfazer registro de ${task.title}`}>
                  <Undo2 size={16} />
                </button>
              </div>
            );
          })}
        </section>
      )}

      {loggableTasks.length > 0 && <ExtraLog tasks={loggableTasks} logs={data.logs} groups={groups} date={date} />}
    </div>
  );
}

interface SliceCardProps {
  slice: Slice;
  task: Task;
  group: Group;
  done: number;
  /** Minutos registrados hoje. */
  spent: number;
  /** Quanto a fatia deveria custar. */
  expected: number;
  logs: LogEntry[];
  date: string;
}

/** Gastar menos que o previsto é verde; mais, vermelho. */
const toneOf = (balance: number) => (balance < 0 ? 'is-under' : balance > 0 ? 'is-over' : '');

function SliceCard({ slice, task, group, done, spent, expected, logs, date }: SliceCardProps) {
  const [amount, setAmount] = useState('');
  const timer = useTimer();
  const left = Math.max(0, slice.minutes - done);
  const finished = left === 0;
  const delivery = slice.delivery;
  // Número da próxima entrega na semana.
  const delivered = delivery ? delivery.total - slice.remaining / delivery.estimate : 0;
  const todayCount = delivery ? logs.filter((l) => l.taskId === task.id && l.delivery && l.date === date).length : 0;
  const suggestion = date === todayISO() ? suggestMinutes(task, logs) : null;
  const canComplete = task.kind === 'deadline' || task.kind === 'once' || task.kind === 'ongoing';

  const register = () => {
    const n = Number(amount);
    if (n > 0) {
      addLog(task.id, date, n);
      setAmount('');
    }
  };

  return (
    <article className={`slice ${finished ? 'pressed' : 'raised'}`} style={catStyle(group.color)}>
      <div className="slice-main">
        <span className="dot" />
        <div className="grow">
          <p className="activity-label">{group.name}</p>
          <h3 className="slice-title">{task.title}</h3>
          <p className="slice-meta">
            {explainSlice(slice, task)}.
            {delivery && !finished && (
              <>
                {' '}
                Entrega {delivered + todayCount + 1} de {delivery.total}, cerca de {formatDuration(delivery.estimate)}
                {delivery.units > 1 ? ` cada (${delivery.units} hoje)` : ''}.
              </>
            )}
          </p>
          <NoteLine task={task} />
        </div>
        <div className="slice-time">
          <span className="num big">{formatDuration(slice.minutes)}</span>
          {(done > 0 || spent > 0) && (
            <span className={`num small-text ${finished ? toneOf(spent - expected) || 'muted' : 'muted'}`}>
              {finished ? `feito ${formatDuration(spent)}` : `faltam ${formatDuration(left)}`}
            </span>
          )}
        </div>
      </div>

      {suggestion && (
        <div className="note suggestion">
          <span className="grow">
            Média das últimas {suggestion.times} vezes: <strong>{formatDuration(suggestion.average)}</strong>. Atualizar
            o tempo da tarefa?
          </span>
          <button className="btn primary small" onClick={() => answerSuggestion(task, date, suggestion.average)}>
            Atualizar
          </button>
          <button className="btn ghost small" onClick={() => answerSuggestion(task, date)}>
            Manter
          </button>
        </div>
      )}

      <div className="slice-actions">
        {delivery && !finished && <DeliveryButton task={task} date={date} estimate={delivery.estimate} />}
        {!delivery && !finished && (
          <button
            className="btn primary small"
            onClick={() =>
              spent > 0 ? closeDay(task.id, date, closingCredit(task, left)) : addLog(task.id, date, left, true)
            }
            title={spent > 0 ? `Terminei: fica em ${formatDuration(spent)}` : `Registra ${formatDuration(left)}`}
          >
            <Check size={16} /> Feito
          </button>
        )}
        {!delivery && (
        <form
          className="inline-form"
          onSubmit={(e) => {
            e.preventDefault();
            register();
          }}
        >
          <label className="sr-only" htmlFor={`amount-${task.id}`}>
            Minutos feitos de {task.title}
          </label>
          <input
            id={`amount-${task.id}`}
            type="number"
            min={1}
            inputMode="numeric"
            placeholder="min"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
          <button className="btn ghost small" type="submit" disabled={!(Number(amount) > 0)}>
            Registrar
          </button>
        </form>
        )}
        {spent > 0 && (
          <button className="btn ghost small" onClick={() => undoDay(task.id, date)}>
            <Undo2 size={16} /> Desfazer
          </button>
        )}
        {!finished && (
          <button
            className="btn ghost small"
            disabled={timer !== null}
            onClick={() => startTimer(task.id, date, delivery ? delivery.estimate : left)}
            title={timer ? 'Já há um cronômetro ligado' : 'Mede o tempo e registra quando parar'}
          >
            <Timer size={16} /> {timer?.taskId === task.id ? 'Cronometrando' : 'Cronômetro'}
          </button>
        )}
        {!finished && (
          <button
            className="btn ghost small"
            onClick={() => skipDay(task.id, date)}
            title={
              task.kind === 'daily' || task.kind === 'ongoing'
                ? 'Tira do plano deste dia e libera o tempo para as outras'
                : 'Tira do plano deste dia; o que falta vai para outro dia'
            }
          >
            <CalendarArrowRight size={16} /> Hoje não
          </button>
        )}
        {canComplete && (
          <button
            className="btn ghost small"
            onClick={() => completeTask(task.id, date)}
            title="Tira a tarefa do plano e libera o tempo para as outras"
          >
            <Flag size={16} /> Concluir {task.kind === 'ongoing' ? 'de vez' : 'tarefa'}
          </button>
        )}
      </div>
    </article>
  );
}

/** "Entreguei": confirma o tempo. Só entra na média se a pessoa mexer no valor. */
function DeliveryButton({ task, date, estimate }: { task: Task; date: string; estimate: number }) {
  const [typed, setTyped] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const value = typed ?? String(estimate);

  if (!open) {
    return (
      <button className="btn primary small" onClick={() => setOpen(true)}>
        <Check size={16} /> Entreguei
      </button>
    );
  }

  return (
    <form
      className="inline-form"
      onSubmit={async (e) => {
        e.preventDefault();
        await addDelivery(task.id, date, Number(value), typed !== null);
        setTyped(null);
        setOpen(false);
      }}
    >
      <label className="sr-only" htmlFor={`delivery-${task.id}`}>
        Quantos minutos levou
      </label>
      <input
        id={`delivery-${task.id}`}
        type="number"
        min={1}
        inputMode="numeric"
        value={value}
        autoFocus
        onFocus={(e) => e.target.select()}
        onChange={(e) => setTyped(e.target.value)}
      />
      <button className="btn primary small" type="submit" disabled={!(Number(value) > 0)}>
        Confirmar
      </button>
      <button
        className="btn ghost small"
        type="button"
        onClick={() => {
          setTyped(null);
          setOpen(false);
        }}
      >
        Cancelar
      </button>
    </form>
  );
}

/** O que acontece com uma tarefa marcada como "hoje não". */
function explainSkip(task: Task, date: string, weekStartsOn: 0 | 1): string {
  switch (task.kind) {
    case 'daily':
      return 'Tempo liberado neste dia. Amanhã ela volta normal.';
    case 'ongoing':
      return 'O tempo foi para as outras. A meta da semana continua.';
    case 'once':
      return 'Volta amanhã.';
    case 'weekly':
      return date === endOfWeek(date, weekStartsOn)
        ? 'Era o último dia da semana: ela fecha sem essa tarefa.'
        : 'Vai para outro dia da semana.';
    case 'interval':
      return 'Vai para outro dia do período. Se era o último, o período fecha sem ela.';
    case 'deadline':
      if (task.dueDate && date > task.dueDate) return 'Volta amanhã.';
      if (task.dueDate === date) return 'O prazo acaba hoje: amanhã ela aparece como atrasada.';
      return task.blockMinutes
        ? 'O bloco vai para outro dia antes do prazo.'
        : 'O que falta se divide pelos próximos dias.';
  }
}

/** "Onde parei": aparece na fatia e se edita ali mesmo. */
function NoteLine({ task }: { task: Task }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(task.note ?? '');

  if (editing) {
    const save = () => {
      setTaskNote(task.id, text);
      setEditing(false);
    };
    return (
      <form
        className="note-edit"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <label className="sr-only" htmlFor={`note-${task.id}`}>
          Onde parei em {task.title}
        </label>
        <input
          id={`note-${task.id}`}
          value={text}
          maxLength={140}
          placeholder="Ex.: capítulo 4, aula 12"
          autoFocus
          onChange={(e) => setText(e.target.value)}
          onBlur={save}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setText(task.note ?? '');
              setEditing(false);
            }
          }}
        />
      </form>
    );
  }

  return (
    <button
      type="button"
      className={`note-line ${task.note ? '' : 'is-empty'}`}
      onClick={() => {
        setText(task.note ?? '');
        setEditing(true);
      }}
      title="Editar onde parei"
    >
      <Bookmark size={14} aria-hidden="true" />
      {task.note ? <span>{task.note}</span> : <span>Anotar onde parei</span>}
    </button>
  );
}

/** Tempo da própria tarefa, para o alarme quando o cronômetro não parte de uma fatia. */
function ownMinutes(task: Task | undefined, logs: LogEntry[], date: string): number | undefined {
  if (!task || task.kind === 'ongoing') return undefined;
  if (countsDeliveries(task)) return estimateDelivery(task, logs, date);
  return task.kind === 'deadline' ? task.blockMinutes : task.minutes;
}

function ExtraLog({
  tasks,
  logs,
  groups,
  date,
}: {
  tasks: Task[];
  logs: LogEntry[];
  groups: Map<string, Group>;
  date: string;
}) {

  const [taskId, setTaskId] = useState('');
  const [amount, setAmount] = useState('');
  const timer = useTimer();
  const selected = tasks.find((t) => t.id === taskId);
  const delivers = !!selected && countsDeliveries(selected);
  const sorted = [...tasks].sort((a, b) =>
    `${groups.get(a.groupId)?.name} ${a.title}`.localeCompare(`${groups.get(b.groupId)?.name} ${b.title}`, 'pt-BR'),
  );

  return (
    <form
      className="raised extra-log"
      onSubmit={(e) => {
        e.preventDefault();
        const n = Number(amount);
        if (taskId && n > 0) {
          if (delivers) addDelivery(taskId, date, n, true);
          else addLog(taskId, date, n);
          setAmount('');
        }
      }}
    >
      <h3 className="section-title">Fez algo fora do plano? Ou quer medir uma tarefa?</h3>
      <div className="extra-fields">
        <label>
          Tarefa
          <select value={taskId} onChange={(e) => setTaskId(e.target.value)}>
            <option value="">Escolha</option>
            {sorted.map((t) => (
              <option key={t.id} value={t.id}>
                {groups.get(t.groupId)?.name}: {t.title}
              </option>
            ))}
          </select>
        </label>
        <label>
          Minutos
          <input type="number" min={1} inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </label>
        <div className="row-actions">
          <button className="btn ghost" type="submit" disabled={!taskId || !(Number(amount) > 0)}>
            {delivers ? 'Entreguei' : 'Registrar'}
          </button>
          <button
            className="btn ghost"
            type="button"
            disabled={!taskId || timer !== null}
            onClick={() => startTimer(taskId, date, ownMinutes(selected, logs, date))}
            title={timer ? 'Já há um cronômetro ligado' : 'Mede quanto tempo a tarefa leva'}
          >
            <Timer size={16} /> Cronometrar
          </button>
        </div>
      </div>
    </form>
  );
}
