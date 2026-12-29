import {
  getProcessReadPermission,
  getProcessUpdatePermission,
  humanizePermission,
  PERMISSIONS,
} from '@sanolet/contracts';
import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { useStages } from '@/features/workflow/hooks/useStages';
import { AppShell } from '@/shared/components/AppShell';
import { Badge, Card, Skeleton } from '@/shared/components/ui/primitives';

const LoginPage = lazy(() =>
  import('@/features/auth/components/LoginPage').then((m) => ({ default: m.LoginPage })),
);
const ChangePasswordPage = lazy(() =>
  import('@/features/auth/components/ChangePasswordPage').then((m) => ({
    default: m.ChangePasswordPage,
  })),
);
const DashboardPage = lazy(() =>
  import('@/features/dashboard/components/DashboardPage').then((m) => ({
    default: m.DashboardPage,
  })),
);
const WorkflowPage = lazy(() =>
  import('@/features/workflow/components/WorkflowPage').then((m) => ({
    default: m.WorkflowPage,
  })),
);
const UsersPage = lazy(() =>
  import('@/features/users/components/UsersPage').then((m) => ({ default: m.UsersPage })),
);
const OrdersPlaceholderPage = lazy(() =>
  import('@/features/orders/components/OrdersPlaceholderPage').then((m) => ({
    default: m.OrdersPlaceholderPage,
  })),
);
const NewOrderPage = lazy(() =>
  import('@/features/orders/components/NewOrderPage').then((m) => ({
    default: m.NewOrderPage,
  })),
);
const OrderDetailPage = lazy(() =>
  import('@/features/orders/components/OrderDetailPage').then((m) => ({
    default: m.OrderDetailPage,
  })),
);
const ProductMasterPage = lazy(() =>
  import('@/features/products/components/ProductMasterPage').then((m) => ({
    default: m.ProductMasterPage,
  })),
);
const NewBrandPage = lazy(() =>
  import('@/features/products/components/NewBrandPage').then((m) => ({
    default: m.NewBrandPage,
  })),
);

function RouteLoader() {
  return (
    <div className="space-y-4 p-6" aria-busy="true" aria-label="Loading view">
      <Skeleton className="h-8 w-52" />
      <Skeleton className="h-44 w-full rounded-2xl" />
    </div>
  );
}

function ProtectedShell() {
  const { isLoading, isAuthenticated, user } = useAuth();
  if (isLoading) return <RouteLoader />;
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (user?.mustChangePassword) return <Navigate to="/change-password" replace />;
  return <AppShell />;
}

function HomeRoute() {
  const { user, isLoading, can } = useAuth();
  const hasDashboard = can(PERMISSIONS.DASHBOARD_READ);
  const stagesQuery = useStages(Boolean(user) && !hasDashboard);

  if (isLoading) return <RouteLoader />;
  if (hasDashboard) return <DashboardPage />;
  if (stagesQuery.isLoading) return <RouteLoader />;

  const firstProcess = stagesQuery.stages.find(
    (st) =>
      st.isActive &&
      (can(getProcessReadPermission(st.key)) || can(getProcessUpdatePermission(st.key))),
  );
  if (firstProcess) return <Navigate to={firstProcess.sidebarPath} replace />;
  if (can(PERMISSIONS.ORDERS_READ)) return <Navigate to="/orders" replace />;
  if (can(PERMISSIONS.ORDERS_CREATE)) return <Navigate to="/orders/new" replace />;
  if (can(PERMISSIONS.PRODUCT_MASTER_READ) || can(PERMISSIONS.PRODUCT_MASTER_MANAGE)) {
    return <Navigate to="/product-master" replace />;
  }
  if (can(PERMISSIONS.WORKFLOW_READ) || can(PERMISSIONS.WORKFLOW_MANAGE)) {
    return <Navigate to="/workflow" replace />;
  }
  if (can(PERMISSIONS.USERS_READ)) return <Navigate to="/users" replace />;

  return (
    <Card className="mx-auto max-w-xl p-6 sm:p-8 space-y-4">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-ink">
          Welcome, {user?.name ?? 'User'}
        </h1>
        <p className="mt-1 text-sm text-ink-muted">
          Signed in as <span className="font-semibold text-ink">{user?.roleName}</span> (
          {user?.plantScope === 'All' ? 'All Plants' : `${user?.plantScope} Plant`}).
        </p>
      </div>
      <div className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wider text-ink-subtle">
          Granted Role Scope
        </p>
        <div className="flex flex-wrap gap-1.5">
          {(user?.permissions ?? []).length > 0 ? (
            user?.permissions.map((perm) => (
              <Badge key={perm} className="border-primary-border bg-primary-soft text-primary">
                {humanizePermission(perm)}
              </Badge>
            ))
          ) : (
            <span className="text-xs text-ink-subtle">
              No operational modules assigned yet. Contact an Administrator.
            </span>
          )}
        </div>
      </div>
    </Card>
  );
}

export function AppRouter() {
  return (
    <Suspense fallback={<RouteLoader />}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/change-password" element={<ChangePasswordPage />} />
        <Route element={<ProtectedShell />}>
          <Route path="/" element={<HomeRoute />} />
          <Route path="/workflow" element={<WorkflowPage />} />
          <Route path="/users" element={<UsersPage />} />
          <Route path="/orders" element={<OrdersPlaceholderPage />} />
          <Route path="/orders/new" element={<NewOrderPage />} />
          <Route path="/orders/:id" element={<OrderDetailPage />} />
          <Route path="/product-master" element={<ProductMasterPage />} />
          <Route path="/product-master/new" element={<NewBrandPage />} />
          <Route path="/product-master/:id/edit" element={<NewBrandPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
