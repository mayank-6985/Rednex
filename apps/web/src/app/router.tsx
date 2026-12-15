import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { AppShell } from '@/shared/components/AppShell';
import { Skeleton } from '@/shared/components/ui/primitives';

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
const AuditPage = lazy(() =>
  import('@/features/audit/components/AuditPage').then((m) => ({ default: m.AuditPage })),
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

export function AppRouter() {
  return (
    <Suspense fallback={<RouteLoader />}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/change-password" element={<ChangePasswordPage />} />
        <Route element={<ProtectedShell />}>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/workflow" element={<WorkflowPage />} />
          <Route path="/users" element={<UsersPage />} />
          <Route path="/audit" element={<AuditPage />} />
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
