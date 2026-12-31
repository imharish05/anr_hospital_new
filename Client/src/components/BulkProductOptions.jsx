import { useEffect, useMemo, useState } from 'react';
import { Plus, Shirt, Trash2 } from 'lucide-react';
import { fetchProductBySlug, fetchSetting, getImageUrl, sizedImage } from '../services/api';
import { parseProductVariants, resolveInitialVariant, resolveAttributeSelection } from '../utils/variantResolver';
import { CustomEmbroideryWidget } from './embroidery/CustomEmbroideryWidget';
import { normalizeEmbroiderySettings, describeEmbroidery } from './embroidery/embroideryCatalog';

export function ProductPhoto({ src, alt, className }) {
  const [failed, setFailed] = useState('');
  const url = getImageUrl(src);
  return <span className={'block overflow-hidden bg-slate-100 ' + className}>
    {url && failed !== url
      ? <img src={sizedImage(url, 160)} alt={alt} loading="lazy" className="h-full w-full object-contain"
          onError={e => {
            if (e.currentTarget.getAttribute('src') !== url) e.currentTarget.src = url;
            else setFailed(url);
          }} />
      : <span className="flex h-full items-center justify-center text-slate-400"><Shirt aria-label="Photo unavailable" /></span>}
  </span>;
}

export function quoteItem(row) {
  const e = describeEmbroidery(row.embroidery);
  return {
    variantId: row.variant?.id ?? null,
    quantity: Number(row.quantity),
    embroidery: e ? {
      top:e.hasTop, pant:Boolean(e.pantText),
      text: [e.line1, e.line2, e.pantText && 'Pant: ' + e.pantText, e.placement, e.font,
        e.threadName, e.icon?.name, e.icon?.kind === 'library' && e.icon.path].filter(Boolean).join(' / '),
      logo:e.icon?.kind === 'logo' ? e.icon.path : ''
    } : null
  };
}

export default function BulkProductOptions({ value, onChange, copy, canAdd }) {
  const { product, details, items = [], pricing } = value;
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const defs = useMemo(() => parseProductVariants(details?.variants), [details]);
  useEffect(() => {
    if (details) return;
    let live = true;
    setError(false);
    Promise.all([fetchProductBySlug(product.slug || product.id), fetchSetting('embroidery')])
      .then(([data, settings]) => {
        if (!live) return;
        if (!data || data.id !== product.id) throw Error();
        onChange({ ...value, details:data, pricing:normalizeEmbroiderySettings(settings),
          items:[{...resolveInitialVariant(data.variants), quantity:''}] });
      }).catch(() => { if (live) setError(true); });
    return () => { live = false; };
  }, [product.id, retry]);

  if (error) return <p role="alert">Unable to load options. <button className="underline" type="button" onClick={() => setRetry(n => n+1)}>Retry</button></p>;
  if (!details) return <p role="status" className="text-sm">Loading product options...</p>;
  const update = items => onChange({...value,items});
  return <div className="divide-y divide-slate-200">
    {items.map((row,i) => {
      const {variant, selection, embroidery} = row;
      const set = patch => update(items.map((item,n) => i === n ? {...item,...patch} : item));
      const cfg = variant?.customEmbroidery;
      const canStitch = pricing.enabled !== false && details.raw.isEmbroideryAvailable !== false && cfg?.enabled;
      const color = selection.color || selection.colour || '';
      function choose(key, option) {
        const next = resolveAttributeSelection(details.variants,selection,key,option,defs);
        const nextCfg = next.variant?.customEmbroidery;
        const design = describeEmbroidery(embroidery);
        const clear = design && (!nextCfg?.enabled || (design.hasTop && !nextCfg.top?.enabled) || (design.pantText && !nextCfg.bottom?.enabled));
        if (clear && !window.confirm('This option cannot use your embroidery. Change option and remove the design?')) return;
        set({...next, embroidery:clear ? null : embroidery});
      }
      const field = 'mt-1 block h-10 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-2 text-sm font-normal text-slate-900';
      return <div key={i} className="space-y-2 py-3">
        <div className="flex items-end gap-2">
          <div className="grid flex-1 min-w-0 grid-cols-2 gap-2 sm:grid-cols-[repeat(auto-fit,minmax(95px,1fr))]">
            {defs.map(def => <label key={def.key} className="min-w-0 text-xs font-semibold text-slate-700">{def.label}
              <select className={field} value={selection[def.key] || ''} onChange={e => choose(def.key,e.target.value)}>
                {!selection[def.key] && <option value="" disabled>Choose</option>}
                {def.values.map(option => <option key={option}>{option}</option>)}
              </select>
            </label>)}
            <label className="text-xs font-semibold text-slate-700">Qty (pcs)
              <input type="number" min="1" max="999999" inputMode="numeric" required id={'bulk-pieces-'+value.key+'-'+i}
                className={field} placeholder="Qty" value={row.quantity}
                onChange={e => { if (/^\d{0,6}$/.test(e.target.value)) set({quantity:e.target.value}); }}/>
            </label>
          </div>
          {items.length > 1 && <button type="button" aria-label={'Remove row '+(i+1)} className="p-2.5 text-slate-500 hover:text-rose-700"
            onClick={() => update(items.filter((_,n)=>i!==n))}><Trash2 size={16}/></button>}
        </div>
        {row.switchedAttributes?.length > 0 && <p role="status" className="text-xs text-amber-900">
          {row.switchedAttributes.map(a => a.label + ' changed from ' + a.from + ' to ' + a.to).join('. ')} to match this option.
        </p>}
        {canStitch && (cfg.top?.enabled || cfg.bottom?.enabled) &&
          <details className="text-xs text-indigo-900">
            <summary className="cursor-pointer py-1 font-semibold">{embroidery ? 'Edit embroidery' : copy('embroidery','Embroidery / Logo Details')+' (optional)'}</summary>
            <p className="my-2 text-slate-600">Applies to this row only. Final price confirmed in the quote.</p>
            <CustomEmbroideryWidget key={variant.id} productColor={color} garmentHex={variant.colorHex || details.colors.find(c=>c.name===color)?.hex}
              embroideryMockupImage={cfg.top?.image || details.raw.embroideryMockupImage || ''} bottomMockupImage={cfg.bottom?.image || ''}
              productName={details.name} pricing={pricing} allowTop={Boolean(cfg.top?.enabled)} allowPant={Boolean(cfg.bottom?.enabled)}
              value={embroidery} onChange={embroidery => set({embroidery})} />
          </details>}
      </div>;
    })}
    {canAdd && <button type="button" className="flex items-center gap-1 py-2 text-sm font-semibold text-indigo-900"
      onClick={() => update([...items,{...items[items.length-1],quantity:'',embroidery:null,switchedAttributes:[]}])}>
      <Plus size={15}/>Add another {defs.length ? 'size or color' : 'row'}
    </button>}
  </div>;
}
