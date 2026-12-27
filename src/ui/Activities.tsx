import { useState } from 'react';
import { Bookmark, Flag, Pause, Pencil, Play, Plus, RotateCcw, Trash2 } from 'lucide-react';
import type { AppData } from '../data/useAppData';
import type { Group, Task } from '../domain/types';
import { addDays, formatShortDate, todayISO } from '../domain/dates';
import { uid } from '../data/db';
import { completeTask, deleteGroup, deleteTask, pauseTask, reopenTask, resumeTask, saveGroup, saveTask } from '../data/actions';
import { catStyle, describeTask, KIND_LABEL, PRESET_COLORS, resolveColor } from './labels';
import { TaskForm } from './TaskForm';

export function Activities({ data }: { data: AppData }) {
  const [creating, setCreating] = useState(data.groups.length === 0);

  return (
    <div className="stack">
      <div className="view-head">
        <div>
          <h2>Atividades</h2>
          <p className="muted">Cada atividade junta as tarefas de uma mesma coisa: um jogo, um estudo, a casa.</p>
        </div>
        {!creating && (
          <button className="btn primary" onClick={() => setCreating(true)}>
            <Plus size={16} /> Nova atividade
          </button>
        )}
      </div>

      {creating && (
        <GroupForm
          onSave={async (g) => {
            await saveGroup(g);
            setCreating(false);
          }}
          onCancel={data.groups.length ? () => setCreating(false) : undefined}
        />
      )}

      <div className="group-grid">
        {data.groups.map((g) => (
          <GroupCard key={g.id} group={g} tasks={data.tasks.filter((t) => t.groupId === g.id)} />
        ))}
      </div>
    </div>
  );
}

function GroupForm({
  initial,
  onSave,
  onCancel,
}: {
  initial?: Group;
  onSave: (g: Group) => void;
  onCancel?: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? '');
  const [color, setColor] = useState(resolveColor(initial?.color ?? PRESET_COLORS[0].hex));
  const isPreset = PRESET_COLORS.some((p) => p.hex === color);

  return (
    <form
      className="raised group-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim()) return;
        onSave({ id: initial?.id ?? uid(), name: name.trim(), color, createdAt: initial?.createdAt ?? new Date().toISOString() });
      }}
    >
      <label>
        Nome da atividade
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Assistir serie A, jogar jogo Y, estudar" autoFocus />
      </label>
      <fieldset>
        <legend>Cor</legend>
        <div className="swatches">
          {PRESET_COLORS.map((p) => (
            <button
              key={p.key}
              type="button"
              className="swatch"
              style={catStyle(p.hex)}
              aria-pressed={color === p.hex}
              aria-label={p.name}
              title={p.name}
              onClick={() => setColor(p.hex)}
            />
          ))}
          <label className="swatch swatch-custom" style={catStyle(color)} data-active={!isPreset} title="Escolher outra cor">
            <span className="sr-only">Escolher outra cor</span>
            <input type="color" value={color} onChange={(e) => setColor(e.target.value)} />
          </label>
        </div>
      </fieldset>
      <div className="row-actions">
        <button className="btn primary" type="submit" disabled={!name.trim()}>
          {initial ? 'Salvar atividade' : 'Criar atividade'}
        </button>
        {onCancel && (
          <button className="btn ghost" type="button" onClick={onCancel}>
            Cancelar
          </button>
        )}
      </div>
    </form>
  );
}

function GroupCard({ group, tasks }: { group: Group; tasks: Task[] }) {
  const [editingGroup, setEditingGroup] = useState(false);
  const [editingTask, setEditingTask] = useState<string | 'new' | null>(tasks.length === 0 ? 'new' : null);
  const [pausing, setPausing] = useState<string | null>(null);
  const today = todayISO();

  const active = tasks.filter((t) => !t.completedAt || t.completedAt > today);
  const finished = tasks.filter((t) => t.completedAt && t.completedAt <= today);

  if (editingGroup) {
    return (
      <GroupForm
        initial={group}
        onSave={async (g) => {
          await saveGroup(g);
          setEditingGroup(false);
        }}
        onCancel={() => setEditingGroup(false)}
      />
    );
  }

  return (
    <section className="raised group-card" style={catStyle(group.color)}>
      <header className="group-head">
        <span className="dot" />
        <h3 className="grow">{group.name}</h3>
        <button className="icon-btn" onClick={() => setEditingGroup(true)} aria-label={`Editar ${group.name}`}>
          <Pencil size={16} />
        </button>
        <button
          className="icon-btn"
          aria-label={`Apagar ${group.name}`}
          onClick={() => {
            if (confirm(`Apagar "${group.name}" com todas as tarefas e registros?`)) deleteGroup(group.id);
          }}
        >
          <Trash2 size={16} />
        </button>
      </header>

      <ul className="task-list">
        {active.map((t) =>
          editingTask === t.id ? (
            <li key={t.id}>
              <TaskForm
                groupId={group.id}
                initial={t}
                onSave={async (task) => {
                  await saveTask(task);
                  setEditingTask(null);
                }}
                onCancel={() => setEditingTask(null)}
              />
            </li>
          ) : (
            <li key={t.id} className={`task-row ${isPaused(t, today) ? 'is-paused' : ''}`}>
              <span className="kind-tag">{KIND_LABEL[t.kind]}</span>
              <div className="grow">
                <p className="task-title">{t.title}</p>
                <p className="muted small-text">{describeTask(t)}</p>
                {statusText(t, today) && <p className="task-status small-text">{statusText(t, today)}</p>}
                {t.note && (
                  <p className="task-note small-text">
                    <Bookmark size={12} aria-hidden="true" /> {t.note}
                  </p>
                )}
                {pausing === t.id && (
                  <PauseForm
                    today={today}
                    onPause={async (until) => {
                      await pauseTask(t.id, today, until);
                      setPausing(null);
                    }}
                    onCancel={() => setPausing(null)}
                  />
                )}
              </div>
              <button className="icon-btn" onClick={() => setEditingTask(t.id)} aria-label={`Editar ${t.title}`}>
                <Pencil size={16} />
              </button>
              {isPaused(t, today) ? (
                <button
                  className="icon-btn"
                  onClick={() => resumeTask(t.id)}
                  aria-label={`Retomar ${t.title}`}
                  title="Retomar: volta ao plano a partir de hoje"
                >
                  <Play size={16} />
                </button>
              ) : (
                <button
                  className="icon-btn"
                  onClick={() => setPausing(pausing === t.id ? null : t.id)}
                  aria-label={`Pausar ${t.title}`}
                  title="Pausar: sai do plano por um tempo, sem perder nada"
                >
                  <Pause size={16} />
                </button>
              )}
              <button
                className="icon-btn"
                onClick={() => completeTask(t.id, today)}
                aria-label={`Concluir ${t.title}`}
                title="Concluir: sai do plano a partir de hoje"
              >
                <Flag size={16} />
              </button>
              <button
                className="icon-btn"
                aria-label={`Apagar ${t.title}`}
                onClick={() => {
                  if (confirm(`Apagar "${t.title}" e os registros dela?`)) deleteTask(t.id);
                }}
              >
                <Trash2 size={16} />
              </button>
            </li>
          ),
        )}
      </ul>

      {editingTask === 'new' ? (
        <TaskForm
          groupId={group.id}
          onSave={async (task) => {
            await saveTask(task);
            setEditingTask(null);
          }}
          onCancel={() => setEditingTask(null)}
        />
      ) : (
        <button className="btn ghost small" onClick={() => setEditingTask('new')}>
          <Plus size={16} /> Adicionar tarefa
        </button>
      )}

      {finished.length > 0 && (
        <details className="finished">
          <summary>Concluídas ({finished.length})</summary>
          <ul className="task-list">
            {finished.map((t) => (
              <li key={t.id} className="task-row is-finished">
                <div className="grow">
                  <p className="task-title">{t.title}</p>
                  <p className="muted small-text">Concluída em {formatShortDate(t.completedAt!)}</p>
                </div>
                <button className="btn ghost small" onClick={() => reopenTask(t.id)}>
                  <RotateCcw size={16} /> Reabrir
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

/** Pausada hoje, ou com pausa marcada para começar depois. */
function isPaused(t: Task, today: string): boolean {
  if (!t.pausedFrom) return false;
  return !t.pausedUntil || today < t.pausedUntil;
}

function statusText(t: Task, today: string): string | null {
  if (isPaused(t, today)) {
    return t.pausedUntil ? `Pausada até ${formatShortDate(addDays(t.pausedUntil, -1))}` : 'Pausada até você retomar';
  }
  if (t.startDate > today && t.kind !== 'once') return `Começa em ${formatShortDate(t.startDate)}`;
  return null;
}

function PauseForm({
  today,
  onPause,
  onCancel,
}: {
  today: string;
  onPause: (until?: string) => void;
  onCancel: () => void;
}) {
  const [lastDay, setLastDay] = useState('');
  return (
    <form
      className="pause-form"
      onSubmit={(e) => {
        e.preventDefault();
        // O campo é o último dia pausado; a tarefa volta no dia seguinte.
        onPause(lastDay ? addDays(lastDay, 1) : undefined);
      }}
    >
      <label>
        Pausada até
        <input type="date" min={today} value={lastDay} onChange={(e) => setLastDay(e.target.value)} />
        <span className="help">Vazio: fica pausada até você retomar.</span>
      </label>
      <div className="row-actions">
        <button className="btn primary small" type="submit">
          <Pause size={14} /> Pausar
        </button>
        <button className="btn ghost small" type="button" onClick={onCancel}>
          Cancelar
        </button>
      </div>
    </form>
  );
}
