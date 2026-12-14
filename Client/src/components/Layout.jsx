import React, { lazy } from 'react';
import TopAnnouncementBar from './TopAnnouncementBar';
import Navbar from './Navbar';
import LazySection from './LazySection';
import LazyCartDrawer from './LazyCartDrawer';

const Footer = lazy(() => import('./Footer'));

const Layout = ({ children }) => {
  return (
    <div className="min-h-screen flex flex-col bg-white text-slate-800 font-sans antialiased selection:bg-[#1A175A] selection:text-white">
      {/* 1. Top Rotating Announcement Bar */}
      <TopAnnouncementBar />

      {/* 2. Main Storefront Navigation */}
      <Navbar />

      {/* 3. Page Content */}
      <main className="flex-1 flex flex-col">
        {children}
      </main>

      {/* 4. Footer (Lazy Loaded near viewport) */}
      <LazySection anchorId="footer" minHeight={340} rootMargin="400px 0px">
        <Footer />
      </LazySection>

      {/* 5. Cart Drawer (Lazy Loaded on first open) */}
      <LazyCartDrawer />
    </div>
  );
};

export default Layout;