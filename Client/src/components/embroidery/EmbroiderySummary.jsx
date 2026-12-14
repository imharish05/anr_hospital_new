import React from 'react';
import { Pencil, Scissors, Trash2 } from 'lucide-react';
import { EmbroideryIcon } from './embroideryIcons';
import { describeEmbroidery } from './embroideryCatalog';
import { embroideryImageUrl } from '../../services/embroideryApi';

/**
 * Read-only recap of one garment's embroidery: what is stitched, in which lettering
 * and thread, with the chosen icon or uploaded logo shown as a picture.
 * Used on the product page, in the cart drawer and on the cart page.
 */
export const EmbroiderySummary = ({ embroidery, price, onEdit, onRemove, className = '' }) => {
  const info = describeEmbroidery(embroidery);
  if (!info) return null;

  const amount = Number(price ?? info.price) || 0;
  const rows = [
    ['Line 1', info.line1],
    ['Line 2', info.line2],
    ['Pant', info.pantText],
    ['Lettering', info.hasText ? info.font : ''],
    [info.icon?.kind === 'logo' ? 'Logo' : 'Icon', info.icon?.name],
  ].filter(([, value]) => value);

  return (
    <div className={`rounded-xl border border-slate-200 bg-slate-50 p-3 ${className}`}>
      <div className="flex items-center justify-between gap-2">
        <p className="flex min-w-0 items-center gap-1.5 text-sm font-bold text-[#1A175A]">
          <Scissors className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="truncate">Custom embroidery</span>
          {amount > 0 && <span className="shrink-0 font-semibold text-slate-600 tabular-nums">+₹{amount.toLocaleString('en-IN')}</span>}
        </p>
        {(onEdit || onRemove) && (
          <span className="flex shrink-0 items-center">
            {onEdit && (
              <button
                type="button"
                onClick={onEdit}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2.5 text-sm font-semibold text-[#1A175A] hover:bg-[#1A175A]/10 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1A175A]"
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                Edit
              </button>
            )}
            {onRemove && (
              <button
                type="button"
                onClick={onRemove}
                aria-label="Remove embroidery"
                className="flex h-11 w-11 items-center justify-center rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </span>
        )}
      </div>

      <div className="mt-2 flex items-start gap-3">
        {info.icon && (
          <span className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-white">
            <EmbroideryIcon
              svg={info.icon.svg}
              src={info.icon.path ? embroideryImageUrl(info.icon.path) : ''}
              name={info.icon.name}
              size={40}
              color="#1A175A"
            />
          </span>
        )}
        <dl className="grid min-w-0 flex-1 grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[13px]">
          {rows.map(([label, value]) => (
            <React.Fragment key={label}>
              <dt className="text-slate-500">{label}</dt>
              <dd className="min-w-0 break-words font-semibold text-slate-900">{value}</dd>
            </React.Fragment>
          ))}
          {(info.hasText || info.icon?.kind === 'builtin') && info.threadName && (
            <>
              <dt className="text-slate-500">Thread</dt>
              <dd className="flex min-w-0 items-center gap-1.5 font-semibold text-slate-900">
                {info.threadHex && <span className="h-3 w-3 shrink-0 rounded-full ring-1 ring-slate-300" style={{ backgroundColor: info.threadHex }} />}
                <span className="truncate">{info.threadName}</span>
              </dd>
            </>
          )}
        </dl>
      </div>
    </div>
  );
};

export default EmbroiderySummary;
