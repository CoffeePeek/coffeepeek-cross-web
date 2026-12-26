import { usePageTitle } from '../hooks/usePageTitle';
import { LEGAL_ROUTES } from '../constants/legalRoutes';

const documents = [
  { label: 'Условия использования', href: LEGAL_ROUTES.terms },
  { label: 'Политика конфиденциальности', href: LEGAL_ROUTES.privacy },
  { label: 'Настройки cookie', href: `${LEGAL_ROUTES.privacy}#analytics-settings` },
];

/** A plain sheet that opens in its own tab from the footer: white in both themes, without the site's header and footer. */
export default function LegalPage() {
  usePageTitle('Legal', { description: 'Документы CoffeePeek: условия использования, политика конфиденциальности и настройки cookie.' });
  return <main id="main-content" className="min-h-screen bg-white px-5 py-10 text-[#1C1917] [color-scheme:light] sm:px-10">
    <h1 className="text-[32px] font-bold tracking-tight">Legal</h1>
    <ul className="mt-4 list-disc pl-6 text-lg">
      {documents.map(({ label, href }) => <li key={href}>
        <a href={href} className="inline-flex min-h-11 items-center text-[#1D4ED8]! underline! underline-offset-4 hover:text-[#1E3A8A]!">{label}</a>
      </li>)}
    </ul>
  </main>;
}
