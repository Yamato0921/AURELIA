import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from '@/contexts/AuthContext';
import { ToastProvider } from '@/contexts/ToastContext';
import { ProtectedRoute } from '@/components/ui/ProtectedRoute';
import { LoginPage } from '@/pages/LoginPage';
import { CartProvider } from '@/features/client/CartContext';
import { ClientTablePage } from '@/features/client/ClientTablePage';
import { KitchenKDSPage } from '@/features/kitchen/KitchenKDSPage';
import { WaiterPage } from '@/features/waiter/WaiterPage';
import { CashierPage } from '@/features/cashier/CashierPage';
import { AdminDashboardPage } from '@/features/admin/AdminDashboardPage';
import { TablesQRPage } from '@/features/tables/TablesQRPage';
import { ProductsRecipesPage } from '@/features/products/ProductsRecipesPage';
import { InventoryPage } from '@/features/inventory/InventoryPage';
import { PurchasesPage } from '@/features/purchases/PurchasesPage';
import { ReportsPage } from '@/features/reports/ReportsPage';
import { ReservationsPage } from '@/features/reservations/ReservationsPage';
import { PromotionsLoyaltyPage } from '@/features/promotions/PromotionsLoyaltyPage';
import { UsersAuditPage } from '@/features/users/UsersAuditPage';
import { SettingsPage } from '@/features/settings/SettingsPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <AuthProvider>
          <CartProvider>
            <BrowserRouter>
              <Routes>
                <Route path="/login" element={<LoginPage />} />
                <Route path="/t/:tableId" element={<ClientTablePage />} />

                <Route
                  path="/admin"
                  element={
                    <ProtectedRoute permission="dashboard.view">
                      <AdminDashboardPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/kitchen"
                  element={
                    <ProtectedRoute permission="kitchen.view">
                      <KitchenKDSPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/waiter"
                  element={
                    <ProtectedRoute permission="waiter.view">
                      <WaiterPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/cashier"
                  element={
                    <ProtectedRoute permission="cashier.view">
                      <CashierPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/tables"
                  element={
                    <ProtectedRoute permission="orders.read">
                      <TablesQRPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/products"
                  element={
                    <ProtectedRoute permission="products.read">
                      <ProductsRecipesPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/inventory"
                  element={
                    <ProtectedRoute permission="inventory.read">
                      <InventoryPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/purchases"
                  element={
                    <ProtectedRoute permission="purchases.write">
                      <PurchasesPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/reports"
                  element={
                    <ProtectedRoute permission="reports.read">
                      <ReportsPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/reservations"
                  element={
                    <ProtectedRoute permission="orders.read">
                      <ReservationsPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/promotions"
                  element={
                    <ProtectedRoute permission="reports.read">
                      <PromotionsLoyaltyPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/users"
                  element={
                    <ProtectedRoute permission="users.manage">
                      <UsersAuditPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/settings"
                  element={
                    <ProtectedRoute permission="settings.manage">
                      <SettingsPage />
                    </ProtectedRoute>
                  }
                />

                <Route path="/" element={<Navigate to="/login" replace />} />
                <Route path="*" element={<Navigate to="/login" replace />} />
              </Routes>
            </BrowserRouter>
          </CartProvider>
        </AuthProvider>
      </ToastProvider>
    </QueryClientProvider>
  );
}

export default App;
