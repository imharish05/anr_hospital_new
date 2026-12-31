import { useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import toast from 'react-hot-toast';
import { Banknote, Undo2, History, Truck, PackageCheck, AlertCircle, ChevronDown } from 'lucide-react';
import api from '../services/api';
import { checkPermission } from '../utils/rbac';

const actions = {
  history:'Add past collection details',
  collect:'Mark cash collected',
  fail:'Delivery failed', retry:'Record reattempt', return:'Start RTO',
  verify:'Verify returned stock', refund:'Record refund'
};

export default function CodAction({order, action = 'collect', onSaved, prominent = false}) {
  const admin = useSelector(state => state.auth.admin);
  const dialog = useRef(null);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [time,setTime] = useState('');
  const collecting = action === 'collect' || action === 'history';
  const refund = action === 'refund';
  const total = Number(order.totalAmount);
  const title = actions[action];
  const Icon = refund ? Undo2 : action === 'history' ? History :
    action === 'verify' ? PackageCheck : action === 'fail' ? AlertCircle : collecting ? Banknote : Truck;
  const buttonTone = refund || action === 'fail'
    ? 'border-rose-200 bg-white text-rose-700 hover:bg-rose-50'
    : ['history','return'].includes(action)
      ? 'border-slate-300 bg-white text-indigo-950 hover:bg-indigo-50'
      : 'border-transparent bg-[#1a175a] text-white shadow-sm hover:bg-indigo-900';
  const quick = action === 'collect';
  const number = order.orderNumber || order.orderNo || order.id;
  const amount = total.toLocaleString('en-IN',{style:'currency',currency:order.currency || 'INR',minimumFractionDigits:0});
  if (!/\bcod\b|cash[ _-]+on[ _-]+delivery/i.test(order.paymentMethod || '')) return null;
  if (collecting && order.status !== 'DELIVERED') return null;
  if (action === 'collect' && order.paymentStatus === 'PAID') return <div className="mt-1 text-xs text-emerald-700">Payment collected</div>;
  if (!checkPermission(admin,'update_orders') || (action !== 'collect' && !checkPermission(admin,'view_payments'))) return null;
  if (action === 'collect' && order.paymentStatus !== 'UNPAID') return null;

  function open() {
    if (quick) dialog.current.querySelector('form').reset();
    setError('');
    setTime('');
    dialog.current.showModal();
  }

  async function confirm(event) {
    event.preventDefault();
    if (busy) return;
    const form = Object.fromEntries(new FormData(event.currentTarget));
    const base = '/orders/' + order.id;
    setBusy(true);
    setError('');
    try {
      let result;
      if (refund) {
        result = await api.patch(base + '/status',{status:'REFUNDED',manualRefund:true,refundReference:form.reference,amount:total});
      } else {
        const endpoint = collecting ? action : 'delivery';
        result = await api.post(base + '/cod/' + endpoint, {
          ...form, amount:total, step:action, verified:form.verified === 'on',
          time:form.time ? new Date(form.time).toISOString() : undefined
        });
      }
      if (quick && (!result.data.success || result.data.paymentStatus !== 'PAID')) {
        setError('Collection was not confirmed. Refresh and check the order.');
        return;
      }
      dialog.current?.close();
      toast.success(quick ? `${amount} collected successfully for Order #${number}` :
        'COD record updated');
      onSaved();
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to save. Refresh and check the order.');
    } finally { setBusy(false); }
  }
  const field = 'mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-normal';
  const deliveryField = 'mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-normal text-slate-900 placeholder:text-slate-400 focus:border-indigo-800 focus:outline-none focus:ring-2 focus:ring-indigo-100';
  return <div>
    <button type="button" aria-haspopup="dialog" onClick={open}
      className={`inline-flex items-center justify-center gap-2 rounded-lg border px-3 text-xs font-semibold transition-colors focus-visible:outline-offset-2 ${buttonTone} ${prominent ? 'h-10 sm:px-4 sm:text-sm' : 'h-9'}`}>
      <Icon size={16} aria-hidden="true"/>{title}
    </button>
    <dialog ref={dialog} aria-label={title} onCancel={e=>{if(busy)e.preventDefault();}}
      className="m-auto max-h-[90dvh] w-[min(94vw,480px)] overflow-hidden rounded-xl p-0 text-left text-sm font-normal text-neutral-900 whitespace-normal backdrop:bg-black/50">
      <form onSubmit={confirm} className="flex max-h-[90dvh] flex-col" onClick={e=>e.stopPropagation()}>
        <h2 className="shrink-0 border-b px-5 py-4 text-lg font-bold">{quick ? 'Confirm cash collection' : title}</h2>
        <div className="min-h-0 space-y-4 overflow-y-auto overscroll-contain p-5">
        {quick ? <>
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-indigo-50 px-4 py-3">
            <span>Order #{number}</span><strong className="text-xl text-indigo-950">{amount}</strong>
          </div>
          <fieldset>
            <legend className="mb-2 font-semibold">Payment method</legend>
            <div className="grid grid-cols-2 gap-3">
              {['Cash','UPI'].map(method => <label key={method} className="flex cursor-pointer items-center gap-2 rounded-lg border px-4 py-3 has-[:checked]:border-indigo-900 has-[:checked]:bg-indigo-50">
                <input type="radio" name="method" value={method} defaultChecked={method === 'Cash'} required className="accent-indigo-950"/>{method}
              </label>)}
            </div>
          </fieldset>
          <details className="group/delivery overflow-hidden rounded-xl border border-slate-200 open:border-indigo-200">
            <summary className="flex cursor-pointer list-none items-center gap-3 bg-slate-50 px-3.5 py-3 text-indigo-950 transition-colors hover:bg-indigo-50 focus-visible:outline focus-visible:-outline-offset-2 focus-visible:outline-indigo-700 [&::-webkit-details-marker]:hidden">
              <Truck size={18} aria-hidden="true" className="shrink-0"/>
              <span className="flex flex-1 flex-wrap items-center gap-x-2 gap-y-1">
                <span className="text-sm font-semibold">Delivery details and remarks</span>
                <span className="rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600">Optional</span>
              </span>
              <ChevronDown size={17} aria-hidden="true" className="shrink-0 transition-transform group-open/delivery:rotate-180 motion-reduce:transition-none"/>
            </summary>
            <div className="grid gap-4 border-t border-slate-200 bg-white p-4 text-xs font-semibold text-slate-700 min-[480px]:grid-cols-2">
              <label className="min-w-0">Delivery partner
                <input className={deliveryField} name="partner" placeholder="Courier company" defaultValue={order.courierName || ''} maxLength={120}/>
              </label>
              <label className="min-w-0">Delivery agent
                <input className={deliveryField} name="agent" placeholder="Agent name" maxLength={100}/>
              </label>
              <label className="col-span-full">Remarks
                <textarea className={deliveryField + ' resize-y'} name="notes" rows={2} placeholder="Add a note about this collection" maxLength={500}/>
              </label>
            </div>
          </details>
          <p className="text-xs text-slate-600">Confirm only after receiving the full amount. This marks the order as paid.</p>
        </> : <>
        <p>Order #{number} · <strong>{amount}</strong></p>
        {action === 'history' && <p>Already paid. Enter only verified historical details. This does not collect another payment.</p>}
        {collecting && <div className="grid grid-cols-1 items-end gap-3 min-[400px]:grid-cols-2">
          <label>Amount received<input className={field} name="collected" type="number" min={total} max={total} step="0.01" required/></label>
          <label>Method<select className={field} name="method"><option>Cash</option><option>UPI</option></select></label>
          <label>Delivery partner<input className={field} name="partner" defaultValue={order.courierName || ''} required maxLength={100}/></label>
          <label>Delivery agent<input className={field} name="agent" required maxLength={100}/></label>
        </div>}
        {collecting && <label className="block">Collection time (local)
          <input required type="datetime-local" step="1" className={field} name="time" value={time} onChange={e=>setTime(e.target.value)}/></label>}
        {refund && <label className="block">Refund transaction or receipt reference
          <input required maxLength={100} name="reference" className={field}/></label>}
        {refund ? <label className="block"><input required type="checkbox"/> I already returned the full amount to the customer. This records the refund only. Verify returned stock separately.</label> :
          <label className="block">{collecting ? 'Remarks (optional)' : 'Reason or verification notes'}
            <textarea name="notes" className={field} required={!collecting} maxLength={500}/></label>}
        {action === 'verify' && <label className="block"><input required type="checkbox" name="verified"/> All items were received, inspected and can be returned to sellable stock.</label>}
        {['retry','return'].includes(action) && <p>Arrange this with the courier first. This records the action locally.</p>}
        </>}
        </div>
        {collecting && <label className="block px-5 pb-3">Reference ID (optional)
          <input className={field} name="reference" maxLength={100} placeholder="UPI transaction ID or cash receipt number"/>
        </label>}
        {error && <p role="alert" className="px-5 py-2 text-red-700">{error}</p>}
        <div className="flex shrink-0 items-center justify-end gap-4 border-t px-5 py-3">
          <button type="button" disabled={busy} onClick={()=>dialog.current.close()}>Cancel</button>
          <button disabled={busy} className="btn-primary">{busy ? 'Saving…' : quick ? 'Confirm collection' : 'Confirm'}</button>
        </div>
      </form>
    </dialog>
  </div>;
}
