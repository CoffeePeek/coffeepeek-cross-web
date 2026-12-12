// Generated from the original CoffeePeek SVG masters. Do not edit geometry here.
import { forwardRef } from 'react';
import type { LucideProps } from 'lucide-react';

export const GripVertical = forwardRef<SVGSVGElement, LucideProps>(
  ({ size = 24, color = 'currentColor', strokeWidth, absoluteStrokeWidth, children, ...rest }, ref) => {
    void strokeWidth; void absoluteStrokeWidth;
    return (
      <svg ref={ref} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color}
        strokeWidth={1.65} strokeLinecap="round" strokeLinejoin="round" {...rest}>
        <path d="M9 6.7 12 3.7l3 3m-6 10.6 3 3 3-3M7.05 10.35h9.9m-9.9 3.3h9.9" />
        {children}
      </svg>
    );
  }
);
