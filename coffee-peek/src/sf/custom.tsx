// Generated from the original CoffeePeek SVG masters. Do not edit geometry here.
import { forwardRef } from 'react';
import type { IconProps, Icon } from '@phosphor-icons/react';
import { Avocado as OriginalAvocado, Bread as OriginalBread, CoffeeBean as OriginalCoffeeBean, Egg as OriginalEgg, Factory as OriginalFactory, GrainsSlash as OriginalGrainsSlash, Polygon as OriginalPolygon } from '@phosphor-icons/react';

function outline(paths: readonly string[], fallback: Icon) {
  return forwardRef<SVGSVGElement, IconProps>(
    ({ size = 24, color = 'currentColor', weight, mirrored, children, ...rest }, ref) => {
      if (weight && weight !== 'regular') {
        const Original = fallback;
        return <Original {...rest} ref={ref} size={size} color={color} weight={weight} mirrored={mirrored}>{children}</Original>;
      }
      return (
        <svg ref={ref} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color}
          strokeWidth={1.65} strokeLinecap="round" strokeLinejoin="round" {...rest}>
          <g transform={mirrored ? 'translate(24 0) scale(-1 1)' : undefined}>
            {paths.map(d => <path key={d} d={d} />)}
          </g>
          {children}
        </svg>
      );
    }
  );
}

export const Avocado = outline(["M3.15 14.15h17.7m-17.7 0c.38 3.73 3.84 6.25 8.85 6.25s8.47-2.52 8.85-6.25", "M9.15 12.02c-.72-4.58 2.96-7.63 8.95-7.88-.18 4.82-3.1 8.3-7.07 8.3m-2.86.35 4.92-4.15"], OriginalAvocado);
export const Bread = outline(["M2.75 15.17C2.75 9.63 7 5.76 12.62 5.76c4.85 0 8.63 3.28 8.63 7.72 0 3.05-2.31 4.93-5.42 4.93H6.15c-2.09 0-3.4-1.12-3.4-3.24Z", "M7.06 12.58c.34-1.18 1.02-2.09 2.01-2.68m1.59 1.97c.38-1.23 1.07-2.14 2.03-2.72m1.64 2.52c.37-1.06.98-1.88 1.84-2.4"], OriginalBread);
export const CoffeeBean = outline(["M18.7 4.5c2.84 2.7 2.01 7.8-1.91 11.55-3.91 3.74-9.17 4.59-11.98 1.88-2.84-2.7-2.01-7.8 1.91-11.55C10.63 2.64 15.89 1.79 18.7 4.5z", "M16.91 3.45c.53 3.05-.65 5.85-4.77 7.76-4.48 2.07-5.4 4.85-5.34 7.81"], OriginalCoffeeBean);
export const Egg = outline(["M9.1 4.62c3.65-1.37 8.05.65 8.69 4.22.18 1.01.29 1.49 1.34 2.28 1.37 1.03 2.08 2.47 1.78 4.21-.48 2.75-3.05 4.09-6.18 3.6-2.16-.33-3.5-.06-5.31.6-2.82 1.03-5.44-.65-6.09-3.34-.54-2.21.15-4.31 1.58-5.71 1.27-1.26 1.14-4.69 4.19-5.86z", "M15.28 11.91a3.36 3.36 0 1 1-6.72 0 3.36 3.36 0 0 1 6.72 0z"], OriginalEgg);
export const Factory = outline(["M3.55 20.48h17m-15.06-.65V9.85c0-.76.61-1.38 1.38-1.38h10.26c.76 0 1.38.62 1.38 1.38v9.98", "M9.18 8.47V6.67L7.18 3.77h9.64l-2 2.9v1.8", "M15.38 14.3a3.38 3.38 0 1 1-6.76 0 3.38 3.38 0 0 1 6.76 0zM12 14.3l1.06-1.23"], OriginalFactory);
export const GrainsSlash = outline(["M5 4l14 16", "M12.17 3.12c-1.61 1.62-1.92 3.3-.91 4.83m2.11-.48c.57-1.55.15-3.02-1.2-4.35m2.53 8.14c1.72-.33 2.77-1.52 3.16-3.61-1.79.02-3.15.74-3.9 1.82m2.85 4.51c1.4-.45 2.24-1.37 2.63-2.74", "M10.42 13.34c-.72-1.36-2.03-2.13-3.76-2.08.23 2.23 1.46 3.49 3.77 3.86m2.04 1.75v3.63"], OriginalGrainsSlash);
export const MapZones = outline(["M3.25 8.03 8.53 4.75l5.08 1.99 4.67-1.15 2.5 4.77-1.81 6.57-5.22 3.68-5.91-1.73L3.23 15z", "M7.75 12.86l3.51-3.37m-1.51 6.86 5.59-5.36m-.92 5.08 2.16-2.08"], OriginalPolygon);
