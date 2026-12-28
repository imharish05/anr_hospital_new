import CodAction from '../components/CodAction';
import { useEffect, useState, useMemo } from 'react';
import AdminLayout from '../components/AdminLayout';
import { PaginationTop, PaginationBottom } from '../components/Pagination';
import api from '../services/api';
import toast from 'react-hot-toast';
import * as XLSX from 'xlsx';
import { FileSpreadsheet } from 'lucide-react';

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
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [tab, setTab] = useState('All payments');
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
  const current = useMemo(() => data.payments.filter(p => tab === tabs[0] || p.cod === codTab), [data.payments, tab]);
  const valid = current.filter(p => !['CANCELLED','REFUNDED','EXPIRED','PAYMENT_RECEIVED_STOCK_FAILED'].includes(p.orderStatus));
  const collected = valid.filter(p => p.status === 'PAID');
  const pending = valid.filter(p => p.status === 'UNPAID');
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
    card('Awaiting settlement', collected.filter(p => !p.receipt?.settledAt)),
    card('Settled', collected.filter(p => p.receipt?.settledAt))
  ] : [card('Total collected', collected), card('Refunded', current.filter(p => p.status === 'REFUNDED'))];

  const filteredPayments = useMemo(() => {
    const rows = !codTab || stage === 'All COD orders' ? current : current.filter(p => {
      if (stage === 'Settled') return Boolean(p.receipt?.settledAt);
      if (p.orderStatus !== 'DELIVERED') return false;
      return stage === 'Ready to collect' ? p.status === 'UNPAID' : p.status === 'PAID' && !p.receipt?.settledAt;
    });
    if (!searchQuery.trim()) return rows;
    const q = searchQuery.trim().toLowerCase();
    return rows.filter(p => {
      const orderNoMatch = p.orderNo && String(p.orderNo).toLowerCase().includes(q);
      const idMatch = p.id && String(p.id).toLowerCase().includes(q);
      const refMatch = p.ref && String(p.ref).toLowerCase().includes(q);
      const customerMatch = (p.customerName && p.customerName.toLowerCase().includes(q)) ||
                            (p.customerEmail && p.customerEmail.toLowerCase().includes(q));
      return p.receipt?.reference?.toLowerCase().includes(q) || orderNoMatch || idMatch || refMatch || customerMatch;
    });
  }, [current, searchQuery, codTab, stage]);

  const totalPages = Math.max(1, Math.ceil(filteredPayments.length / limit));

  useEffect(() => {
    setPage(1);
  }, [searchQuery, limit, tab, stage]);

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

      const exportRows = listToExport.map((p, i) => ({
        'S.No': i + 1,
        'Order Number': p.orderNo,
        'Amount': p.currency === 'AED'
          ? `AED ${Number(p.amount).toLocaleString('en-AE', { minimumFractionDigits: 2 })}`
          : `₹${Number(p.amount).toLocaleString('en-IN')}`,
        'Currency': p.currency,
        'Payment Method': p.method,
        'Gateway Reference': p.ref,
        'Order stage': p.orderStatus,
        'Collected by': p.receipt?.collectedBy || '',
        'Collected at': p.receipt?.collectedAt || '',
        'Settled by': p.receipt?.settledBy || '',
        'Settled at': p.receipt?.settledAt || '',
        'Settlement reference': p.receipt?.reference || '',
        'Payment Status': p.status ? p.status.replace(/_/g, ' ') : '',
        'Customer Name': p.customerName || 'N/A',
        'Customer Email': p.customerEmail || 'N/A',
        'Date': new Date(p.date).toLocaleDateString('en-IN', {
          day: 'numeric',
          month: 'short',
          year: 'numeric'
        })
      }));

      const worksheet = XLSX.utils.json_to_sheet(exportRows);
      const colWidths = Object.keys(exportRows[0] || {}).map(key => ({
        wch: Math.max(key.length + 4, 18)
      }));
      worksheet['!cols'] = colWidths;

      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Payments');

      const todayStr = new Date().toISOString().split('T')[0];
      const fileName = `ANRHospitals_Payments_${todayStr}.xlsx`;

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
            {tabs.map(t => <button key={t} type="button" aria-pressed={tab === t} onClick={() => { setTab(t); setStage('All COD orders'); setSearchQuery(''); }}
              className={'pb-3 text-sm font-semibold border-b-2 ' + (tab === t ? 'border-[#1a175a] text-[#1a175a]' : 'border-transparent text-neutral-500')}>{t}</button>)}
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
              <label className="block px-4 pt-4 text-xs font-semibold">Collection and settlement
                <select value={stage} onChange={e => setStage(e.target.value)} className="ml-2 border rounded-md px-2 py-2 bg-white">
                  {['All COD orders', 'Ready to collect', 'Awaiting settlement', 'Settled'].map(item => <option key={item}>{item}</option>)}
                </select>
              </label>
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
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold shadow-sm transition-all focus-visible:outline-emerald-600 cursor-pointer"
                id="export-payments"
                title="Export filtered transactions to Excel (.xlsx)"
              >
                <FileSpreadsheet size={14} />
                <span>Export to Excel</span>
              </button>
            </PaginationTop>
            <div className="overflow-x-auto">
              <table className="w-full text-sm" aria-label="Payments table">
                <thead>
                  <tr className="bg-brand-light/40 text-left">
                    {['Order', 'Amount', 'Method', 'Reference', 'Status', 'Order date', ...(codTab ? ['Courier settlement'] : [])].map(h => (
                      <th key={h} className="px-4 py-3 text-xs font-semibold text-brand-grey uppercase tracking-wider">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {paginatedPayments.length === 0 ? (
                    <tr>
                      <td colSpan={codTab ? 7 : 6} className="text-center py-8 text-brand-grey text-xs">
                        {searchQuery ? `No transactions match "${searchQuery}".` : 'No transactions found.'}
                      </td>
                    </tr>
                  ) : (
                    paginatedPayments.map(p => (
                      <tr key={p.id} className="border-b border-brand-light hover:bg-brand-light/20 transition-colors">
                        <td className="px-4 py-3 font-mono text-xs font-semibold text-[#1a175a]">{p.orderNo}</td>
                        <td className="px-4 py-3 font-semibold">
                          {p.currency === 'AED'
                            ? `AED ${p.amount.toLocaleString('en-AE', { minimumFractionDigits: 2 })}`
                            : `₹${p.amount.toLocaleString('en-IN')}`}
                        </td>
                        <td className="px-4 py-3 text-brand-grey">{p.method}</td>
                        <td className="px-4 py-3 font-mono text-xs text-brand-grey">{p.cod ? p.receipt?.reference || '-' : p.ref}</td>
                        <td className="px-4 py-3">
                          <span className={`text-xs px-2 py-0.5 rounded-full ${PAY_STATUS[p.status] || 'bg-gray-100'}`}>
                            {p.status ? p.status.replace(/_/g, ' ') : ''}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-brand-grey text-xs">
                          {new Date(p.date).toLocaleDateString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </td>
                        {codTab && (
                          <td className="px-4 py-3 text-xs">
                            <div>{p.orderStatus.replaceAll('_',' ')}</div>
                            {p.status === 'PAID' && !p.receipt?.collectedAt && <div>Previously marked paid. Collector not recorded.</div>}
                            {p.receipt?.collectedAt && <div>Collected by {p.receipt.collectedBy} &middot; {new Date(p.receipt.collectedAt).toLocaleString('en-IN')}</div>}
                            {p.receipt?.settledAt && <div className="text-emerald-700">Settled by {p.receipt.settledBy} &middot; {new Date(p.receipt.settledAt).toLocaleString('en-IN')}</div>}
                            {p.orderStatus === 'DELIVERED' && !p.receipt?.settledAt && <>
                              <div>{p.status === 'PAID' ? 'Awaiting settlement' : 'Awaiting collection'}</div>
                              <CodAction settle={p.status === 'PAID'} onSaved={() => reload(n => n + 1)}
                                order={{ id:p.id, orderNo:p.orderNo, paymentMethod:p.method, status:p.orderStatus,
                                  paymentStatus:p.status, totalAmount:p.amount, currency:p.currency }} />
                            </>}
                          </td>
                        )}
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
