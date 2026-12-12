import React from 'react';
import { ChevronDown } from "../../sf/icons";
import { cn } from '../../lib/utils';

export const NativeSelect = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(
  ({ className, children, ...props }, ref) => (
    <div className="relative">
      <select
        ref={ref}
        className={cn('h-9 w-full appearance-none rounded-md border border-border-light bg-white py-1 pl-3 pr-8 text-sm text-text-main shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus disabled:cursor-not-allowed disabled:opacity-50 dark:border-border-dark dark:bg-surface-dark dark:text-white', className)}
        {...props}
      >
        {children}
      </select>
      <ChevronDown aria-hidden className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
    </div>
  ),
);
NativeSelect.displayName = 'NativeSelect';
