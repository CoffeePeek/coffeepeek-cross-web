import type { ReactNode, CSSProperties } from 'react';
import { Link, useInRouterContext } from 'react-router-dom';
import { InstagramLogo, ThreadsLogo } from '@phosphor-icons/react';
import { useTheme } from '../contexts/ThemeContext';
import { brand, getThemeColors } from '../design-system';
import { LEGAL_ROUTES } from '../constants/legalRoutes';
import LogoMark from './LogoMark';
import './Footer.css';

const contacts = [
  { question: 'Есть вопрос или идея?', label: 'Напиши нам', href: '/support' },
  { question: 'У тебя кофейня или обжарка?', label: 'CoffeePeek для бизнеса', href: '/business' },
  { question: 'Ещё нет приложения?', label: 'Как установить', href: '/download' },
];

const socials = [
  { label: 'Instagram', href: 'https://www.instagram.com/coffeepeek.by/', Icon: InstagramLogo },
  { label: 'Threads', href: 'https://www.threads.com/@coffeepeek.by', Icon: ThreadsLogo },
];

function FooterLink({ href, children, className, label }: { href: string; children: ReactNode; className?: string; label?: string }) {
  const inRouter = useInRouterContext();
  const external = href.startsWith('https://') || href === LEGAL_ROUTES.index;
  const props = { className, 'aria-label': label, target: external ? '_blank' : undefined, rel: external ? 'noopener noreferrer' : undefined };
  return inRouter
    ? <Link to={href} reloadDocument={href === '/support'} {...props}>{children}</Link>
    : <a href={href} {...props}>{children}</a>;
}

/** Contacts in one card, then a bar with the name and Legal. */
export default function Footer() {
  const { theme } = useTheme();
  const c = getThemeColors(theme);

  return (
    <footer className="site-footer" style={{
      background: c.background, color: c.textPrimary,
      '--footer-border': c.border, '--footer-text': c.textPrimary, '--footer-muted': c.textSecondary, '--footer-accent': brand.primary,
    } as CSSProperties}>
      <div className="site-footer-card">
        {contacts.map(({ question, label, href }) => <p key={href}>{question}<FooterLink href={href}>{label}</FooterLink></p>)}
        <div>Мы в соцсетях
          <span>{socials.map(({ label, href, Icon }) => <FooterLink key={href} href={href} label={label}><Icon size={26} aria-hidden="true" /></FooterLink>)}</span>
        </div>
      </div>
      <div className="site-footer-bar">
        <div>
          <FooterLink href="/" className="site-footer-brand">
            <LogoMark size={40} /><span>Coffee<span style={{ color: brand.primary }}>Peek</span></span>
          </FooterLink>
          <FooterLink href={LEGAL_ROUTES.index} className="site-footer-legal">Legal</FooterLink>
        </div>
      </div>
    </footer>
  );
}
