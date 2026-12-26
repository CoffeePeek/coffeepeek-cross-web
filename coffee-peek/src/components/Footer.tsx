import type { ReactNode, CSSProperties } from 'react';
import { Link, useInRouterContext } from 'react-router-dom';
import { InstagramLogo, ThreadsLogo } from '@phosphor-icons/react';
import { useTheme } from '../contexts/ThemeContext';
import { brand, getThemeColors } from '../design-system';
import { LEGAL_ROUTES } from '../constants/legalRoutes';
import City from './call/City';
import Wordmark from './Wordmark';
import './Footer.css';

const contacts = [
  { question: 'есть вопрос или идея?', label: 'напиши нам', href: '/support' },
  { question: 'у тебя кофейня или обжарка?', label: 'coffeepeek для бизнеса', href: '/business' },
  { question: 'ещё нет приложения?', label: 'как установить', href: '/download' },
];

const socials = [
  { label: 'Instagram', href: 'https://www.instagram.com/coffeepeek.by/', Icon: InstagramLogo },
  { label: 'Threads', href: 'https://www.threads.com/@coffeepeek.by', Icon: ThreadsLogo },
];

function FooterLink({ href, children, className, label }: { href: string; children: ReactNode; className?: string; label?: string }) {
  const inRouter = useInRouterContext();
  const external = href.startsWith('https://');
  const props = { className, 'aria-label': label, target: external ? '_blank' : undefined, rel: external ? 'noopener noreferrer' : undefined };
  return inRouter
    ? <Link to={href} reloadDocument={href === '/support'} {...props}>{children}</Link>
    : <a href={href} {...props}>{children}</a>;
}

/** Contacts in one card, then a bar with the name and the legal documents. `city` drops the frame and ends /new with the photo that opens it. */
export default function Footer({ city = false }: { city?: boolean }) {
  const { theme } = useTheme();
  const c = getThemeColors(theme);

  return (
    <footer className={`site-footer ${city ? 'is-city' : ''}`} style={{
      background: c.background, color: c.textPrimary,
      '--footer-background': c.background, '--footer-surface': c.surface, '--footer-border': c.border, '--footer-text': c.textPrimary, '--footer-muted': c.textSecondary, '--footer-accent': brand.primary,
    } as CSSProperties}>
      <div className="site-footer-card">
        {contacts.map(({ question, label, href }) => <p key={href}>{question}<FooterLink href={href}>{label}</FooterLink></p>)}
        <div>мы в соцсетях.
          <span>{socials.map(({ label, href, Icon }) => <FooterLink key={href} href={href} label={label}><Icon size={26} aria-hidden="true" /></FooterLink>)}</span>
        </div>
      </div>
      {city && <City className="site-footer-city" lazy />}
      <div className="site-footer-bar">
        <div>
          <FooterLink href="/" className="site-footer-brand"><Wordmark /></FooterLink>
          <nav className="site-footer-legal" aria-label="Документы">
            <FooterLink href={LEGAL_ROUTES.terms}>условия</FooterLink>
            <FooterLink href={LEGAL_ROUTES.privacy}>конфиденциальность</FooterLink>
          </nav>
        </div>
      </div>
    </footer>
  );
}
