import { useState } from 'react';
import type { Task, TaskKind } from '../domain/types';
import { addDays, formatDuration, todayISO } from '../domain/dates';
import { uid } from '../data/db';
import { KIND_HELP, KIND_LABEL, WEEKDAY_SHORT } from './labels';

interface Props {
  groupId: string;
  initial?: Task;
  onSave: (task: Task) => void;
  onCancel: () => void;
}

const KINDS: TaskKind[] = ['daily', 'weekly', 'interval', 'deadline', 'ongoing', 'once'];

const MINUTES_LABEL: Record<TaskKind, string> = {
  daily: 'Minutos por dia',
  weekly: 'Minutos por vez',
  interval: 'Minutos por vez',
  deadline: 'Tempo total (min)',
  ongoing: 'Meta por semana (min)',
  once: 'Duração (min)',
};

const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];

export function TaskForm({ groupId, initial, onSave, onCancel }: Props) {
  const today = todayISO();
  const [title, setTitle] = useState(initial?.title ?? '');
  const [kind, setKind] = useState<TaskKind>(initial?.kind ?? 'daily');
  const [minutes, setMinutes] = useState(String(initial?.minutes ?? ''));
  const [timesPerWeek, setTimesPerWeek] = useState(String(initial?.timesPerWeek ?? 1));
  const [countDeliveries, setCountDeliveries] = useState(initial?.countDeliveries ?? false);
  const [everyDays, setEveryDays] = useState(String(initial?.everyDays ?? 3));
  const [startDate, setStartDate] = useState(initial?.startDate ?? today);
  const [dueDate, setDueDate] = useState(initial?.dueDate ?? addDays(today, 13));
  const [weight, setWeight] = useState(String(initial?.weight ?? 2));
  const [minSession, setMinSession] = useState(String(initial?.minSession ?? 0));
  const [maxPerDay, setMaxPerDay] = useState(initial?.maxPerDay ? String(initial.maxPerDay) : '');
  const [blockMinutes, setBlockMinutes] = useState(initial?.blockMinutes ? String(initial.blockMinutes) : '');
  const [allowedDays, setAllowedDays] = useState<number[]>(initial?.allowedDays?.length ? initial.allowedDays : ALL_DAYS);
  const [note, setNote] = useState(initial?.note ?? '');
  const [error, setError] = useState('');

  const minutesNum = Number(minutes);

  const toggleDay = (day: number) =>
    setAllowedDays((days) => (days.includes(day) ? days.filter((d) => d !== day) : [...days, day]));

  const submit = () => {
    if (!title.trim()) return setError('Dê um nome para a tarefa.');
    if (!(minutesNum > 0)) return setError('O tempo precisa ser maior que zero.');
    if (!startDate) return setError('Escolha quando a tarefa começa.');
    if ((kind === 'deadline' || kind === 'once') && !dueDate) return setError('Escolha a data.');
    if (kind === 'deadline' && dueDate < startDate) return setError('O prazo termina antes de começar.');
    if (kind === 'deadline' && allowedDays.length === 0) return setError('Escolha pelo menos um dia da semana.');
    const blockNum = Math.round(Number(blockMinutes) || 0);
    if (kind === 'deadline' && blockNum < 0) return setError('O bloco não pode ser negativo.');
    const everyNum = Math.round(Number(everyDays) || 0);
    if (kind === 'interval' && everyNum < 2) return setError('Use pelo menos 2 dias. Para todo dia, use Diária.');
    const minNum = Math.max(0, Math.round(Number(minSession) || 0));
    const maxNum = Math.max(0, Math.round(Number(maxPerDay) || 0));
    if (kind === 'ongoing' && maxNum > 0 && maxNum < minNum) {
      return setError('O máximo por dia não pode ser menor que a sessão mínima.');
    }

    const task: Task = {
      id: initial?.id ?? uid(),
      groupId,
      title: title.trim(),
      kind,
      minutes: Math.round(minutesNum),
      startDate: kind === 'once' ? (initial?.startDate ?? today) : startDate,
      ...(initial?.suggestFrom ? { suggestFrom: initial.suggestFrom } : {}),
      ...(initial?.completedAt ? { completedAt: initial.completedAt } : {}),
      ...(initial?.pausedFrom ? { pausedFrom: initial.pausedFrom } : {}),
      ...(initial?.pausedUntil ? { pausedUntil: initial.pausedUntil } : {}),
    };
    if (note.trim()) task.note = note.trim();
    if (kind === 'weekly') task.timesPerWeek = Math.max(1, Math.round(Number(timesPerWeek) || 1));
    if (kind === 'weekly' && countDeliveries) task.countDeliveries = true;
    if (kind === 'interval') task.everyDays = everyNum;
    if (kind === 'deadline' || kind === 'once') task.dueDate = dueDate;
    if (kind === 'deadline' && blockNum > 0) task.blockMinutes = blockNum;
    if (kind === 'deadline' && allowedDays.length < 7) task.allowedDays = [...allowedDays].sort();
    if (kind === 'ongoing') {
      task.weight = Math.min(3, Math.max(1, Number(weight) || 2));
      task.minSession = minNum;
      if (maxNum > 0) task.maxPerDay = maxNum;
    }
    onSave(task);
  };

  return (
    <form
      className="task-form pressed"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <div className="form-grid">
        <h3>{initial ? 'Editar tarefa' : 'Incluir tarefa'}</h3>
        <label className="span-2">
          Nome
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ex.: Ver um episódio, assistir uma aula..." autoFocus />
        </label>

        <fieldset className="span-2 kind-picker">
          <legend>Tipo</legend>
          <div className="segmented">
            {KINDS.map((k) => (
              <button
                key={k}
                type="button"
                className="segment"
                aria-pressed={kind === k}
                onClick={() => setKind(k)}
              >
                {KIND_LABEL[k]}
              </button>
            ))}
          </div>
          <p className="help">{KIND_HELP[kind]}</p>
        </fieldset>

        {kind === 'weekly' && (
          <label className="check-line span-2">
            <input type="checkbox" checked={countDeliveries} onChange={(e) => setCountDeliveries(e.target.checked)} />
            <span>
              Contar por entregas
              <span className="help">
                Cada vez concluída conta como uma, e o tempo se ajusta pela média das últimas 7.
              </span>
            </span>
          </label>
        )}

        <label>
          {kind === 'weekly' && countDeliveries ? 'Estimativa inicial por entrega (min)' : MINUTES_LABEL[kind]}
          <input type="number" min={1} inputMode="numeric" value={minutes} onChange={(e) => setMinutes(e.target.value)} />
          {minutesNum >= 60 && <span className="help">{formatDuration(minutesNum)}</span>}
        </label>

        {kind === 'weekly' && (
          <label>
            {countDeliveries ? 'Entregas por semana' : 'Vezes por semana'}
            <input type="number" min={1} max={countDeliveries ? undefined : 7} value={timesPerWeek} onChange={(e) => setTimesPerWeek(e.target.value)} />
          </label>
        )}

        {kind === 'interval' && (
          <label>
            A cada quantos dias
            <input type="number" min={2} inputMode="numeric" value={everyDays} onChange={(e) => setEveryDays(e.target.value)} />
          </label>
        )}

        {kind === 'once' ? (
          <label>
            Dia
            <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </label>
        ) : (
          <label>
            Começa em
            <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            {kind === 'interval' && <span className="help">Os períodos contam a partir deste dia.</span>}
          </label>
        )}

        {kind === 'deadline' && (
          <>
            <label>
              Último dia
              <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
            </label>
            <label>
              Em blocos de (min)
              <input
                type="number"
                min={0}
                inputMode="numeric"
                placeholder="dividir por igual"
                value={blockMinutes}
                onChange={(e) => setBlockMinutes(e.target.value)}
              />
              <span className="help">
                Para o que não dá para parar no meio. Vazio: divide por igual entre os dias.
              </span>
            </label>
            <fieldset className="span-2">
              <legend>Pode acontecer em</legend>
              <div className="segmented">
                {WEEKDAY_SHORT.map((w) => (
                  <button
                    key={w.day}
                    type="button"
                    className="segment"
                    aria-pressed={allowedDays.includes(w.day)}
                    onClick={() => toggleDay(w.day)}
                  >
                    {w.label}
                  </button>
                ))}
              </div>
              <p className="help">O tempo se divide só entre estes dias até o prazo.</p>
            </fieldset>
          </>
        )}

        {kind === 'ongoing' && (
          <>
            <label>
              Prioridade
              <select value={weight} onChange={(e) => setWeight(e.target.value)}>
                <option value="1">Baixa</option>
                <option value="2">Normal</option>
                <option value="3">Alta</option>
              </select>
            </label>
            <label>
              Sessão mínima (min)
              <input type="number" min={0} inputMode="numeric" value={minSession} onChange={(e) => setMinSession(e.target.value)} />
              <span className="help">Abaixo disso, prefere não fazer no dia.</span>
            </label>
            <label>
              No máximo por dia (min)
              <input
                type="number"
                min={0}
                inputMode="numeric"
                placeholder="sem limite"
                value={maxPerDay}
                onChange={(e) => setMaxPerDay(e.target.value)}
              />
              <span className="help">O que passar disso vai para as outras tarefas.</span>
            </label>
          </>
        )}

        <label className="span-2">
          Onde parei
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Opcional. Ex.: capítulo 4, aula 12, chefe do castelo"
            maxLength={140}
          />
        </label>
      </div>

      {error && <p className="alert danger">{error}</p>}

      <div className="row-actions">
        <button type="submit" className="btn primary">
          {initial ? 'Salvar tarefa' : 'Adicionar tarefa'}
        </button>
        <button type="button" className="btn ghost" onClick={onCancel}>
          Cancelar
        </button>
      </div>
    </form>
  );
}
