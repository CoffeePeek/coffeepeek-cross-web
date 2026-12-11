import React from 'react';
import type { DetailedCoffeeShop } from '../../api/coffeeshop';
import { useToast } from '../../contexts/ToastContext';
import { instagramHandle, instagramUrl } from '../../utils/shopUtils';
import { AppIcon } from '../icons';
import { captureAnalyticsEvent } from '../../lib/analytics';
import { useFeatureExposure } from '../../hooks/useFeatureExposure';

export interface ContactLinksData {
  phone?: string | null;
  website?: string | null;
  instagram?: string | null;
  email?: string | null;
}

interface ContactButtonsProps {
  shop: DetailedCoffeeShop;
  cardBg: string;
  borderColor: string;
  textMain: string;
  textMuted: string;
}

type ContactAnalyticsEntryPoint = 'shop_detail' | 'shop_contacts' | 'mobile_actions' | 'shop_header';

export interface ContactLinksCardProps {
  contact?: ContactLinksData | null;
  heading?: string;
  ariaLabel?: string;
  analyticsEntryPoint?: ContactAnalyticsEntryPoint;
  sectionRef?: React.Ref<HTMLElement>;
}

type ContactLink = { href: string; label: string; icon: string; action: 'website' | 'instagram' | 'email'; external?: boolean };

function webHref(value: string | null | undefined): string | null {
  const raw = value?.trim();
  if (!raw || /[\u0000-\u0020\u007f]/.test(raw)) return null;
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:/i.test(raw) ? raw : `https://${raw.replace(/^\/\//, '')}`);
    return (url.protocol === 'https:' || url.protocol === 'http:') && url.hostname && !url.username && !url.password ? url.href : null;
  } catch { return null; }
}

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch { /* Older browsers can still copy using the selected text. */ }
  let field: HTMLTextAreaElement | undefined;
  const previousFocus = document.activeElement as HTMLElement | null;
  try {
    field = document.createElement('textarea');
    field.value = text;
    field.setAttribute('readonly', '');
    field.style.position = 'fixed';
    field.style.left = '-9999px';
    document.body.appendChild(field);
    field.select();
    return document.execCommand('copy');
  }
  catch { return false; }
  finally { field?.remove(); previousFocus?.focus(); }
}

const linkClass = 'flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-xl px-4 py-3 text-left text-[15px] leading-5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-[var(--shop-accent)]';

const ContactRow: React.FC<{ link: ContactLink; analyticsEntryPoint?: ContactAnalyticsEntryPoint }> = ({ link, analyticsEntryPoint }) => (
  <a
    href={link.href}
    target={link.external ? '_blank' : undefined}
    rel={link.external ? 'noopener noreferrer' : undefined}
    onClick={analyticsEntryPoint ? () => captureAnalyticsEvent('shop_action_clicked', { action: link.action, entry_point: analyticsEntryPoint }) : undefined}
    className={linkClass}
    style={{ color: 'var(--shop-text)' }}
  >
    <AppIcon name={link.icon} size={24} className="shrink-0" color="var(--shop-accent)" />
    <span className="min-w-0 flex-1 break-words [overflow-wrap:anywhere]">{link.label}</span>
    <AppIcon name="chevron_right" size={18} className="shrink-0" color="var(--shop-muted)" />
  </a>
);

function buildContactState(contact?: ContactLinksData | null) {
  const phone = contact?.phone?.trim();
  const digits = phone?.replace(/[\s().-]/g, '');
  const phoneHref = digits && /^\+?\d{3,15}$/.test(digits) ? `tel:${digits}` : null;
  const website = webHref(contact?.website);
  const instagram = contact?.instagram?.trim();
  const instagramHref = instagram ? webHref(instagramUrl(instagram)) : null;
  const email = contact?.email?.trim();
  const emailHref = email && /^[^\s@<>?]+@[^\s@<>?]+\.[^\s@<>?]+$/.test(email) ? `mailto:${encodeURIComponent(email).replace(/%40/i, '@')}` : null;
  const links: ContactLink[] = [
    ...(instagramHref ? [{ href: instagramHref, label: instagramHandle(instagram!), icon: 'instagram-logo', action: 'instagram' as const, external: true }] : []),
    ...(website ? [{ href: website, label: website.replace(/^https?:\/\//, '').replace(/\/$/, ''), icon: 'public', action: 'website' as const, external: true }] : []),
    ...(emailHref ? [{ href: emailHref, label: email!, icon: 'mail', action: 'email' as const }] : []),
  ];
  return { phone, phoneHref, links, hasContent: !!phoneHref || links.length > 0 };
}

export const ContactLinksCard: React.FC<ContactLinksCardProps> = ({
  contact,
  heading = 'Контакты',
  ariaLabel = 'Контакты',
  analyticsEntryPoint,
  sectionRef,
}) => {
  const { showToast } = useToast();
  const { phone, phoneHref, links, hasContent } = buildContactState(contact);
  if (!hasContent) return null;

  const copyPhone = async () => {
    if (!phone) return;
    if (analyticsEntryPoint) {
      captureAnalyticsEvent('shop_action_clicked', { action: 'phone_copy', entry_point: analyticsEntryPoint });
    }
    const copied = await copyText(phone);
    showToast(copied ? 'Номер скопирован' : 'Не удалось скопировать номер', copied ? 'success' : 'error');
  };

  return (
    <section ref={sectionRef} className="min-w-0" aria-label={ariaLabel}>
      {heading && (
        <h2
          className="shop-section-heading mb-3 text-[21px] font-bold leading-tight tracking-tight"
          style={{ color: 'var(--shop-text)' }}
        >
          {heading}
        </h2>
      )}
      <div
        className="shop-detail-card min-w-0 overflow-hidden rounded-[24px] border"
        style={{
          borderColor: 'var(--shop-border)',
          background: 'var(--shop-surface)',
          color: 'var(--shop-text)',
        }}
      >
        {phoneHref && (
          <div className="flex min-w-0 items-center pr-2">
            <a href={phoneHref} aria-label={`Позвонить: ${phone}`} className={linkClass} style={{ color: 'var(--shop-text)' }}>
              <AppIcon name="call" size={24} className="shrink-0" color="var(--shop-accent)" />
              <span className="min-w-0 flex-1 break-words select-text">{phone}</span>
            </a>
            <button
              type="button"
              onClick={() => void copyPhone()}
              aria-label="Скопировать номер телефона"
              title="Скопировать номер"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-0 bg-transparent p-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--shop-accent)]"
              style={{ color: 'var(--shop-muted)' }}
            >
              <AppIcon name="content_copy" size={20} />
            </button>
          </div>
        )}
        {links.map((link, index) => (
          <div key={link.action} className={phoneHref || index ? 'border-t' : ''} style={{ borderColor: 'var(--shop-border)' }}>
            <ContactRow link={link} analyticsEntryPoint={analyticsEntryPoint} />
          </div>
        ))}
      </div>
    </section>
  );
};

export const ContactButtons: React.FC<ContactButtonsProps> = ({ shop }) => {
  const { hasContent } = buildContactState(shop.shopContact);
  const exposureRef = useFeatureExposure<HTMLElement>('shop_contacts', 'shop_detail', hasContent);
  if (!hasContent) return null;

  return (
    <ContactLinksCard
      contact={shop.shopContact}
      heading="Контакты"
      ariaLabel="Контакты кофейни"
      analyticsEntryPoint="shop_contacts"
      sectionRef={exposureRef}
    />
  );
};
