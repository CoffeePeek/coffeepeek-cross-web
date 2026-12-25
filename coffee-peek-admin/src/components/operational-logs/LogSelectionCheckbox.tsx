import { useEffect, useRef } from 'react';

export function LogSelectionCheckbox({ checked, mixed = false, disabled, label, onChange }: {
  checked: boolean;
  mixed?: boolean;
  disabled?: boolean;
  label: string;
  onChange: (checked: boolean) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { if (input.current) input.current.indeterminate = mixed; }, [mixed]);
  return <label className="flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center has-[:disabled]:cursor-default">
    <input ref={input} type="checkbox" aria-label={label} aria-checked={mixed ? 'mixed' : checked}
      checked={checked} disabled={disabled} onChange={event => onChange(event.target.checked)}
      className="h-4 w-4 cursor-inherit rounded border-border-light accent-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-40" />
  </label>;
}
