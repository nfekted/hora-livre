import { useState } from 'react';
import { CircleHelp } from 'lucide-react';
import { useAppData } from './data/useAppData';
import { Today } from './ui/Today';
import { Activities } from './ui/Activities';
import { SettingsView } from './ui/SettingsView';
import { HelpView } from './ui/HelpView';
import { TimerBar } from './ui/TimerBar';

type View = 'today' | 'activities' | 'settings' | 'help';

const VIEWS: { id: View; label: string }[] = [
  { id: 'today', label: 'Hoje' },
  { id: 'activities', label: 'Atividades' },
  { id: 'settings', label: 'Ajustes' },
];

export function App() {
  const data = useAppData();
  const [view, setView] = useState<View>('today');

  return (
    <div className="shell">
      <header className="topbar">
        <h1 className="wordmark" data-text="Hora Livre">Hora Livre</h1>
        <nav className="tabs" aria-label="Seções">
          {VIEWS.map((v) => (
            <button
              key={v.id}
              className="tab"
              aria-current={view === v.id ? 'page' : undefined}
              onClick={() => setView(v.id)}
            >
              {v.label}
            </button>
          ))}
          <button
            className="tab tab-icon"
            aria-current={view === 'help' ? 'page' : undefined}
            aria-label="Ajuda"
            title="Ajuda"
            onClick={() => setView('help')}
          >
            <CircleHelp size={18} aria-hidden="true" />
          </button>
        </nav>
      </header>

      {data && <TimerBar data={data} />}

      <main>
        {!data ? (
          <div className="skeleton" aria-label="Carregando" />
        ) : view === 'today' ? (
          <Today data={data} onOpenActivities={() => setView('activities')} />
        ) : view === 'activities' ? (
          <Activities data={data} />
        ) : view === 'settings' ? (
          <SettingsView data={data} />
        ) : (
          <HelpView />
        )}
      </main>
    </div>
  );
}
