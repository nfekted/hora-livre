import { useEffect, useState } from 'react';
import { Check, Pause, Play, Square, Volume2, VolumeX, X } from 'lucide-react';
import type { AppData } from '../data/useAppData';
import type { Task } from '../domain/types';
import { formatDuration } from '../domain/dates';
import { addDelivery, addLog, updateTaskMinutes } from '../data/actions';
import {
  clearTimer,
  elapsedMinutes,
  elapsedMs,
  markTimer,
  pauseTimer,
  resumeTimer,
  stopTimer,
  toggleSound,
  useTimer,
} from '../data/timer';
import { countsDeliveries } from '../domain/planner';
import { catStyle } from './labels';
import { useAlarm } from './useAlarm';

/** Qual tempo da tarefa o cronômetro pode ajustar. */
function adjustable(task: Task): { field: 'minutes' | 'blockMinutes'; label: string; current: number } | null {
  // Quem conta entregas se ajusta sozinho pela média.
  if (countsDeliveries(task)) return null;
  switch (task.kind) {
    case 'daily':
    case 'weekly':
    case 'interval':
    case 'once':
      return { field: 'minutes', label: 'como tempo da tarefa', current: task.minutes };
    case 'deadline':
      return task.blockMinutes
        ? { field: 'blockMinutes', label: 'como tamanho do bloco', current: task.blockMinutes }
        : null;
    case 'ongoing':
      return null;
  }
}

function clock(ms: number): string {
  const total = Math.floor(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = String(m).padStart(2, '0');
  const ss = String(s).padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function TimerBar({ data }: { data: AppData }) {
  const timer = useTimer();
  const [now, setNow] = useState(Date.now());
  const running = timer !== null && timer.startedAt !== null;

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [running]);

  // Momento em que o alvo é atingido. Pausar, parar ou desligar o som silencia.
  useAlarm(
    timer?.sound && timer.targetMinutes && timer.startedAt !== null
      ? timer.startedAt + timer.targetMinutes * 60_000 - timer.accumulatedMs
      : null,
  );

  if (!timer) return null;
  const task = data.tasks.find((t) => t.id === timer.taskId);
  if (!task) return null;
  const group = data.groups.find((g) => g.id === task.groupId);
  const style = group ? catStyle(group.color) : undefined;

  if (timer.stopped) {
    const minutes = elapsedMinutes(timer);
    const adj = adjustable(task);
    const delivers = countsDeliveries(task);
    return (
      <section className="raised timer-bar is-stopped" style={style} aria-label="Cronômetro">
        <span className="dot" />
        <div className="grow">
          <p className="timer-title">{task.title}</p>
          <p className="muted small-text">
            Mediu <strong className="timer-measured num">{formatDuration(minutes)}</strong>
            {adj && <> · tempo atual da tarefa: {formatDuration(adj.current)}</>}
          </p>
        </div>
        <div className="row-actions">
          <button
            className="btn primary small"
            disabled={timer.registered}
            onClick={async () => {
              if (delivers) await addDelivery(task.id, timer.date, minutes, true);
              else await addLog(task.id, timer.date, minutes);
              markTimer({ registered: true });
            }}
          >
            <Check size={16} /> {timer.registered ? 'Registrado' : `${delivers ? 'Entreguei em' : 'Registrar'} ${formatDuration(minutes)}`}
          </button>
          {adj && adj.current !== minutes && (
            <button
              className="btn ghost small"
              disabled={timer.applied}
              onClick={async () => {
                await updateTaskMinutes(task.id, adj.field, minutes);
                markTimer({ applied: true });
              }}
            >
              {timer.applied ? 'Tempo ajustado' : `Usar ${formatDuration(minutes)} ${adj.label}`}
            </button>
          )}
          <button className="icon-btn" onClick={clearTimer} aria-label="Fechar cronômetro" title="Fechar">
            <X size={16} />
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="raised timer-bar" style={style} aria-label="Cronômetro">
      <span className={`dot ${running ? 'is-live' : ''}`} />
      <div className="grow">
        <p className="timer-title">{task.title}</p>
        <p className="muted small-text">
          {running ? 'Cronômetro ligado' : 'Pausado'}
          {timer.targetMinutes ? <> · alvo: {formatDuration(timer.targetMinutes)}</> : null}
        </p>
      </div>
      <span className="timer-clock num" aria-live="off">
        {clock(elapsedMs(timer, now))}
      </span>
      <div className="row-actions">
        {running ? (
          <button className="icon-btn" onClick={pauseTimer} aria-label="Pausar" title="Pausar">
            <Pause size={16} />
          </button>
        ) : (
          <button className="icon-btn" onClick={resumeTimer} aria-label="Continuar" title="Continuar">
            <Play size={16} />
          </button>
        )}
        {timer.targetMinutes ? (
          <button
            className="icon-btn"
            onClick={toggleSound}
            aria-label="Alarme sonoro"
            aria-pressed={!!timer.sound}
            title={timer.sound ? 'Desligar o alarme' : 'Tocar um som ao atingir o tempo'}
          >
            {timer.sound ? <Volume2 size={16} /> : <VolumeX size={16} />}
          </button>
        ) : null}
        <button className="btn primary small" onClick={stopTimer}>
          <Square size={14} /> Parar
        </button>
        <button
          className="icon-btn"
          onClick={() => {
            if (confirm('Descartar o tempo deste cronômetro?')) clearTimer();
          }}
          aria-label="Descartar cronômetro"
          title="Descartar"
        >
          <X size={16} />
        </button>
      </div>
    </section>
  );
}
