import { useState } from 'react';

interface Props {
  minutes: number;
  onChange: (minutes: number) => void;
  label?: string;
}

const toHours = (minutes: number) => String(Math.round((minutes / 60) * 100) / 100);

/** Tempo digitado em horas (1,5 = 1h30) e guardado em minutos. */
export function HoursInput({ minutes, onChange, label }: Props) {
  // Enquanto o campo está em uso, vale o que foi digitado, para não atrapalhar a digitação.
  const [draft, setDraft] = useState<string | null>(null);

  return (
    <input
      type="number"
      inputMode="decimal"
      min={0}
      max={24}
      step={0.5}
      aria-label={label}
      value={draft ?? toHours(minutes)}
      onFocus={(e) => e.target.select()}
      onChange={(e) => {
        setDraft(e.target.value);
        const hours = e.target.valueAsNumber;
        if (hours >= 0 && hours <= 24) onChange(Math.round(hours * 60));
      }}
      onBlur={() => {
        if (draft === '') onChange(0);
        setDraft(null);
      }}
    />
  );
}
