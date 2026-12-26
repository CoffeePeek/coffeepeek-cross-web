import { useTheme } from '../../contexts/ThemeContext';

/** The Gates of Minsk by Egor Kunovsky (Unsplash License), graded by scripts/minsk-photo. Opens the home page and closes every page under the footer. */
export default function City({ className, lazy = false }: { className: string; lazy?: boolean }) {
  const { theme } = useTheme();
  return <picture>
    <source media="(max-width: 767px)" srcSet={`/images/call/minsk-${theme}-mobile.webp`} width={900} height={1400} />
    <img className={className} src={`/images/call/minsk-${theme}.webp`} alt="" width={2400} height={1400}
      loading={lazy ? 'lazy' : undefined} fetchPriority={lazy ? undefined : 'high'} />
  </picture>;
}
