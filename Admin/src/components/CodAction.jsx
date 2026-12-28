import { useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import toast from 'react-hot-toast';
import api from '../services/api';
import { checkPermission } from '../utils/rbac';

export default function CodAction({ order, settle = false, onSaved }) {
  const admin = useSelector(state => state.auth.admin);
  const dialog = useRef(null);
  const [busy, setBusy] = useState(false);
  const [reference, setReference] = useState('');
  const [error, setError] = useState('');
  if (!/\bcod\b|cash on delivery/i.test(order.paymentMethod || '') || order.status !== 'DELIVERED') return null;
  if (!settle && order.paymentStatus === 'PAID') return <div className="text-xs text-emerald-700 mt-1">Cash collected</div>;
  if (!checkPermission(admin, 'update_orders') || order.paymentStatus !== (settle ? 'PAID' : 'UNPAID')) return null;

  async function confirm(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await api.post('/orders/' + order.id + '/cod/' + (settle ? 'settle' : 'collect'), {
        amount: order.totalAmount, reference: reference.trim()
      });
      dialog.current?.close();
      toast.success(settle ? 'Settlement recorded' : 'Cash collection recorded');
      onSaved();
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to record payment. Refresh and try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-2">
      <button type="button" className="rounded-md bg-emerald-700 text-white px-3 py-2 text-xs font-semibold whitespace-nowrap"
        onClick={() => { setError(''); dialog.current.showModal(); }}>
        {settle ? 'Mark as settled' : 'Mark cash collected'}
      </button>
      <dialog ref={dialog} aria-label={settle ? 'Confirm settlement' : 'Confirm cash collection'}
        onCancel={e => { if (busy) e.preventDefault(); }}
        className="m-auto w-[min(92vw,400px)] rounded-xl p-5 text-left text-sm text-neutral-900 whitespace-normal backdrop:bg-black/50">
        <form onSubmit={confirm} className="space-y-4">
          <h2 className="font-bold text-lg">{settle ? 'Confirm settlement' : 'Confirm cash collection'}</h2>
          <p>{order.orderNumber} &middot; <strong>{Number(order.totalAmount).toLocaleString('en-IN', {style:'currency',currency:order.currency || 'INR'})}</strong></p>
          <p>{settle ? 'Confirm that the courier payout for this order reached your account.' : 'Has the customer paid the full amount to the delivery agent?'}</p>
          {settle && <label className="block">Bank or courier settlement reference
            <input required maxLength={100} value={reference} onChange={e => setReference(e.target.value)} className="w-full mt-1 rounded border p-2" />
          </label>}
          {error && <p role="alert" className="text-red-700">{error}</p>}
          <div className="flex justify-end gap-3">
            <button type="button" disabled={busy} onClick={() => dialog.current.close()}>Cancel</button>
            <button disabled={busy || (settle && !reference.trim())} className="rounded-md bg-emerald-700 px-3 py-2 text-white disabled:opacity-50">
              {busy ? 'Saving...' : settle ? 'Confirm settlement' : 'Confirm collection'}
            </button>
          </div>
        </form>
      </dialog>
    </div>
  );
}
