import { useRef, useState } from 'react';
import { Download, FileSpreadsheet, Pencil, Trash2, Upload, X } from 'lucide-react';
import api from '../services/api';
import toast from 'react-hot-toast';

const rupees = new Intl.NumberFormat('en-IN', {
  style: 'currency', currency: 'INR', minimumFractionDigits: 0,
});

const variantFields = ['Size','Color','Color Hex','Options','Price','MRP','Stock','Low Stock Threshold','Custom Embroidery','Embroidery Top','Embroidery Bottom'];
const flags = ['Active','New Arrival','Best Seller','Embroidery Available','Custom Embroidery','Embroidery Top','Embroidery Bottom'];

function ProductEditor({ item, index, catalog, onSave, onCancel }) {
  const { categories, subs } = catalog;
  const [error, setError] = useState('');
  const [rows, setRows] = useState(() => item.records.map(record => ({
    ...record, Category:String(item.data.categoryId), Subcategory:String(item.data.subCategoryId ?? ''),
    Active:item.data.isActive ? 'Yes' : 'No'
  })));
  const children = subs.filter(s => String(s.categoryId) === rows[0].Category && s.isActive);
  function field(key, index) {
    const value = rows[index ?? 0][key] ?? '';
    const choices = key === 'Category' ? categories.filter(c => c.isActive)
      : key === 'Subcategory' ? children
      : key === 'Gender' ? ['Men','Women','Unisex']
      : key === 'GST Type' ? ['inclusive','exclusive']
      : flags.includes(key) ? ['Yes','No'] : null;
    const props = {
      value,
      className:'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal',
      onChange: e => {
        const next = e.target.value;
        setRows(old => old.map((row,i) => index != null && i !== index ? row :
          { ...row, [key]:next, ...(key === 'Category' && { Subcategory:'' }) }));
      }
    };
    const long = ['Description','Short Description','Details and Fit','Fabric and Care','Return and Exchange','Specifications','Options'].includes(key);
    return <label key={key} className={long ? 'col-span-full' : 'min-w-0'}>{key}
      {choices ? <select {...props}>
        <option value="">—</option>
        {choices.map(option => <option key={option.id ?? option} value={option.id ?? option}>{option.name ?? option}</option>)}
        {value && !choices.some(o => String(o.id ?? o) === value) && <option value={value}>{value}</option>}
      </select> : long ? <textarea {...props} rows={2}/> : <input {...props}/>}
    </label>;
  }
  return <>
    <div className="space-y-5 overflow-y-auto p-5 text-xs font-semibold">
      {index == null ? <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {['Name','Category','Subcategory','Gender','GST Rate','GST Type','Weight kg','Length cm','Breadth cm','Height cm','Active','New Arrival','Best Seller','Embroidery Available','Fabric','Style','Pockets','Collection','Complete Look IDs','Short Description','Description','Details and Fit','Fabric and Care','Return and Exchange','Specifications'].map(key => field(key))}
      </div> : <fieldset className="border-t pt-3">
        <legend className="pr-3 text-sm">{item.data.name} · Excel row {item.lines[index]}</legend>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{variantFields.map(key => field(key,index))}</div>
      </fieldset>}
    </div>
    {error && <div role="alert" className="max-h-24 overflow-auto whitespace-pre-wrap px-5 text-sm text-red-700">{error}</div>}
    <footer className="flex justify-end gap-4 border-t p-4 text-sm">
      <button onClick={onCancel}>Cancel</button>
      <button className="btn-primary" onClick={() => {
        try { onSave(catalog.validate(rows,item.lines,categories,subs)); }
        catch (err) { setError(err.message); }
      }}>Save changes</button>
    </footer>
  </>;
}

function VariantPreview({ batch, onStatusChange, onEdit, onRemove }) {
  return (
    <div role="region" aria-label="Variant preview" tabIndex={0}
      className="max-h-[36dvh] overflow-auto rounded-xl border border-slate-200 text-xs">
      <table className="w-full min-w-[520px] text-right tabular-nums">
        <thead className="sticky top-0 z-10 bg-indigo-950 text-white">
          <tr>
            {['Excel row', 'Variant options', 'Price', 'MRP', 'Stock', 'Actions'].map((title, i) =>
              <th key={title} scope="col" className={`whitespace-nowrap px-3 py-2.5 font-semibold ${i < 2 ? 'text-left' : ''}`}>{title}</th>
            )}
          </tr>
        </thead>
        {batch.map((item) => {
          const {data, lines} = item;
          return (
          <tbody key={lines[0]} className="divide-y divide-slate-100">
            <tr>
              <th colSpan={6} scope="rowgroup" className="bg-slate-50 px-3 py-2 text-left">
                <div className="flex items-center gap-2">
                  <button title="Edit product details" className="break-all text-left text-sm underline decoration-slate-300 underline-offset-4" onClick={() => onEdit({item})}>{data.name}</button>
                  <span className="shrink-0 font-normal text-slate-600">{lines.length} {lines.length === 1 ? 'variant' : 'variants'}</span>
                  <select aria-label={`Status for ${data.name}`} value={data.isActive ? 'active' : 'inactive'}
                    onChange={e => onStatusChange(lines[0], e.target.value === 'active')}
                    className={`ml-auto rounded-md border px-2 py-1 font-semibold ${data.isActive ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-slate-300 bg-white text-slate-700'}`}>
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </div>
              </th>
            </tr>
            {data.variants.map((variant, i) => (
              <tr key={lines[i]} className="hover:bg-indigo-50/50">
                <td className="px-3 py-3 text-left text-slate-500">{lines[i]}</td>
                <td className="min-w-44 px-3 py-3 text-left">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    {variant.colorHex && <span title={variant.colorHex} className="h-3 w-3 rounded-full border border-black/10" style={{ backgroundColor: variant.colorHex }} />}
                    {Object.entries(variant.attributes).map(([key, value]) => (
                      <span key={key} className="break-all"><span className="text-slate-500">{key} </span><strong>{value}</strong></span>
                    ))}
                  </div>
                </td>
                <td className="px-3 py-3 font-semibold">{rupees.format(variant.price)}</td>
                <td className="px-3 py-3">{variant.mrp == null ? '—' : rupees.format(variant.mrp)}</td>
                <td className="px-3 py-3">{variant.stock}</td>
                <td className="whitespace-nowrap px-2 py-1">
                  <button aria-label={`Edit variant on row ${lines[i]}`} title="Edit variant" className="rounded p-2 text-indigo-950 hover:bg-indigo-100" onClick={() => onEdit({item,index:i})}><Pencil size={15}/></button>
                  <button aria-label={`Remove variant on row ${lines[i]}`} title="Remove variant" className="rounded p-2 text-red-700 hover:bg-red-50" onClick={() => onRemove(item,i)}><Trash2 size={15}/></button>
                </td>
              </tr>
            ))}
          </tbody>
        )})}
      </table>
    </div>
  );
}

export default function ProductBulkUpload({ onComplete }) {
  const picker = useRef(null);
  const [filename, setFilename] = useState('');
  const dialog = useRef(null);
  const [busy, setBusy] = useState(false);
  const [batch, setBatch] = useState([]);
  const [editing, setEditing] = useState(null);
  const catalog = useRef(null);
  const [message, setMessage] = useState('');

  async function prepare(file) {
    setBusy(true);
    if (file) setBatch([]);
    setMessage('Loading template and categories…');
    try {
      const [workbook, categories, subs] = await Promise.all([
        import('../utils/productWorkbook'),
        api.get('/categories?all=true'), api.get('/subcategories?all=true')
      ]);
      const refs = [categories.data.categories, subs.data.subCategories];
      if (!file) {
        const bytes = await workbook.template(...refs);
        const link = document.createElement('a');
        link.href = URL.createObjectURL(new Blob([bytes], { type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
        link.download = 'Product-Template.xlsx';
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 30000);
      } else {
        if (!/\.xlsx$/i.test(file.name)) throw new Error('Select an .xlsx workbook');
        catalog.current = { categories:refs[0], subs:refs[1], validate:workbook.editProductRows };
        setFilename(file.name); setBatch(workbook.parseProducts(await file.arrayBuffer(), ...refs));
      }
      setMessage('');
    } catch (err) {
      if (!dialog.current.open) dialog.current.showModal();
      setMessage(err.response?.data?.message || err.message);
    } finally {
      setBusy(false);
    }
  }

  async function upload() {
    setBusy(true);
    const failures = [];
    for (const [index, item] of batch.entries()) {
      setMessage('Uploading ' + (index+1) + ' of ' + batch.length);
      try {
        await api.post('/products', item.data);
      } catch (err) {
        failures.push('Rows ' + item.lines.join(', ') + ' — ' + (err.response?.data?.message || err.message));
      }
    }
    if (failures.length) {
      setMessage([batch.length - failures.length + ' created, ' + failures.length + ' failed.',
        'Check the catalog before retrying failed rows. Successful rows are already saved.', ...failures].join('\n'));
    } else {
      dialog.current.close();
      setMessage('');
      toast.success(`${batch.length} ${batch.length === 1 ? 'product' : 'products'} uploaded successfully`);
    }
    setBatch([]);
    setBusy(false);
    onComplete();
  }

  return <>
    <button disabled={busy} className="flex items-center gap-2 rounded-lg border border-neutral-300 px-4 py-2 text-sm font-semibold hover:bg-neutral-100"
      onClick={() => { setMessage(''); setBatch([]); dialog.current.showModal(); }}>
      <Upload size={16}/> Bulk Upload
    </button>
    <dialog ref={dialog} aria-label="Bulk upload products" onCancel={e => {
      if (busy || editing) e.preventDefault();
      setEditing(null);
    }}
      className={`m-auto max-h-[92dvh] w-[94%] rounded-2xl bg-white p-0 text-slate-900 shadow-xl backdrop:bg-black/45 ${batch.length ? 'max-w-3xl' : 'max-w-xl'}`}>
      <div className="flex max-h-[92dvh] flex-col">
        <header className="flex items-center justify-between border-b border-slate-100 px-5 py-4 sm:px-6">
          <h2 className="text-lg font-bold">{editing ? (editing.index == null ? 'Edit product' : 'Edit variant') : 'Bulk upload products'}</h2>
          <button disabled={busy} aria-label="Close" className="rounded-full bg-slate-100 p-2 hover:bg-slate-200" onClick={() => editing ? setEditing(null) : dialog.current.close()}><X size={17}/></button>
        </header>
        {editing ? <ProductEditor {...editing} catalog={catalog.current} onCancel={() => setEditing(null)} onSave={updated => {
          if (batch.some(item => item !== editing.item && item.data.name.toLowerCase() === updated.data.name.toLowerCase())) {
            throw new Error('Another product in this upload already uses that name.');
          }
          setBatch(items => items.map(item => item === editing.item ? updated : item));
          setEditing(null);
        }}/> : <>
        <div className="space-y-5 overflow-y-auto p-5 sm:p-6">
          <div className="flex items-start gap-3">
            <FileSpreadsheet className="shrink-0 text-emerald-700" size={24}/>
            <div>
              <button disabled={busy} className="flex items-center gap-2 text-left text-sm font-bold text-indigo-950 hover:underline" onClick={() => prepare()}>
                Download Excel Template <Download size={16}/>
              </button>
              <p className="mt-1 text-xs leading-5 text-slate-600">Teal headers have dropdowns. Choose Category before Subcategory. Repeat the product name for each variant. Rows marked [Sample] are skipped.</p>
            </div>
          </div>
          <input hidden ref={picker} type="file" accept=".xlsx" disabled={busy}
            onChange={e => {
              const file = e.target.files[0];
              e.target.value = '';
              if (file) prepare(file);
            }}/>
          <button disabled={busy} onClick={() => picker.current.click()}
            onDragOver={e => e.preventDefault()}
            onDrop={e => {
              e.preventDefault();
              const files = e.dataTransfer.files;
              if (busy) return;
              if (files.length === 1) prepare(files[0]);
              else setMessage('Choose one Excel workbook at a time.');
            }}
            className={`flex w-full items-center gap-2 rounded-xl border border-dashed border-indigo-300 bg-indigo-50/50 px-4 text-sm text-indigo-950 hover:bg-indigo-50 ${batch.length ? 'flex-wrap justify-center py-3' : 'flex-col py-6'}`}>
            <Upload size={24}/>
            <span className="max-w-full break-all font-semibold">{batch.length ? filename : 'Drop your Excel file here'}</span>
            <span className="text-xs">{batch.length ? 'Choose another file' : <>or <u>browse files</u> (.xlsx)</>}</span>
          </button>
          <div role="status" className="whitespace-pre-wrap break-words text-sm empty:hidden">{message}</div>
          {!!batch.length && !busy && <VariantPreview batch={batch} onEdit={setEditing} onRemove={(target,index) => {
            const last = target.lines.length === 1;
            const question = last
              ? `Removing the last variant will remove “${target.data.name}” from this upload. Continue?`
              : `Remove only the variant on Excel row ${target.lines[index]} from “${target.data.name}”?`;
            if (!window.confirm(question)) return;
            if (last) {
              setBatch(items => items.filter(item => item !== target));
              return;
            }
            const keep = (_,i) => i !== index;
            const {validate,categories,subs} = catalog.current;
            const updated = validate(target.records.filter(keep),target.lines.filter(keep),categories,subs);
            updated.data.isActive = target.data.isActive;
            setBatch(items => items.map(item => item === target ? updated : item));
          }} onStatusChange={(line, isActive) => {
            setBatch(items => items.map(item => item.lines[0] === line
              ? { ...item, data: { ...item.data, isActive } }
              : item));
          }} />}
          <p className="text-xs leading-5 text-slate-600">Each upload creates new products. Set Active to Yes in Excel or select Active in the preview to publish a product, even without images. No or blank keeps it inactive.</p>
        </div>
        <footer className="flex items-center justify-end gap-4 border-t border-slate-100 px-5 py-4 sm:px-6">
          <button disabled={busy} className="text-sm font-semibold text-slate-600" onClick={() => dialog.current.close()}>Close</button>
          <button disabled={busy || !batch.length} className="btn-primary disabled:cursor-not-allowed disabled:opacity-50" onClick={upload}>
            {batch.length ? 'Upload ' + batch.length + (batch.length === 1 ? ' product' : ' products') : 'Upload products'}
          </button>
        </footer>
        </>}
      </div>
    </dialog>
  </>;
}
