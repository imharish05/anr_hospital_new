import { paymentMethodLabel } from '../utils/paymentMethod';
import { codStage, codExportRow } from '../utils/cod';
import { useSearchParams } from 'react-router-dom';
import { DateRangeSelect, CustomDates } from '../components/ReportDateRange';
import CodPaymentRow from '../components/CodPaymentRow';
import { useEffect, useState, useMemo } from 'react';
import AdminLayout from '../components/AdminLayout';
import { PaginationTop, PaginationBottom } from '../components/Pagination';
import api from '../services/api';
import toast from 'react-hot-toast';
import * as XLSX from 'xlsx';
import { FileSpreadsheet } from 'lucide-react';

const orderDay = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata' });
const orderDateLabel = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric',
});

function paymentRange(range, today, start, end) {
  // Do calendar arithmetic on the IST date key independently of browser time zone.
  const date = new Date(today + 'T00:00:00Z');
  switch (range) {
    case 'Custom': return [start, end];
    case 'Today': return [today, today];
    case 'This Week': date.setUTCDate(date.getUTCDate() - date.getUTCDay()); break;
    case 'Fortnightly': date.setUTCDate(date.getUTCDate() - 13); break;
    case 'This Month': return [today.slice(0, 8) + '01', today];
    default: return ['', ''];
  }
  return [date.toISOString().slice(0, 10), today];
}

const paymentReference = p => p.cod ? p.events?.collect?.reference || p.events?.refund?.reference || '-' : p.ref;

const PAY_STATUS = {
  PAID: 'bg-green-50 text-green-700',
  UNPAID: 'bg-orange-50 text-orange-700',
  REFUNDED: 'bg-gray-100 text-gray-500',
  FAILED: 'bg-red-50 text-red-500',
  PAYMENT_RECEIVED_STOCK_FAILED: 'bg-orange-50 text-orange-700'
};

const PaymentsAdminPage = () => {
  const [data, setData] = useState({ summary: [], refundedSummary: [], payments: [] });
  const [loading, setLoading] = useState(true);
  const [params] = useSearchParams();
  const [searchQuery, setSearchQuery] = useState(params.get('codOrder') || '');
  const today = orderDay.format(new Date());
  const [dateRange, setDateRange] = useState('All Time');
  const [customStartDate, setCustomStartDate] = useState(today.slice(0, 8) + '01');
  const [customEndDate, setCustomEndDate] = useState(today);
  const [from, to] = paymentRange(dateRange, today, customStartDate, customEndDate);
  const invalidRange = Boolean(from && to && from > to);
  const [page, setPage] = useState(1);
  const [tab, setTab] = useState(params.has('codOrder') ? 'Cash on delivery' : 'All payments');
  const [dateField, setDateField] = useState("Order");
  const [stage, setStage] = useState('All COD orders');
  const [revision, reload] = useState(0);
  const [limit, setLimit] = useState(10);

  useEffect(() => {
    const fetchPaymentData = async () => {
      try {
        const res = await api.get('/payments/admin/summary');
        if (res.data?.success) {
          setData({
            summary: res.data.summary || [],
            refundedSummary: res.data.refundedSummary || [],
            payments: res.data.payments || []
          });
        }
      } catch (err) {
        console.error('Failed to load payments summary:', err);
        toast.error(err.response?.data?.message || 'Error loading payments dashboard data');
      } finally {
        setLoading(false);
      }
    };
    fetchPaymentData();
  }, [revision]);

  const codTab = tab === 'Cash on delivery';
  const tabs = ['All payments', 'Online', 'Cash on delivery'];
  const current = useMemo(() => data.payments.filter(p => {
    if (tab !== 'All payments' && p.cod !== codTab) return false;
    const date = !codTab || dateField === 'Order' ? p.date :
      p.receipt?.collectedAt;
    if (!date || invalidRange) return false;
    if (!from && !to) return true;
    const day = orderDay.format(new Date(date));
    return (!from || day >= from) && (!to || day <= to);
  }), [data.payments, tab, codTab, from, to, invalidRange, dateField]);
  const valid = current.filter(p => !['CANCELLED','REFUNDED','EXPIRED','PAYMENT_RECEIVED_STOCK_FAILED'].includes(p.orderStatus));
  const collected = valid.filter(p => p.status === 'PAID');
  const pending = current.filter(p => codStage(p) === 'Ready to collect');
  const exceptions = current.filter(p => p.deliveryStage && p.orderStatus !== 'REFUNDED');
  const overdue = pending.filter(p => p.deliveredAt && Date.now() - Date.parse(p.deliveredAt) >= 86400000);
  const currencyTotal = list => {
    const totals = new Map();
    for (const p of list) {
      const code = p.currency || 'INR';
      totals.set(code, (totals.get(code) || 0) + p.amount);
    }
    return Array.from(totals, ([currency, sum]) => sum.toLocaleString('en-IN', { style: 'currency', currency })).join(' + ') || 'INR 0';
  };
  const card = (label, rows) => ({ label, value: currencyTotal(rows), sub: rows.length + ' orders' });
  const statCards = codTab ? [
    { label: 'Total COD orders', value: current.length, sub: 'All order stages' },
    card('Pending collection', pending),
    card('Collected', collected),
    card('Uncollected after 24h', overdue),
    {label:'Failed / RTO', value:exceptions.length, sub:'Includes verified returns'}
  ] : [card('Total collected', collected), card('Refunded', current.filter(p => p.status === 'REFUNDED'))];

  const filteredPayments = useMemo(() => {
    const rows = !codTab || stage === 'All COD orders' ? current : current.filter(p =>
      stage === 'Failed / RTO' ? Boolean(p.deliveryStage && p.orderStatus !== 'REFUNDED') :
      stage === 'Uncollected after 24h' ? overdue.includes(p) :
      stage === 'Refunded' ? p.status === 'REFUNDED' : codStage(p) === stage);
    if (!searchQuery.trim()) return rows;
    const q = searchQuery.trim().toLowerCase();
    return rows.filter(p => {
      const orderNoMatch = p.orderNo && String(p.orderNo).toLowerCase().includes(q);
      const idMatch = p.id && String(p.id).toLowerCase().includes(q);
      const refMatch = p.ref && String(p.ref).toLowerCase().includes(q);
      const customerMatch = (p.customerName && p.customerName.toLowerCase().includes(q)) ||
                            (p.customerEmail && p.customerEmail.toLowerCase().includes(q));
      return [p.events?.collect?.reference,p.events?.refund?.reference,p.awb,p.events?.collect?.agent].some(v => v?.toLowerCase().includes(q)) || orderNoMatch || idMatch || refMatch || customerMatch;
    });
  }, [current, searchQuery, codTab, stage, overdue]);

  const totalPages = Math.max(1, Math.ceil(filteredPayments.length / limit));

  useEffect(() => {
    setPage(1);
  }, [searchQuery, limit, tab, stage, from, to, dateField]);

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  const paginatedPayments = useMemo(() => {
    const start = (page - 1) * limit;
    return filteredPayments.slice(start, start + limit);
  }, [filteredPayments, page, limit]);

  const handleExportToExcel = () => {
    try {
      const listToExport = filteredPayments;
      if (!listToExport || listToExport.length === 0) {
        toast.error('No transactions available to export');
        return;
      }

      const exportRows = codTab ? listToExport.map(codExportRow) : listToExport.map((p, i) => ({
        'S.No': i + 1,
        'Order ID': p.orderNo,
        'Amount': p.currency === 'AED'
          ? `AED ${Number(p.amount).toLocaleString('en-AE', { minimumFractionDigits: 2 })}`
          : `₹${Number(p.amount).toLocaleString('en-IN')}`,
        'Currency': p.currency,
        'Payment Method': paymentMethodLabel(p),
        'Reference ID': paymentReference(p),
        'Order Status': p.orderStatus,
        'Payment Status': p.status ? p.status.replace(/_/g, ' ') : '',
        'Customer Name': p.customerName || 'N/A',
        'Customer Email': p.customerEmail || 'N/A',
        'Date': orderDateLabel.format(new Date(p.date))
      }));

      const worksheet = XLSX.utils.json_to_sheet(exportRows);
      const colWidths = Object.keys(exportRows[0] || {}).map(key => ({
        wch: Math.max(key.length + 4, 18)
      }));
      worksheet['!cols'] = colWidths;

      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Payments');

      const period = from || to ? `${from || 'start'}_to_${to || 'latest'}` : orderDay.format(new Date());
      const fileName = `ANRHospitals_${codTab ? "COD" : "Payments"}_${period}.xlsx`;

      XLSX.writeFile(workbook, fileName);
      toast.success(`Successfully exported ${exportRows.length} transactions to ${fileName}`);
    } catch (err) {
      console.error('Payments export error:', err);
      toast.error('Failed to export payments to Excel');
    }
  };

  return (
    <AdminLayout title="Payments">
      {loading ? (
        <div className="flex items-center justify-center min-h-[300px]">
          <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-[#1a175a]"></div>
        </div>
      ) : (
        <>
          <div className="flex gap-4 border-b mb-4">
            {tabs.map(t => <button key={t} type="button" aria-pressed={tab === t} onClick={() => { setTab(t); setDateField("Order"); setStage('All COD orders'); setSearchQuery(''); }}
              className={'pb-3 text-sm font-semibold border-b-2 ' + (tab === t ? 'border-[#1a175a] text-[#1a175a]' : 'border-transparent text-neutral-500')}>{t}</button>)}
          </div>
          <div className="mb-4 space-y-3 rounded-xl bg-white px-5 py-3 text-xs font-semibold shadow-sm">
            <div className="flex flex-wrap items-end gap-4">
              <div className="w-56">
                <DateRangeSelect dateRange={dateRange} setDateRange={setDateRange} />
              </div>
              {codTab && <label>Date type
                <select value={dateField} onChange={e=>setDateField(e.target.value)} className="block mt-1.5 rounded-lg border bg-white px-3 py-2">
                  {['Order','Collection'].map(value=><option value={value} key={value}>{value} date</option>)}
                </select>
              </label>}
              {dateRange !== 'All Time' && <button type="button" className="pb-2 text-[#1a175a] underline underline-offset-4"
                onClick={() => setDateRange('All Time')}>Clear dates</button>}
            </div>
            {dateRange === 'Custom' && <CustomDates customStartDate={customStartDate} customEndDate={customEndDate} setCustomStartDate={setCustomStartDate} setCustomEndDate={setCustomEndDate} />}
            {invalidRange && <span role="alert" className="text-red-700">To date must be on or after From date.</span>}
          </div>
          <div className={'grid grid-cols-1 sm:grid-cols-2 gap-3 mb-5 ' + (codTab ? 'xl:grid-cols-5' : '')}>
            {statCards.map(s => (
              <div key={s.label} className="bg-white rounded-xl p-5 shadow-sm">
                <p className="text-brand-grey text-xs mb-1">{s.label}</p>
                <p className="font-playfair text-2xl font-bold text-brand-text">{s.value}</p>
                <p className="text-xs text-brand-grey mt-1">{s.sub}</p>
              </div>
            ))}
          </div>

          <div className="bg-white rounded-xl shadow-sm overflow-hidden">
            {codTab && (
              <div className="flex flex-wrap items-center justify-between gap-3 px-4 pt-4 text-xs font-semibold">
              <label>COD Collection Status
                <select value={stage} onChange={e => setStage(e.target.value)} className="ml-2 border rounded-md px-2 py-2 bg-white">
                  {['All COD orders', 'Ready to collect', 'Uncollected after 24h', 'Paid', 'Failed / RTO', 'Refunded'].map(item => <option key={item}>{item}</option>)}
                </select>
              </label>
              </div>
            )}
            <PaginationTop
              search={searchQuery}
              onSearchChange={setSearchQuery}
              searchPlaceholder="Search order, customer or reference..."
              totalItems={filteredPayments.length}
              limit={limit}
              currentPage={page}
              onLimitChange={(newLimit) => {
                setLimit(newLimit);
                setPage(1);
              }}
            >
              <button
                onClick={handleExportToExcel}
                disabled={!filteredPayments.length}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold shadow-sm transition-all focus-visible:outline-emerald-600 cursor-pointer"
                id="export-payments"
                title="Export filtered transactions to Excel (.xlsx)"
              >
                <FileSpreadsheet size={14} />
                <span>Export to Excel ({filteredPayments.length})</span>
              </button>
            </PaginationTop>
            <div className="overflow-x-auto">
              <table className={codTab ? "block w-full text-sm xl:table" : "w-full text-sm"} aria-label="Payments table">
                <thead className={codTab ? "hidden xl:table-header-group" : ""}>
                  <tr className="bg-brand-light/40 text-left">
                    {(codTab ? ['Order ID', 'Payment', 'Order Date', 'Order Status', 'COD Collection Status', 'Actions'] : ['Order ID', 'Amount', 'Method', 'Reference ID', 'Payment Status', 'Order Status', 'Order Date']).map(h => (
                      <th key={h} className={(h === "Actions" ? "text-right " : "") + "px-4 py-3 text-xs font-semibold text-brand-grey uppercase tracking-wider"}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className={codTab ? "block xl:table-row-group" : ""}>
                  {paginatedPayments.length === 0 ? (
                    <tr>
                      <td colSpan={codTab ? 6 : 7} className="text-center py-8 text-brand-grey text-xs">
                        {searchQuery ? `No transactions match "${searchQuery}".` : 'No transactions found.'}
                      </td>
                    </tr>
                  ) : (
                    paginatedPayments.map(p => codTab ? (
                      <CodPaymentRow key={p.id} payment={p} date={orderDateLabel.format(new Date(p.date))} onSaved={() => reload(n => n + 1)} />
                    ) : (
                      <tr key={p.id} className="border-b border-brand-light hover:bg-brand-light/20 transition-colors">
                        <td className="px-4 py-3 font-mono text-xs font-semibold text-[#1a175a]">{p.orderNo}</td>
                        <td className="px-4 py-3 font-semibold">
                          {p.currency === 'AED'
                            ? `AED ${p.amount.toLocaleString('en-AE', { minimumFractionDigits: 2 })}`
                            : `₹${p.amount.toLocaleString('en-IN')}`}
                        </td>
                        <td className="px-4 py-3 text-brand-grey">{paymentMethodLabel(p)}</td>
                        <td className="max-w-48 break-all px-4 py-3 font-mono text-xs text-brand-grey">{paymentReference(p)}</td>
                        <td className="px-4 py-3">
                          <span className={`text-xs px-2 py-0.5 rounded-full ${PAY_STATUS[p.status] || 'bg-gray-100'}`}>
                            {p.status ? p.status.replace(/_/g, ' ') : ''}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-brand-grey text-xs">{p.orderStatus?.replaceAll("_", " ") || "-"}</td>
                        <td className="px-4 py-3 text-brand-grey text-xs">
                          {orderDateLabel.format(new Date(p.date))}
                        </td>

                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <PaginationBottom
              currentPage={page}
              totalPages={totalPages}
              totalItems={filteredPayments.length}
              limit={limit}
              onPageChange={setPage}
            />
          </div>
        </>
      )}
    </AdminLayout>
  );
};

export default PaymentsAdminPage;
