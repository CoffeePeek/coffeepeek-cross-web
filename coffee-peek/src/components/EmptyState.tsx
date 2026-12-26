import type { ReactNode } from 'react';
import { fullStop } from '../utils/fullStop';
import Gear, { type GearName } from './Gear';

interface EmptyStateProps {
  gear: GearName;
  title: string;
  text?: ReactNode;
  heading?: 'h1' | 'h2' | 'h3';
  alert?: boolean;
  children?: ReactNode;
}

/** Nothing found or nothing loaded: one thing, one sentence, one way out. */
export default function EmptyState({ gear, title, text, heading: Heading = 'h2', alert = false, children }: EmptyStateProps) {
  return <div className="empty-state" role={alert ? 'alert' : undefined}>
    <Gear name={gear} />
    <Heading className="site-heading">{fullStop(title)}</Heading>
    {text && <p>{text}</p>}
    {children && <div>{children}</div>}
  </div>;
}
