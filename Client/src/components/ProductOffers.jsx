import React, { useEffect, useState } from 'react';
import { Check, Copy, TicketPercent } from 'lucide-react';
import { fetchAvailableCoupons } from '../services/api';

const money = value => '₹' + Number(value).toLocaleString('en-IN');

export default function ProductOffers({ productId, customerId, quantity, onQuantityChange, stock, cartItems, subtotal, onApply, applying }) {
  const [offers, setOffers] = useState([]);
  const [feedback, setFeedback] = useState(null);

  useEffect(() => {
    let cancelled = false;
    setOffers([]);
    fetchAvailableCoupons().then(list => {
      if (cancelled) return;
      const now = Date.now();
      setOffers(list.filter(c => c.isActive && Array.isArray(c.eligibleProductIds)
        && (productId == null || c.eligibleProductIds.some(id => Number(id) === Number(productId)))
        && Date.parse(c.validFrom) <= now && now <= Date.parse(c.validUntil))
        .sort((a,b) => a.minQuantity - b.minQuantity));
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [productId, customerId]);

  useEffect(() => {
    if (!feedback) return;
    const timer = setTimeout(() => setFeedback(null), 2500);
    return () => clearTimeout(timer);
  }, [feedback]);

  async function copy(code) {
    try {
      await navigator.clipboard.writeText(code);
      setFeedback({code, copied:true});
    } catch {
      setFeedback({code, copied:false});
    }
  }

  if (cartItems) {
    const groups = new Map();
    for (const item of cartItems) {
      const id = Number(item.productId || item.id);
      const group = groups.get(id) || { name:item.name || item.productName, quantity:0, amount:0 };
      group.quantity += Number(item.quantity);
      group.amount += Number(item.quantity) * Number(item.price);
      groups.set(id, group);
    }
    const choices = offers.flatMap(c => {
      const matching = c.eligibleProductIds.map(id => groups.get(Number(id))).filter(Boolean);
      if (!matching.length) return [];
      const best = matching.sort((a,b) => b.quantity-a.quantity)[0];
      const missing = Number(c.minQuantity || 1) - best.quantity;
      const shortfall = Number(c.minOrderValue || 0) - subtotal;
      const base = matching.filter(g => g.quantity >= (c.minQuantity || 1)).reduce((sum,g)=>sum+g.amount,0);
      const saving = c.type === 'PERCENT'
        ? Math.min(base * Number(c.value)/100, Number(c.maxDiscount) || Infinity)
        : Math.min(base, Number(c.value));
      const benefit = c.type === 'FREE_SHIPPING' ? 'Free shipping'
        : (c.type === 'PERCENT' ? Number(c.value)+'%' : money(c.value))+' off';
      const hint = missing > 0 ? 'Add '+missing+' more of '+(best.name || 'this product')
        : shortfall > 0 ? 'Add '+money(shortfall)+' more to your order'
        : '';
      return [{ c, saving, benefit, hint }];
    }).sort((a,b) => Number(!!a.hint)-Number(!!b.hint) || b.saving-a.saving);
    if (!choices.length) return null;
    return (
      <section aria-label="Cart offers" className="mb-4 rounded-xl bg-indigo-50/60 px-4 border border-indigo-100 divide-y divide-indigo-100">
        {choices.map(({c, saving, benefit, hint}) => (
          <div key={c.code} className="flex flex-wrap items-center gap-3 py-3 text-[#1a175a]">
            <TicketPercent size={20}/>
            <div className="flex-1 min-w-36">
              <p className="text-sm font-bold">{benefit} with {c.code}</p>
              <p className="text-xs mt-1 text-slate-600">{hint || (c.type === 'FREE_SHIPPING' ? 'Shipping offer available' : 'Save '+money(Math.round(saving*100)/100)+' on qualifying items')}</p>
            </div>
            {!hint && <button type="button" disabled={applying} onClick={()=>onApply(c.code)}
              aria-label={'Apply '+c.code} className="bg-[#1a175a] text-white text-sm font-semibold px-4 py-2 rounded-lg disabled:opacity-50">Apply</button>}
          </div>
        ))}
      </section>
    );
  }
  if (!offers.length) return null;
  const tiers = [...new Set([1, ...offers.map(c => Number(c.minQuantity || 1))])];
  const active = tiers.filter(n => n <= quantity).at(-1);
  const atTier = n => offers.filter(c => Number(c.minQuantity || 1) === n);
  const percentTiers = offers.filter(c => c.type === 'PERCENT');
  const bestRate = Math.max(...percentTiers.map(c => Number(c.value)));
  return (
    <section aria-label="Offers for this product" className="pt-3 text-[#1a175a]">
      <div role="group" aria-label="Choose quantity" className="grid grid-cols-3 gap-x-1.5 gap-y-5 sm:gap-x-2">
        {tiers.map(n => {
          const [offer] = atTier(n);
          const disabled = stock > 0 && n > stock;
          const best = percentTiers.length > 1 && offer?.type === 'PERCENT' && Number(offer.value) === bestRate;
          const badge = best ? 'Best Value' : n === 2 && offer ? 'Top Pick' : null;
          return (
            <button type="button" key={n} aria-pressed={active === n} disabled={disabled}
              onClick={() => onQuantityChange(n)}
              className={`relative flex flex-col items-center justify-center rounded-xl border min-h-[70px] px-1 pt-3 pb-2 disabled:opacity-40 focus-visible:ring-2 focus-visible:ring-indigo-400
                ${active === n ? 'border-[#1a175a] bg-indigo-50 ring-1 ring-inset ring-[#1a175a]' : 'bg-white border-slate-200 hover:border-indigo-400'}`}>
              {badge && <span className={`absolute -top-2.5 whitespace-nowrap rounded-md px-2 text-[10px] sm:text-[11px] leading-5 font-semibold ${best ? 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200' : 'bg-[#1a175a] text-white'}`}>{badge}</span>}
              <span className="text-sm font-bold">Buy {n}</span>
              {offer && <span className="text-xs text-slate-600 mt-0.5">
                {offer.type === 'FREE_SHIPPING' ? 'Free shipping' : 'Save ' + (offer.type === 'PERCENT' ? Number(offer.value)+'%' : money(offer.value))}
              </span>}
            </button>
          );
        })}
      </div>
      {atTier(active).map(c => (
        <div key={c.code} className="mt-2 flex items-center flex-wrap gap-x-2 text-xs text-slate-600">
          <button type="button" aria-label={'Copy code '+c.code} onClick={()=>copy(c.code)}
            className="inline-flex items-center gap-1.5 font-bold text-[#1a175a] py-1">
            <span className="select-all break-all">{c.code}</span>
            {feedback?.code === c.code && feedback.copied ? <Check size={14}/> : <Copy size={14}/>}
          </button>
          <span>Apply at checkout</span>
          {Number(c.maxDiscount)>0 && c.type==='PERCENT' && <span>Max. saving {money(c.maxDiscount)}</span>}
          {Number(c.minOrderValue)>0 && <span>Min. order {money(c.minOrderValue)}</span>}
        </div>
      ))}
      <div role="status" className="text-xs empty:hidden">
        {feedback && atTier(active).some(c=>c.code===feedback.code) && (feedback.copied ? feedback.code+' copied' : 'Enter '+feedback.code+' at checkout.')}
      </div>
    </section>
  );
}
