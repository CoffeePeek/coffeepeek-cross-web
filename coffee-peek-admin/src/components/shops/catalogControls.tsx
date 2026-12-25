import React from 'react';
import {
  CATALOG_TAG_OPTIONS,
  COFFEE_FOCUS_LABELS,
  COFFEE_FOCUS_OPTIONS,
  CoffeeFocus,
} from '../../constants/shopCatalog';
import { Badge } from '../ui/Badge';

export const CoffeeFocusPicker: React.FC<{
  value?: CoffeeFocus;
  onChange: (value: CoffeeFocus) => void;
  disabled?: boolean;
  compact?: boolean;
}> = ({ value, onChange, disabled, compact = false }) => (
  <div className={compact ? 'grid grid-cols-3 gap-1.5' : 'grid grid-cols-1 sm:grid-cols-3 gap-2'}>
    {COFFEE_FOCUS_OPTIONS.map((option) => {
      const active = value === option.value;
      return (
        <button
          key={option.value}
          type="button"
          disabled={disabled}
          onClick={() => onChange(option.value)}
          aria-pressed={active}
          title={compact ? option.hint : undefined}
          className={[
            'flex border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus disabled:cursor-not-allowed disabled:opacity-50',
            compact ? 'min-h-11 items-center justify-center rounded-md px-2 py-2 text-center' : 'min-h-[72px] flex-col items-start gap-1 rounded-xl px-3 py-3 text-left',
            active
              ? 'border-primary bg-primary/10'
              : 'border-border-light dark:border-border-dark hover:border-primary/60',
          ].join(' ')}
        >
          <span className={`${compact ? 'text-xs font-medium' : 'text-sm font-semibold'} text-text-main dark:text-white font-display`}>
            {!compact && `${option.key}. `}{option.label}
          </span>
          {!compact && <span className="text-xs text-text-muted dark:text-stone-400 font-body">{option.hint}</span>}
        </button>
      );
    })}
  </div>
);

export type CatalogTagOption = { slug: string; label: string };

export const CatalogTagChips: React.FC<{
  value: string[];
  onChange: (next: string[]) => void;
  options?: CatalogTagOption[];
  disabled?: boolean;
}> = ({ value, onChange, options = CATALOG_TAG_OPTIONS, disabled }) => (
  <div className="flex flex-wrap gap-1.5">
    {options.map((tag) => {
      const active = value.includes(tag.slug);
      return (
        <button
          key={tag.slug}
          type="button"
          disabled={disabled}
          onClick={() =>
            onChange(active ? value.filter((slug) => slug !== tag.slug) : [...value, tag.slug])
          }
          className={
            active
              ? 'inline-flex items-center rounded-full px-2.5 py-[5px] text-[13px] font-medium font-body border border-text-main bg-text-main text-white dark:border-white dark:bg-white dark:text-black'
              : 'inline-flex items-center rounded-full px-2.5 py-[5px] text-[13px] font-medium font-body border border-border-light dark:border-border-dark bg-white dark:bg-surface-dark text-text-main dark:text-white hover:border-text-muted dark:hover:border-stone-500 transition-colors'
          }
        >
          {tag.label}
        </button>
      );
    })}
  </div>
);

export const FocusBadge: React.FC<{ focus?: CoffeeFocus }> = ({ focus }) =>
  focus ? <Badge variant="info">{COFFEE_FOCUS_LABELS[focus]}</Badge> : <span className="text-stone-500">—</span>;
