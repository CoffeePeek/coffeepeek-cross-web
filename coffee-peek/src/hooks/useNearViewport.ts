import { useEffect, useRef, useState } from 'react';

/** Turns true once the element comes within `margin` of the screen, so its data can load just in time. */
export function useNearViewport<T extends HTMLElement>(margin = '600px') {
  const ref = useRef<T>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    if (!ref.current || near) return;
    const observer = new IntersectionObserver(entries => { if (entries.some(entry => entry.isIntersecting)) setNear(true); }, { rootMargin: margin });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [margin, near]);
  return [ref, near] as const;
}
