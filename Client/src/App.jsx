import React, { Component, Suspense, lazy, useEffect, useRef } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { CartProvider } from './context/CartContext';
import { LoaderProvider } from './context/LoaderContext';
import { RouteFallback } from './components/LazySection';

const HomePage = lazy(() => import('./pages/HomePage'));
const FloatingSocialBar = lazy(() => import('./components/FloatingSocialBar'));
const ScrollToTopButton = lazy(() => import('./components/ScrollToTopButton'));

const ProductsPage = lazy(() => import('./pages/ProductsPage'));
const ProductDetailPage = lazy(() => import('./pages/ProductDetailPage'));

const NotFoundPage = lazy(() => import('./pages/NotFoundPage'));
const LoginPage = lazy(() => import('./pages/LoginPage'));
const RegisterPage = lazy(() => import('./pages/RegisterPage'));
const AboutPage = lazy(() => import('./pages/AboutPage'));
const ContactPage = lazy(() => import('./pages/ContactPage'));
const BulkOrderPage = lazy(() => import('./pages/BulkOrderPage'));
const CartPage = lazy(() => import('./pages/CartPage'));
const WishlistPage = lazy(() => import('./pages/WishlistPage'));
const CheckoutPage = lazy(() => import('./pages/CheckoutPage'));
const OrderSuccessPage = lazy(() => import('./pages/OrderSuccessPage'));
const AccountPage = lazy(() => import('./pages/AccountPage'));
const FaqPage = lazy(() => import('./pages/FaqPage'));
const ShippingPolicyPage = lazy(() => import('./pages/ShippingPolicyPage'));
const CancellationRefundPolicyPage = lazy(() => import('./pages/CancellationRefundPolicyPage'));
const TermsPage = lazy(() => import('./pages/TermsPage'));
const PrivacyPolicyPage = lazy(() => import('./pages/PrivacyPolicyPage'));

const ScrollManager = () => {
  const { pathname, search, hash } = useLocation();
  useEffect(() => {
    const page = pathname.split('/').filter(Boolean).pop()?.replace(/[-_]+/g,' ').replace(/\b\w/g, c=>c.toUpperCase()) || 'Medical Uniforms';
    document.title = page + ' | ANR Hospital Garments';
    document.querySelector('meta[name="description"]')?.setAttribute('content', page + ' at ANR Hospital Garments. Explore hospital uniforms, scrubs and healthcare apparel.');
    let canonical = document.querySelector('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement('link');
      canonical.rel = 'canonical';
      document.head.appendChild(canonical);
    }
    canonical.href = window.location.origin + pathname;
  }, [pathname]);
  const prevPathnameRef = useRef(pathname);

  useEffect(() => {
    const pathnameChanged = prevPathnameRef.current !== pathname;
    prevPathnameRef.current = pathname;

    if (hash) {
      const targetId = hash.slice(1);
      const timer = setTimeout(() => {
        const el = document.getElementById(targetId);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }, 60);
      return () => clearTimeout(timer);
    }

    // Do not scroll to top when switching variants/colors (?variant= / ?color=) on a product detail page
    if (!pathnameChanged && pathname.startsWith('/product/')) {
      return;
    }

    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [pathname, search, hash]);

  return null;
};

const PageTransition = ({ children }) => {
  const { pathname } = useLocation();
  return (
    <div key={pathname} className="animate-page-enter">
      {children}
    </div>
  );
};

class AppErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white rounded-3xl border border-slate-200 p-8 text-center shadow-sm space-y-4">
            <h1 className="text-xl font-black text-[#1A175A]">Something went wrong</h1>
            <p className="text-xs text-slate-600">
              Please reload the page to restore a fresh session.
            </p>
            <button
              type="button"
              onClick={() => {
                window.location.href = '/';
              }}
              className="px-6 py-2.5 rounded-xl bg-[#1A175A] text-white text-xs font-bold"
            >
              Return to Home
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

function App() {
  return (
    <AppErrorBoundary>
      <LoaderProvider>
        <Toaster
          position="top-center"
          containerStyle={{ zIndex: 99999 }}
          toastOptions={{
            duration: 3000,
            style: {
              borderRadius: '14px',
              fontSize: '13px',
              fontWeight: 600,
            },
          }}
        />
        <CartProvider>
          <BrowserRouter>
            <ScrollManager />
            <Suspense fallback={<RouteFallback />}>
              <PageTransition>
                <Routes>
                {/* 1. Core Storefront */}
                <Route path="/" element={<HomePage />} />

                {/* 2. Product Listing & Detail Catalog */}
                <Route path="/products" element={<ProductsPage />} />
                <Route path="/products/:categorySlug" element={<ProductsPage />} />
                <Route path="/products/:categorySlug/:subCategorySlug" element={<ProductsPage />} />
                <Route path="/products/*" element={<ProductsPage />} />
                <Route path="/category/:categorySlug" element={<ProductsPage />} />
                <Route path="/category/:categorySlug/:subCategorySlug" element={<ProductsPage />} />
                <Route path="/category/*" element={<ProductsPage />} />
                <Route path="/product/:slug" element={<ProductDetailPage />} />
                <Route path="/product/*" element={<ProductDetailPage />} />

                <Route path="/login" element={<LoginPage />} />
                <Route path="/register" element={<RegisterPage />} />
                <Route path="/signup" element={<Navigate to="/register" replace />} />
                <Route path="/about" element={<AboutPage />} />
                <Route path="/contact" element={<ContactPage />} />
                <Route path="/bulk-order" element={<BulkOrderPage />} />
                <Route path="/bulk-inquiry" element={<BulkOrderPage />} />
                <Route path="/cart" element={<CartPage />} />
                <Route path="/wishlist" element={<WishlistPage />} />
                <Route path="/checkout" element={<CheckoutPage />} />
                <Route path="/order-success/:orderId" element={<OrderSuccessPage />} />
                <Route path="/account" element={<AccountPage />} />
                <Route path="/my-orders" element={<AccountPage />} />
                <Route path="/faq" element={<FaqPage />} />
                <Route path="/shipping-policy" element={<ShippingPolicyPage />} />
                <Route path="/cancellation-refund-policy" element={<CancellationRefundPolicyPage />} />
                <Route path="/terms" element={<TermsPage />} />
                <Route path="/privacy-policy" element={<PrivacyPolicyPage />} />
                <Route path="*" element={<NotFoundPage />} />
                </Routes>
              </PageTransition>
              <Suspense fallback={null}>
                <FloatingSocialBar />
                <ScrollToTopButton />
              </Suspense>
            </Suspense>
          </BrowserRouter>
        </CartProvider>
      </LoaderProvider>
    </AppErrorBoundary>
  );
}

export default App;