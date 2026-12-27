import type { Plan } from '../domain/planner';
import type { Group, Task } from '../domain/types';
import { formatDuration } from '../domain/dates';
import { catStyle } from './labels';

interface Props {
  plan: Plan;
  tasks: Map<string, Task>;
  groups: Map<string, Group>;
  loggedToday: Map<string, number>;
}

/**
 * A janela do dia como uma calha afundada. As fatias formam uma barra única
 * em relevo, emendadas umas nas outras (arredondada só nas pontas); o resto
 * da calha é o tempo sem nada. Fatia feita: afunda. Se as obrigatórias
 * passam da janela, a escala cresce e uma marca mostra onde a janela acaba.
 */
export function Groove({ plan, tasks, groups, loggedToday }: Props) {
  const scale = Math.max(plan.available, plan.planned, 1);
  const pct = (min: number) => `${(min / scale) * 100}%`;

  const segments = plan.slices.flatMap((s) => {
    const task = tasks.get(s.taskId);
    const group = task ? groups.get(task.groupId) : undefined;
    return task && group && s.minutes > 0 ? [{ s, task, group }] : [];
  });
  const barMinutes = segments.reduce((acc, x) => acc + x.s.minutes, 0);

  return (
    <div
      className="groove"
      role="img"
      aria-label={`Janela de ${formatDuration(plan.available)}, ${formatDuration(plan.planned)} planejados`}
    >
      {barMinutes > 0 && (
        <div className="bar" style={{ width: pct(barMinutes) }}>
          {segments.map(({ s, task, group }) => {
            const progress = Math.min(1, (loggedToday.get(s.taskId) ?? 0) / s.minutes);
            return (
              <div
                key={s.taskId}
                className={`pill${progress >= 1 ? ' is-done' : ''}`}
                style={{ ...catStyle(group.color), width: `${(s.minutes / barMinutes) * 100}%` }}
                title={`${task.title}: ${formatDuration(s.minutes)}`}
              >
                {progress > 0 && progress < 1 && (
                  <span className="pill-progress" style={{ width: `${progress * 100}%` }} />
                )}
                <span className="pill-label">
                  {task.title}
                  <span className="pill-time num">{formatDuration(s.minutes)}</span>
                </span>
              </div>
            );
          })}
        </div>
      )}
      {plan.free > 0 && plan.overflow === 0 && (
        <span className="groove-free num">{formatDuration(plan.free)} livres</span>
      )}
      {plan.overflow > 0 && <span className="groove-limit" style={{ left: pct(plan.available) }} />}
    </div>
  );
}
