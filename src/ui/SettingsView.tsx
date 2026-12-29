import { useRef, useState } from 'react';
import { Download, Upload } from 'lucide-react';
import type { AppData } from '../data/useAppData';
import { saveSettings } from '../data/actions';
import { exportBackup, importBackup } from '../data/backup';
import { formatDuration, todayISO, WEEKDAY_NAMES } from '../domain/dates';
import { HoursInput } from './HoursInput';

export function SettingsView({ data }: { data: AppData }) {
  const { settings } = data;
  const fileRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<{ kind: 'ok' | 'danger'; text: string } | null>(null);

  // Mostra a semana a partir do dia em que ela começa.
  const order = Array.from({ length: 7 }, (_, i) => (i + settings.weekStartsOn) % 7);
  const weekTotal = settings.weekMinutes.reduce((acc, m) => acc + m, 0);

  const updateDay = (day: number, minutes: number) => {
    const weekMinutes = settings.weekMinutes.map((m, i) => (i === day ? minutes : m));
    saveSettings({ ...settings, weekMinutes });
  };

  const download = async () => {
    const blob = await exportBackup();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hora-livre-${todayISO()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setMessage({ kind: 'ok', text: 'Backup baixado.' });
  };

  const upload = async (file: File) => {
    if (!confirm('Importar substitui todos os dados atuais pelos do arquivo. Continuar?')) return;
    try {
      await importBackup(await file.text());
      setMessage({ kind: 'ok', text: 'Backup importado.' });
    } catch (err) {
      setMessage({ kind: 'danger', text: err instanceof Error ? err.message : 'Não foi possível importar o arquivo.' });
    }
  };

  return (
    <div className="stack">
      <section className="raised settings-card">
        <h2>Horas livres por dia</h2>
        <p className="muted">
          Quantas horas normalmente sobram em cada dia. Na tela Hoje dá para mudar só um dia específico.
        </p>
        <div className="week-grid">
          {order.map((day) => (
            <label key={day} className="week-cell">
              <abbr title={WEEKDAY_NAMES[day]}>{WEEKDAY_NAMES[day].slice(0, 3)}</abbr>
              <HoursInput
                label={`${WEEKDAY_NAMES[day]}: horas livres`}
                minutes={settings.weekMinutes[day]}
                onChange={(m) => updateDay(day, m)}
              />
            </label>
          ))}
        </div>
        <p className="muted small-text">
          Total na semana: {formatDuration(weekTotal)}. Use 1,5 para 1h30 e 0 para um dia sem tempo.
        </p>
        <label className="inline-label">
          A semana começa
          <select
            value={settings.weekStartsOn}
            onChange={(e) => saveSettings({ ...settings, weekStartsOn: Number(e.target.value) as 0 | 1 })}
          >
            <option value={1}>Na segunda</option>
            <option value={0}>No domingo</option>
          </select>
        </label>
      </section>

      <section className="raised settings-card">
        <h2>Backup</h2>
        <p className="muted">
          Os dados ficam só neste navegador, neste computador. Limpar os dados do navegador apaga tudo, então baixe um
          backup de vez em quando.
        </p>
        <div className="row-actions">
          <button className="btn primary" onClick={download}>
            <Download size={16} /> Baixar backup
          </button>
          <button className="btn ghost" onClick={() => fileRef.current?.click()}>
            <Upload size={16} /> Importar backup
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) upload(f);
              e.target.value = '';
            }}
          />
        </div>
        {message && <p className={`alert ${message.kind}`}>{message.text}</p>}
      </section>
    </div>
  );
}
