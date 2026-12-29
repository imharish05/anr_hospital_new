import { useLayoutEffect, useRef, useState } from 'react';
import { Pencil, X } from 'lucide-react';
import { useCart } from '../context/CartContext';
import { fetchProductBySlug } from '../services/api';
import { resolveGarmentHex } from '../services/embroideryApi';
import { wishlistOptions, remainingStock } from '../utils/wishlist';
import ProductImage from './ProductImage';

function swatch(option) {
  const product = option.product;
  const variant = product.variants.find(v => String(v.id) === option.key);
  const color = product.colors.find(c => c.name === option.color);
  return variant?.colorHex || color?.hex || resolveGarmentHex(option.color);
}

export default function CartVariant({ item, label }) {
  const [open, setOpen] = useState(false);
  return <>
    <div className="flex items-center gap-1 text-sm text-slate-600">
      <span className="min-w-0 break-words">{label}</span>
      {!item.embroidery && item.variantId != null && (
        <button type="button" aria-haspopup="dialog" aria-label="Edit selection" title="Edit selection"
          onClick={()=>setOpen(true)}
          className="grid size-9 shrink-0 place-items-center rounded-full text-[#1a175a] hover:bg-indigo-50 focus-visible:ring-2 focus-visible:ring-indigo-500">
          <Pencil size={15} aria-hidden="true"/>
        </button>
      )}
    </div>
    {open && <Editor item={item} close={()=>setOpen(false)}/>}
  </>;
}

export function Editor({ item, close, onChoose }) {
  const ref = useRef(null);
  const { cartItems, replaceVariant } = useCart();
  const [options,setOptions] = useState([]);
  const [key,setKey] = useState(String(item.variantId));
  const [busy,setBusy] = useState(true);
  const [error,setError] = useState('');
  const others = cartItems.filter(line=>line !== item);
  const available = o => o && remainingStock(others,o.product) >= item.quantity;
  const selected = options.find(o=>o.key === key);
  const current = selected || options[0];
  const colors = [...new Map(options.map(o=>[o.color,o])).values()];
  const sizes = [...new Set(options.map(o=>o.size))];
  const matches = options.filter(o=>o.color === current?.color && o.size === current?.size);
  const price = current?.product.price ?? item.price;

  useLayoutEffect(()=>{
    const dialog = ref.current;
    const {scrollX, scrollY} = window;
    const list = dialog.closest('[data-cart-list]');
    const listTop = list?.scrollTop;
    const restorePosition = () => {
      window.scrollTo({left:scrollX, top:scrollY, behavior:'instant'});
      list?.scrollTo({top:listTop, behavior:'instant'});
    };
    dialog.showModal();
    restorePosition();
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      dialog.animate([{opacity:0,transform:'translateY(28px)'},{opacity:1,transform:'translateY(0)'}],{duration:210,easing:'ease-out'});
    }
    let active = true;
    fetchOptions().then(list=>{if (active) setOptions(list);})
      .catch(err=>{if (active) setError(err.message);})
      .finally(()=>{if (active) setBusy(false);});
    return ()=>{
      active = false;
      dialog.close();
      restorePosition();
    };
  },[]);

  async function fetchOptions() {
    const product = await fetchProductBySlug(item.id);
    if (String(product?.id) !== String(item.id) || !product.variants.length) throw new Error('Product options are unavailable.');
    return wishlistOptions(product);
  }

  function choose(list) {
    const valid = list.filter(available);
    const next = valid.find(o=>o.size === current.size && o.pocket === current.pocket)
      || valid.find(o=>o.size === current.size) || valid.find(o=>o.pocket === current.pocket) || valid[0];
    if (next) {setKey(next.key); setError('');}
  }

  async function save() {
    setBusy(true);
    try {
      const list = await fetchOptions();
      if (!ref.current?.open) return;
      setOptions(list);
      const fresh = list.find(o=>o.key === key);
      if (!available(fresh)) throw new Error('This option is no longer available for your quantity.');
      if (fresh.product.price !== price || fresh.label !== selected.label) throw new Error('Details changed. Review the new selection before updating.');
      if (onChoose) onChoose(fresh);
      else replaceVariant(item,fresh);
      close();
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  const button = active => 'min-h-11 min-w-11 rounded-lg border px-3 text-sm font-medium disabled:line-through disabled:opacity-40 ' +
    (active ? 'bg-[#1a175a] border-[#1a175a] text-white' : 'border-slate-200 enabled:hover:border-indigo-800');
  return (
    <dialog ref={ref} data-cart-editor aria-label="Edit selection" onCancel={close}
      onClick={e=>{if(e.target === ref.current) close();}}
      className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-md overflow-hidden overscroll-none rounded-2xl bg-white text-slate-900 shadow-xl backdrop:bg-slate-950/45">
      <div className="flex max-h-[85dvh] flex-col text-left">
        <header className="flex items-center justify-between border-b border-slate-100 px-5 py-3">
          <h2 className="text-lg font-bold text-[#1a175a]">Edit selection</h2>
          <button type="button" aria-label="Close editor" onClick={close} className="grid size-10 place-items-center rounded-full bg-slate-50"><X size={18}/></button>
        </header>
        <div className="min-h-0 space-y-5 overflow-y-auto overscroll-contain p-5">
          <div className="flex items-center gap-4">
            <ProductImage src={current?.product.image || item.image} width={200} alt={item.name} fallbackLabel="" className="h-24 w-20 shrink-0 rounded-xl object-cover object-top"/>
            <div><h3 className="text-sm font-semibold">{item.name}</h3>
              <p aria-live="polite" className="mt-1 text-lg font-bold text-[#1a175a]">&#8377;{(price * item.quantity).toLocaleString('en-IN')}</p>
              <p className="text-xs text-slate-500">{item.quantity} &times; &#8377;{Number(price).toLocaleString('en-IN')}</p>
            </div>
          </div>
          {current && <>
            {current.color !== 'Default' && <fieldset>
              <legend className="mb-2 text-sm font-semibold">Colour <span className="ml-2 font-normal text-slate-600">{current.color}</span></legend>
              <div className="flex flex-wrap gap-2">{colors.map(o=>{
                const group = options.filter(v=>v.color === o.color);
                return <button type="button" key={o.color} title={o.color} aria-label={o.color} aria-pressed={current.color === o.color}
                  disabled={busy || !group.some(available)} onClick={()=>choose(group)}
                  className="size-11 rounded-full border-2 border-transparent p-1 aria-pressed:border-[#1a175a] disabled:opacity-40">
                  <span className="block size-full rounded-full border border-black/10" style={{backgroundColor:swatch(o)}}/>
                </button>;
              })}</div>
            </fieldset>}
            {(sizes.length > 1 || current.size !== 'Standard') && <fieldset>
              <legend className="mb-3 text-sm font-semibold">Size</legend>
              <div className="flex flex-wrap gap-2">{sizes.map(size=>{
                const group = options.filter(o=>o.color === current.color && o.size === size);
                return <button type="button" key={size} aria-pressed={current.size === size} className={button(current.size === size)}
                  disabled={busy || !group.some(available)} onClick={()=>choose(group)}>{size}</button>;
              })}</div>
            </fieldset>}
            {(matches.length > 1 || current.pocket) && <fieldset>
              <legend className="mb-2 text-sm font-semibold">Style</legend>
              <div className="flex flex-wrap gap-2">{matches.map(o=><button type="button" key={o.key}
                className={button(key === o.key)} disabled={busy || !available(o)} aria-pressed={key === o.key}
                onClick={()=>choose([o])}>{o.pocket || o.product.sku || o.label}</button>)}</div>
            </fieldset>}
          </>}
          {busy && !current && <p role="status">Loading options...</p>}
          {(error || (current && !available(selected))) && <p role="alert" className="text-sm text-rose-700">{error || 'Choose an available option for this quantity.'}</p>}
        </div>
        <footer className="border-t border-slate-100 p-5">
          <button type="button" disabled={busy || !available(selected)} onClick={save}
            className="w-full rounded-xl bg-[#1a175a] py-4 text-sm font-semibold text-white hover:bg-indigo-950 disabled:opacity-50">
            {busy && current ? 'Updating...' : onChoose ? 'Save selection' : 'Update cart'}
          </button>
        </footer>
      </div>
    </dialog>
  );
}
