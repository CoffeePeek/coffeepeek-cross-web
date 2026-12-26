import type { ReactNode } from 'react';
import { fullStop } from '../../utils/fullStop';
import Gear, { type GearName } from '../Gear';
import Header from '../Header';

/** Sign-in, password and confirmation pages: one coffee thing, a heading and a form in the middle. */
export default function AuthLayout({ gear, title, children }: { gear: GearName; title: string; children: ReactNode }) {
  return <div className="auth-page">
    <Header />
    <main id="main-content">
      <div className="auth-card">
        <Gear name={gear} lazy={false} />
        <h1 className="site-title">{fullStop(title)}</h1>
        {children}
      </div>
    </main>
  </div>;
}
