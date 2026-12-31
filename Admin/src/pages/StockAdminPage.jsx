import { useEffect, useMemo, useState } from 'react';
import { useSelector } from 'react-redux';
import { Boxes, Check, ChevronDown, Minus, Package, PackageCheck, Plus, RefreshCw, TriangleAlert, XCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import VariantBadges, { variantEntries } from '../components/VariantBadges';
import AdminLayout from '../components/AdminLayout';
import { PaginationBottom, PaginationTop } from '../components/Pagination';
import api from '../services/api';
import { checkPermission } from '../utils/rbac';
import { getImageUrl } from '../utils/imageUrl';

const states = [
  ['Total variants', Boxes, 'text-slate-900', 'bg-slate-100'],
  ['In stock', PackageCheck, 'text-emerald-700', 'bg-emerald-50'],
  ['Low stock', TriangleAlert, 'text-amber-700', 'bg-amber-50'],
  ['Out of stock', XCircle, 'text-red-600', 'bg-red-50'],
];

function groupProduct(product) {
  const variants = product.variants?.length ? product.variants : [product];
  const image = product.defaultProductImage || product.images?.[0] || variants[0].image;
  const rows = variants.map(v=>{
    const stock = Number(v.stock || 0);
    const threshold = Number(v.lowStockThreshold ?? product.lowStockThreshold ?? 10);
    const variantId = v === product ? null : v.id;
    const variant = variantId ? v : {id:product.id};
    const attributes = variantEntries(variant.attributes).map(([k,value])=>k+': '+value).join(' ');
    return {id:product.id+'/'+(variantId ?? 'base'),variantId,sku:v.sku || product.sku || '', image:v.image || image,
      attributes:attributes || 'Standard', variant,stock,threshold,status:stock <= 0 ? 3 : stock <= threshold ? 2 : 1};
  });
  const keys = new Map();
  for (const row of rows) {
    for (const [name] of variantEntries(row.variant.attributes)) {
      if (name.toLowerCase() !== 'variant') keys.set(name.trim().toLowerCase(), name.trim());
    }
  }
  return {id:product.id,name:product.name,image,optionKeys:[...keys.values()],category:[product.category?.name,product.subcategory?.name].filter(Boolean).join(' / '),rows};
}

function Photo({src}) {
  const [failed,setFailed] = useState(false);
  return src && !failed ? <img src={getImageUrl(src)} alt="" onError={()=>setFailed(true)} className="w-10 h-10 shrink-0 border border-neutral-200 object-cover object-top rounded-lg shrink-0"/> : <Package className="size-10 shrink-0 p-2 rounded-lg bg-slate-100 text-slate-400"/>;
}

export default function StockAdminPage() {
  const {admin} = useSelector(s=>s.auth);
  const [products,setProducts] = useState([]);
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState(false);
  const [refresh,setRefresh] = useState(0);
  const [draft,setDraft] = useState({});
  const [saving,setSaving] = useState('');
  const [expanded,setExpanded] = useState({});
  const [query,setQuery] = useState('');
  const [productId,setProductId] = useState('');
  const [status,setStatus] = useState(0);
  const [page,setPage] = useState(1);
  const [limit,setLimit] = useState(10);

  useEffect(()=>{
    const controller = new AbortController();
    async function load() {
      setLoading(true);
      setError(false);
      const items = [];
      for (let i=1;;i++) {
        const {data} = await api.get('/products',{params:{admin:true,page:i,limit:100},signal:controller.signal});
        if (!data.success) throw new Error();
        items.push(...data.products.map(groupProduct));
        if (i >= (data.totalPages || 1) || !data.products.length) break;
      }
      if (!controller.signal.aborted) {
        setProducts(items);
        setDraft({});
        setLoading(false);
      }
    }
    load().catch(()=>{if(!controller.signal.aborted){setError(true);setLoading(false);}});
    return ()=>controller.abort();
  },[refresh]);

  const counts = useMemo(()=>products.reduce((stats,p)=>{
    for (const r of p.rows) {stats[0]++; stats[r.status]++;}
    return stats;
  },[0,0,0,0]),[products]);

  const filtered = useMemo(()=>products.flatMap(p=>{
    if (productId && String(p.id)!==productId) return [];
    const visible = p.rows.filter(r=>(!status || status===r.status) &&
      [p.name,r.sku,r.attributes].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
    return visible.length ? [{...p,visible}] : [];
  }),[products,query,status,productId]);
  const pages = Math.max(1,Math.ceil(filtered.length/limit));
  const current = Math.min(page,pages);
  function filter(set,value) { set(value); setPage(1); setExpanded({}); }
  function change(row,value) {
    setDraft(prev=>({...prev,[row.id]:value}));
  }
  async function save(group,row,stock,threshold) {
    setSaving(row.id);
    try {
      const path = '/stock-status/products/'+group.id+(row.variantId ? '/variants/'+row.variantId : '');
      const {data} = await api.put(path,{stock,previous:row.stock,threshold,previousThreshold:row.threshold});
      if (!data.success) throw new Error();
      setProducts(prev=>prev.map(p=>p.id !== group.id ? p : {...p,rows:p.rows.map(r=>r.id !== row.id ? r :
        {...r,stock,threshold,status:stock===0 ? 3 : stock<=threshold ? 2 : 1})}));
      setDraft(prev => ({...prev, [row.id]:undefined, ['limit:'+row.id]:undefined}));
      window.dispatchEvent(new Event('adminStockChanged'));
      toast.success('Stock updated');
    } catch(err) {toast.error(err.response?.data?.message || 'Unable to update stock.');}
    finally {setSaving('');}
  }
  const select = 'max-w-full sm:max-w-48 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs';
  return <AdminLayout title="Stock">
    <div className="space-y-5">
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        {states.map(([title,Icon,color,bg],i)=><button key={title} aria-pressed={status===i} onClick={()=>filter(setStatus,i)}
          className={'text-left bg-white rounded-2xl border shadow-sm p-4 sm:p-5 '+(status===i?'border-indigo-500 ring-1 ring-indigo-100':'border-slate-200')}>
          <div className="flex items-center justify-between gap-1 text-xs uppercase font-semibold text-slate-600">{title}
            <Icon className={'rounded-xl size-8 p-1.5 '+color+' '+bg}/></div>
          <strong className={'block mt-2 text-3xl '+color}>{loading || error ? '-' : counts[i]}</strong>
        </button>)}
      </div>
      <section className="rounded-2xl border bg-white shadow-sm overflow-hidden">
        <PaginationTop search={query} onSearchChange={v=>filter(setQuery,v)} searchPlaceholder="Search SKU or product" totalItems={filtered.length}
          limit={limit} currentPage={current} onLimitChange={v=>filter(setLimit,v)}>
          <select aria-label="Product" className={select} value={productId} onChange={e=>filter(setProductId,e.target.value)}>
            <option value="">All products</option>{products.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <select aria-label="Stock status" className={select} value={status} onChange={e=>filter(setStatus,Number(e.target.value))}>
            {states.map(([name],i)=><option key={i} value={i}>{i ? name : 'All statuses'}</option>)}
          </select>
          <button aria-label="Refresh stock" title="Refresh stock" className="p-2 border rounded-lg" disabled={loading || !!saving} onClick={()=>{
            if (!Object.values(draft).some(v=>v!=null) || window.confirm('Discard unsaved changes and reload stock?')) setRefresh(n=>n+1);
          }}><RefreshCw size={15}/></button>
        </PaginationTop>
        <div className="p-3 sm:p-4 space-y-3 bg-slate-50/40">
          {loading || error || !filtered.length ? <p className="p-10 text-center text-sm text-slate-500">{loading?'Loading stock...':error?'Stock unavailable. Please refresh.':'No matching products.'}</p> :
            filtered.slice((current-1)*limit,current*limit).map(p=>{
              const open = expanded[p.id] ?? false;
              return <div key={p.id} className={'rounded-xl border bg-white overflow-hidden transition-all ' + (open ? 'border-[#1a175a]/45 shadow-sm' : 'border-neutral-200/90')}>
                <button className={'flex w-full items-center px-4 py-3.5 gap-3 text-left transition-colors ' + (open ? 'bg-[#1a175a]/[0.05] border-b border-[#1a175a]/15' : 'hover:bg-neutral-50/80')} aria-expanded={open} onClick={()=>setExpanded({...expanded,[p.id]:!open})}>
                  <span className={'grid size-7 shrink-0 place-items-center rounded-full ' + (open ? 'bg-[#1a175a]/10 text-[#1a175a]' : 'text-brand-grey')}>
                    <ChevronDown size={15} className={open ? '' : '-rotate-90'}/>
                  </span><Photo src={p.image}/>
                  <div className="flex-1 min-w-0"><h2 className="text-sm font-semibold break-words">{p.name}</h2>
                    <p className="text-xs text-brand-grey">{p.category && <>{p.category} &middot; </>}Total stock <b>{p.rows.reduce((n,r)=>n+r.stock,0)}</b></p>
                  </div><span className="text-xs font-semibold px-2.5 py-1 rounded-lg">{p.rows.length} {p.rows.length===1?'variant':'variants'}</span>
                </button>
                {open && <div className="overflow-x-auto"><table className="w-full text-left text-xs min-w-[820px]">
                  <thead className="bg-slate-50 text-slate-500 uppercase"><tr>{['#','Image','SKU','Attributes','Danger level (low stock threshold)','Status','Stock','Update'].map(h=><th key={h} className="px-4 py-2.5 text-[11px] font-bold tracking-wider">{h}</th>)}</tr></thead>
                  <tbody>{p.visible.map((r,i)=>{
                    const value = draft[r.id] ?? r.stock;
                    const n = Number(value);
                    const limitKey = 'limit:'+r.id;
                    const limitValue = draft[limitKey] ?? r.threshold;
                    const threshold = Number(limitValue);
                    const canEdit = checkPermission(admin,r.variantId ? 'edit_variant' : 'edit_product');
                    const disabled = !canEdit || !!saving;
                    const [title,,color,bg] = states[r.status];
                    return <tr key={r.id} className="border-t border-slate-100 even:bg-slate-50/50 hover:bg-indigo-50/50">
                      <td className="px-4 py-3">{i+1}</td><td className="px-4 py-3"><Photo src={r.image}/></td>
                      <td className="px-4 py-3"><span className="inline-flex whitespace-nowrap px-2 py-0.5 rounded-md bg-neutral-100 border border-neutral-200 font-mono font-bold text-[#1a175a]">{r.sku || '-'}</span></td>
                      <td className="px-4 py-3 min-w-48 max-w-xs"><VariantBadges variant={r.variant} groupOptionKeys={p.optionKeys}/></td>
                      <td className="px-4 py-3"><input className="w-20 text-center border rounded-lg py-2" inputMode="numeric"
                        aria-label={'Danger level (low stock threshold) for '+(r.sku || p.name)} disabled={disabled} value={limitValue}
                        onChange={e=>{
                          const next = e.target.value;
                          if (/^\d*$/.test(next)) setDraft(prev=>({...prev,[limitKey]:next}));
                        }}/></td><td className="px-4 py-3"><span className={'whitespace-nowrap rounded-full px-2 py-1 '+color+' '+bg}>{title}</span></td>
                      <td className="px-4 py-3"><div className="inline-flex items-center rounded-lg border">
                        <button className="p-2 disabled:opacity-30" disabled={disabled || n<=0} onClick={()=>change(r,n-1)} aria-label="Decrease stock"><Minus size={14}/></button>
                        <input className="text-center w-16 py-2" inputMode="numeric" aria-label={'Stock for '+(r.sku || p.name)} disabled={disabled} value={value}
                          onChange={e=>{if(/^\d*$/.test(e.target.value))change(r,e.target.value);}}/>
                        <button className="p-2 disabled:opacity-30" disabled={disabled || n>=2147483647} onClick={()=>change(r,n+1)} aria-label="Increase stock"><Plus size={14}/></button>
                      </div></td>
                      <td className="px-4 py-3">{canEdit ? <button disabled={disabled || value==='' || limitValue==='' || threshold>2147483647 || (n===r.stock && threshold===r.threshold) || n>2147483647} className="inline-flex items-center gap-1 rounded-lg px-3 py-2 bg-[#1a175a] text-white disabled:bg-slate-100 disabled:text-slate-400" onClick={()=>save(p,r,n,threshold)}><Check size={14}/>{saving===r.id?'Saving...':'Save'}</button> : 'View only'}</td>
                    </tr>;
                  })}</tbody>
                </table></div>}
              </div>;
            })}
        </div>
        <PaginationBottom currentPage={current} totalPages={pages} totalItems={filtered.length} limit={limit} onPageChange={setPage}/>
      </section>
    </div>
  </AdminLayout>;
}
