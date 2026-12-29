import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Search } from 'lucide-react';
import AdminLayout from '../components/AdminLayout';
import { PaginationTop, PaginationBottom } from '../components/Pagination';
import { fetchCustomers } from '../redux/slices/customersSlice';

import api from '../services/api';
import { Link } from 'react-router-dom';

const CustomersAdminPage = () => {
  const dispatch = useDispatch();
  const [profile, setProfile] = useState(null);
  async function showCustomer(id) {
    try {
      const {data} = await api.get('/customers/' + id);
      setProfile(data.customer);
    } catch { window.alert('Unable to load customer history.'); }
  }
  const { items, loading, total, totalPages } = useSelector(s => s.customers);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  useEffect(() => {
    dispatch(fetchCustomers({ search: search || undefined, page, limit }));
  }, [search, page, limit, dispatch]);

  return (
    <AdminLayout title="Customers">
      <div className="bg-white rounded-xl shadow-sm overflow-hidden">
        <PaginationTop
          search={search}
          onSearchChange={(s) => { setSearch(s); setPage(1); }}
          searchPlaceholder="Search name or email..."
          currentPage={page}
          totalItems={total || 0}
          limit={limit}
          onLimitChange={(l) => { setLimit(l); setPage(1); }}
        />
        <div className="overflow-x-auto">
          <table className="w-full text-sm" aria-label="Customers table">
            <thead>
              <tr className="bg-brand-light/40 text-left">
                {['Customer', 'Phone', 'Orders', 'Joined'].map(h => (
                  <th key={h} className="px-4 py-3 text-xs font-semibold text-brand-grey uppercase tracking-wider">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                [...Array(8)].map((_, i) => (
                  <tr key={i} className="border-b border-brand-light">
                    {[...Array(4)].map((_, j) => <td key={j} className="px-4 py-3"><div className="skeleton h-4 w-20" /></td>)}
                  </tr>
                ))
              ) : items.map(customer => (
                <tr key={customer.id} className="border-b border-brand-light hover:bg-brand-light/20 transition-colors">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-full bg-[#1a175a] text-white flex items-center justify-center flex-shrink-0 shadow-sm font-semibold">
                        <span className="text-white text-xs font-bold">{customer.name?.[0] || '?'}</span>
                      </div>
                      <div>
                        <button onClick={()=>showCustomer(customer.id)} className="font-semibold text-indigo-800 hover:underline">{customer.name || "View customer"}</button>
                        <p className="text-xs text-brand-grey">{customer.email}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-brand-grey">{customer.phone || '—'}</td>
                  <td className="px-4 py-3 text-center">{customer.ordersCount ?? customer.orders?.length ?? 0}</td>
                  <td className="px-4 py-3 text-brand-grey text-xs">{new Date(customer.createdAt).toLocaleDateString('en-IN')}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!loading && items.length === 0 && <div className="py-12 text-center text-brand-grey">No customers found.</div>}
        </div>
        <PaginationBottom
          currentPage={page}
          totalPages={totalPages || 1}
          totalItems={total || 0}
          onPageChange={(p) => setPage(p)}
        />
      </div>
      {profile && <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4" onClick={()=>setProfile(null)}>
        <section role="dialog" aria-label="Customer history" onClick={e=>e.stopPropagation()} className="bg-white p-5 rounded-xl w-full max-w-xl max-h-[85vh] overflow-auto">
          <button className="float-right p-2" onClick={()=>setProfile(null)}>Close</button>
          <h2 className="font-bold">{profile.name}</h2><p className="text-sm">{profile.email} &middot; {profile.phone}</p>
          <h3 className="my-4 font-semibold">Order history ({profile.orders.length})</h3>
          {profile.orders.map(o=><Link key={o.id} to={'/orders/'+o.id} className="block border-t py-3 text-sm hover:bg-indigo-50">
            <strong>{o.orderNumber}</strong> &middot; {new Date(o.createdAt).toLocaleDateString('en-IN')} &middot; {o.currency} {o.totalAmount}
            <p>{o.status} &middot; {o.paymentStatus} {o.shipmentStatus}</p>
          </Link>)}
        </section>
      </div>}
    </AdminLayout>
  );
};

export default CustomersAdminPage;
