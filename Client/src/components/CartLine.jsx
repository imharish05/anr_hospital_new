import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Minus, Plus, X } from 'lucide-react';
import { formatColorLabel, useCart } from '../context/CartContext';
import ProductImage from './ProductImage';
import { EmbroiderySummary } from './embroidery/EmbroiderySummary';
import CartVariant from './CartVariant';

const rupees = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 0 });
export const money = value => rupees.format(value);

export default function CartLine({ item, onEdit, compact = false }) {
  const { removeFromCart, updateQuantity, updateEmbroidery, cartItems } = useCart();
  const [confirm, setConfirm] = useState(false);
  const url = '/product/' + (item.slug || item.id) + (item.variantId ? '?variant=' + item.variantId : '');
  const inCart = cartItems.reduce((sum,line)=>String(line.id) === String(item.id) &&
    String(line.variantId) === String(item.variantId) ? sum + Number(line.quantity) : sum,0);
  const atLimit = item.maxStock != null && inCart >= item.maxStock;
  const step = 'grid size-9 place-items-center rounded-full text-[#1a175a] hover:bg-indigo-100 disabled:opacity-30 disabled:cursor-not-allowed';
  const options = [formatColorLabel(item.color,''), item.size && item.size !== 'Standard' ? 'Size ' + item.size : '', item.pocket].filter(v=>v && v !== 'Default').join(' \u00b7 ');
  return (
    <article className="min-w-0 border-b border-slate-200 py-4">
      <div className="flex items-start gap-3 sm:gap-5">
        <Link to={url} className={'block shrink-0 overflow-hidden rounded-lg bg-slate-50 ' + (compact ? 'w-20 sm:w-24' : 'w-20 sm:w-28')}>
          <ProductImage src={item.image} width={320} alt={item.name} fallbackLabel="" iconClassName="size-5 text-slate-400" className="aspect-[3/4] w-full object-cover object-top"/>
        </Link>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <Link to={url} className="text-sm font-semibold leading-5 text-slate-900 hover:underline break-words">{item.name}</Link>
            <button type="button" className="grid size-9 -mr-2 -mt-2 shrink-0 place-items-center rounded-lg text-slate-500 hover:bg-rose-50 hover:text-rose-700"
              aria-label={'Remove ' + item.name} onClick={()=>setConfirm(true)}><X size={18}/></button>
          </div>
          <CartVariant item={item} label={options}/>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-1">
        <div className="inline-flex items-center rounded-full bg-slate-100">
          <button type="button" aria-label="Decrease quantity" className={step} disabled={item.quantity <= 1} onClick={()=>updateQuantity(item,-1)}><Minus size={16}/></button>
          <span aria-live="polite" className="min-w-5 text-center text-sm font-bold tabular-nums">{item.quantity}</span>
          <button type="button" aria-label="Increase quantity" className={step} disabled={atLimit} onClick={()=>updateQuantity(item,1)}><Plus size={16}/></button>
        </div>
            <div className="text-right tabular-nums text-[#1a175a]">
              <strong>{money(item.price * item.quantity)}</strong>
              {item.quantity > 1 && <p className="text-xs text-slate-500">{money(item.price)} each</p>}
            </div>
          </div>
        </div>
      </div>
      {confirm && <div role="group" aria-label="Confirm removal" className="mt-3 flex flex-wrap items-center gap-3 rounded-lg bg-rose-50 p-2 text-xs">
        <span className="mr-auto">Remove this item?</span>
        <button type="button" className="p-2 font-semibold" onClick={()=>setConfirm(false)}>Keep</button>
        <button type="button" className="rounded-md bg-rose-700 p-2 text-white" onClick={()=>removeFromCart(item)}>Remove</button>
      </div>}
      {item.embroidery && <EmbroiderySummary embroidery={item.embroidery} className="mt-3" onEdit={onEdit}
        onRemove={()=>updateEmbroidery(item.id,item.color,item.size,item.embroidery,item.pocket,null)}/>}
      {atLimit && <p role="status" className="mt-2 text-xs text-amber-800">{item.maxStock === 0 ? 'Out of stock' : 'Available quantity: ' + item.maxStock}</p>}
    </article>
  );
}
