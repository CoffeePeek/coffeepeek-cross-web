import React, { Suspense, lazy, useEffect, useRef } from 'react';
import { Routes, Route, Navigate, useNavigate } from 'react-router-dom';
import { AppLayout } from '../components/layout/AppLayout';
import { ProtectedRoute } from './ProtectedRoute';
import { useUser } from '../contexts/UserContext';

const OwnershipClaimsPage = lazy(() => import('../pages/OwnershipClaimsPage').then(m => ({ default: m.OwnershipClaimsPage })));
const OwnershipClaimDetailPage = lazy(() => import('../pages/OwnershipClaimDetailPage').then(m => ({ default: m.OwnershipClaimDetailPage })));
const OwnershipChangesPage = lazy(() => import('../pages/OwnershipChangesPage').then(m => ({ default: m.OwnershipChangesPage })));
const LoginPage = lazy(() => import('../pages/LoginPage').then((m) => ({ default: m.LoginPage })));
const OperationalLogsPage = lazy(() => import('../pages/OperationalLogsPage').then((m) => ({ default: m.OperationalLogsPage })));
const AcquisitionPage = lazy(() => import('../pages/AcquisitionPage'));
const DashboardPage = lazy(() => import('../pages/DashboardPage').then((m) => ({ default: m.DashboardPage })));
const ShopsModerationPage = lazy(() => import('../pages/ShopsModerationPage').then((m) => ({ default: m.ShopsModerationPage })));
const ShopDetailPage = lazy(() => import('../pages/ShopDetailPage').then((m) => ({ default: m.ShopDetailPage })));
const CheckInsModerationPage = lazy(() => import('../pages/CheckInsModerationPage').then((m) => ({ default: m.CheckInsModerationPage })));
const ActivityLeaderboardPage = lazy(() => import('../pages/ActivityLeaderboardPage').then((m) => ({ default: m.ActivityLeaderboardPage })));
const ShopReportsPage = lazy(() => import('../pages/ShopReportsPage').then((m) => ({ default: m.ShopReportsPage })));
const NotificationsPage = lazy(() => import('../pages/NotificationsPage').then(m => ({ default: m.NotificationsPage })));
const UsersPage = lazy(() => import('../pages/UsersPage').then((m) => ({ default: m.UsersPage })));
const AuditModerationPage = lazy(() => import('../pages/AuditModerationPage').then((m) => ({ default: m.AuditModerationPage })));
const ShopTagsPage = lazy(() => import('../pages/ShopTagsPage').then((m) => ({ default: m.ShopTagsPage })));
const CatalogManagementPage = lazy(() => import('../pages/CatalogManagementPage').then((m) => ({ default: m.CatalogManagementPage })));
const PublishedShopsPage = lazy(() => import('../pages/PublishedShopsPage').then((m) => ({ default: m.PublishedShopsPage })));
const RoastersModerationPage = lazy(() => import('../pages/RoastersModerationPage').then((m) => ({ default: m.RoastersModerationPage })));
const RoasterModerationDetailPage = lazy(() => import('../pages/RoasterModerationDetailPage').then((m) => ({ default: m.RoasterModerationDetailPage })));
const RoasterEditPage = lazy(() => import('../pages/RoasterEditPage').then((m) => ({ default: m.RoasterEditPage })));
const CoffeesPage = lazy(() => import('../pages/CoffeesPage').then(m => ({ default: m.CoffeesPage })));
const CoffeeEditPage = lazy(() => import('../pages/CoffeeEditPage').then(m => ({ default: m.CoffeeEditPage })));
const CoffeeImportPage = lazy(() => import('../pages/CoffeeImportPage').then(m => ({ default: m.CoffeeImportPage })));
const CoffeeDictionariesPage = lazy(() => import('../pages/CoffeeDictionariesPage').then(m => ({ default: m.CoffeeDictionariesPage })));
const OwnerShopsPage = lazy(() => import('../pages/OwnerShopsPage').then((m) => ({ default: m.OwnerShopsPage })));
const OwnerShopEditPage = lazy(() => import('../pages/OwnerShopEditPage').then((m) => ({ default: m.OwnerShopEditPage })));
const BrowseShopsPage = lazy(() => import('../pages/BrowseShopsPage').then((m) => ({ default: m.BrowseShopsPage })));
const BrowseMapPage = lazy(() => import('../pages/BrowseMapPage').then((m) => ({ default: m.BrowseMapPage })));
const EditorialCollectionsPage = lazy(() => import('../pages/EditorialCollectionsPage').then(m => ({ default: m.EditorialCollectionsPage })));
const EditorialCollectionEditorPage = lazy(() => import('../pages/EditorialCollectionEditorPage').then(m => ({ default: m.EditorialCollectionEditorPage })));
const CoffeeZonesPage = lazy(() => import('../pages/CoffeeZonesPage').then((m) => ({ default: m.CoffeeZonesPage })));
const CoffeeZoneEditorPage = lazy(() => import('../pages/CoffeeZoneEditorPage').then((m) => ({ default: m.CoffeeZoneEditorPage })));
const ImportQueuePage = lazy(() => import('../pages/ImportQueuePage').then((m) => ({ default: m.ImportQueuePage })));
const ImportDuplicatesPage = lazy(() =>
  import('../pages/ImportDuplicatesPage').then((m) => ({ default: m.ImportDuplicatesPage }))
);
const AppDistributionPage = lazy(() =>
  import('../pages/AppDistributionPage').then((m) => ({ default: m.AppDistributionPage }))
);
const ShopChangeRequestsPage = lazy(() => import('../pages/ShopChangeRequestsPage').then((m) => ({ default: m.ShopChangeRequestsPage })));
const CheckInReportsPage = lazy(() => import('../pages/CheckInReportsPage').then((m) => ({ default: m.CheckInReportsPage })));
const ShopChangeRequestDetailPage = lazy(() => import('../pages/ShopChangeRequestDetailPage').then((m) => ({ default: m.ShopChangeRequestDetailPage })));

const Loader = () => (
  <div className="min-h-screen flex items-center justify-center">
    <div className="animate-spin w-6 h-6 border-2 border-primary border-t-transparent rounded-full" />
  </div>
);

const LogoutRoute = () => {
  const { logout } = useUser();
  const navigate = useNavigate();
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void logout().finally(() => navigate('/login', { replace: true }));
  }, [logout, navigate]);

  return <Loader />;
};

export const AppRoutes: React.FC = () => (
  <Routes>
    <Route path="/logout" element={<LogoutRoute />} />
    <Route
      path="/login"
      element={
        <Suspense fallback={<Loader />}>
          <LoginPage />
        </Suspense>
      }
    />

    <Route
      element={
        <ProtectedRoute>
          <AppLayout />
        </ProtectedRoute>
      }
    >
        <Route path="/ownership-claims" element={<ProtectedRoute requireAdmin><OwnershipClaimsPage /></ProtectedRoute>} />
        <Route path="/ownership-claims/:id" element={<ProtectedRoute requireAdmin><OwnershipClaimDetailPage /></ProtectedRoute>} />
        <Route path="/ownership-changes" element={<ProtectedRoute requireAdmin><OwnershipChangesPage /></ProtectedRoute>} />
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/notifications" element={<ProtectedRoute requireAdmin><NotificationsPage /></ProtectedRoute>} />
        <Route path="/logs" element={<ProtectedRoute requireAdmin><OperationalLogsPage /></ProtectedRoute>} />
        <Route path="/acquisition" element={<ProtectedRoute requireAdmin><AcquisitionPage /></ProtectedRoute>} />
        <Route path="/coffees" element={<ProtectedRoute requireModerator><CoffeesPage /></ProtectedRoute>} />
        <Route path="/coffees/:id" element={<ProtectedRoute requireModerator><CoffeeEditPage /></ProtectedRoute>} />
        <Route path="/coffee-import" element={<ProtectedRoute requireModerator><CoffeeImportPage /></ProtectedRoute>} />
        <Route path="/roaster-tags" element={<ProtectedRoute requireModerator><CoffeeDictionariesPage key="tags" kind="tags" /></ProtectedRoute>} />
        <Route path="/roaster-tags/assignments/:id" element={<ProtectedRoute requireModerator><RoasterEditPage /></ProtectedRoute>} />
        <Route path="/coffee-filter-values" element={<ProtectedRoute requireModerator><CoffeeDictionariesPage key="values" kind="values" /></ProtectedRoute>} />
        <Route path="/check-in-reports" element={<ProtectedRoute requireAdmin><CheckInReportsPage /></ProtectedRoute>} />
        <Route path="/leaderboard" element={<ProtectedRoute requireModerator><ActivityLeaderboardPage /></ProtectedRoute>} />

        <Route path="/coffee-shops" element={<BrowseShopsPage />} />
        <Route path="/coffee-shops/:id" element={<ShopDetailPage source="public" />} />
        <Route path="/map" element={<BrowseMapPage />} />

        <Route path="/editorial-collections" element={<ProtectedRoute requireModerator><EditorialCollectionsPage /></ProtectedRoute>} />
        <Route path="/editorial-collections/new" element={<ProtectedRoute requireModerator><EditorialCollectionEditorPage /></ProtectedRoute>} />
        <Route path="/editorial-collections/:id" element={<ProtectedRoute requireModerator><EditorialCollectionEditorPage /></ProtectedRoute>} />

        <Route path="/coffee-zones" element={<ProtectedRoute requireModerator><CoffeeZonesPage /></ProtectedRoute>} />
        <Route path="/coffee-zones/new" element={<ProtectedRoute requireModerator><CoffeeZoneEditorPage /></ProtectedRoute>} />
        <Route path="/coffee-zones/:id" element={<ProtectedRoute requireModerator><CoffeeZoneEditorPage /></ProtectedRoute>} />

        <Route
          path="/shops"
          element={
            <ProtectedRoute requireModerator>
              <ShopsModerationPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/shops/:id"
          element={
            <ProtectedRoute requireModerator>
              <ShopDetailPage source="moderation" />
            </ProtectedRoute>
          }
        />

        <Route path="/import/inbox" element={<Navigate to="/import?panel=list" replace />} />
        <Route path="/import/stats" element={<Navigate to="/import?panel=stats" replace />} />
        <Route
          path="/import/duplicates"
          element={
            <ProtectedRoute requireModerator>
              <ImportDuplicatesPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/import/:id?"
          element={
            <ProtectedRoute requireModerator>
              <ImportQueuePage />
            </ProtectedRoute>
          }
        />

        <Route
          path="/check-ins"
          element={
            <ProtectedRoute requireModerator>
              <CheckInsModerationPage />
            </ProtectedRoute>
          }
        />

        <Route
          path="/shop-change-requests"
          element={<ProtectedRoute requireModerator><ShopChangeRequestsPage /></ProtectedRoute>}
        />
        <Route
          path="/shop-change-requests/:id"
          element={<ProtectedRoute requireModerator><ShopChangeRequestDetailPage /></ProtectedRoute>}
        />

        <Route
          path="/shop-reports"
          element={
            <ProtectedRoute requireModerator>
              <ShopReportsPage />
            </ProtectedRoute>
          }
        />

        <Route
          path="/published-shops"
          element={
            <ProtectedRoute requireAdmin>
              <PublishedShopsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/published-shops/:id"
          element={
            <ProtectedRoute requireAdmin>
              <ShopDetailPage source="published" />
            </ProtectedRoute>
          }
        />

        <Route
          path="/roasters"
          element={
            <ProtectedRoute requireModerator>
              <RoastersModerationPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/roasters/:id"
          element={
            <ProtectedRoute requireModerator>
              <RoasterModerationDetailPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/published-roasters"
          element={<Navigate to="/catalogs?kind=roasters" replace />}
        />
        <Route
          path="/published-roasters/:id"
          element={
            <ProtectedRoute requireAdmin>
              <RoasterEditPage />
            </ProtectedRoute>
          }
        />

        <Route
          path="/catalogs/roasters/:id"
          element={
            <ProtectedRoute requireAdmin>
              <RoasterEditPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/catalogs"
          element={
            <ProtectedRoute requireAdmin>
              <CatalogManagementPage />
            </ProtectedRoute>
          }
        />

        <Route
          path="/shop-tags"
          element={
            <ProtectedRoute requireAdmin>
              <ShopTagsPage />
            </ProtectedRoute>
          }
        />

        <Route
          path="/audit"
          element={
            <ProtectedRoute requireAdmin>
              <AuditModerationPage />
            </ProtectedRoute>
          }
        />

        <Route
          path="/users"
          element={
            <ProtectedRoute requireModerator>
              <UsersPage />
            </ProtectedRoute>
          }
        />

        <Route
          path="/app-distribution"
          element={
            <ProtectedRoute requireAdmin>
              <AppDistributionPage />
            </ProtectedRoute>
          }
        />

        <Route
          path="/my-shops"
          element={
            <ProtectedRoute requireOwner>
              <OwnerShopsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/my-shops/:id"
          element={
            <ProtectedRoute requireOwner>
              <OwnerShopEditPage />
            </ProtectedRoute>
          }
        />
      </Route>

      <Route path="/" element={<Navigate to="/dashboard" replace />} />
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
);
