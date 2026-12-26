import type { ReactNode } from 'react';
import { fullStop } from '../utils/fullStop';
import Gear, { type GearName } from './Gear';

interface PageHeadProps {
  title: string;
  lead?: ReactNode;
  /** Two things beside the heading on a computer; phones show the first one above it unless the page is `compact`. */
  gear?: readonly [GearName, GearName?];
  compact?: boolean;
  id?: string;
  children?: ReactNode;
}

/** The top of every page: a big lower-case heading in the middle, one line under it, coffee gear around. */
export default function PageHead({ title, lead, gear, compact = false, id, children }: PageHeadProps) {
  return <div className={`page-head ${compact ? 'is-compact' : ''}`}>
    {gear && <div className="page-head-gear" aria-hidden="true">{gear.map(name => name && <Gear key={name} name={name} lazy={false} />)}</div>}
    <h1 id={id} className="site-title">{fullStop(title)}</h1>
    {lead && <p className="site-lead">{lead}</p>}
    {children}
  </div>;
}
