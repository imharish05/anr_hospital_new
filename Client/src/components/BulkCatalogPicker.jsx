import BulkProductOptions, { ProductPhoto } from './BulkProductOptions';
import { ChevronDown } from 'lucide-react';
import { useEffect, useState, useRef } from 'react';
import { fetchBulkProducts, fetchCategoriesTree } from '../services/api';

const field = 'mt-1.5 block w-full rounded-xl border border-slate-300 bg-white px-3 py-3 text-sm font-normal text-slate-900 focus:ring-2 focus:ring-indigo-200';
const label = 'block text-xs font-semibold text-slate-700';

export default function BulkCatalogPicker({ value, onChange, copy, canAdd }) {
  const [open, setOpen] = useState(false);
  const menu = useRef(null);
  useEffect(() => {
    if (!open) return;
    const close = e => { if (!menu.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('pointerdown',close);
    return () => document.removeEventListener('pointerdown',close);
  },[open]);
  const [categories, setCategories] = useState([]);
  const [search, setSearch] = useState('');
  const [after, setAfter] = useState('');
  const [rows, setRows] = useState([]);
  const [more, setMore] = useState(false);
  const [status, setStatus] = useState('categories');
  const [retry, setRetry] = useState(0);
  const { category, subcategory, product } = value;

  useEffect(() => {
    if (category) return;
    let live = true;
    setStatus('categories');
    fetchCategoriesTree().then(items => {
      if (!live) return;
      setCategories(items);
      setStatus(items.length ? 'ready' : 'error');
    }).catch(() => { if (live) setStatus('error'); });
    return () => { live = false; };
  }, [category, retry]);

  useEffect(() => {
    if (!category || !open) return;
    const controller = new AbortController();
    setStatus('loading');
    const timer = setTimeout(async () => {
      try {
        const result = await fetchBulkProducts({
          categoryId: category.id, search: search.trim(),
          ...(subcategory && { subCategoryId: subcategory.id }), ...(after && { after })
        }, controller.signal);
        if (controller.signal.aborted) return;
        setRows(prev => after ? [...prev, ...result.products] : result.products);
        setMore(result.hasMore);
        setStatus('ready');
      } catch {
        if (!controller.signal.aborted) setStatus('error');
      }
    }, search ? 300 : 0);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [category, subcategory, search, after, retry, open]);

  function reset(next, term = '') {
    setRows([]);
    setAfter('');
    setSearch(term);
    setMore(false);
    setOpen(false);
    onChange(next);
  }
  if (product) return <div>
    <div className="flex items-center gap-3">
      <ProductPhoto src={value.items?.[0]?.variant?.image || product.image} alt="" className="w-12 h-14 rounded-lg shrink-0" />
      <div className="min-w-0 flex-1"><p className="text-xs text-slate-500">{[category.name,product.subcategory?.name].filter(Boolean).join(' / ')}</p>
        <h3 className="mt-1 font-semibold text-indigo-950">{product.name}</h3></div>
      <button type="button" className="shrink-0 text-sm text-indigo-900 underline" onClick={() => {
        if (value.items?.some(r => r.quantity || r.embroidery) && !window.confirm('Change product and clear the current sizes, quantities and embroidery?')) return;
        onChange({category, subcategory});
      }}>Change</button>
    </div>
    <BulkProductOptions canAdd={canAdd} value={value} onChange={onChange} copy={copy} />
  </div>;
  return <div className="space-y-4">
    <div className="grid gap-4 sm:grid-cols-2">
      <label className={label}>{copy('category', 'Uniform category')}
        <select className={field} value={category?.id ?? ''} id={'bulk-category-'+value.key}
          onChange={e => reset({category: categories.find(c => String(c.id) === e.target.value)})}>
          <option value="">{status === 'categories' ? 'Loading categories...' : 'Select category'}</option>
          {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </label>
      <label className={label}>{copy('subcategory', 'Subcategory')}
        <select className={field} disabled={!category?.subcategories.length} value={subcategory?.id ?? ''}
          onChange={e => reset({category, subcategory: category.subcategories.find(c => String(c.id) === e.target.value)})}>
          <option value="">{category && !category.subcategories.length ? 'No subcategories' : 'All subcategories'}</option>
          {category?.subcategories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </label>
    </div>
    {category && <div ref={menu} onKeyDown={e => {
      if (e.key === 'Escape') { e.preventDefault(); setOpen(false); menu.current.querySelector('button').focus(); }
    }} onBlur={e => { if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}>
      <span className={label}>{copy('product','Product name or SKU')}</span>
      <button type="button" aria-expanded={open} id={'bulk-product-'+value.key}
        className={field+' flex items-center justify-between'} onClick={() => {
          setAfter(''); setRows([]); setSearch(''); setMore(false); setStatus('loading'); setOpen(!open);
        }}>
        Select product <ChevronDown size={16}/>
      </button>
      {open && <div className="mt-1 rounded-xl border border-slate-200 bg-white p-2 shadow-md">
        <input autoFocus type="search" aria-label="Search products" className="w-full rounded-lg bg-slate-50 px-3 py-2.5 text-sm"
          placeholder="Search by name or SKU" maxLength={100} value={search}
          onKeyDown={e=>{if(e.key==='Enter') e.preventDefault();}}
          onChange={e=>{ setSearch(e.target.value); setAfter(''); setRows([]); setMore(false); setStatus('loading'); }} />
        <div className="max-h-64 divide-y divide-slate-100 overflow-y-auto">
          {rows.map(p => <button key={p.id} type="button" onClick={() => {setOpen(false); onChange({category,subcategory,product:p});}}
            className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-indigo-50 focus:bg-indigo-50">
            <ProductPhoto src={p.image} alt="" className="h-14 w-12 shrink-0 rounded-md" />
            <span className="text-sm font-semibold text-indigo-950">{p.name}
              <span className="block text-xs font-normal text-slate-500">{[p.sku,p.subcategory?.name].filter(Boolean).join(' / ')}</span>
            </span>
          </button>)}
          <div role="status" className="text-xs text-slate-600">
            {status === 'loading' && <p className="p-3">Loading products...</p>}
            {status === 'ready' && !rows.length && <p className="p-3">No matches. Try a different name or category.</p>}
            {status === 'ready' && more && <button type="button" className="p-3 font-semibold underline" onClick={() => setAfter(rows[rows.length-1].id)}>Load more products</button>}
          </div>
        </div>
      </div>}
    </div>}
    {status === 'error' && <div role="alert" className="text-sm text-red-700">Catalog unavailable. <button type="button" className="underline" onClick={() => setRetry(n => n + 1)}>Retry</button> or choose Custom request.</div>}
  </div>;
}
