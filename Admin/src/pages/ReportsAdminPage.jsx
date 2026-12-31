import { ReportSelect, DateRangeSelect, CustomDates } from '../components/ReportDateRange';
import { stages, parseBulkEnquiry } from '../utils/bulkRequests';
import { useSelector } from 'react-redux';
import { checkPermission } from '../utils/rbac';
import { detailedSales, salesRows } from '../utils/salesDetails';
import { orderDetails, countsAsRevenue, orderStage, stockRows, stockColumns } from '../utils/reportData';
import { useState, useEffect, useMemo } from 'react';
import { 
  Search, Filter, TrendingUp, ShoppingBag, 
  Users, BarChart3, RefreshCw, FileSpreadsheet, 
  ArrowUpRight, CheckCircle2, ChevronLeft, ChevronRight, Info, CreditCard, Clock, PackageCheck, AlertCircle, X
} from 'lucide-react';
import AdminLayout from '../components/AdminLayout';
import api from '../services/api';
import * as XLSX from 'xlsx';
import { toast } from 'react-hot-toast';

// Helper for formatting INR currency
const fmtINR = (v) => {
  if (typeof v !== 'number' || isNaN(v)) return '₹0';
  return `₹${Math.round(v).toLocaleString('en-IN')}`;
};

// Helper for formatting AED currency
const fmtAED = (v) => {
  if (typeof v !== 'number' || isNaN(v)) return 'AED 0';
  return `AED ${Math.round(v).toLocaleString('en-IN')}`;
};

// YYYY-MM-DD in the browser's own timezone. toISOString() would give the UTC day, which
// puts orders placed between midnight and 05:30 IST on the previous date.
const localDateKey = (value) => {
  const dt = new Date(value);
  if (Number.isNaN(dt.getTime())) return '—';
  const year = dt.getFullYear();
  const month = String(dt.getMonth() + 1).padStart(2, '0');
  const day = String(dt.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};
// Reads a YYYY-MM-DD key back as local midnight (new Date('YYYY-MM-DD') would be UTC)
const dateFromKey = (key) => {
  const [y, m, d] = String(key).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
};


// Same grouping as the "New Orders" tab on the Orders page
const NEW_ORDER_STATUSES = ['PENDING', 'PENDING_PAYMENT', 'PAID', 'PAYMENT_RECEIVED_STOCK_FAILED'];

const ReportsAdminPage = () => {
  // State for Controls (Only Sales, Orders, Customers)
  const [period, setPeriod] = useState('Month');
  const [breakdown, setBreakdown] = useState('Transactions');
  const [rank, setRank] = useState('Highest first');
  const [reportType, setReportType] = useState('sales');
  const canViewBulk = useSelector(state => checkPermission(state.auth.admin, 'view_orders'));
  const [requests, setRequests] = useState([]);
  const [bulkState, setBulkState] = useState('loading');
  const bulkReport = reportType === 'bulk';
  const [paymentType, setPaymentType] = useState('All');
  const [nameSort, setNameSort] = useState('A-Z');
  const [dateRange, setDateRange] = useState('All Time');
  const [category, setCategory] = useState('All Categories');
  const [searchQuery, setSearchQuery] = useState('');
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);

  // Custom Date Range state
  // Defaults to the current month so far
  const [customStartDate, setCustomStartDate] = useState(() => {
    const now = new Date();
    return localDateKey(new Date(now.getFullYear(), now.getMonth(), 1));
  });
  const [customEndDate, setCustomEndDate] = useState(() => localDateKey(new Date()));

  // Dynamic Live State loaded strictly from backend API
  const [loading, setLoading] = useState(false);
  const [ordersReady,setOrdersReady] = useState(false);
  const [apiOrders, setApiOrders] = useState([]);
  const [apiCustomers, setApiCustomers] = useState([]);
  const [categoriesList, setCategoriesList] = useState([]);
  const [dashboardStats, setDashboardStats] = useState(null);
  const [selectedOrderStatus, setSelectedOrderStatus] = useState('ALL');
  const [selectedPaymentStatus, setSelectedPaymentStatus] = useState('ALL'); // 'ALL' | 'PAID' | 'UNPAID' | 'REFUNDED'

  const [inventory, setInventory] = useState([]);
  const [stockFilter, setStockFilter] = useState('All');
  const [refresh, setRefresh] = useState(0);
  const [stockState, setStockState] = useState('loading');

  useEffect(() => {
    if (!['stock','sales'].includes(reportType)) return;
    const controller = new AbortController();
    async function loadStock() {
      setInventory([]);
      setStockState('loading');
      const rows = [];
      let page = 1;
      while (true) {
        const { data } = await api.get('/products', {
          params: { admin: true, page, limit: 100 }, signal: controller.signal
        });
        if (controller.signal.aborted) return;
        if (!data.success) throw new Error('Stock unavailable');
        rows.push(...stockRows(data.products));
        if (page >= (data.totalPages ?? 1) || !data.products.length) break;
        page++;
      }
      setInventory(rows);
      setStockState('ready');
    }
    loadStock().catch(() => {
      if (!controller.signal.aborted) setStockState('error');
    });
    return () => controller.abort();
  }, [reportType, refresh]);

  useEffect(() => {
    if (!bulkReport || !canViewBulk) return;
    const controller = new AbortController();
    async function loadRequests() {
      setBulkState('loading');
      setRequests([]);
      const rows = [];
      for (let page = 1; ; page++) {
        const { data } = await api.get('/bulk-orders', { params: { page, limit: 100 }, signal: controller.signal });
        if (controller.signal.aborted) return;
        if (!data.success || !Array.isArray(data.enquiries)) throw new Error('Bulk orders unavailable');
        for (const item of data.enquiries) {
          const details = parseBulkEnquiry(item);
          rows.push({
            id: item.id, date: localDateKey(item.createdAt), facility: details.organization || item.name,
            name: item.name, phone: item.phone, email: item.email, category: details.category || item.subject, subcategory: details.subcategory, product: details.product, uniforms: details.uniforms.join('\n'),
            quantity: details.estimatedUnits, status: item.status, stage: stages[item.status] || item.status
          });
        }
        if (page >= data.totalPages || data.enquiries.length < 100) break;
      }
      setRequests(rows);
      setBulkState('ready');
    }
    loadRequests().catch(() => { if (!controller.signal.aborted) setBulkState('error'); });
    return () => controller.abort();
  }, [bulkReport, canViewBulk, refresh]);

  // Load Real Data strictly from Backend APIs
  async function allPages(resource) {
    const records = [];
    for (let page=1; ; page++) {
      const { data } = await api.get('/'+resource, {params:{page, limit:250}});
      if (!data.success) throw new Error('Unable to load ' + resource);
      records.push(...data[resource]);
      if (page >= data.totalPages || !data[resource].length) break;
    }
    return {data:{success:true,[resource]:records}};
  }

  const loadDynamicData = async () => {
    setLoading(true);
    try {
      const [statsRes, ordersRes, customersRes, categoriesRes] = await Promise.allSettled([
        api.get('/orders/stats'),
        allPages('orders'),
        allPages('customers'),
        api.get('/categories'),
      ]);

      if (statsRes.status === 'fulfilled' && statsRes.value.data.success) {
        setDashboardStats(statsRes.value.data.stats);
      }

      if (ordersRes.status === 'fulfilled' && ordersRes.value.data.success) {
        setApiOrders(ordersRes.value.data.orders || []);
        setOrdersReady(true);
      } else {
        setApiOrders([]);
        setOrdersReady(false);
        toast.error('Unable to load orders. Refresh reports.');
      }

      if (customersRes.status === 'fulfilled' && customersRes.value.data.success) {
        setApiCustomers(customersRes.value.data.customers || []);
      }

      if (categoriesRes.status === 'fulfilled' && categoriesRes.value.data.success) {
        setCategoriesList(categoriesRes.value.data.categories || []);
      }
    } catch (err) {
      console.warn('API data fetch warning:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDynamicData();
  }, []);


  // Compute 100% REAL Report Records directly from backend API
  const rawReportData = useMemo(() => {
    if (reportType === 'bulk') return requests;
    if (reportType === 'stock') return inventory;
    if (reportType === 'sales') {
      return apiOrders.map(o => ({
        id: o.orderNumber || o.id,
        date: o.createdAt ? localDateKey(o.createdAt) : '—',
        customerName: o.customer?.name || 'Guest / Customer',
        email: o.customer?.email || 'N/A',
        itemsCount: o.items?.length || 1,
        items: o.items,
        gross: parseFloat(o.totalAmount || 0) + parseFloat(o.discountAmount || 0),
        discount: parseFloat(o.discountAmount || 0),
        net: parseFloat(o.totalAmount || 0),
        status: o.status || '',
        isRevenue: countsAsRevenue(o),
        currency: o.currency || 'INR',
        paymentMethod: o.paymentMethod || 'Unknown',
        ...orderDetails(o)
      }));
    } 
    
    if (reportType === 'orders') {
      return apiOrders.map(o => ({
        id: o.id,
        orderNumber: o.orderNumber || o.id,
        customerName: o.customer?.name || 'Guest / Customer',
        email: o.customer?.email || o.billingAddress?.email || o.shippingAddress?.email || '',
        date: o.createdAt ? localDateKey(o.createdAt) : '—',
        totalAmount: parseFloat(o.totalAmount || 0),
        currency: o.currency || 'INR',
        itemsCount: o.items?.length || 1,
        paymentMethod: o.paymentMethod || 'Unknown',
        ...orderDetails(o),
        status: o.status || 'PENDING'
      }));
    } 
    
    if (reportType === 'customers') {
      return apiCustomers.map(c => {
        const custOrders = apiOrders.filter(o => o.customerId === c.id || (o.customer?.email && c.email && o.customer.email.toLowerCase() === c.email.toLowerCase()));
        const paidOrders = custOrders.filter(countsAsRevenue);
        const spentFromOrders = paidOrders.reduce((sum, o) => sum + (parseFloat(o.totalAmount) || 0), 0);
        const spentFromC = c.orders ? c.orders.filter(countsAsRevenue).reduce((s, o) => s + (parseFloat(o.totalAmount) || 0), 0) : 0;
        const totalSpentVal = spentFromOrders > 0 ? spentFromOrders : (spentFromC > 0 ? spentFromC : (parseFloat(c.totalSpent) || 0));
        const count = custOrders.length > 0 ? custOrders.length : (c.ordersCount !== undefined ? c.ordersCount : (c.orders?.length || 0));

        return {
          id: c.id,
          name: c.name || 'Customer',
          email: c.email || '—',
          phone: c.phone || '—',
          ordersCount: count,
          totalSpent: totalSpentVal,
          joinedDate: c.createdAt ? localDateKey(c.createdAt) : '—',
          status: 'Active'
        };
      });
    }

    return [];
  }, [reportType, apiOrders, apiCustomers, inventory, requests]);

  // Apply Search Query, Category, Order Status & Date Range Filters
  const filteredData = useMemo(() => {
    let list = rawReportData;
    if (reportType === 'bulk' && selectedOrderStatus !== 'ALL') {
      list = list.filter(row => row.status === selectedOrderStatus);
    }

    if (reportType === 'stock' && stockFilter !== 'All') {
      list = list.filter(row => row.status === stockFilter);
    }
    if (reportType === 'customers') {
      const direction = nameSort === 'A-Z' ? 1 : -1;
      list = [...list].sort((a, b) => direction * a.name.trim().localeCompare(b.name.trim(), 'en-IN', { sensitivity: 'base' }));
    }
    if (reportType === 'orders' || reportType === 'sales') {
      if (paymentType !== 'All') list = list.filter(row => row.paymentType === paymentType);
    }
    // Filter by Date Range
    if (reportType !== 'stock' && dateRange !== 'All Time') {
      const today = new Date();
      list = list.filter(item => {
        // Customers are filtered by the day they joined
        const rowDate = item.date || item.joinedDate;
        if (!rowDate) return false;
        const itemDate = dateFromKey(rowDate);
        if (isNaN(itemDate.getTime())) return false;

        if (dateRange === 'Fortnightly') {
          const start = new Date(today);
          start.setDate(today.getDate() - 13);
          start.setHours(0, 0, 0, 0);
          return itemDate >= start && itemDate <= today;
        }
        if (dateRange === 'Today') {
          return itemDate.toDateString() === today.toDateString();
        }
        if (dateRange === 'This Week') {
          const startOfWeek = new Date(today);
          startOfWeek.setDate(today.getDate() - today.getDay());
          startOfWeek.setHours(0,0,0,0);
          return itemDate >= startOfWeek && itemDate <= today;
        }
        if (dateRange === 'This Month') {
          return itemDate.getMonth() === today.getMonth() && itemDate.getFullYear() === today.getFullYear();
        }
        if (dateRange === 'Custom' && customStartDate && customEndDate) {
          const start = dateFromKey(customStartDate);
          const end = dateFromKey(customEndDate);
          end.setHours(23,59,59,999);
          return itemDate >= start && itemDate <= end;
        }
        return true;
      });
    }

    if (reportType === 'sales') {
      list = list.flatMap(row=>{
        const lines = salesRows(row,category);
        if (category === 'All Categories') return [{...row,lines}];
        if (!lines.length) return [];
        const sum = key=>Math.round(lines.reduce((n,l)=>n+l[key],0)*100)/100;
        return [{...row,lines,itemsCount:lines.length,units:sum('Units'),gross:sum('Gross'),discount:sum('Discount'),net:sum('Net Sales')}];
      });
    }

    // Filter Orders by Order Status
    if (reportType === 'orders' && selectedOrderStatus !== 'ALL') {
      list = list.filter(item => {
        if (selectedOrderStatus === 'PENDING') {
          return NEW_ORDER_STATUSES.includes(item.status);
        }
        return item.status === selectedOrderStatus;
      });
    }

    // Filter by Payment Status (Paid, Unpaid, Refunded)
    if ((reportType === 'sales' || reportType === 'orders') && selectedPaymentStatus !== 'ALL') {
      list = list.filter(item => {
        const ps = (item.paymentStatus || '').toUpperCase();
        if (selectedPaymentStatus === 'PAID') {
          return ps === 'PAID';
        }
        if (selectedPaymentStatus === 'UNPAID') {
          return ps === 'UNPAID' || ps === 'PENDING' || ps === 'PENDING_PAYMENT';
        }
        if (selectedPaymentStatus === 'REFUNDED') {
          return ps === 'REFUNDED' || ps === 'PARTIALLY_REFUNDED' || item.status === 'REFUNDED';
        }
        return true;
      });
    }

    // Apply Search Query Filter
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(item => {
        if (reportType === 'stock') return Object.keys(stockColumns).some(key => String(item[key]).toLowerCase().includes(q));
        if (reportType === 'bulk') return Object.values(item).some(value => String(value ?? '').toLowerCase().includes(q.trim().replace(/^#/, '')));
        if (item.status && orderStage(item.status).toLowerCase().includes(q)) return true;
        if (item.id && String(item.id).toLowerCase().includes(q)) return true;
        if (item.orderNumber && String(item.orderNumber).toLowerCase().includes(q)) return true;
        if (item.customerName && item.customerName.toLowerCase().includes(q)) return true;
        if (item.name && item.name.toLowerCase().includes(q)) return true;
        if (item.email && item.email.toLowerCase().includes(q)) return true;
        if (item.phone && item.phone.toLowerCase().includes(q)) return true;

        if (item.paymentStatus && item.paymentStatus.toLowerCase().includes(q)) return true;
        return false;
      });
    }

    return list;
  }, [rawReportData, stockFilter, reportType, dateRange, customStartDate, customEndDate, category, selectedOrderStatus, selectedPaymentStatus, paymentType, nameSort, searchQuery, apiOrders]);

  // Pagination logic
  useEffect(() => {
    setCurrentPage(1);
  }, [reportType, stockFilter, dateRange, customStartDate, customEndDate, category, selectedOrderStatus, selectedPaymentStatus, paymentType, nameSort, searchQuery, rowsPerPage, breakdown, rank, period]);

  const detail = useMemo(()=>reportType === 'sales' && ordersReady ? detailedSales(filteredData, searchQuery.trim() ? [] : inventory, category, period) : {}, [reportType,filteredData,inventory,category,period,searchQuery,ordersReady]);
  const details = detail[breakdown] || [];
  const shown = breakdown !== 'Product sales' ? details : rank === 'Lowest first' ? [...details].reverse() : rank === 'Unsold' ? details.filter(row=>!row.Units) : details;
  const isDetail = reportType === 'sales' && breakdown !== 'Transactions';
  const tableRows = isDetail ? shown : filteredData;
  const totalItems = tableRows.length;
  const totalPages = Math.ceil(totalItems / rowsPerPage) || 1;
  useEffect(() => {
    setCurrentPage(page => Math.min(page, totalPages));
  }, [totalPages]);
  const startIndex = (currentPage - 1) * rowsPerPage;
  const paginatedData = tableRows.slice(startIndex, startIndex + rowsPerPage);

  // Compute REAL Dynamic KPI Metric Cards strictly from backend state & active filters
  const summaryMetrics = useMemo(() => {
    if (reportType === 'bulk') {
      return [
        ['Total requests', null, ShoppingBag],
        ['New requests', ['PENDING'], Clock],
        ['In progress', ['IN_PROGRESS','QUOTED','CONFIRMED','PRODUCTION','DISPATCHED'], TrendingUp],
        ['Delivered', ['DELIVERED'], PackageCheck]
      ].map(([label, statuses, icon]) => ({ label, icon,
        value: statuses ? filteredData.filter(row => statuses.includes(row.status)).length : filteredData.length
      }));
    }
    if (reportType === 'stock') {
      return [
        { label: 'Stock items', value: filteredData.length, icon: ShoppingBag },
        { label: 'Total units', value: filteredData.reduce((sum, row) => sum + row.stock, 0), icon: PackageCheck },
        { label: 'Low stock', value: filteredData.filter(row => row.status === 'Low stock').length, icon: AlertCircle },
        { label: 'Out of stock', value: filteredData.filter(row => row.status === 'Out of stock').length, icon: X }
      ];
    }
    if (reportType === 'sales') {
      const sourceData = filteredData;
      // Sales = money received (online or confirmed COD collection). Unpaid, refunded and cancelled
      // orders stay in the table below but are not added to the total.
      const revenueRows = sourceData.filter(r => r.isRevenue && r.currency === 'INR');
      const totalRevINR = revenueRows.reduce((sum, r) => sum + (r.net || r.totalAmount || 0), 0);
      const totalOrd = sourceData.length;
      const avgOrderVal = revenueRows.length > 0 ? Math.round(totalRevINR / revenueRows.length) : 0;

      return [
        { label: 'Total Sales (Received)', value: fmtINR(totalRevINR), icon: TrendingUp },
        { label: 'Total Orders', value: totalOrd.toLocaleString('en-IN'), icon: ShoppingBag },
        { label: 'Average Order Value (AOV)', value: fmtINR(avgOrderVal), icon: CreditCard },
      ];
    } 
    
    if (reportType === 'orders') {
      const sourceData = filteredData;
      const totalOrd = sourceData.length;
      const pendingOrd = sourceData.filter(r => NEW_ORDER_STATUSES.includes(r.status) || r.status === 'CONFIRMED' || r.status === 'PROCESSING').length;
      const deliveredOrd = sourceData.filter(r => r.status === 'DELIVERED').length;
      const refundedOrd = sourceData.filter(r => r.status === 'REFUNDED' || r.paymentStatus === 'REFUNDED').length;

      return [
        { label: 'Total orders', value: totalOrd.toLocaleString('en-IN'), icon: ShoppingBag },
        { label: 'Awaiting dispatch', value: pendingOrd.toLocaleString('en-IN'), icon: Clock },
        { label: 'Delivered', value: deliveredOrd.toLocaleString('en-IN'), icon: PackageCheck },
        { label: 'Refunded Orders', value: refundedOrd.toLocaleString('en-IN'), icon: AlertCircle },
      ];
    }

    if (reportType === 'customers') {
      // With a date range or search active, the cards describe the customers shown below
      const isNarrowed = dateRange !== 'All Time' || searchQuery.trim() !== '';
      const rows = isNarrowed ? filteredData : rawReportData;
      const totalCust = !isNarrowed && dashboardStats?.totalCustomers !== undefined ? dashboardStats.totalCustomers : rows.length;
      const totalSpent = rows.reduce((sum, r) => sum + (r.totalSpent || 0), 0);
      const avgSpent = totalCust > 0 ? Math.round(totalSpent / totalCust) : 0;
      const activeCount = rows.filter(r => r.status === 'Active').length;

      return [
        { label: 'Total Customers', value: totalCust.toLocaleString('en-IN'), icon: Users },
        { label: 'Customer Lifetime Spend', value: fmtINR(totalSpent), icon: TrendingUp },
        { label: 'Avg Spend per Customer', value: fmtINR(avgSpent), icon: CreditCard },
        { label: 'Active Accounts', value: activeCount.toLocaleString('en-IN'), icon: CheckCircle2 },
      ];
    }

    return [];
  }, [reportType, filteredData, rawReportData, dashboardStats, dateRange, searchQuery]);

  // Export Filtered Dataset to Excel (.xlsx)
  const handleExportToExcel = () => {
    try {
      if (!filteredData.length && !shown.length) {
        toast.error('No real data available to export');
        return;
      }

      let exportRows = [];
      if (bulkReport) {
        exportRows = filteredData.map(row => ({
          'Request ID': row.id, Date: row.date, Facility: row.facility, Contact: row.name,
          Phone: row.phone, Email: row.email, Category: row.category, Subcategory: row.subcategory, Product: row.product, 'Sizes and embroidery': row.uniforms, 'Estimated quantity': row.quantity, Status: row.stage
        }));
      }

      if (reportType === 'stock') {
        exportRows = filteredData.map(row => Object.fromEntries(
          Object.entries(stockColumns).map(([key, label]) => [label, row[key]])
        ));
      }
      if (reportType === 'sales') {
        exportRows = filteredData.map((r, i) => ({
          'S.No': i + 1,
          'Order ID': r.id,
          'Date': r.date,
          'Customer Name': r.customerName,
          'Items Count': r.itemsCount,
          'Units': r.units,
          'Payment Type': r.paymentType,
          // Plain numbers, so the columns can be summed and filtered in Excel
          'Gross Amount': Math.round(Number(r.gross || 0) * 100) / 100,
          'Discounts': Math.round(Number(r.discount || 0) * 100) / 100,
          'Net Sales': Math.round(Number(r.net || 0) * 100) / 100,
          'Currency': r.currency,
          'Payment Method': r.paymentMethod,
          'Payment Status': r.paymentStatus,
          'Order Status': orderStage(r.status),
          'Counted in Sales': r.isRevenue ? 'Yes' : 'No'
        }));
      } else if (reportType === 'orders') {
        exportRows = filteredData.map((r, i) => ({
          'S.No': i + 1,
          'Order Number': r.orderNumber,
          'Customer Name': r.customerName,
          'Email': r.email,
          'Order Date': r.date,
          'Total Amount': Math.round(Number(r.totalAmount || 0) * 100) / 100,
          'Currency': r.currency,
          'Items Count': r.itemsCount,
          'Units': r.units,
          'Payment Type': r.paymentType,
          'Payment Method': r.paymentMethod,
          'Payment Status': r.paymentStatus,
          'Order Status': orderStage(r.status)
        }));
      } else if (reportType === 'customers') {
        exportRows = filteredData.map((r, i) => ({
          'S.No': i + 1,
          'Customer Name': r.name,
          'Email': r.email,
          'Phone': r.phone,
          'Total Orders Placed': r.ordersCount,
          'Total Amount Received (INR)': Math.round(Number(r.totalSpent || 0) * 100) / 100,
          'Joined Date': r.joinedDate,
          'Account Status': r.status
        }));
      }

      const sheetNames = {
        bulk: 'Bulk_Orders',
        sales: 'Sales_Report',
        stock: 'Stock_Report',
        orders: 'Orders_Report',
        customers: 'Customers_Report'
      };

      const sheetName = sheetNames[reportType] || 'Report';
      const worksheet = XLSX.utils.json_to_sheet(exportRows);
      
      const colWidths = Object.keys(exportRows[0] || {}).map(key => ({
        wch: exportRows.reduce((width, row) => Math.max(width, Math.min(60, String(row[key] ?? '').length + 3)), Math.max(key.length + 4, 16))
      }));
      worksheet['!cols'] = colWidths;
      if (worksheet['!ref']) worksheet['!autofilter'] = { ref: worksheet['!ref'] };

      const workbook = XLSX.utils.book_new();
      if (exportRows.length) XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);
      for (const [name, rows] of Object.entries(detail)) {
        const output = name === breakdown ? shown : rows;
        if (output.length) XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(output),name);
      }
      
      const todayStr = localDateKey(new Date());
      const fileName = `ANRHospitals_${sheetName}_${todayStr}.xlsx`;
      
      XLSX.writeFile(workbook, fileName);
      toast.success(`Successfully exported ${exportRows.length} rows to ${fileName}`);
    } catch (err) {
      console.error('Export error:', err);
      toast.error('Failed to export report to Excel');
    }
  };

  const [expanded, setExpanded] = useState(false);
  const commerce = reportType === 'sales' || reportType === 'orders';
  const extras = [
    paymentType !== 'All' && [paymentType === 'Prepaid' ? 'Online' : paymentType, () => setPaymentType('All')],
    selectedPaymentStatus !== 'ALL' && [readable(selectedPaymentStatus), () => setSelectedPaymentStatus('ALL')],
  ].filter(Boolean);

  function selectReport(key) {
    if (key === reportType) return;
    clearFilters();
    setExpanded(false);
    setReportType(key);
  }

  function clearFilters() {
    setDateRange('All Time');
    setSearchQuery('');
    setPaymentType('All');
    setSelectedPaymentStatus('ALL');
    setSelectedOrderStatus('ALL');
    setCategory('All Categories');
    setNameSort('A-Z');
    setStockFilter('All');
    setCurrentPage(1);
  }

  return (
    <AdminLayout title="Reports">
      <div className="space-y-6">
        
        {/* Page Header */}
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div>
            <h1 className="font-playfair text-2xl sm:text-[32px] font-bold text-brand-text tracking-tight">Reports & Analytics</h1>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2.5">
            {/* Search items... Input (Top Right, outside filter box) */}
            <div className="relative w-full sm:w-64">
              <Search size={15} className="absolute left-3 top-2.5 text-neutral-400" />
              <input
                type="text"
                aria-label="Search report" placeholder={'Search ' + reportType + '...'}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-white border border-neutral-300 rounded-lg pl-9 pr-8 py-2 text-xs text-neutral-800 placeholder-neutral-400 focus:ring-2 focus:ring-[#1a175a] focus:border-[#1a175a] outline-none transition-all"
                id="report-search-input"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-2.5 text-xs text-neutral-400 hover:text-neutral-600"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            {/* Rows per page Selector (Top Right, outside filter box) */}
            <div className="flex items-center gap-2 bg-white border border-neutral-300 rounded-lg px-2.5 py-1.5 text-xs text-neutral-600">
              <span className="whitespace-nowrap">Rows per page</span>
              <select
                value={rowsPerPage}
                onChange={(e) => setRowsPerPage(Number(e.target.value))}
                className="bg-transparent text-xs font-bold text-[#1a175a] focus:outline-none cursor-pointer"
                id="rows-per-page-select"
              >
                <option value={5}>5</option>
                <option value={10}>10</option>
                <option value={25}>25</option>
                <option value={50}>50</option>
              </select>
            </div>

            <button
              onClick={() => {
                setRefresh(value=>value+1);
                if (!bulkReport && reportType !== 'stock') loadDynamicData();
              }}
              className="p-2 rounded-lg border border-neutral-300 bg-white text-neutral-600 hover:text-[#1a175a] transition-colors"
              title="Refresh Data"
            >
              <RefreshCw size={16} className={(bulkReport ? bulkState === 'loading' : reportType === 'stock' ? stockState === 'loading' : loading) ? 'animate-spin' : ''} />
            </button>

            {/* Export to Excel Action Button */}
            <button
              onClick={handleExportToExcel}
              disabled={reportType === 'sales' ? !ordersReady || loading || stockState !== 'ready' : bulkReport ? bulkState !== 'ready' || !totalItems : reportType === 'stock' && stockState !== 'ready'}
              className="px-4 py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold shadow-sm transition-all flex items-center gap-2 border border-emerald-600 focus-visible:outline-emerald-600 cursor-pointer"
              id="export-excel-btn"
              title="Export report data into Excel format (.xlsx)"
            >
              <FileSpreadsheet size={16} />
              <span>Export to Excel</span>
            </button>
          </div>
        </div>
        <section className="rounded-xl border border-neutral-200 bg-white" aria-label="Report filters">
          <div className="flex flex-wrap border-b border-neutral-200 px-2 sm:px-4" role="group" aria-label="Choose report">
            {['sales', 'orders', ...(canViewBulk ? ['bulk'] : []), 'customers', 'stock'].map(key => (
              <button key={key} type="button" aria-pressed={reportType === key}
                onClick={() => selectReport(key)}
                className={'flex-1 sm:flex-none px-1 sm:px-5 py-3 text-xs sm:text-sm capitalize border-b-2 font-semibold ' +
                  (reportType === key ? 'text-[#1a175a] border-[#1a175a]' : 'text-neutral-500 border-transparent hover:text-neutral-900')}>
                {key === 'bulk' ? 'Bulk Orders' : key}
              </button>
            ))}
          </div>
          <div className="p-4 space-y-3">
            <div className="flex flex-wrap gap-3 items-end">
              {reportType === 'stock' ? (
                <ReportSelect label="Availability" value={stockFilter} onChange={setStockFilter}>
                  {['All', 'In stock', 'Low stock', 'Out of stock'].map(option => <option key={option}>{option}</option>)}
                </ReportSelect>
              ) : (
                <DateRangeSelect dateRange={dateRange} setDateRange={setDateRange} />
              )}
              {bulkReport && (
                <ReportSelect label="Request status" value={selectedOrderStatus} onChange={setSelectedOrderStatus}>
                  <option value="ALL">All statuses</option>
                  {Object.entries(stages).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                </ReportSelect>
              )}
              {reportType === 'orders' && (
                <ReportSelect label="Order Status" value={selectedOrderStatus} onChange={setSelectedOrderStatus}>
                  <option value="ALL">All stages</option>
                  <option value="PENDING">New orders</option>
                  {['CONFIRMED','PROCESSING','SHIPPED','OUT_FOR_DELIVERY','DELIVERED','CANCELLED','REFUNDED'].map(stage =>
                    <option key={stage} value={stage}>{readable(stage)}</option>)}
                </ReportSelect>
              )}
              {reportType === 'sales' && (
                <ReportSelect label="Category" value={category} onChange={setCategory}>
                  <option value="All Categories">All categories</option>
                  {categoriesList.map(c => <option key={c.id || c.name}>{c.name}</option>)}
                </ReportSelect>
              )}
              {reportType === 'customers' && (
                <ReportSelect label="Sort by name" value={nameSort} onChange={setNameSort}>
                  <option value="A-Z">A to Z</option>
                  <option value="Z-A">Z to A</option>
                </ReportSelect>
              )}
              {commerce && (
                <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}
                  className="flex items-center gap-2 rounded-lg border border-neutral-300 px-4 py-2 text-xs font-semibold text-[#1a175a]">
                  <Filter size={14} />{expanded ? 'Fewer filters' : 'More filters'}{extras.length > 0 && ' (' + extras.length + ')'}
                </button>
              )}
              <button type="button" onClick={clearFilters} className="py-2 px-2 text-xs font-semibold text-[#1a175a] hover:underline">Reset filters</button>
            </div>
          {/* Custom Date Pickers */}
          {reportType !== 'stock' && dateRange === 'Custom' && (
            <CustomDates customStartDate={customStartDate} customEndDate={customEndDate} setCustomStartDate={setCustomStartDate} setCustomEndDate={setCustomEndDate} />
          )}
            {commerce && expanded && (
              <div className="flex flex-wrap gap-3 border-t pt-3">
                <ReportSelect label="Payment method" value={paymentType} onChange={setPaymentType}>
                  <option value="All">All methods</option>
                  <option value="COD">Cash on delivery</option>
                  <option value="Prepaid">Online</option>
                  {rawReportData.some(row => row.paymentType === 'Unknown') && <option value="Unknown">Unspecified</option>}
                </ReportSelect>
                <ReportSelect label="Payment status" value={selectedPaymentStatus} onChange={setSelectedPaymentStatus}>
                  <option value="ALL">Any payment status</option>
                  <option value="PAID">Paid</option>
                  <option value="UNPAID">Unpaid</option>
                  <option value="REFUNDED">Refunded</option>
                </ReportSelect>
              </div>
            )}
            {commerce && extras.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {extras.map(([label, remove]) => (
                  <button key={label} type="button" aria-label={'Remove ' + label} onClick={remove}
                    className="flex items-center gap-2 rounded-md bg-indigo-50 text-indigo-950 px-3 py-1 text-xs">
                    {label}<span aria-hidden="true">&times;</span>
                  </button>
                ))}
              </div>
            )}
            {bulkReport && <p className="text-xs text-neutral-600">Requests submitted through the Bulk Order form. Quantities are estimates. Delivery status does not confirm payment.</p>}
          </div>
        </section>
        {/* Dynamic Metric Cards */}
        <div
          className={`grid grid-cols-1 gap-4 ${
            summaryMetrics.length === 1
              ? 'sm:grid-cols-1'
              : summaryMetrics.length === 2
                ? 'sm:grid-cols-2'
                : summaryMetrics.length === 3
                  ? 'sm:grid-cols-3'
                  : 'sm:grid-cols-2 lg:grid-cols-4'
          }`}
        >
          {summaryMetrics.map((metric, i) => {
            const Icon = metric.icon || TrendingUp;
            return (
              <div key={i} className="bg-white rounded-xl p-4 border border-brand-light shadow-sm flex flex-col justify-between">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-brand-grey">
                    {metric.label}
                  </span>
                  <div className="w-8 h-8 rounded-lg bg-blue-50 flex items-center justify-center text-[#1a175a]">
                    <Icon size={16} />
                  </div>
                </div>
                <div className="flex items-baseline justify-between mt-3">
                  <span className="font-playfair text-xl font-bold text-neutral-900">
                    {metric.value}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Dynamic Main Data Table Container */}
        <div className="bg-white rounded-2xl border border-brand-light shadow-sm overflow-hidden">
          
          {reportType === 'sales' ? (
            <div className="px-4 sm:px-5 py-4 border-b border-brand-light space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div role="group" aria-label="Sales view" className="grid grid-cols-2 sm:flex w-full sm:w-auto rounded-xl bg-slate-100 p-1 gap-1">
                  {['Transactions', 'Product sales', 'Order items', 'Sales Overview'].map(view => (
                    <button key={view} type="button" aria-pressed={breakdown === view}
                      onClick={() => setBreakdown(view)}
                      className={`rounded-lg px-2 sm:px-4 py-2 text-sm font-semibold focus-visible:outline-indigo-600 ${
                        breakdown === view ? 'bg-[#1a175a] text-white' : 'text-slate-600 hover:bg-white'
                      }`}>
                      {view}
                    </button>
                  ))}
                </div>
            {breakdown === 'Product sales' && <select aria-label="Sales rank" className="border border-neutral-300 rounded-lg px-3 py-2 text-sm bg-white" value={rank} onChange={e=>setRank(e.target.value)}>
              {['Highest first','Lowest first','Unsold'].map(v=><option key={v}>{v}</option>)}
            </select>}
            {breakdown === 'Sales Overview' && <select aria-label="Period" className="border border-neutral-300 rounded-lg px-3 py-2 text-sm bg-white" value={period} onChange={e=>setPeriod(e.target.value)}>
              {['Day','Week','Month','Year'].map(v=><option key={v}>{v}</option>)}
            </select>}
              </div>
              {isDetail && (
                <p className="text-sm text-slate-600">
                  {breakdown !== 'Sales Overview' && 'Product revenue excludes shipping and added tax. '}
                  {category !== 'All Categories' && 'Revenue reflects merchandise totals for this category. '}
                  {breakdown === 'Sales Overview' && ('Paid orders grouped by order date. ' + (period === 'Week' ? 'Weeks start on Monday.' : ''))}
                  {breakdown === 'Product sales' && searchQuery.trim() && 'Clear search to include unsold products.'}
                  {breakdown === 'Product sales' && stockState === 'error' && 'Catalogue unavailable. Refresh to include unsold products.'}
                </p>
              )}
            </div>
          ) : (
            <div className="px-5 py-4 border-b border-brand-light flex items-center justify-between">
            <h3 className="font-playfair text-lg sm:text-xl font-semibold text-neutral-900 capitalize">
              {reportType === 'stock' ? 'Current Stock' : bulkReport ? 'Bulk Orders' : reportType}
            </h3>
            <span className="text-xs text-brand-grey">
              Showing {filteredData.length} records
            </span>
          </div>
          )}

          {isDetail ? (
            <div className="overflow-x-auto" key={breakdown}>
              {paginatedData.length ? (
                <table aria-label={breakdown} className="w-full text-sm whitespace-nowrap text-left">
                  <thead className="bg-slate-50 text-slate-600 text-xs">
                    <tr>{Object.entries(paginatedData[0]).map(([key, value]) => (
                      <th scope="col" key={key} className={`px-4 py-3 ${typeof value === 'number' ? 'text-right' : ''}`}>
                        {key}
                      </th>
                    ))}</tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {paginatedData.map((row, index) => (
                      <tr key={index} className="hover:bg-slate-50">
                        {Object.entries(row).map(([key, value]) => {
                          const numeric = typeof value === 'number';
                          return (
                            <td key={key} className={`px-4 py-3 ${numeric ? 'text-right tabular-nums' : ''} ${key === 'Revenue' ? 'font-semibold text-emerald-800' : ''}`}>
                              {numeric ? value.toLocaleString('en-IN') : value}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p className="p-8 text-center text-sm text-slate-600">
                  {loading ? 'Loading sales?' : !ordersReady ? 'Unable to load orders. Refresh reports.' : 'No matching records.'}
                </p>
              )}
            </div>
          ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse" aria-label="Reports Data Table">
              
              {/* Table Column Headers */}
              <thead>
                <tr className="bg-[#F4F6F9] border-b border-brand-light">
                  {bulkReport && ['Request', 'Received', 'Facility / contact', 'Phone / email', 'Category', 'Estimated units', 'Status'].map(label =>
                    <th key={label} className="px-3 py-3 text-xs font-semibold">{label}</th>)}
                  {reportType === 'stock' && Object.entries(stockColumns).map(([key, label]) => (
                    <th key={key} scope="col" className="px-5 py-3 text-xs font-bold uppercase whitespace-nowrap text-black">{label}</th>
                  ))}
                  {reportType === 'sales' && (
                    <>
                      <th className="px-5 py-3 text-xs font-semibold text-black">Order ID / Date</th>
                      <th className="px-5 py-3 text-xs font-semibold text-black">Customer Name</th>
                      <th className="px-5 py-3 text-xs font-semibold text-black">Units</th>
                      <th className="px-5 py-3 text-xs font-semibold text-black">Payment Method</th>
                      <th className="px-5 py-3 text-xs font-semibold text-black">Gross Amount</th>
                      <th className="px-5 py-3 text-xs font-semibold text-black">Discount</th>
                      <th className="px-5 py-3 text-xs font-semibold text-black">Net Sales</th>
                      <th className="px-5 py-3 text-xs font-semibold text-black text-right">Payment Status</th>
                    </>
                  )}

                  {reportType === 'orders' && (
                    <>
                      <th className="px-5 py-3 text-xs font-semibold text-black">Order Number</th>
                      <th className="px-5 py-3 text-xs font-semibold text-black">Customer Name</th>
                      <th className="px-5 py-3 text-xs font-semibold text-black">Date</th>
                      <th className="px-5 py-3 text-xs font-semibold text-black">Total Amount</th>
                      <th className="px-5 py-3 text-xs font-semibold text-black">Units</th>
                      <th className="px-5 py-3 text-xs font-semibold text-black">Payment Method</th>
                      <th className="px-5 py-3 text-xs font-semibold text-black">Payment Status</th>
                      <th className="px-5 py-3 text-xs font-semibold text-black text-right">Order Status</th>
                    </>
                  )}

                  {reportType === 'customers' && (
                    <>
                      <th className="px-5 py-3 text-xs font-semibold text-black">Customer Name</th>
                      <th className="px-5 py-3 text-xs font-semibold text-black">Email</th>
                      <th className="px-5 py-3 text-xs font-semibold text-black">Phone</th>
                      <th className="px-5 py-3 text-xs font-semibold text-black">Total Orders</th>
                      <th className="px-5 py-3 text-xs font-semibold text-black">Total Amount Received</th>
                      <th className="px-5 py-3 text-xs font-semibold text-black text-right">Status</th>
                    </>
                  )}
                </tr>
              </thead>

              {/* Table Body */}
              <tbody className="divide-y divide-brand-light/60 text-[13px] font-medium text-black">
                {paginatedData.length === 0 ? (
                  <tr>
                    <td colSpan={bulkReport ? 7 : reportType === 'customers' ? 6 : reportType === 'stock' ? Object.keys(stockColumns).length : 8} className="px-5 py-8 text-center text-black">
                      {bulkReport && bulkState !== 'ready' ? (bulkState === 'loading' ? 'Loading bulk orders...' : 'Unable to load bulk orders. Please refresh.') :
                        reportType === 'stock' && stockState !== 'ready' ? (stockState === 'loading' ? 'Loading stock...' : 'Stock unavailable. Please refresh.') : 'No matching records.'}
                    </td>
                  </tr>
                ) : (
                  paginatedData.map((row, idx) => (
                    <tr 
                      key={row.id || idx} 
                      className="hover:bg-blue-50/40 transition-colors"
                    >
                      {bulkReport && <>
                        <td className="px-3 py-4 font-semibold">#{row.id}</td>
                        <td className="px-3 py-4 whitespace-nowrap">{row.date}</td>
                        <td className="px-3 py-4"><strong>{row.facility}</strong>{row.name !== row.facility && <div>{row.name}</div>}</td>
                        <td className="px-3 py-4">{row.phone}<div className="text-xs break-all text-neutral-600">{row.email}</div></td>
                        <td className="px-3 py-4">{[row.category,row.subcategory].filter(Boolean).join(" / ")}<div className="text-xs text-neutral-600">{row.product}</div></td>
                        <td className="px-3 py-4">{row.quantity || '-'}</td>
                        <td className="px-3 py-4 font-semibold">{row.stage}</td>
                      </>}
                      {reportType === 'stock' && Object.keys(stockColumns).map(key => (
                        <td key={key} className="px-5 py-3.5">
                          {key === 'status' ? (
                            <span className="whitespace-nowrap font-semibold">
                              {row.status}
                            </span>
                          ) : row[key]}
                        </td>
                      ))}
                      {reportType === 'sales' && (
                        <>
                          <td className="px-5 py-3.5 font-medium text-black">
                            <div>{row.id}</div>
                            <div className="text-[10px] text-black">{row.date}</div>
                          </td>
                          <td className="px-5 py-3.5 text-black font-medium">{row.customerName}</td>
                          <td className="px-5 py-3.5 text-black">{row.units ?? '?'}</td>
                          <td className="px-5 py-3.5">{row.paymentType === 'Prepaid' ? 'Online' : row.paymentType}</td>
                          <td className="px-5 py-3.5 text-black">
                            {fmtINR(row.gross)}
                          </td>
                          <td className="px-5 py-3.5 text-rose-600 font-medium">-{fmtINR(row.discount)}</td>
                          <td className="px-5 py-3.5 font-bold text-emerald-700">
                            {fmtINR(row.net)}
                          </td>
                          <td className="px-5 py-3.5 text-right">
                            <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                              row.paymentStatus === 'PAID' ? 'bg-emerald-100 text-emerald-800' :
                              row.paymentStatus === 'REFUNDED' ? 'bg-purple-100 text-purple-800' :
                              'bg-orange-100 text-orange-800'
                            }`}>
                              {readable(row.paymentStatus)}
                            </span>
                          </td>
                        </>
                      )}

                      {reportType === 'orders' && (
                        <>
                          <td className="px-5 py-3.5 font-semibold text-black">{row.orderNumber}</td>
                          <td className="px-5 py-3.5 font-medium text-black">
                            {row.customerName}
                            {row.email && <div className="mt-1 text-xs font-normal text-neutral-600">{row.email}</div>}
                          </td>
                          <td className="px-5 py-3.5 text-black">{row.date}</td>
                          <td className="px-5 py-3.5 font-bold text-black">
                            {fmtINR(row.totalAmount)}
                          </td>
                          <td className="px-5 py-3.5 text-black">{row.units ?? '-'}</td>
                          <td className="px-5 py-3.5">{row.paymentType === 'Prepaid' ? 'Online' : row.paymentType}</td>
                          <td className="px-5 py-3.5">
                            <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                              row.paymentStatus === 'PAID' ? 'bg-emerald-100 text-emerald-800' :
                              row.paymentStatus === 'REFUNDED' ? 'bg-purple-100 text-purple-800' :
                              'bg-orange-100 text-orange-800'
                            }`}>
                              {readable(row.paymentStatus)}
                            </span>
                          </td>
                          <td className="px-5 py-3.5 text-right">
                            <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                              row.status === 'DELIVERED' ? 'bg-emerald-100 text-emerald-800' :
                              row.status === 'SHIPPED' || row.status === 'OUT_FOR_DELIVERY' ? 'bg-blue-100 text-blue-800' :
                              row.status === 'REFUNDED' ? 'bg-purple-100 text-purple-800' :
                              'bg-orange-100 text-orange-800'
                            }`}>
                              {readable(orderStage(row.status))}
                            </span>
                          </td>
                        </>
                      )}

                      {reportType === 'customers' && (
                        <>
                          <td className="px-5 py-3.5 font-semibold text-black">{row.name}</td>
                          <td className="px-5 py-3.5 text-black">{row.email}</td>
                          <td className="px-5 py-3.5 text-black">{row.phone}</td>
                          <td className="px-5 py-3.5 font-semibold text-black">{row.ordersCount} orders</td>
                          <td className="px-5 py-3.5 font-bold text-emerald-700">{fmtINR(row.totalSpent)}</td>
                          <td className="px-5 py-3.5 text-right">
                            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                              {row.status}
                            </span>
                          </td>
                        </>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          )}

          {/* Footer Bar: Showing Count & Pagination */}
          <div className="px-5 py-3.5 border-t border-brand-light bg-[#F9FAFB] flex flex-wrap gap-3 items-center justify-between text-xs text-brand-grey">
            <div>
              Showing {totalItems === 0 ? 0 : startIndex + 1}–{Math.min(startIndex + rowsPerPage, totalItems)} of {totalItems} items
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto shrink-0 max-w-full [&>button]:shrink-0">
              <button
                onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="px-3 py-1 rounded-md border border-neutral-300 bg-white disabled:opacity-40 disabled:cursor-not-allowed hover:bg-neutral-50 transition-colors text-neutral-700"
                id="pagination-prev-btn"
              >
                Prev
              </button>

              {Array.from({ length: totalPages }, (_, index) => index + 1).map(pageNumber => (
                <button
                  key={pageNumber}
                  onClick={() => setCurrentPage(pageNumber)}
                  className={`w-7 h-7 rounded-md font-medium text-xs transition-colors ${
                    currentPage === pageNumber
                      ? 'bg-neutral-900 text-white font-bold'
                      : 'border border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-50'
                  }`}
                >
                  {pageNumber}
                </button>
              ))}

              <button
                onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages || totalPages === 0}
                className="px-3 py-1 rounded-md border border-neutral-300 bg-white disabled:opacity-40 disabled:cursor-not-allowed hover:bg-neutral-50 transition-colors text-neutral-700"
                id="pagination-next-btn"
              >
                Next
              </button>
            </div>
          </div>
        </div>

      </div>
    </AdminLayout>
  );
};

export default ReportsAdminPage;

function readable(value) {
  const text = String(value || 'Unknown').replaceAll('_', ' ').toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
}
