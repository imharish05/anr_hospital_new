import StockAlertLabels from '../components/StockAlertLabels';
import { useEffect, useState, useMemo } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { motion } from 'framer-motion';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { ShoppingBag, Users, TrendingUp, Clock, Package, AlertTriangle, Plus, ArrowRight, Eye, RotateCcw } from 'lucide-react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import AdminLayout from '../components/AdminLayout';
import AdminOrderDetailsModal from '../components/AdminOrderDetailsModal';
import { fetchStats } from '../redux/slices/dashboardSlice';
import { fetchAdminOrders, updateOrderStatus } from '../redux/slices/ordersSlice';
import api from '../services/api';
import currencyJs from 'currency.js';

const fmtINR = (v) => currencyJs(v, { symbol: '₹', precision: 0 }).format();

// YYYY-MM-DD in the browser's own timezone (never UTC, so late-night orders stay on their day)
const localDateKey = (dateObj) => {
  const dt = new Date(dateObj);
  const year = dt.getFullYear();
  const month = String(dt.getMonth() + 1).padStart(2, '0');
  const day = String(dt.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};
const dateFromKey = (key) => {
  const [y, m, d] = String(key).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
};

/* Animated counter hook */
const useCounter = (target, duration = 1200, decimals = 0) => {
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!target) {
      setCount(0);
      return;
    }
    let start = null;
    const step = (ts) => {
      if (!start) start = ts;
      const progress = Math.min((ts - start) / duration, 1);
      const val = progress * target;
      setCount(decimals > 0 ? parseFloat(val.toFixed(decimals)) : Math.floor(val));
      if (progress < 1) requestAnimationFrame(step);
      else setCount(target);
    };
    requestAnimationFrame(step);
  }, [target, duration, decimals]);
  return count;
};

/* Stat Card without percentage badges */
const StatCard = ({ icon: Icon, label, value, prefix = '', suffix = '', color = '#1a175a', index, decimals = 0 }) => {
  const animated = useCounter(typeof value === 'number' ? value : 0, 1200, decimals);
  const formattedVal = typeof value === 'number'
    ? (decimals > 0
        ? animated.toLocaleString('en-IN', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
        : animated.toLocaleString('en-IN'))
    : value;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.08, duration: 0.35 }}
      className="glass-stat-card rounded-xl p-5 border border-brand-light/60 shadow-sm bg-white"
    >
      <div className="flex items-start justify-between mb-3">
        <div className="w-10 h-10 rounded-lg flex items-center justify-center" style={{ background: `${color}20` }}>
          <Icon size={20} style={{ color }} strokeWidth={1.5} />
        </div>
      </div>
      <p className="text-brand-grey text-xs font-medium mb-1">{label}</p>
      <p className="font-sans text-2xl font-bold text-brand-text">
        {prefix}{formattedVal}{suffix}
      </p>
    </motion.div>
  );
};

const STATUS_COLORS = {
  PENDING: 'bg-orange-50 text-orange-700', 
  CONFIRMED: 'bg-blue-50 text-blue-700',
  PROCESSING: 'bg-purple-50 text-purple-700', 
  SHIPPED: 'bg-indigo-50 text-indigo-700',
  OUT_FOR_DELIVERY: 'bg-orange-50 text-orange-700',
  DELIVERED: 'bg-green-50 text-green-600',
  CANCELLED: 'bg-red-50 text-red-700',
  REFUNDED: 'bg-gray-100 text-gray-600',
};

const DashboardPage = () => {
  const dispatch = useDispatch();
  const { stats, loading } = useSelector(s => s.dashboard);
  const { items: orders } = useSelector(s => s.orders);
  const [selectedOrderModal, setSelectedOrderModal] = useState(null);
  const [revenueRange, setRevenueRange] = useState('7_days'); // '7_days' | '30_days' | 'this_month' | 'this_year'
  const [lowStockAlerts, setLowStockAlerts] = useState([]);
  const [lowStockTotal, setLowStockTotal] = useState(0);
  const [alertCounts, setAlertCounts] = useState(null);
  const showStockAlerts = data => {
    setLowStockAlerts((data.alerts || []).slice(0, 4));
    setLowStockTotal(data.total || 0);
    setAlertCounts({ danger: data.dangerCount, reorder: data.reorderCount });
  };
  // Revenue per day from the server (same rule as the Total Revenue card, no row cap)
  const [dailyRevenue, setDailyRevenue] = useState([]);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [lastRefreshedAt, setLastRefreshedAt] = useState(new Date());

  const fetchDashboardData = async () => {
    dispatch(fetchStats());
    dispatch(fetchAdminOrders({ limit: 100 }));
    try {
      const res = await api.get('/stock-status/low-stock', { params: { limit: 4 } });
      if (res.data?.success) {
        showStockAlerts(res.data);
      }
    } catch (err) {
      console.warn('Low stock fetch warning:', err);
    }
    try {
      // Enough history for every chart period: this year, or the last 30 days if that reaches further back
      const today = new Date();
      const yearStart = new Date(today.getFullYear(), 0, 1);
      const thirtyDaysAgo = new Date(today);
      thirtyDaysAgo.setDate(today.getDate() - 30);
      const from = yearStart < thirtyDaysAgo ? yearStart : thirtyDaysAgo;
      const res = await api.get('/orders/stats', {
        params: { from: localDateKey(from), to: localDateKey(today), tzOffset: -today.getTimezoneOffset() },
      });
      if (res.data?.success) setDailyRevenue(res.data.daily || []);
    } catch (err) {
      console.warn('Revenue chart fetch warning:', err);
    }
  };

  // Fetch real data on mount
  useEffect(() => {
    fetchDashboardData();
    const updateAlerts = ({ detail }) => showStockAlerts(detail);
    window.addEventListener('adminStockAlerts', updateAlerts);
    return () => window.removeEventListener('adminStockAlerts', updateAlerts);
  }, [dispatch]);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      await fetchDashboardData();
      setLastRefreshedAt(new Date());
      window.dispatchEvent(new Event('adminOrderStatusChanged'));
      toast.success('Stock and orders refreshed successfully!');
    } catch (err) {
      toast.error('Failed to refresh dashboard data.');
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleStatusUpdate = (id, status) => {
    dispatch(updateOrderStatus({ id, status }));
  };

  // Stat Cards (INR Only)
  const statCards = [
    { icon: TrendingUp, label: 'Total Revenue (INR)', value: stats.totalRevenue || 0, prefix: '₹', color: '#1a175a' },
    { icon: ShoppingBag, label: 'Total Orders', value: stats.totalOrders || 0, color: '#3B82F6' },
    { icon: Users, label: 'Total Customers', value: stats.totalCustomers || 0, color: '#8B5CF6' },
    { icon: Clock, label: 'Pending Orders', value: stats.pendingOrders || 0, color: '#F97316' },
  ];

  // Revenue chart. Built from the server's per-day totals, so it always agrees with the
  // Total Revenue card: paid orders including confirmed COD collections, never refunded or cancelled ones.
  const chartData = useMemo(() => {
    const today = new Date();
    const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    const roundVal = (v) => Math.round(Number(v || 0));
    const days = dailyRevenue.map(d => ({ date: dateFromKey(d.date), key: d.date, revenue: Number(d.revenue) || 0 }));

    if (revenueRange === '7_days') {
      const daysMap = {};
      for (let i = 6; i >= 0; i--) {
        const d = new Date(today);
        d.setDate(d.getDate() - i);
        const dayLabel = d.toLocaleDateString('en-US', { weekday: 'short' });
        daysMap[localDateKey(d)] = { label: dayLabel, revenue: 0 };
      }
      days.forEach(d => {
        if (daysMap[d.key]) daysMap[d.key].revenue += d.revenue;
      });
      return Object.values(daysMap).map(item => ({ day: item.label, revenue: roundVal(item.revenue) }));
    }

    if (revenueRange === '30_days') {
      const weeksMap = { 'Week 1': 0, 'Week 2': 0, 'Week 3': 0, 'Week 4': 0 };
      days.forEach(d => {
        const diffDays = Math.round((startOfToday - d.date) / (1000 * 60 * 60 * 24));
        if (diffDays >= 0 && diffDays <= 7) weeksMap['Week 4'] += d.revenue;
        else if (diffDays > 7 && diffDays <= 14) weeksMap['Week 3'] += d.revenue;
        else if (diffDays > 14 && diffDays <= 21) weeksMap['Week 2'] += d.revenue;
        else if (diffDays > 21 && diffDays <= 30) weeksMap['Week 1'] += d.revenue;
      });
      return Object.entries(weeksMap).map(([day, revenue]) => ({ day, revenue: roundVal(revenue) }));
    }

    if (revenueRange === 'this_month') {
      const monthDays = {};
      const currentMonth = today.getMonth();
      const currentYear = today.getFullYear();
      for (let day = 1; day <= 28; day += 5) {
        monthDays[`Day ${day}`] = 0;
      }
      days.forEach(d => {
        if (d.date.getMonth() === currentMonth && d.date.getFullYear() === currentYear) {
          const dayNum = d.date.getDate();
          const bucketStart = Math.min(26, Math.floor((dayNum - 1) / 5) * 5 + 1);
          const key = `Day ${bucketStart}`;
          if (monthDays[key] !== undefined) monthDays[key] += d.revenue;
        }
      });
      return Object.entries(monthDays).map(([day, revenue]) => ({ day, revenue: roundVal(revenue) }));
    }

    // Default 'this_year' (Real monthly totals)
    const monthsMap = { Jan: 0, Feb: 0, Mar: 0, Apr: 0, May: 0, Jun: 0, Jul: 0, Aug: 0, Sep: 0, Oct: 0, Nov: 0, Dec: 0 };
    days.forEach(d => {
      if (d.date.getFullYear() === today.getFullYear()) {
        const m = d.date.toLocaleDateString('en-US', { month: 'short' });
        if (monthsMap[m] !== undefined) monthsMap[m] += d.revenue;
      }
    });
    return Object.entries(monthsMap).map(([day, revenue]) => ({ day, revenue: roundVal(revenue) }));
  }, [revenueRange, dailyRevenue]);

  return (
    <AdminLayout title="Dashboard">
      <div className="space-y-6">
        
        {/* Top Header Action Bar with Visible Abstract Artwork & Refresh Button */}
        <div className="relative overflow-hidden flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-gradient-to-r from-[#1A175A] via-[#222074] to-[#1E3A8A] rounded-2xl p-5 sm:p-6 shadow-md border border-[#1A175A]/20 text-white">
          {/* Visible Abstract Medical-Analytics SVG Artwork */}
          <svg
            className="pointer-events-none absolute right-0 top-0 h-full w-[420px] sm:w-[520px] opacity-90"
            viewBox="0 0 520 160"
            fill="none"
            preserveAspectRatio="xMaxYMid slice"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="dash-wave-grad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.28" />
                <stop offset="100%" stopColor="#818CF8" stopOpacity="0.08" />
              </linearGradient>
              <linearGradient id="dash-bar-grad" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.45" />
                <stop offset="100%" stopColor="#38BDF8" stopOpacity="0.05" />
              </linearGradient>
            </defs>
            {/* Concentric abstract rings */}
            <circle cx="430" cy="80" r="95" stroke="rgba(255,255,255,0.12)" strokeWidth="22" />
            <circle cx="430" cy="80" r="56" stroke="rgba(56,189,248,0.28)" strokeWidth="2" strokeDasharray="6 6" />
            <circle cx="430" cy="80" r="24" fill="rgba(56,189,248,0.18)" />
            {/* Flowing abstract wave */}
            <path
              d="M140 160 C210 95, 290 135, 365 75 C420 30, 470 50, 520 20 L520 160 Z"
              fill="url(#dash-wave-grad)"
            />
            {/* Stylized rising analytics bars */}
            <rect x="275" y="96" width="14" height="44" rx="4" fill="url(#dash-bar-grad)" />
            <rect x="297" y="76" width="14" height="64" rx="4" fill="url(#dash-bar-grad)" />
            <rect x="319" y="54" width="14" height="86" rx="4" fill="url(#dash-bar-grad)" />
            <rect x="341" y="68" width="14" height="72" rx="4" fill="url(#dash-bar-grad)" />
            {/* Subtle glowing nodes */}
            <circle cx="282" cy="86" r="3" fill="#7DD3FC" fillOpacity="0.7" />
            <circle cx="326" cy="44" r="3.5" fill="#7DD3FC" fillOpacity="0.85" />
            <circle cx="385" cy="52" r="2.5" fill="#FFFFFF" fillOpacity="0.55" />
          </svg>

          {/* Subtle dot grid */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-6 bottom-2 hidden sm:block h-10 w-24 opacity-20"
            style={{
              backgroundImage: 'radial-gradient(#FFFFFF 1.5px, transparent 1.5px)',
              backgroundSize: '10px 10px',
            }}
          />

          <div className="relative z-10">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/15 border border-white/20 text-[10px] font-bold uppercase tracking-widest text-sky-200 mb-2">
              ANR Operations Center
            </span>
            <h1 className="text-2xl sm:text-[32px] font-bold text-white font-playfair tracking-tight leading-tight">
              Dashboard Overview
            </h1>
            <p className="text-xs sm:text-sm text-blue-100/85 mt-1 font-sans">
              Real-time stock inventory, orders, and sales performance
              {lastRefreshedAt && (
                <span className="ml-2 text-[11px] text-emerald-300 font-medium">
                  • Last refreshed: {lastRefreshedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                </span>
              )}
            </p>
          </div>

          <button
            onClick={handleRefresh}
            disabled={isRefreshing}
            className="relative z-10 flex items-center justify-center gap-2 px-4 py-2.5 bg-white hover:bg-blue-50 text-[#1a175a] text-xs font-bold rounded-xl shadow-md transition-all duration-200 disabled:opacity-60 focus-visible:outline-white cursor-pointer shrink-0"
            id="dashboard-refresh-btn"
            title="Refresh stock, orders, and stats"
          >
            <RotateCcw size={15} className={isRefreshing ? 'animate-spin' : ''} />
            <span>{isRefreshing ? 'Refreshing...' : 'Refresh Stock & Orders'}</span>
          </button>
        </div>

        {stats.summary && <div className="flex flex-wrap gap-3 text-xs">
          {['PROCESSING','SHIPPED','DELIVERED','CANCELLED','CANCELLATION_REQUESTS','REFUNDS','BULK_ENQUIRIES'].map(key=>
            <span className="bg-white p-3 rounded-lg border capitalize" key={key}>{key.toLowerCase().replaceAll('_',' ')} <strong>{stats.summary[key] || 0}</strong></span>)}
        </div>}
        {/* Stat Cards Row (INR Revenue, Orders, Customers, Pending) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {statCards.map((sc, i) => (
            <StatCard key={sc.label} index={i} {...sc} />
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          
          {/* Revenue Analytics Chart with Dropdown Range Selector */}
          <div className="lg:col-span-2 bg-white rounded-xl p-5 shadow-sm border border-brand-light/60">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
              <h2 className="font-playfair text-xl sm:text-2xl font-semibold text-neutral-900">Revenue Overview</h2>
              
              <div className="flex items-center gap-3">
                {/* Dropdown Range Selector */}
                <div className="flex items-center gap-1.5">
                  <span className="text-xs text-brand-grey font-medium">Select Period:</span>
                  <select
                    value={revenueRange}
                    onChange={(e) => setRevenueRange(e.target.value)}
                    className="bg-brand-light/50 text-neutral-800 text-xs rounded-lg px-3 py-1.5 border border-brand-light focus:outline-none focus:border-[#1a175a] font-medium"
                    id="dashboard-period-select"
                  >
                    <option value="7_days">Last 7 Days</option>
                    <option value="30_days">Last 30 Days</option>
                    <option value="this_month">This Month</option>
                    <option value="this_year">This Year</option>
                  </select>
                </div>
              </div>
            </div>

            <ResponsiveContainer width="100%" height={260}>
              <AreaChart data={chartData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="goldGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#1a175a" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#1a175a" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={v => {
                    return v >= 1000 ? (v % 1000 === 0 ? `₹${(v/1000).toFixed(0)}k` : `₹${(v/1000).toFixed(1)}k`) : `₹${v}`;
                  }}
                />
                <Tooltip
                  formatter={(v) => [fmtINR(v), 'Revenue']}
                  contentStyle={{ fontSize: 12, border: '1px solid #E2E8F0', borderRadius: 4 }}
                />
                <Area
                  type="monotone"
                  dataKey="revenue"
                  stroke="#1a175a"
                  strokeWidth={2.5}
                  fill="url(#goldGrad)"
                  dot={{ fill: '#1a175a', r: 3 }}
                  animationBegin={200}
                  animationDuration={800}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          {/* Low Stock Alerts */}
          <div className="bg-white rounded-xl p-5 shadow-sm flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 mb-4">
                <AlertTriangle size={17} className="text-orange-500" strokeWidth={1.5} />
                <h2 className="font-playfair text-xl sm:text-2xl font-semibold text-neutral-900">Stock Alerts</h2>
              </div>
              
              <div className="space-y-3">
                {alertCounts && (
                  <div className="flex gap-3 text-xs font-semibold">
                    <span className="text-red-800">Danger ({alertCounts.danger})</span>
                    <span className="text-amber-900">Reorder ({alertCounts.reorder})</span>
                  </div>
                )}
                {lowStockAlerts.length === 0 ? (
                  <p className="text-xs text-brand-grey p-3 bg-neutral-50 rounded-lg text-center">
                    {alertCounts ? 'No reorder or danger alerts.' : 'Stock alerts unavailable.'}
                  </p>
                ) : (
                  lowStockAlerts.map((item, idx) => (
                    <Link
                      key={item.id || idx}
                      to="/stock"
                      className="flex items-center gap-3 p-3 bg-orange-50/60 hover:bg-orange-100/60 transition-colors rounded-lg group cursor-pointer"
                    >
                      <Package size={16} className="text-orange-600 flex-shrink-0" strokeWidth={1.5} />
                      <div className="flex-1 min-w-0">
                        <StockAlertLabels item={item} />
                        <p className="text-xs font-semibold line-clamp-1 text-neutral-800 group-hover:text-orange-900">{item.name || item.message || 'Low Stock Product'}</p>
                        <p className="text-[10px] text-brand-grey line-clamp-1">
                          {item.variant ? `${item.variant} · ` : ''}SKU: {item.sku || 'N/A'}
                        </p>
                      </div>
                      <span className="flex-shrink-0 text-[11px] font-bold text-neutral-800">
                        {Number(item.stock) > 0 ? `${item.stock} left` : 'Out of stock'}
                      </span>
                    </Link>
                  ))
                )}
              </div>
            </div>

            <Link to="/stock" className="mt-4 text-xs text-[#1a175a] hover:underline flex items-center gap-1 font-semibold" id="low-stock-manage">
              {lowStockTotal > lowStockAlerts.length ? `Manage stock (${lowStockTotal} alerts)` : 'Manage Stock'} <ArrowRight size={12} />
            </Link>
          </div>
        </div>

        {/* Recent Orders Table */}
        <div className="bg-white rounded-xl shadow-sm overflow-hidden mb-6">
          <div className="flex items-center justify-between px-5 py-4 border-b border-brand-light">
            <h2 className="font-playfair text-xl sm:text-2xl font-semibold text-neutral-900">Recent Orders</h2>
            <Link to="/orders" className="text-xs text-[#1a175a] hover:underline flex items-center gap-1 font-semibold" id="view-all-orders">
              View All <ArrowRight size={12} />
            </Link>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm" aria-label="Recent orders">
              <thead>
                <tr className="bg-brand-light/50 text-left">
                  {['Order', 'Customer', 'Amount', 'Payment', 'Status', 'Date', 'Actions'].map(h => (
                    <th key={h} className="px-4 py-3 text-xs font-semibold text-brand-grey uppercase tracking-wider">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  [...Array(4)].map((_, i) => (
                    <tr key={i} className="border-b border-brand-light">
                      {[...Array(7)].map((_, j) => <td key={j} className="px-4 py-3"><div className="skeleton h-4 w-20" /></td>)}
                    </tr>
                  ))
                ) : orders.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-6 text-center text-xs text-brand-grey">
                      No orders placed yet. Real orders will appear here automatically.
                    </td>
                  </tr>
                ) : (
                  orders.slice(0, 5).map(order => (
                    <tr key={order.id} className="border-b border-brand-light hover:bg-brand-light/30 transition-colors">
                      <td className="px-4 py-3 font-medium text-[#1a175a]">{order.orderNumber || order.id}</td>
                      <td className="px-4 py-3 text-brand-grey">{order.customer?.name || 'Customer'}</td>
                      <td className="px-4 py-3 font-semibold">{fmtINR(order.totalAmount)}</td>
                      <td className="px-4 py-3">
                        <span className={`text-xs px-2 py-0.5 rounded-full ${order.paymentStatus === 'PAID' ? 'bg-green-50 text-green-700' : 'bg-orange-50 text-orange-700'}`}>
                          {order.paymentStatus || 'UNPAID'}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`text-xs px-2 py-0.5 rounded-full ${STATUS_COLORS[order.status] || 'bg-gray-100'}`}>
                          {order.status ? order.status.replace(/_/g, ' ') : 'PENDING'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-brand-grey text-xs">
                        {order.createdAt ? new Date(order.createdAt).toLocaleDateString('en-IN') : '—'}
                      </td>
                      <td className="px-4 py-3">
                        <button
                          onClick={() => setSelectedOrderModal(order)}
                          className="p-1.5 bg-[#1a175a]/10 hover:bg-[#1a175a] hover:text-white text-[#1a175a] rounded-lg transition-all flex items-center gap-1 text-xs font-semibold border border-[#1a175a]/20 shadow-2xs"
                          title="View Order Details"
                          id={`dashboard-view-order-${order.id}`}
                        >
                          <Eye size={14} /> Details
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Quick Actions */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {[
            { label: 'Add Product', to: '/products', icon: Plus },
            { label: 'View Orders', to: '/orders', icon: ShoppingBag },
            { label: 'Reports', to: '/reports', icon: TrendingUp },
            { label: 'Settings', to: '/settings', icon: Package },
          ].map(({ label, to, icon: Icon }) => (
            <Link
              key={label}
              to={to}
              className="bg-white rounded-xl p-4 flex items-center gap-3 shadow-sm hover:shadow-md transition-shadow text-sm font-medium hover:text-[#1a175a]"
              id={`quick-${label.toLowerCase().replace(/\s/g,'-')}`}
            >
              <Icon size={18} className="text-[#1a175a]" strokeWidth={1.5} />
              {label}
            </Link>
          ))}
        </div>
      </div>

      {/* Admin Order Details Modal */}
      {selectedOrderModal && (
        <AdminOrderDetailsModal
          order={selectedOrderModal}
          onCollected={() => {
            setSelectedOrderModal(current => current?.id === selectedOrderModal.id
              ? { ...current, paymentStatus: 'PAID' } : current);
            fetchDashboardData();
          }}
          onClose={() => setSelectedOrderModal(null)}
          onStatusUpdate={handleStatusUpdate}
        />
      )}
    </AdminLayout>
  );
};

export default DashboardPage;
