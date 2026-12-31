import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { codActions, codStage } from '../utils/cod';
import CodAction from './CodAction';

const timestamps = new Intl.DateTimeFormat('en-IN', {
  timeZone:'Asia/Kolkata', dateStyle:'medium', timeStyle:'short'
});
const when = value => value && timestamps.format(new Date(value));
const join = (...values) => values.filter(Boolean).join(' · ');

export default function CodPaymentRow({ payment: p, date, onSaved }) {
  const [expanded, setExpanded] = useState(false);
  const stage = codStage(p);
  const actions = codActions(p);
  const primary = actions.find(action => !['history','refund','return'].includes(action));
  const more = actions.filter(action => action !== primary);
  const order = { ...p, orderNumber:p.orderNo, paymentMethod:p.method, status:p.orderStatus,
    paymentStatus:p.status, totalAmount:p.amount };
  const { collect, delivery, refund } = p.events || {};
  const receipt = p.receipt;
  const money = value => Number(value).toLocaleString('en-IN', {
    style:'currency', currency:p.currency || 'INR', minimumFractionDigits:0
  });
  const details = [
    ['Reference ID', collect?.reference || '?'],
    ['Courier', join(collect?.partner || p.courierName, p.awb && 'AWB ' + p.awb)],
    ['Delivery agent', collect?.agent],
    ['Collection', join(collect?.method, when(receipt?.collectedAt)) ||
      (p.status === 'PAID' ? 'Paid without a collection record' : '')],
    ['Confirmed by', receipt?.collectedBy],
    ['Collection notes', collect?.notes],
    ['Refund', join(refund?.reference, refund?.actor, when(refund?.recordedAt))],
    ['Delivery notes', delivery?.reason],
  ].filter(([,value]) => value);
  const tone = stage === 'Paid' ? 'bg-emerald-50 text-emerald-800' :
    ['Delivery failed','RTO'].includes(stage) ? 'bg-rose-50 text-rose-800' :
    stage === 'Ready to collect' ? 'bg-amber-50 text-amber-900' : 'bg-indigo-50 text-indigo-900';
  const actionButton = action => <CodAction key={action} action={action} order={order} onSaved={onSaved}/>;
  return <>
    <tr className="grid grid-cols-2 items-center gap-3 border-b border-slate-100 p-4 hover:bg-slate-50 xl:table-row">
      <td className="min-w-0 xl:px-4 xl:py-4">
        <div className="font-semibold text-indigo-950">{p.orderNo}</div>
        <div className="mt-1 break-words text-xs text-slate-500">{p.customerName}</div>
      </td>
      <td className="text-right xl:px-4 xl:text-left">
        <div className="font-semibold tabular-nums">{money(p.amount)}</div>
        <div className={'mt-1 text-xs font-medium ' + (p.status === 'PAID' ? 'text-emerald-700' : 'text-amber-800')}>
          {join(p.status.replaceAll('_',' '),collect?.method)}
        </div>
      </td>
      <td className="text-xs text-slate-600 xl:px-4"><span className="xl:hidden">Ordered </span>{date}</td>
      <td className="text-right text-xs text-slate-600 xl:px-4 xl:text-left">
        <span className="block xl:hidden">Order Status</span>{p.orderStatus.replaceAll('_',' ')}
      </td>
      <td className="text-right xl:px-4 xl:text-left">
        <span className={'inline-block rounded-full px-2.5 py-1 text-xs font-semibold ' + tone}>{stage}</span>
      </td>
      <td className="col-span-full xl:px-4">
        <div className="flex flex-wrap items-center justify-end gap-2">
          {primary && actionButton(primary)}
          <button type="button" aria-expanded={expanded} aria-label={'Details and actions for ' + p.orderNo}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:border-indigo-400 hover:bg-indigo-50"
            onClick={()=>setExpanded(value=>!value)}>
            Details <ChevronDown size={14} className={expanded ? 'rotate-180' : ''}/>
          </button>
        </div>
      </td>
    </tr>
    {expanded && <tr className="block bg-slate-50 xl:table-row"><td colSpan={6} className="block border-b p-5 xl:table-cell">
      <dl className="grid gap-4 text-xs sm:grid-cols-2 xl:grid-cols-4">
        {details.map(([label,value])=><div key={label} className="min-w-0">
          <dt className="text-slate-500">{label}</dt>
          <dd className="mt-1 break-words font-medium text-slate-900">{value}</dd>
        </div>)}
      </dl>
      {!!more.length && <div className="mt-4 flex flex-wrap justify-end gap-2 border-t pt-3">{more.map(actionButton)}</div>}
    </td></tr>}
  </>;
}
