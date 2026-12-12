import { ArrowDown, ArrowUp } from "../../sf/icons";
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
  return <div role="group" aria-label="Сортировка кофеен" className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-2 sm:flex">
    <label htmlFor={id} className="col-span-2 text-sm font-medium text-text-muted dark:text-stone-400">Сортировка</label>
    <NativeSelect id={id} value={value} onChange={event => onChange(event.target.value as T)} className="min-h-11 min-w-0 sm:min-h-9">
      {options.map(option => <option key={option.value} value={option.value} disabled={option.disabled}>{option.label}</option>)}
    </NativeSelect>
    <Button type="button" variant="secondary" size="sm" className="min-h-11 sm:min-h-9"
      aria-label="Изменить направление сортировки" title={direction === 'asc' ? 'По возрастанию — изменить на убывание' : 'По убыванию — изменить на возрастание'} onClick={() => onDirectionChange(direction === 'asc' ? 'desc' : 'asc')}>
      {direction === 'asc' ? <ArrowUp className="h-4 w-4" aria-hidden /> : <ArrowDown className="h-4 w-4" aria-hidden />}
      <span className="sm:inline">{direction === 'asc' ? 'По возрастанию' : 'По убыванию'}</span>
    </Button>
  </div>;
}
