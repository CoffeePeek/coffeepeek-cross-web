import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { CityLandmarkIcon } from './CityLandmarkIcon';
import './CityPicker.css';

type City = { id: string; name: string };
type Props = {
  id: string;
  cities: City[];
  value: string;
  onChange: (value: string) => void;
  className?: string;
  style?: CSSProperties;
};

export function CityPicker({ id, cities, value, onChange, className = '', style }: Props) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const options = [{ id: '', name: 'Все города' }, ...cities];
  const selected = options.find(city => city.id === value);

  useEffect(() => {
    if (!open) return;
    const dismiss = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', dismiss);
    return () => document.removeEventListener('pointerdown', dismiss);
  }, [open]);

  return (
    <div ref={root} className="discovery-city-picker"
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={event => {
        if (event.key === 'Escape' && open) {
          event.stopPropagation();
          setOpen(false);
          trigger.current?.focus();
        }
      }}>
      <button ref={trigger} id={id} type="button" className={`discovery-city-trigger ${className}`} style={style}
        aria-label={`Город: ${selected?.name ?? value}`} aria-expanded={open} aria-controls={`${id}-options`} onClick={() => setOpen(previous => !previous)}>
        <CityLandmarkIcon city={value} />
        <span>{selected?.name ?? value}</span>
        <svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor">
          <path d="M3 5L6 8L9 5" />
        </svg>
      </button>
      <ul className="discovery-city-options" id={`${id}-options`} hidden={!open}>
        {options.map(city => (
          <li key={city.id}>
            <button type="button" aria-pressed={city.id === value} onClick={() => {
              setOpen(false);
              trigger.current?.focus();
              onChange(city.id);
            }}>
              <span className="discovery-city-icon"><CityLandmarkIcon city={city.id} /></span>
              <span>{city.name}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
