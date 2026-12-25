import { Input } from '@/src/components/ui/Input';
import React from 'react';
import { X } from 'lucide-react';
import type { AdminShopSchedule, ScheduleInterval } from '../../api/admin';
import {
  getDeviceTimezoneLabel,
  localTimeToUtc,
  normalizeTime24,
} from '../../utils/dayOfWeek';
import { DAY_NAMES } from '../../utils/shopForm';
import { Button } from '../ui/Button';
import { TimeRangeSlider } from '../ui/TimeRangeSlider';

interface ScheduleEditorProps {
  value: AdminShopSchedule[];
  onChange: (schedules: AdminShopSchedule[]) => void;
  compact?: boolean;
  ownerView?: boolean;
  disabled?: boolean;
}

function ensureWeek(value: AdminShopSchedule[]): AdminShopSchedule[] {
  const byDay = new Map(value.map((item) => [item.dayOfWeek, item]));
  return Array.from({ length: 7 }, (_, dayOfWeek) =>
    byDay.get(dayOfWeek) ?? {
      dayOfWeek,
      isClosed: true,
      openTime: '08:00',
      closeTime: '22:00',
    }
  );
}

function utcPreview(dayOfWeek: number, time: string): { dayOfWeek: number; time: string } | null {
  const normalized = normalizeTime24(time);
  return normalized ? localTimeToUtc(dayOfWeek, normalized) : null;
}

export const ScheduleEditor: React.FC<ScheduleEditorProps> = ({ value, onChange, compact = false, ownerView = false, disabled = false }) => {
  const schedules = ensureWeek(value);
  const timezoneLabel = getDeviceTimezoneLabel();

  const updateDay = (dayOfWeek: number, patch: Partial<AdminShopSchedule>) => {
    onChange(
      schedules.map((schedule) =>
        schedule.dayOfWeek === dayOfWeek ? { ...schedule, ...patch } : schedule
      )
    );
  };

  if (ownerView) return (
    <div className="@container">
      <p className="mb-2 text-xs text-text-muted">Время: {timezoneLabel}</p>
      <div className="divide-y divide-border-light dark:divide-border-dark">
        {schedules.map(schedule => <OwnerDayHours key={schedule.dayOfWeek} schedule={schedule}
          disabled={disabled} onChange={patch => updateDay(schedule.dayOfWeek, patch)} />)}
      </div>
    </div>
  );

  return (
    <div className={compact ? '@container' : undefined}>
      {compact ? <p className="mb-3 text-xs text-text-muted">Время: {timezoneLabel}</p> : <div className="mb-3 flex flex-col gap-1 text-xs text-text-muted dark:text-stone-400 font-body">
        <span>Локальное время: {timezoneLabel}</span>
        <span>UTC — значение, которое будет сохранено в базе.</span>
      </div>}
      <div className="space-y-2">
        {schedules.map((schedule) => {
          const openUtc = utcPreview(schedule.dayOfWeek, schedule.openTime);
          const closeUtc = utcPreview(schedule.dayOfWeek, schedule.closeTime);
          return (
            <div
              key={schedule.dayOfWeek}
              className={compact
                ? 'grid grid-cols-2 items-center gap-2 rounded-lg bg-stone-50 px-3 py-2 dark:bg-white/5 @lg:grid-cols-[6rem_6rem_minmax(0,1fr)]'
                : 'grid grid-cols-1 sm:grid-cols-[130px_100px_minmax(230px,1fr)_minmax(190px,0.8fr)] gap-2 sm:gap-3 items-center rounded-lg bg-gray-50 dark:bg-white/5 px-3 py-2.5'}
            >
              <p className="text-sm font-medium text-text-main dark:text-white font-body">
                {DAY_NAMES[schedule.dayOfWeek]}
              </p>
              <label className="flex items-center gap-2 text-xs text-text-muted dark:text-stone-400 font-body">
                <Input
                  type="checkbox"
                  checked={schedule.isClosed ?? false}
                  aria-label={`Выходной, ${DAY_NAMES[schedule.dayOfWeek]}`}
                  onChange={(e) =>
                    updateDay(schedule.dayOfWeek, {
                      isClosed: e.target.checked,
                      // Reopening a day that had no hours: start from a sensible template instead of empty fields.
                      ...(!e.target.checked && !schedule.openTime ? { openTime: '08:00' } : {}),
                      ...(!e.target.checked && !schedule.closeTime ? { closeTime: '22:00' } : {}),
                    })
                  }
                  className="rounded border-border-light dark:border-border-dark"
                />
                Выходной
              </label>
              <div className={compact ? 'col-span-2 min-w-0 space-y-1 @lg:col-span-1' : 'space-y-1.5'}>
                <div className={compact ? 'mb-1 flex items-center justify-end gap-2' : 'grid grid-cols-[1fr_auto_1fr] items-center gap-2'}>
                <TimeInput
                  label={`Открытие, ${DAY_NAMES[schedule.dayOfWeek]}`}
                  value={schedule.openTime}
                  disabled={schedule.isClosed}
                  compact={compact}
                  onChange={(openTime) => updateDay(schedule.dayOfWeek, { openTime, isClosed: false })}
                />
                <span className="text-text-muted" aria-hidden="true">—</span>
                <TimeInput
                  label={`Закрытие, ${DAY_NAMES[schedule.dayOfWeek]}`}
                  value={schedule.closeTime}
                  disabled={schedule.isClosed}
                  compact={compact}
                  onChange={(closeTime) => updateDay(schedule.dayOfWeek, { closeTime, isClosed: false })}
                />
                </div>
                {compact && <TimeRangeSlider openTime={schedule.openTime} closeTime={schedule.closeTime} dayLabel={DAY_NAMES[schedule.dayOfWeek]}
                  disabled={schedule.isClosed} onChange={times => updateDay(schedule.dayOfWeek, { ...times, isClosed: false })} />}
                {!schedule.isClosed && <BreakIntervals schedule={schedule} compact={compact}
                  onChange={extraIntervals => updateDay(schedule.dayOfWeek, { extraIntervals })} />}
              </div>
              {compact ? (!schedule.isClosed && (!openUtc || !closeUtc) && <p className="col-span-2 text-xs text-red-600 dark:text-red-400 @lg:col-span-3">Введите время в формате HH:mm.</p>) : <div className="text-xs font-body">
                {schedule.isClosed ? (
                  <span className="text-text-muted">UTC: выходной</span>
                ) : openUtc && closeUtc ? (
                  <span className="text-text-main dark:text-stone-200">
                    UTC в базе: {DAY_NAMES[openUtc.dayOfWeek]}, {openUtc.time} — {closeUtc.time}
                  </span>
                ) : (
                  <span className="text-red-500 dark:text-red-400">
                    Введите время как HH:mm — иначе сохранение будет заблокировано
                  </span>
                )}
              </div>}
            </div>
          );
        })}
      </div>
      {compact && <section aria-label="Время в UTC" className="mt-3 text-xs text-text-muted">
        <h4 className="font-medium">Время в UTC</h4>
        <dl className="mt-2 grid gap-1 sm:grid-cols-2">
          {schedules.map(schedule => {
            const open = utcPreview(schedule.dayOfWeek, schedule.openTime);
            const close = utcPreview(schedule.dayOfWeek, schedule.closeTime);
            return <div key={schedule.dayOfWeek} className="flex flex-wrap gap-x-2">
              <dt>{DAY_NAMES[schedule.dayOfWeek]}</dt>
              <dd>{schedule.isClosed ? 'Выходной' : open && close ? `${DAY_NAMES[open.dayOfWeek]}, ${open.time} — ${close.time}` : 'Проверьте время'}</dd>
            </div>;
          })}
        </dl>
      </section>}
    </div>
  );
};

/** Opening intervals after breaks; without these the stored hours would look (and be saved) shorter than they are. */
const BreakIntervals: React.FC<{
  schedule: AdminShopSchedule;
  compact?: boolean;
  onChange: (intervals: ScheduleInterval[] | undefined) => void;
}> = ({ schedule, compact, onChange }) => {
  const intervals = schedule.extraIntervals ?? [];
  const day = DAY_NAMES[schedule.dayOfWeek];
  const update = (index: number, patch: Partial<ScheduleInterval>) =>
    onChange(intervals.map((interval, i) => (i === index ? { ...interval, ...patch } : interval)));
  const remove = (index: number) => {
    const next = intervals.filter((_, i) => i !== index);
    onChange(next.length ? next : undefined);
  };
  return (
    <>
      {intervals.map((interval, index) => (
        <div key={index} className="flex items-center justify-end gap-2">
          <span className="mr-auto text-xs text-text-muted">После перерыва</span>
          <TimeInput label={`Открытие после перерыва ${index + 1}, ${day}`} value={interval.openTime} compact={compact}
            onChange={openTime => update(index, { openTime })} />
          <span className="text-text-muted" aria-hidden="true">—</span>
          <TimeInput label={`Закрытие после перерыва ${index + 1}, ${day}`} value={interval.closeTime} compact={compact}
            onChange={closeTime => update(index, { closeTime })} />
          <Button type="button" variant="ghost" size="icon" className="h-8 w-8 shrink-0" onClick={() => remove(index)}
            aria-label={`Убрать перерыв ${index + 1}, ${day}`}><X className="h-4 w-4" aria-hidden /></Button>
        </div>
      ))}
      <button type="button" onClick={() => onChange([...intervals, { openTime: '', closeTime: '' }])}
        aria-label={`Добавить перерыв, ${day}`}
        className="ml-auto block min-h-6 rounded text-xs text-text-muted hover:text-text-main focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus dark:hover:text-white">
        + Перерыв
      </button>
    </>
  );
};
const SHORT_DAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

function OwnerDayHours({ schedule, disabled, onChange }: {
  schedule: AdminShopSchedule;
  disabled: boolean;
  onChange: (patch: Partial<AdminShopSchedule>) => void;
}) {
  const day = DAY_NAMES[schedule.dayOfWeek];
  const closed = Boolean(schedule.isClosed);
  const invalid = !closed && (!normalizeTime24(schedule.openTime) || !normalizeTime24(schedule.closeTime));

  return (
    <div role="group" aria-label={day} className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2 py-1.5 @min-[40rem]:grid-cols-[6.5rem_minmax(0,1fr)_auto_auto] @min-[40rem]:gap-x-3">
      <p className="col-start-1 row-start-1 self-center text-sm font-medium">
        <span className="hidden @min-[23rem]:inline">{day}</span>
        <span aria-hidden="true" className="@min-[23rem]:hidden">{SHORT_DAYS[schedule.dayOfWeek]}</span>
      </p>
      {closed ? (
        <span className="col-start-2 row-start-1 text-center text-xs text-text-muted">Закрыто</span>
      ) : (
        <>
          <div className="col-start-2 row-start-1 flex min-w-0 items-center justify-center gap-1 @min-[40rem]:col-start-3">
            <TimeInput label={`Открытие, ${day}`} value={schedule.openTime} disabled={disabled} compact
              className="h-9 w-[3.55rem] shrink-0 px-1 text-center" onChange={openTime => onChange({ openTime })} />
            <span className="text-xs text-text-muted" aria-hidden="true">–</span>
            <TimeInput label={`Закрытие, ${day}`} value={schedule.closeTime} disabled={disabled} compact
              className="h-9 w-[3.55rem] shrink-0 px-1 text-center" onChange={closeTime => onChange({ closeTime })} />
          </div>
          <div className="col-span-3 col-start-1 row-start-2 min-w-0 @min-[40rem]:col-span-1 @min-[40rem]:col-start-2 @min-[40rem]:row-start-1">
            <TimeRangeSlider openTime={schedule.openTime} closeTime={schedule.closeTime} dayLabel={day}
              disabled={disabled} onChange={times => onChange(times)} />
          </div>
        </>
      )}
      <label className="col-start-3 row-start-1 flex min-h-11 cursor-pointer items-center justify-end gap-1.5 text-xs text-text-muted @min-[40rem]:col-start-4">
        <Input type="checkbox" checked={closed} disabled={disabled} aria-label={`Выходной, ${day}`}
          onChange={event => {
            const isClosed = event.target.checked;
            onChange({
              isClosed,
              ...(!isClosed && !schedule.openTime ? { openTime: '08:00' } : {}),
              ...(!isClosed && !schedule.closeTime ? { closeTime: '22:00' } : {}),
            });
          }} />
        Выходной
      </label>
      {!closed && <div className="col-span-full row-start-4 min-w-0 space-y-1">
        <BreakIntervals schedule={schedule} compact onChange={extraIntervals => onChange({ extraIntervals })} />
      </div>}
      {invalid && <p className="col-span-full row-start-3 pb-1 text-xs text-red-700 dark:text-red-300">Введите время в формате ЧЧ:ММ.</p>}
    </div>
  );
}

const TimeInput: React.FC<{
  label: string;
  value: string;
  disabled?: boolean;
  compact?: boolean;
  className?: string;
  onChange: (value: string) => void;
}> = ({ label, value, disabled, compact, className, onChange }) => (
  <Input
    type="text"
    inputMode="numeric"
    aria-label={label}
    pattern="([01][0-9]|2[0-3]):[0-5][0-9]"
    placeholder="HH:mm"
    maxLength={5}
    value={value}
    disabled={disabled}
    onChange={(event) => onChange(event.target.value)}
    onBlur={(event) => {
      const normalized = normalizeTime24(event.target.value);
      if (normalized && normalized !== event.target.value) onChange(normalized);
    }}
    className={`font-mono tabular-nums ${className ?? (compact ? 'h-8 w-20 px-2 text-xs' : '')} ${compact && className ? 'text-xs' : ''}`}
  />
);

export function getDefaultSchedules(): AdminShopSchedule[] {
  return [
    { dayOfWeek: 0, openTime: '08:00', closeTime: '22:00' },
    { dayOfWeek: 1, openTime: '08:00', closeTime: '22:00' },
    { dayOfWeek: 2, openTime: '08:00', closeTime: '22:00' },
    { dayOfWeek: 3, openTime: '08:00', closeTime: '22:00' },
    { dayOfWeek: 4, openTime: '08:00', closeTime: '22:00' },
    { dayOfWeek: 5, openTime: '10:00', closeTime: '22:00' },
    { dayOfWeek: 6, openTime: '10:00', closeTime: '22:00' },
  ];
}
