import StockAlertLabels from './StockAlertLabels';
import { useState, useEffect, useLayoutEffect, useCallback, useRef } from 'react';
import { NavLink, useNavigate, useLocation, useSearchParams } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import toast from 'react-hot-toast';
import {
  LayoutDashboard, Package, Tag, ShoppingBag, Users, Image, Ticket,
  Warehouse, UserCheck, BarChart3, Settings, LogOut, Menu, X,
  Store, CreditCard, Gift, MessageSquare, Globe, Bell, ShoppingCart, Star, Trash2,
  ChevronDown, ChevronRight, Truck, XCircle, MapPin, Mail, ShieldCheck, RotateCcw, Palette, FileText, Search
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import Logo from './Logo';
import dashboardAbstractBg from '../assets/dashboard-abstract-bg.jpg';
import { logout } from '../redux/slices/authSlice';
import api from '../services/api';
import { checkPermission, canAccessNav } from '../utils/rbac';

const playNewOrderChime = () => {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    
    // First tone (E5 - 659.25Hz)
    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(659.25, now);
    gain1.gain.setValueAtTime(0.15, now);
    gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc1.connect(gain1);
    gain1.connect(ctx.destination);
    osc1.start(now);
    osc1.stop(now + 0.3);

    // Second tone (B5 - 987.77Hz)
    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(987.77, now + 0.15);
    gain2.gain.setValueAtTime(0.2, now + 0.15);
    gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
    osc2.connect(gain2);
    gain2.connect(ctx.destination);
    osc2.start(now + 0.15);
    osc2.stop(now + 0.55);
  } catch (err) {
    console.warn('Audio chime error:', err);
  }
};

const ORDER_SUB_ITEMS = [
  {
    to: '/orders?status=PENDING',
    status: 'PENDING',
    label: 'New Orders',
    icon: ShoppingBag,
    badgeKey: 'PENDING',
    badgeClass: 'bg-rose-100 text-rose-900 font-semibold px-2 py-0.5 rounded-full text-[11px]',
    match: (pathname, statusParam) => pathname === '/orders' && statusParam === 'PENDING'
  },
  {
    to: '/orders?status=CONFIRMED',
    status: 'CONFIRMED',
    label: 'Confirmed',
    icon: Package,
    badgeKey: 'CONFIRMED',
    badgeClass: 'bg-blue-100 text-blue-900 font-semibold px-2 py-0.5 rounded-full text-[11px]',
    match: (pathname, statusParam) => pathname === '/orders' && statusParam === 'CONFIRMED'
  },
  {
    to: '/orders?status=PROCESSING',
    status: 'PROCESSING',
    label: 'Packing',
    icon: Package,
    badgeKey: 'PROCESSING',
    badgeClass: 'bg-orange-100 text-orange-900 font-semibold px-2 py-0.5 rounded-full text-[11px]',
    match: (pathname, statusParam) => pathname === '/orders' && statusParam === 'PROCESSING'
  },
  {
    to: '/orders?status=SHIPPED',
    status: 'SHIPPED',
    label: 'Dispatched',
    icon: Truck,
    badgeKey: 'SHIPPED',
    badgeClass: 'bg-purple-100 text-purple-900 font-semibold px-2 py-0.5 rounded-full text-[11px]',
    match: (pathname, statusParam) => pathname === '/orders' && statusParam === 'SHIPPED'
  },
  {
    to: '/orders?status=OUT_FOR_DELIVERY',
    status: 'OUT_FOR_DELIVERY',
    label: 'Out for Delivery',
    icon: Truck,
    badgeKey: 'OUT_FOR_DELIVERY',
    badgeClass: 'bg-sky-100 text-sky-900 font-semibold px-2 py-0.5 rounded-full text-[11px]',
    match: (pathname, statusParam) => pathname === '/orders' && statusParam === 'OUT_FOR_DELIVERY'
  },
  {
    to: '/orders?status=DELIVERED',
    status: 'DELIVERED',
    label: 'Delivered',
    icon: Truck,
    badgeKey: 'DELIVERED',
    badgeClass: 'bg-emerald-100 text-emerald-900 font-semibold px-2 py-0.5 rounded-full text-[11px]',
    match: (pathname, statusParam) => pathname === '/orders' && statusParam === 'DELIVERED'
  },
];

const ADMIN_SEARCH_ITEMS = [
  // System Settings tabs
  { title: 'Custom Embroidery Settings', group: 'Settings', to: '/settings?tab=Custom+Embroidery', keywords: 'embroidery price bundle icon logo limit font bottom top identity', path: '/settings' },
  { title: 'Embroidery Icons Library', group: 'Settings', to: '/settings?tab=Custom+Embroidery', keywords: 'embroidery icons crest upload built-in', path: '/settings' },
  { title: 'Social Links', group: 'Settings', to: '/settings?tab=Social+Links', keywords: 'social links instagram facebook youtube whatsapp floating footer icon', path: '/settings' },
  { title: 'Payment & COD Settings', group: 'Settings', to: '/settings?tab=Payment+%26+COD', keywords: 'payment cod cash on delivery razorpay online checkout limit', path: '/settings' },
  { title: 'Bulk Order Tiers', group: 'Settings', to: '/settings?tab=Bulk+Order+Tiers', keywords: 'bulk institutional discount tier quantity hospital', path: '/settings' },
  { title: 'Inventory Alerts', group: 'Settings', to: '/settings?tab=Inventory+Alerts', keywords: 'inventory stock low stock threshold alert', path: '/settings' },
  // Policy Pages
  { title: 'Shipping Policy', group: 'Policy Pages', to: '/policy-pages?tab=shipping', keywords: 'shipping delivery dispatch courier policy', path: '/policy-pages' },
  { title: 'Cancellation & Refund Policy', group: 'Policy Pages', to: '/policy-pages?tab=refund', keywords: 'refund cancellation return sanitary policy', path: '/policy-pages' },
  { title: 'Terms & Conditions', group: 'Policy Pages', to: '/policy-pages?tab=terms', keywords: 'terms conditions legal gstin policy', path: '/policy-pages' },
  { title: 'Privacy Policy', group: 'Policy Pages', to: '/policy-pages?tab=privacy', keywords: 'privacy data security policy', path: '/policy-pages' },
  // Site Settings & Tabs
  { title: 'Site Settings (Storefront, About, FAQs)', group: 'Settings', to: '/site-settings', keywords: 'site settings storefront hero about faq contact phone email address fabric institutions', path: '/site-settings' },
  { title: 'About Hero & Highlights', group: 'Site Settings', to: '/site-settings?tab=hero', keywords: 'about hero photo banner highlights tags', path: '/site-settings' },
  { title: 'Company Story & Media', group: 'Site Settings', to: '/site-settings?tab=who', keywords: 'company story media who we are inset photo pillars', path: '/site-settings' },
  { title: 'Fabric Standards', group: 'Site Settings', to: '/site-settings?tab=fabrics', keywords: 'fabric standards gsm poly cotton clinical textile', path: '/site-settings' },
  { title: 'Mission & Values', group: 'Site Settings', to: '/site-settings?tab=mission', keywords: 'mission values anr care in house', path: '/site-settings' },
  { title: 'Bulk & Institutions', group: 'Site Settings', to: '/site-settings?tab=bulk', keywords: 'bulk institutions hospitals colleges labs clinics', path: '/site-settings' },
  { title: 'Contact & Office Details', group: 'Site Settings', to: '/site-settings?tab=contact', keywords: 'contact office address phone email google maps', path: '/site-settings' },
  { title: 'FAQs & Shipping Perks', group: 'Site Settings', to: '/site-settings?tab=faqs', keywords: 'faq frequently asked questions shipping perks home page', path: '/site-settings' },
  { title: 'Seen in ANR (Clinician Reviews)', group: 'Site Settings', to: '/site-settings?tab=clinician', keywords: 'seen in anr clinician reviews homepage testimonials', path: '/site-settings' },
  // Core Admin Pages
  { title: 'Dashboard', group: 'Overview', to: '/dashboard', keywords: 'dashboard analytics sales overview home', path: '/dashboard' },
  { title: 'Bulk Orders', group: 'Orders', to: '/bulk-orders', keywords: 'institutional quote bulk enquiries', path: '/bulk-orders' },
  { title: 'All Orders', group: 'Orders', to: '/orders', keywords: 'orders shiprocket tracking invoice shipment', path: '/orders' },
  { title: 'New Orders (Pending)', group: 'Orders', to: '/orders?status=PENDING', keywords: 'pending new orders', path: '/orders' },
  { title: 'Confirmed Orders', group: 'Orders', to: '/orders?status=CONFIRMED', keywords: 'confirmed orders', path: '/orders' },
  { title: 'Packing Orders', group: 'Orders', to: '/orders?status=PROCESSING', keywords: 'packing processing orders', path: '/orders' },
  { title: 'Dispatched Orders', group: 'Orders', to: '/orders?status=SHIPPED', keywords: 'dispatched shipped orders', path: '/orders' },
  { title: 'Out for Delivery Orders', group: 'Orders', to: '/orders?status=OUT_FOR_DELIVERY', keywords: 'out for delivery transit orders', path: '/orders' },
  { title: 'Delivered Orders', group: 'Orders', to: '/orders?status=DELIVERED', keywords: 'delivered orders completed', path: '/orders' },
  { title: 'Cancelled Orders', group: 'Orders', to: '/orders?status=CANCELLED', keywords: 'cancelled orders', path: '/orders' },
  { title: 'Refunded Orders', group: 'Orders', to: '/orders?status=REFUNDED', keywords: 'refunded returned orders', path: '/orders' },
  { title: 'Products', group: 'Catalog', to: '/products', keywords: 'products catalog garments scrubs coats gst', path: '/products' },
  { title: 'Add New Product', group: 'Catalog', to: '/products/new', keywords: 'create add new product', path: '/products' },
  { title: 'Stock', group: 'Catalog', to: '/stock', keywords: 'stock inventory quantity warehouse sku', path: '/stock' },
  { title: 'Variants', group: 'Catalog', to: '/variants', keywords: 'variants sku size color', path: '/variants' },
  { title: 'Categories', group: 'Catalog', to: '/categories', keywords: 'categories', path: '/categories' },
  { title: 'Sub-Categories', group: 'Catalog', to: '/sub-categories', keywords: 'sub categories subcategories', path: '/sub-categories' },
  { title: 'Product Reviews', group: 'Catalog', to: '/reviews', keywords: 'reviews ratings', path: '/reviews' },
  { title: 'Customers', group: 'Customers', to: '/customers', keywords: 'customers users accounts', path: '/customers' },
  { title: 'Contact Enquiries', group: 'Customers', to: '/contact-enquiries', keywords: 'contact enquiries messages', path: '/contact-enquiries' },
  { title: 'Coupons', group: 'Marketing', to: '/coupons', keywords: 'coupons promo discount code', path: '/coupons' },
  { title: 'Banners', group: 'Marketing', to: '/banners', keywords: 'banners hero images', path: '/banners' },
  { title: 'Slider Messages', group: 'Marketing', to: '/slider-messages', keywords: 'slider announcement bar messages', path: '/slider-messages' },
  { title: 'Shop by Color', group: 'Marketing', to: '/shop-by-color', keywords: 'shop by color swatches', path: '/shop-by-color' },
  { title: 'Payments', group: 'Finance', to: '/payments', keywords: 'payments transactions razorpay', path: '/payments' },
  { title: 'Reports', group: 'Finance', to: '/reports', keywords: 'reports export revenue gst', path: '/reports' },
  { title: 'Roles & Permissions', group: 'Access', to: '/roles', keywords: 'roles permissions rbac access', path: '/roles' },
  { title: 'Admin Users', group: 'Access', to: '/admin-users', keywords: 'admin users staff accounts', path: '/admin-users' },
];

const NAV_SECTIONS = [
  {
    heading: null,
    items: [
      { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    ],
  },
  {
    heading: 'Marketing',
    items: [
      { to: '/slider-messages', label: 'Slider Messages', icon: MessageSquare },
      { to: '/banners', label: 'Banners', icon: Image },
      { to: '/shop-by-color', label: 'Shop by Color', icon: Palette },
      { to: '/coupons', label: 'Coupons', icon: Ticket },
    ],
  },
  {
    heading: 'Products',
    items: [
      { to: '/categories', label: 'Categories', icon: Tag },
      { to: '/sub-categories', label: 'Sub-Categories', icon: Tag },
      { to: '/products', label: 'Products', icon: Package },
      { to: '/variants', label: 'Variants', icon: Package },
      { to: '/stock', label: 'Stock', icon: Warehouse },
      { to: '/reviews', label: 'Product Reviews', icon: Star },
      { label: 'Orders', icon: ShoppingBag, isAccordion: true },
      { to: '/bulk-orders', label: 'Bulk Orders', icon: Package },
    ],
  },
  {
    heading: 'Customers',
    items: [
      { to: '/customers', label: 'Customers', icon: Users },
      { to: '/contact-enquiries', label: 'Contact Enquiries', icon: Mail },
    ],
  },
  {
    heading: 'Finance',
    items: [
      { to: '/payments', label: 'Payments', icon: CreditCard },
      { to: '/reports', label: 'Reports', icon: BarChart3 },
    ],
  },
  {
    heading: 'SETTINGS',
    items: [
      { to: '/site-settings', label: 'Site Settings', icon: Globe },
      { to: '/policy-pages', label: 'Policy Pages', icon: FileText },
      { to: '/roles', label: 'Roles & Permissions', icon: ShieldCheck },
      { to: '/admin-users', label: 'Admin Users', icon: Users },
      { to: '/settings', label: 'Settings', icon: Settings },
    ],
  },
];

let globalSidebarScrollTop;

const Sidebar = ({
  admin,
  ordersOpen,
  setOrdersOpen,
  isOrdersSectionActive,
  location,
  currentStatusParam,
  orderCounts,
  pendingCounts,
  setSidebarOpen,
  handleLogout,
  navigate,
}) => {
  const navRef = useRef(null);

  const saveTimer = useRef(null);

  const savePosition = () => {
    clearTimeout(saveTimer.current);
    saveTimer.current = null;
    try {
      sessionStorage.setItem('admin_sidebar_scroll', String(globalSidebarScrollTop));
    } catch {}
  };

  useLayoutEffect(() => {
    if (globalSidebarScrollTop === undefined) {
      try {
        globalSidebarScrollTop = Number(sessionStorage.getItem('admin_sidebar_scroll')) || 0;
      } catch {
        globalSidebarScrollTop = 0;
      }
    }
    navRef.current.scrollTop = globalSidebarScrollTop;
    const flush = () => {
      if (saveTimer.current !== null) savePosition();
    };
    window.addEventListener('pagehide', flush);
    return () => {
      window.removeEventListener('pagehide', flush);
      flush();
    };
  }, []);

  const handleScroll = (e) => {
    globalSidebarScrollTop = e.currentTarget.scrollTop;
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(savePosition, 150);
  };

  return (
    <aside className="flex flex-col h-full bg-white border-r border-brand-light w-60">
      {/* Logo */}
      <div className="px-5 py-5 border-b border-brand-light flex-shrink-0">
        <Logo size="md" showText={false} />
        <p className="text-[10px] text-brand-grey mt-1 tracking-widest uppercase">Admin Panel</p>
      </div>

      {/* Nav */}
      <nav
        ref={navRef}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto py-4 px-2"
        aria-label="Admin navigation"
      >
      {NAV_SECTIONS.map((section, si) => {
        const visibleItems = section.items.filter(item => item.isAccordion ? canAccessNav(admin, '/orders') : canAccessNav(admin, item.to));
        if (visibleItems.length === 0) return null;

        return (
          <div key={si}>
            {section.heading && (
              <p className="px-3 py-2 text-[10px] font-bold text-brand-grey uppercase tracking-[0.15em]">
                {section.heading}
              </p>
            )}
            {visibleItems.map((item) => {
              if (item.isAccordion) {
              return (
                <div key={item.label} className="mb-0.5">
                  {/* Orders Parent Toggle */}
                  <button
                    onClick={() => {
                      setOrdersOpen(prev => !prev);
                      if (!isOrdersSectionActive) {
                        navigate('/orders');
                      }
                    }}
                    className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-all border-l-2 ${
                      isOrdersSectionActive
                        ? 'bg-[#1a175a]/10 text-[#1a175a] border-[#1a175a] font-semibold'
                        : 'border-transparent text-brand-grey hover:bg-brand-light hover:text-brand-text'
                    }`}
                    id="nav-orders-toggle"
                  >
                    <div className="flex items-center gap-3">
                      <item.icon size={17} strokeWidth={1.5} />
                      <span>{item.label}</span>
                    </div>
                    {ordersOpen ? (
                      <ChevronDown size={15} className="text-neutral-400" />
                    ) : (
                      <ChevronRight size={15} className="text-neutral-400" />
                    )}
                  </button>

                  {/* Orders Sub-Items Collapsible List */}
                  <AnimatePresence initial={false}>
                    {ordersOpen && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.2 }}
                        className="overflow-hidden pl-4 pr-1 py-1 space-y-0.5"
                      >
                        {ORDER_SUB_ITEMS.map(subItem => {
                          const isActive = subItem.match(location.pathname, currentStatusParam);
                          const count = orderCounts[subItem.badgeKey];
                          const SubIcon = subItem.icon;

                          return (
                            <NavLink
                              key={subItem.to}
                              to={subItem.to}
                              onClick={() => setSidebarOpen(false)}
                              className={`flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-all ${
                                isActive
                                  ? 'bg-[#FFF4F4] text-[#711425] font-semibold'
                                  : 'text-neutral-600 hover:bg-neutral-100/70 hover:text-neutral-900'
                              }`}
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <SubIcon size={15} strokeWidth={1.5} className={isActive ? 'text-[#711425]' : 'text-neutral-500'} />
                                <span className="truncate">{subItem.label}</span>
                              </div>
                              {count !== undefined && count > 0 && (
                                <span className={`text-[11px] min-w-[20px] text-center ${subItem.badgeClass}`}>
                                  {count}
                                </span>
                              )}
                            </NavLink>
                          );
                        })}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            }

            const { to, label, icon: Icon } = item;
            return (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium mb-0.5 transition-all border-l-2 ${
                    isActive
                      ? 'bg-[#1a175a]/10 text-[#1a175a] border-[#1a175a] font-semibold'
                      : 'border-transparent text-brand-grey hover:bg-brand-light hover:text-brand-text'
                  }`
                }
                id={`nav-${label.toLowerCase().replace(/\s+/g, '-')}`}
                onClick={() => setSidebarOpen(false)}
              >
                <Icon size={17} strokeWidth={1.5} />
                <span className="min-w-0">{label}</span>
                {pendingCounts[to] > 0 && (
                  <span aria-label={pendingCounts[to] + ' new'} className="ml-auto shrink-0 min-w-5 rounded-full bg-rose-100 px-1.5 py-0.5 text-center text-[11px] font-semibold tabular-nums text-rose-900">
                    {pendingCounts[to]}
                  </span>
                )}
              </NavLink>
            );
          })}
        </div>
      );
    })}
    </nav>

    {/* Bottom user section */}
    <div className="px-4 py-4 border-t border-brand-light">
      <div className="flex items-center gap-3 mb-3">
        <div className="w-8 h-8 rounded-full bg-[#1a175a] text-white flex items-center justify-center flex-shrink-0 shadow-sm font-semibold">
          <span className="text-white text-xs font-bold">{admin?.name?.[0] || 'A'}</span>
        </div>
        <div className="min-w-0">
          <p className="text-xs font-medium truncate">{admin?.name || 'Admin'}</p>
          <p className="text-[10px] text-brand-grey truncate">
            {admin?.name?.toLowerCase().includes('super admin') ? 'Super Admin' : (admin?.role || 'superadmin')}
          </p>
        </div>
      </div>
      <button
        onClick={handleLogout}
        className="w-full flex items-center gap-2 text-xs text-red-500 hover:text-red-700 transition-colors py-1.5 focus-visible:outline-[#1a175a]"
        id="admin-logout-btn"
      >
        <LogOut size={14} /> Sign Out
      </button>
    </div>
  </aside>
);
};

const AdminLayout = ({ children, title = '' }) => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { admin } = useSelector(s => s.auth);

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [activeSearchIdx, setActiveSearchIdx] = useState(0);
  const [liveSearchResults, setLiveSearchResults] = useState([]);
  const [liveSearching, setLiveSearching] = useState(false);
  const searchInputRef = useRef(null);
  const searchBoxRef = useRef(null);

  useEffect(() => {
    const q = searchQuery.trim();
    if (!searchOpen || q.length < 2) {
      setLiveSearchResults([]);
      setLiveSearching(false);
      return undefined;
    }

    let cancelled = false;
    setLiveSearching(true);
    const timer = setTimeout(async () => {
      try {
        const reqs = [];
        if (canAccessNav(admin, '/products')) {
          reqs.push(
            api.get('/products', { params: { search: q, limit: 4, admin: 'true' } })
              .then((res) => (res.data?.products || []).map((p) => ({
                title: p.name,
                subtitle: [p.sku, p.price ? `₹${p.price}` : ''].filter(Boolean).join(' · '),
                group: 'Product',
                to: `/products/${p.id}/edit`,
              })))
              .catch(() => [])
          );
        }
        if (canAccessNav(admin, '/orders')) {
          reqs.push(
            api.get('/orders', { params: { search: q, limit: 4 } })
              .then((res) => (res.data?.orders || []).map((o) => ({
                title: `Order ${o.orderNumber || `#${o.id}`}`,
                subtitle: [o.customer?.name || o.shippingAddress?.fullName, o.status, o.totalAmount ? `₹${o.totalAmount}` : ''].filter(Boolean).join(' · '),
                group: 'Order',
                to: `/orders/${o.id}`,
              })))
              .catch(() => [])
          );
        }
        if (canAccessNav(admin, '/customers')) {
          reqs.push(
            api.get('/customers', { params: { search: q, limit: 3 } })
              .then((res) => (res.data?.customers || []).map((c) => ({
                title: c.name || c.email || `Customer #${c.id}`,
                subtitle: [c.email, c.phone].filter(Boolean).join(' · '),
                group: 'Customer',
                to: '/customers',
              })))
              .catch(() => [])
          );
        }
        if (canAccessNav(admin, '/categories')) {
          reqs.push(
            api.get('/categories', { params: { search: q, limit: 3, all: 'true' } })
              .then((res) => (res.data?.categories || []).slice(0, 3).map((c) => ({
                title: c.name,
                subtitle: c.slug,
                group: 'Category',
                to: '/categories',
              })))
              .catch(() => [])
          );
        }
        const chunks = await Promise.all(reqs);
        if (!cancelled) {
          setLiveSearchResults(chunks.flat());
        }
      } finally {
        if (!cancelled) setLiveSearching(false);
      }
    }, 220);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchQuery, searchOpen, admin]);

  const searchResults = (() => {
    const q = searchQuery.trim().toLowerCase();
    const accessible = ADMIN_SEARCH_ITEMS.filter((item) => canAccessNav(admin, item.path));
    if (!q) return accessible.slice(0, 8);
    const staticMatches = accessible
      .filter((item) =>
        `${item.title} ${item.group} ${item.keywords}`.toLowerCase().includes(q)
      )
      .slice(0, 6);
    return [...staticMatches, ...liveSearchResults].slice(0, 14);
  })();

  useEffect(() => {
    setActiveSearchIdx(0);
  }, [searchQuery]);

  useEffect(() => {
    const hasOpenModal = () =>
      Boolean(document.querySelector('[role="dialog"][aria-modal="true"], main .fixed.inset-0'));
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (hasOpenModal()) return;
        setNotificationsOpen(false);
        searchInputRef.current?.focus();
        setSearchOpen(true);
      }
    };
    const onClickOutside = (e) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target)) {
        setSearchOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onClickOutside);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onClickOutside);
    };
  }, []);

  const handleSelectSearchResult = (item) => {
    if (!item) return;
    setSearchOpen(false);
    setSearchQuery('');
    navigate(item.to);
  };
  const [notifications, setNotifications] = useState([]);
  const [dismissedIds, setDismissedIds] = useState(() => {
    try {
      return new Set(JSON.parse(localStorage.getItem('admin_dismissed_notifs') || '[]'));
    } catch { return new Set(); }
  });
  const [pendingCounts, setPendingCounts] = useState({});
  useEffect(() => {
    if (!admin) return;
    let request = 0;
    const refresh = async () => {
      if (document.hidden) return;
      const id = ++request;
      try {
        const { data } = await api.get('/admin/pending-counts');
        if (request === id) setPendingCounts(data.counts || {});
      } catch { /* Retry on the next poll. */ }
    };
    refresh();
    const timer = setInterval(refresh, 10000);
    window.addEventListener('pendingCountsChanged', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      request++;
      clearInterval(timer);
      window.removeEventListener('pendingCountsChanged', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [admin]);

  const [orderCounts, setOrderCounts] = useState({});
  const [ordersOpen, setOrdersOpen] = useState(() => {
    return location.pathname === '/orders';
  });

  const currentStatusParam = searchParams.get('status');

  const lastMaxOrderIdRef = useRef(null);

  const stockRequest = useRef(0);
  const loadNotifications = useCallback(async () => {
    const request = ++stockRequest.current;
    try {
      const res = await api.get('/stock-status/low-stock', { params: { all: true } });
      if (request !== stockRequest.current) return;
      if (res.data.success) {
        window.dispatchEvent(new CustomEvent('adminStockAlerts', { detail: res.data }));
        const stockAlerts = (res.data.alerts || []).map(a => ({
          // The stock level is part of the id, so a dismissed alert comes back if stock drops further
          id: `stock-${a.id}-${a.stock}-${a.danger ? a.threshold : "-"}-${a.reorder ? a.reorderLevel : "-"}`,
          item: a,
          type: 'stock',
          text: `${a.stock > 0 ? '' : 'Out of stock: '}${a.name}${a.variant ? ` (${a.variant})` : ''}`,
          stockTarget: '/stock',
          time: `Stock: ${a.stock} ${a.stock === 1 ? 'unit' : 'units'} · SKU ${a.sku || 'N/A'}`,
          read: false
        }));
        // Forget resolved alerts so a later drop to the same stock can notify again.
        const active = new Set(stockAlerts.map(n => n.id));
        setDismissedIds(prev => {
          const kept = new Set([...prev].filter(id => !id.startsWith('stock-') || active.has(id)));
          if (kept.size !== prev.size) {
            try { localStorage.setItem('admin_dismissed_notifs', JSON.stringify([...kept])); } catch {}
          }
          setNotifications(current => [
            ...current.filter(n => n.type === 'order' && !kept.has(n.id)),
            ...stockAlerts.filter(n => !kept.has(n.id))
          ]);
          return kept.size === prev.size ? prev : kept;
        });
      }
    } catch (err) {
      // Roles without stock access simply get no stock notifications
      if (err?.response?.status !== 403) console.error('Failed to load notifications:', err);
    }
  }, []);

  const loadOrderCounts = useCallback(async () => {
    if (!checkPermission(admin, 'view_orders')) return;
    try {
      const res = await api.get('/orders/status-counts');
      if (res.data.success) {
        setOrderCounts(res.data.counts || {});
      }
    } catch (err) {
      console.error('Failed to load order status counts:', err);
    }
  }, [admin]);

  const checkNewOrders = useCallback(async () => {
    if (!checkPermission(admin, 'view_orders')) return;
    try {
      const res = await api.get('/orders?limit=10');
      if (res.data.success && Array.isArray(res.data.orders) && res.data.orders.length > 0) {
        const fetchedOrders = res.data.orders;
        const highestId = Math.max(...fetchedOrders.map(o => o.id));

        // Get live dismissed/read set from localStorage
        let savedDismissed = new Set();
        try {
          savedDismissed = new Set(JSON.parse(localStorage.getItem('admin_dismissed_notifs') || '[]'));
        } catch {}

        if (lastMaxOrderIdRef.current === null) {
          lastMaxOrderIdRef.current = highestId;
        } else if (highestId > lastMaxOrderIdRef.current) {
          const newOrders = fetchedOrders.filter(o => o.id > lastMaxOrderIdRef.current && !savedDismissed.has(`order-${o.id}`))
            .sort((a, b) => b.id - a.id);
          lastMaxOrderIdRef.current = highestId;

          newOrders.forEach(o => {
            playNewOrderChime();
            toast.success(`New Order ${o.orderNumber || o.id} Received! (${o.customer?.name || o.shippingAddress?.fullName || 'Customer'} - ${o.currency || 'INR'} ${o.totalAmount})`, {
              duration: 8000,
            });

            setNotifications(prev => {
              const newNotif = {
                id: `order-${o.id}`,
                type: 'order',
                orderId: o.id,
                text: `New Order ${o.orderNumber || o.id} (${o.customer?.name || o.shippingAddress?.fullName || 'Customer'})`,
                time: `${o.currency || 'INR'} ${o.totalAmount} · ${new Date(o.createdAt).toLocaleDateString()} ${new Date(o.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
                read: false,
              };
              const filtered = prev.filter(item => item.id !== `order-${o.id}` && !savedDismissed.has(item.id));
              const orders = [newNotif, ...filtered.filter(n => n.type === 'order')].sort((a, b) => Number(b.orderId || 0) - Number(a.orderId || 0));
              const others = filtered.filter(n => n.type !== 'order');
              return [...orders, ...others];
            });
          });

          loadOrderCounts();
        }
      }
    } catch (err) {
      console.warn('Check new orders error:', err);
    }
  }, [loadOrderCounts]);

  useEffect(() => {
    loadNotifications();
    loadOrderCounts();
    checkNewOrders();

    // Poll for new incoming orders every 10 seconds to play audio chime and update toasts/badges
    const interval = setInterval(() => {
      checkNewOrders();
      loadOrderCounts();
    }, 10000);

    const handleOrderStatusChange = () => {
      loadOrderCounts();
      checkNewOrders();
      loadNotifications();
    };

    const stockTimer = setInterval(() => { if (!document.hidden) loadNotifications(); }, 30000);
    window.addEventListener('adminStockChanged', loadNotifications);
    window.addEventListener('adminOrderStatusChanged', handleOrderStatusChange);
    return () => {
      clearInterval(interval);
      clearInterval(stockTimer);
      window.removeEventListener('adminStockChanged', loadNotifications);
      window.removeEventListener('adminOrderStatusChanged', handleOrderStatusChange);
    };
  }, [loadNotifications, loadOrderCounts, checkNewOrders]);

  useEffect(() => {
    loadOrderCounts();
    if (location.pathname === '/orders') {
      setOrdersOpen(true);
    }
  }, [location.pathname, location.search, loadOrderCounts]);

  const unreadCount = notifications.filter(n => !n.read).length;

  const markAllRead = () => {
    setNotifications(prev => {
      const allIds = prev.map(n => n.id);
      setDismissedIds(existing => {
        const updated = new Set([...existing, ...allIds]);
        try {
          localStorage.setItem('admin_dismissed_notifs', JSON.stringify([...updated]));
        } catch {}
        return updated;
      });
      return [];
    });
  };

  const clearAllNotifications = () => {
    setNotifications(prev => {
      const allIds = prev.map(n => n.id);
      setDismissedIds(existingDismissed => {
        const updated = new Set([...existingDismissed, ...allIds]);
        try {
          localStorage.setItem('admin_dismissed_notifs', JSON.stringify([...updated]));
        } catch {}
        return updated;
      });
      return [];
    });
  };

  const handleNotificationClick = (n) => {
    setNotificationsOpen(false);
    setDismissedIds(prev => {
      const updated = new Set([...prev, n.id]);
      try {
        localStorage.setItem('admin_dismissed_notifs', JSON.stringify([...updated]));
      } catch {}
      return updated;
    });
    setNotifications(prev => prev.filter(item => item.id !== n.id));
    if (n.type === 'order' || n.orderId) {
      navigate('/orders');
    } else if (n.type === 'stock') {
      navigate(n.stockTarget || '/variants');
    }
  };

  const handleLogout = () => { dispatch(logout()); navigate('/login'); };

  const isOrdersSectionActive = location.pathname === '/orders';

  const sidebarProps = {
    admin,
    ordersOpen,
    setOrdersOpen,
    isOrdersSectionActive,
    location,
    currentStatusParam,
    orderCounts,
    pendingCounts,
    setSidebarOpen,
    handleLogout,
    navigate,
  };


  return (
    <div data-admin-shell="true" className="fixed inset-0 flex bg-brand-bg overflow-hidden">
      {/* Desktop sidebar */}
      <div className="hidden lg:flex flex-col flex-shrink-0 h-full min-h-0">
        <Sidebar {...sidebarProps} />
      </div>

      {/* Mobile sidebar overlay */}
      <AnimatePresence>
        {sidebarOpen && (
          <>
            <motion.div
              key="overlay"
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/40 z-40 lg:hidden"
              onClick={() => setSidebarOpen(false)}
            />
            <motion.div
              key="mobile-sidebar"
              initial={{ x: '-100%' }} animate={{ x: 0 }} exit={{ x: '-100%' }}
              transition={{ type: 'tween', duration: 0.28 }}
              className="fixed left-0 top-0 bottom-0 z-50 lg:hidden"
            >
              <Sidebar {...sidebarProps} />
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Main content area */}
      <div className="relative flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
        {/* Subtle abstract background behind dashboard content */}
        <div
          aria-hidden="true"
          className="pointer-events-none select-none absolute inset-0 z-0 bg-cover bg-center bg-no-repeat opacity-85"
          style={{ backgroundImage: `url(${dashboardAbstractBg})` }}
        />
        {/* Glass surface: Admin top navbar */}
        <header className="glass-nav relative flex-shrink-0 flex items-center justify-between gap-3 px-4 md:px-6 h-14 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setSidebarOpen(!sidebarOpen)}
              className="lg:hidden p-1.5 hover:text-[#1a175a] transition-colors focus-visible:outline-[#1a175a]"
              aria-label="Toggle sidebar"
              id="admin-mobile-menu"
            >
              <Menu size={20} strokeWidth={1.5} />
            </button>
            <h1 className="font-playfair text-lg font-semibold text-brand-text truncate">{title}</h1>
          </div>

          {/* Global Admin Search */}
          <div ref={searchBoxRef} className="relative flex-1 max-w-md hidden sm:block">
            <div className="relative flex items-center">
              <Search size={15} className="absolute left-3 text-neutral-400 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onFocus={() => {
                  if (document.querySelector('[role="dialog"][aria-modal="true"], main .fixed.inset-0')) return;
                  setNotificationsOpen(false);
                  setSearchOpen(true);
                }}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  if (!document.querySelector('[role="dialog"][aria-modal="true"], main .fixed.inset-0')) {
                    setNotificationsOpen(false);
                    setSearchOpen(true);
                  }
                }}
                onKeyDown={(e) => {
                  if (!searchOpen) setSearchOpen(true);
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setActiveSearchIdx((i) => (searchResults.length ? (i + 1) % searchResults.length : 0));
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setActiveSearchIdx((i) => (searchResults.length ? (i - 1 + searchResults.length) % searchResults.length : 0));
                  } else if (e.key === 'Enter' && searchResults[activeSearchIdx]) {
                    e.preventDefault();
                    handleSelectSearchResult(searchResults[activeSearchIdx]);
                  } else if (e.key === 'Escape') {
                    setSearchOpen(false);
                    searchInputRef.current?.blur();
                  }
                }}
                placeholder="Search settings, orders, products..."
                aria-label="Global admin search"
                className="w-full rounded-xl border border-neutral-200 bg-white/90 pl-9 pr-14 py-1.5 text-xs text-neutral-800 placeholder-neutral-400 focus:border-[#1a175a] focus:bg-white focus:outline-none transition-colors"
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => { setSearchQuery(''); searchInputRef.current?.focus(); }}
                  aria-label="Clear search"
                  className="absolute right-2.5 text-neutral-400 hover:text-neutral-700"
                >
                  <X size={13} />
                </button>
              ) : (
                <kbd className="pointer-events-none absolute right-2.5 rounded border border-neutral-200 bg-neutral-100 px-1.5 py-0.5 text-[10px] font-semibold text-neutral-500">
                  Ctrl K
                </kbd>
              )}
            </div>

            {searchOpen && (
              <div className="absolute left-0 right-0 mt-1.5 max-h-80 overflow-y-auto rounded-xl border border-neutral-200 bg-white shadow-xl z-50 py-1.5">
                {searchResults.length === 0 ? (
                  <p className="px-4 py-3 text-xs text-neutral-500">
                    {liveSearching ? 'Searching products, orders, customers…' : 'No matching pages, products, orders, or settings found.'}
                  </p>
                ) : (
                  searchResults.map((item, idx) => (
                    <button
                      key={`${item.group}-${item.to}-${item.title}-${idx}`}
                      type="button"
                      onMouseEnter={() => setActiveSearchIdx(idx)}
                      onClick={() => handleSelectSearchResult(item)}
                      className={`w-full flex items-center justify-between gap-3 px-3.5 py-2 text-left text-xs transition-colors ${
                        idx === activeSearchIdx ? 'bg-[#1a175a]/8 text-[#1a175a]' : 'text-neutral-700 hover:bg-neutral-50'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="font-semibold truncate">{item.title}</p>
                        {item.subtitle && (
                          <p className="text-[10px] text-neutral-400 truncate">{item.subtitle}</p>
                        )}
                      </div>
                      <span className="shrink-0 rounded-full bg-neutral-100 px-2 py-0.5 text-[10px] font-semibold text-neutral-500">
                        {item.group}
                      </span>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <a href={import.meta.env.VITE_CLIENT_URL || '/'} target="_blank" rel="noopener noreferrer" className="text-xs text-brand-grey hover:text-[#1a175a] transition-colors focus-visible:outline-[#1a175a]">
              View Store ↗
            </a>

            {/* Notification Bell */}
            <div className="relative">
              <button
                onClick={() => {
                  if (document.querySelector('[role="dialog"][aria-modal="true"], main .fixed.inset-0')) return;
                  setSearchOpen(false);
                  if (!notificationsOpen) loadNotifications();
                  setNotificationsOpen(!notificationsOpen);
                }}
                className="p-1.5 text-brand-grey hover:text-[#1a175a] transition-colors focus-visible:outline-[#1a175a] relative flex items-center justify-center"
                aria-label="Notifications"
                id="admin-notifications-bell"
              >
                <Bell size={18} strokeWidth={1.5} />
                {unreadCount > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 bg-red-500 text-white text-[10px] font-bold min-w-[18px] h-[18px] px-1 flex items-center justify-center rounded-full ring-2 ring-white shadow-sm animate-pulse">
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                )}
              </button>

              <AnimatePresence>
                {notificationsOpen && (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setNotificationsOpen(false)} />
                    <motion.div
                      initial={{ opacity: 0, y: 10, scale: 0.95 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 10, scale: 0.95 }}
                      transition={{ duration: 0.15 }}
                      className="absolute right-0 mt-2 w-80 bg-white border border-brand-light shadow-xl z-50 rounded-lg overflow-hidden"
                    >
                      <div className="flex items-center justify-between px-4 py-3 border-b border-brand-light bg-neutral-50">
                        <span className="text-xs font-bold text-neutral-900 uppercase tracking-wider">
                          Notifications {notifications.length > 0 && `(${notifications.length})`}
                        </span>
                        <div className="flex items-center gap-2">
                          {unreadCount > 0 && (
                            <button
                              onClick={markAllRead}
                              className="text-[10px] font-semibold text-[#1a175a] hover:underline uppercase tracking-wider bg-transparent border-none cursor-pointer"
                            >
                              Mark read
                            </button>
                          )}
                          {notifications.length > 0 && (
                            <button
                              onClick={clearAllNotifications}
                              className="text-[10px] font-semibold text-red-500 hover:text-red-700 uppercase tracking-wider bg-transparent border-none cursor-pointer flex items-center gap-1"
                            >
                              <Trash2 size={10} /> Clear
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="max-h-64 overflow-y-auto divide-y divide-brand-light">
                        {notifications.length === 0 ? (
                          <div className="p-4 text-center text-xs text-brand-grey">No active stock alerts</div>
                        ) : (
                          notifications.map(n => (
                            <div
                              key={n.id}
                              onClick={() => handleNotificationClick(n)}
                              className={`p-3 text-xs transition-colors hover:bg-neutral-50/80 cursor-pointer flex gap-2 ${
                                !n.read ? 'bg-blue-50/40' : ''
                              }`}
                            >
                              <div className="flex-1">
                                {n.item && <StockAlertLabels item={n.item} />}
                                <p className={`text-neutral-800 text-left ${!n.read ? 'font-medium' : ''}`}>{n.text}</p>
                                <p className="text-[10px] text-brand-grey text-left mt-0.5">{n.time}</p>
                              </div>
                              {!n.read && (
                                <div className="w-1.5 h-1.5 bg-[#1a175a] rounded-full self-center" />
                              )}
                            </div>
                          ))
                        )}
                      </div>
                    </motion.div>
                  </>
                )}
              </AnimatePresence>
            </div>

            <div className="w-8 h-8 rounded-full bg-[#1a175a] text-white flex items-center justify-center shadow-sm font-semibold">
              <span className="text-white text-xs font-bold">{admin?.name?.[0] || 'A'}</span>
            </div>
          </div>
        </header>

        {/* Page content — scrollable */}
        <main className="relative flex-1 min-h-0 overflow-y-auto p-4 md:p-6">
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25 }}
          >
            {children}
          </motion.div>
        </main>
      </div>
    </div>
  );
};

export default AdminLayout;
