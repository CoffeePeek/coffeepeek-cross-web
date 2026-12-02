import { ArrowDown, ArrowUp } from 'lucide-react';
import { Button } from '../ui/Button';
import { NativeSelect } from '../ui/NativeSelect';
import type { ShopSortDirection } from '../../api/shopListFilters';

interface ShopListSortProps<T extends string> {
  id: string;
  value: T;
  direction: ShopSortDirection;
  options: { value: T; label: string; disabled?: boolean }[];
  onChange: (value: T) => void;
  onDirectionChange: (direction: ShopSortDirection) => void;
}

export function ShopListSort<T extends string>({ id, value, direction, options, onChange, onDirectionChange }: ShopListSortProps<T>) {
  return <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
    <label htmlFor={id} className="text-sm font-medium text-text-muted dark:text-stone-400">Сортировка</label>
    <NativeSelect id={id} value={value} onChange={event => onChange(event.target.value as T)} className="min-h-11 sm:min-h-9">
      {options.map(option => <option key={option.value} value={option.value} disabled={option.disabled}>{option.label}</option>)}
    </NativeSelect>
    <Button type="button" variant="secondary" size="sm" className="min-h-11 sm:min-h-9"
      aria-label="Изменить направление сортировки" onClick={() => onDirectionChange(direction === 'asc' ? 'desc' : 'asc')}>
      {direction === 'asc' ? <ArrowUp className="h-4 w-4" aria-hidden /> : <ArrowDown className="h-4 w-4" aria-hidden />}
      {direction === 'asc' ? 'По возрастанию' : 'По убыванию'}
    </Button>
  </div>;
}
