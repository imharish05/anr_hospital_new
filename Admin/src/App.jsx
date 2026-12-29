import { Suspense, lazy, useEffect } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import Loader from './components/Loader';
import AccessDeniedView from './components/AccessDeniedView';
import AdminLayout from './components/AdminLayout';
import { canAccessNav } from './utils/rbac';
import api from './services/api';
import { setAdminUser } from './redux/slices/authSlice';
import { Toaster } from 'react-hot-toast';

const LoginPage = lazy(() => import('./pages/LoginPage'));
const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const ProductsAdminPage = lazy(() => import('./pages/ProductsAdminPage'));
const ProductFormPage = lazy(() => import('./pages/ProductFormPage'));
const StockAdminPage = lazy(() => import('./pages/StockAdminPage'));
const VariantsAdminPage = lazy(() => import('./pages/VariantsAdminPage'));
const CategoriesAdminPage = lazy(() => import('./pages/CategoriesAdminPage'));
const SubCategoriesAdminPage = lazy(() => import('./pages/SubCategoriesAdminPage'));
const OrdersAdminPage = lazy(() => import('./pages/OrdersAdminPage'));
const OrderDetailPage = lazy(() => import('./pages/OrderDetailPage'));
const CustomersAdminPage = lazy(() => import('./pages/CustomersAdminPage'));
const BannersAdminPage = lazy(() => import('./pages/BannersAdminPage'));
const CouponsAdminPage = lazy(() => import('./pages/CouponsAdminPage'));
const PaymentsAdminPage = lazy(() => import('./pages/PaymentsAdminPage'));
const ReportsAdminPage = lazy(() => import('./pages/ReportsAdminPage'));
const SettingsAdminPage = lazy(() => import('./pages/SettingsAdminPage'));
const SiteSettingsAdminPage = lazy(() => import('./pages/SiteSettingsAdminPage'));
const PolicyPagesAdminPage = lazy(() => import('./pages/PolicyPagesAdminPage'));
const SliderMessagesAdminPage = lazy(() => import('./pages/SliderMessagesAdminPage'));
const ShopByColorAdminPage = lazy(() => import('./pages/ShopByColorAdminPage'));
const ReviewsAdminPage = lazy(() => import('./pages/ReviewsAdminPage'));
const ContactEnquiriesAdminPage = lazy(() => import('./pages/ContactEnquiriesAdminPage'));
const RolesPermissionsAdminPage = lazy(() => import('./pages/RolesPermissionsAdminPage'));
const AdminUsersAdminPage = lazy(() => import('./pages/AdminUsersAdminPage'));
const NotFoundAdminPage = lazy(() => import('./pages/NotFoundAdminPage'));
const ServiceUnavailableAdminPage = lazy(() => import('./pages/ServiceUnavailableAdminPage'));

/* Protected route — redirect to /login if no admin token, or render AccessDeniedView if unauthorized */
const Protected = ({ children, path }) => {
  const location = useLocation();
  const token = localStorage.getItem('bb_admin_token');
  const { admin } = useSelector(s => s.auth);

  if (!token) {
    return <Navigate to="/login" replace />;
  }

  const currentPath = path || location.pathname;
  if (admin && !canAccessNav(admin, currentPath)) {
    return (
      <AdminLayout title="Access Denied">
        <AccessDeniedView path={currentPath} />
      </AdminLayout>
    );
  }

  return children;
};

const App = () => {
  const dispatch = useDispatch();
  const { isAuthenticated } = useSelector(s => s.auth);

  useEffect(() => {
    const token = localStorage.getItem('bb_admin_token');
    if (token) {
      api.get('/auth/me').then(res => {
        if (res.data?.success && res.data.admin) {
          dispatch(setAdminUser(res.data.admin));
        }
      }).catch(() => {});
    }
  }, [dispatch]);

  return (
    <>
      <Toaster
        position="top-center"
        containerStyle={{ zIndex: 999999 }}
        toastOptions={{
          duration: 2500,
          success: { duration: 2000 },
          error: { duration: 3500 },
          style: { zIndex: 999999 },
        }}
      />
      <Suspense
        fallback={
          <div className="min-h-screen flex items-center justify-center bg-slate-50">
            <Loader />
          </div>
        }
      >
        <Routes>
        <Route path="/login" element={isAuthenticated ? <Navigate to="/dashboard" replace /> : <LoginPage />} />
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route path="/dashboard"   element={<Protected><DashboardPage /></Protected>} />
        <Route path="/products"    element={<Protected><ProductsAdminPage /></Protected>} />
        <Route path="/products/new" element={<Protected path="/products"><ProductFormPage /></Protected>} />
        <Route path="/products/:id/edit" element={<Protected path="/products"><ProductFormPage /></Protected>} />
        <Route path="/reviews"     element={<Protected><ReviewsAdminPage /></Protected>} />
        <Route path="/stock" element={<Protected><StockAdminPage /></Protected>} />
        <Route path="/variants"    element={<Protected><VariantsAdminPage /></Protected>} />
        <Route path="/categories"  element={<Protected><CategoriesAdminPage /></Protected>} />
        <Route path="/sub-categories" element={<Protected><SubCategoriesAdminPage /></Protected>} />
        <Route path="/orders"      element={<Protected><OrdersAdminPage /></Protected>} />
        <Route path="/order/:id"   element={<Protected path="/orders"><OrderDetailPage /></Protected>} />
        <Route path="/orders/:id"  element={<Protected path="/orders"><OrderDetailPage /></Protected>} />
        <Route path="/returns"     element={<Navigate to="/orders" replace />} />
        <Route path="/customers"   element={<Protected><CustomersAdminPage /></Protected>} />
        <Route path="/bulk-orders" element={<Protected><ContactEnquiriesAdminPage key="bulk" bulk /></Protected>} />
        <Route path="/contact-enquiries" element={<Protected><ContactEnquiriesAdminPage /></Protected>} />
        <Route path="/contact_enquiries" element={<Navigate to="/contact-enquiries" replace />} />
        <Route path="/slider-messages" element={<Protected><SliderMessagesAdminPage /></Protected>} />
        <Route path="/banners"     element={<Protected><BannersAdminPage /></Protected>} />
        <Route path="/shop-by-color" element={<Protected><ShopByColorAdminPage /></Protected>} />
        <Route path="/coupons"     element={<Protected><CouponsAdminPage /></Protected>} />
        <Route path="/payments"    element={<Protected><PaymentsAdminPage /></Protected>} />
        <Route path="/reports"     element={<Protected><ReportsAdminPage /></Protected>} />
        <Route path="/settings"    element={<Protected><SettingsAdminPage /></Protected>} />
        <Route path="/roles"       element={<Protected><RolesPermissionsAdminPage /></Protected>} />
        <Route path="/admin-users" element={<Protected><AdminUsersAdminPage /></Protected>} />
        <Route path="/site-settings" element={<Protected><SiteSettingsAdminPage /></Protected>} />
        <Route path="/policy-pages"  element={<Protected><PolicyPagesAdminPage /></Protected>} />
        <Route path="/503"          element={<ServiceUnavailableAdminPage />} />
        <Route path="*"            element={<NotFoundAdminPage />} />
        </Routes>
      </Suspense>
    </>
  );
};

export default App;
