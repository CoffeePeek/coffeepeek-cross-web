import PublicAddressPage from '../components/PublicAddressPage';
import React, { Suspense } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useTheme } from '../contexts/ThemeContext';
import ServerContentSwap from '../components/ServerContentSwap';
import WobbleRing from '../components/WobbleRing';
import { AuthenticatedLayout } from '../components/layouts/AuthenticatedLayout';
import { lazyWithRetry } from '../utils/lazyWithRetry';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { topicsOfCity } from '../seo/cityTopics';
import cityCatalog from '../seo/cityCatalog.json';
import { APP_DOWNLOAD_PATH } from '../utils/appDownload';
import { NEWSLETTER_PREFERENCES_PATH } from '../constants/legalRoutes';

const LandingPage = lazyWithRetry(() => import('../pages/LandingPage'));
const CoffeeCallPage = lazyWithRetry(() => import('../pages/CoffeeCallPage'));
const BusinessPage = lazyWithRetry(() => import('../pages/BusinessPage'));
const TrackedLinkPage = lazyWithRetry(() => import('../pages/TrackedLinkPage'));
const AppDownloadPage = lazyWithRetry(() => import('../pages/AppDownloadPage'));
const PicksPage = lazyWithRetry(() => import('../pages/PicksPage'));
const PickDetailPage = lazyWithRetry(() => import('../pages/PickDetailPage'));
const DiscoverySearchPage = lazyWithRetry(() => import('../pages/DiscoverySearchPage'));
const CoffeeDetailPage = lazyWithRetry(() => import('../pages/CoffeeDetailPage'));
const RoasterDetailPage = lazyWithRetry(() => import('../pages/RoasterDetailPage'));
const MapExplorePage = lazyWithRetry(() => import('../pages/MapExplorePage'));
const CoffeeShopPage = lazyWithRetry(() => import('../pages/CoffeeShopPage'));
const CheckInPage = lazyWithRetry(() => import('../pages/CheckInPage'));
const UserProfilePage = lazyWithRetry(() => import('../pages/UserProfilePage'));
const PrivacyPolicyPage = lazyWithRetry(() => import('../pages/PrivacyPolicyPage'));
const TermsOfServicePage = lazyWithRetry(() => import('../pages/TermsOfServicePage'));
const LegalPage = lazyWithRetry(() => import('../pages/LegalPage'));
const ErrorPage = lazyWithRetry(() => import('../pages/ErrorPage'));
const LoginPage = lazyWithRetry(() => import('../pages/LoginPage'));
const DeleteAccountPage = lazyWithRetry(() => import('../pages/DeleteAccountPage'));
const NewsletterSettingsPage = lazyWithRetry(() => import('../pages/NewsletterSettingsPage'));
const ConfirmAccountDeletionPage = lazyWithRetry(() => import('../pages/ConfirmAccountDeletionPage'));
const ConfirmEmailPage = lazyWithRetry(() => import('../pages/ConfirmEmailPage'));
const ForgotPasswordPage = lazyWithRetry(() => import('../pages/ForgotPasswordPage'));
const ResetPasswordPage = lazyWithRetry(() => import('../pages/ResetPasswordPage'));

const retiredRoutes = [
  '/feed', '/coffees/*', '/cities/*',
  '/coffee-zones/*', '/settings/*', '/profile', '/my/*', '/reviews', '/check-ins',
  '/collections/*', '/dashboard', '/coffeeshops', '/shop-change-requests', '/register', '/logout',
  '/coffee-shops/new', '/shops/new', '/roasters/new', '/coffee-shops/:shopId/edit', '/shops/:shopId/edit',
  '/coffee-shops/:shopId/checkin', '/shops/:shopId/checkin',
  '/coffee-shops/:shopId/check-ins/*', '/shops/:shopId/check-ins/*', '/check-ins/:checkInId/edit',
];

const LoadingFallback = () => {
  const { theme } = useTheme();
  return <div className={`flex min-h-screen items-center justify-center ${theme === 'dark' ? 'bg-[#1A1412]' : 'bg-[#FAFAF9]'}`}><WobbleRing size={48} /></div>;
};

export const AppRoutes: React.FC = () => {
  const { pathname } = useLocation();
  return (
    <ErrorBoundary resetKey={pathname}><Suspense fallback={<LoadingFallback />}><ServerContentSwap /><Routes>
      <Route path="/" element={<LandingPage />} />
      {/* Home page candidate: unlinked and noindex until it replaces LandingPage. */}
      <Route path="/new" element={<CoffeeCallPage />} />
      <Route path="/business" element={<BusinessPage />} />
      <Route path="/l/:code" element={<TrackedLinkPage />} />
      <Route path="/picks" element={<AuthenticatedLayout><PicksPage /></AuthenticatedLayout>} />
      <Route path="/picks/:slug" element={<AuthenticatedLayout><PickDetailPage /></AuthenticatedLayout>} />
      <Route path="/search" element={<AuthenticatedLayout><DiscoverySearchPage initialTab="shops" /></AuthenticatedLayout>} />
      <Route path="/shops" element={<AuthenticatedLayout><DiscoverySearchPage key={pathname} /></AuthenticatedLayout>} />
      <Route path="/shops/page/:number" element={<AuthenticatedLayout><DiscoverySearchPage key={pathname} /></AuthenticatedLayout>} />
      {cityCatalog.flatMap(({ slug }) => {
        const path = `/cities/${slug}`;
        return [path, `${path}/page/:number`, ...topicsOfCity(slug).flatMap(topic => [topic.path, `${topic.path}/page/:number`])]
          .map(route => <Route key={route} path={route} element={<AuthenticatedLayout><DiscoverySearchPage key={pathname} /></AuthenticatedLayout>} />);
      })}
      <Route path="/roasters" element={<AuthenticatedLayout><DiscoverySearchPage initialTab="roasters" /></AuthenticatedLayout>} />
      <Route path="/roasters/:roasterId" element={<AuthenticatedLayout><PublicAddressPage kind="roasters" param="roasterId"><RoasterDetailPage /></PublicAddressPage></AuthenticatedLayout>} />
      <Route path="/coffees/:slug" element={<AuthenticatedLayout><CoffeeDetailPage key={pathname} /></AuthenticatedLayout>} />
      <Route path="/map" element={<AuthenticatedLayout><MapExplorePage /></AuthenticatedLayout>} />
      <Route path="/coffee-shops/:shopId" element={<AuthenticatedLayout><PublicAddressPage kind="shops" param="shopId"><CoffeeShopPage /></PublicAddressPage></AuthenticatedLayout>} />
      <Route path="/shops/:shopId" element={<AuthenticatedLayout><PublicAddressPage kind="shops" param="shopId"><CoffeeShopPage /></PublicAddressPage></AuthenticatedLayout>} />
      <Route path="/check-ins/:checkInId" element={<AuthenticatedLayout><CheckInPage /></AuthenticatedLayout>} />
      <Route path="/users/:userId" element={<AuthenticatedLayout><PublicAddressPage kind="users" param="userId"><UserProfilePage /></PublicAddressPage></AuthenticatedLayout>} />
      <Route path="/privacy" element={<PrivacyPolicyPage />} />
      <Route path="/terms" element={<TermsOfServicePage />} />
      <Route path="/legal" element={<LegalPage />} />
      <Route path="/download" element={<AppDownloadPage autoRedirect={false} />} />
      <Route path={APP_DOWNLOAD_PATH} element={<AppDownloadPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/profile/delete" element={<DeleteAccountPage />} />
      <Route path={NEWSLETTER_PREFERENCES_PATH} element={<NewsletterSettingsPage />} />
      <Route path="/confirm-account-deletion" element={<ConfirmAccountDeletionPage />} />
      <Route path="/confirm-email" element={<ConfirmEmailPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      {retiredRoutes.map(path => <Route key={path} path={path} element={<Navigate to="/" replace />} />)}
      <Route path="*" element={<ErrorPage />} />
    </Routes></Suspense></ErrorBoundary>
  );
};
