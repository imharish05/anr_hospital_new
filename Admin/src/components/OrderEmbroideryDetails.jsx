import { Scissors, Download, ExternalLink } from 'lucide-react';
import { getImageUrl } from '../utils/imageUrl';
import { describeEmbroidery, parseEmbroidery } from '../utils/embroideryCatalog';

/**
 * Everything the embroidery desk needs for one ordered garment: the text lines,
 * lettering, thread colour, placement, and the icon or uploaded logo as a picture.
 *
 * `embroidery` is the order item's embroidery (object or JSON string). `fallback`
 * is the item's selectedVariant, where older orders kept the same data.
 */
const OrderEmbroideryDetails = ({ embroidery, fallback = null }) => {
  const variant = parseEmbroidery(fallback);
  const raw = parseEmbroidery(embroidery) || parseEmbroidery(variant?.customEmbroidery) || parseEmbroidery(variant?.embroidery);
  const info = describeEmbroidery(raw);
  if (!info) return null;

  const imageUrl = info.icon?.path ? getImageUrl(info.icon.path) : '';
  const isLogo = info.icon?.kind === 'logo';

  const cell = (label, value) =>
    value ? (
      <div>
        <dt className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">{label}</dt>
        <dd className="text-xs font-semibold text-neutral-900 break-words">{value}</dd>
      </div>
    ) : null;

  return (
    <div className="mt-2.5 max-w-xl rounded-lg border border-[#1a175a]/20 bg-[#1a175a]/[0.03] p-3" data-order-embroidery>
      <div className="flex flex-wrap items-center gap-2">
        <Scissors size={14} className="text-[#1a175a]" aria-hidden="true" />
        <span className="text-xs font-bold text-[#1a175a]">Custom embroidery</span>
        {info.price > 0 && (
          <span className="rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-blue-700">
            +₹{info.price.toLocaleString('en-IN')} per garment
          </span>
        )}
      </div>

      <div className="mt-2.5 flex items-start gap-3">
        {info.icon && (
          <div className="shrink-0 text-center">
            {/* Shown on a dark and a light tile so white and dark artwork are both visible */}
            <div className="flex overflow-hidden rounded-lg border border-neutral-200">
              {['#1a175a', '#ffffff'].map((bg) => (
                <span key={bg} className="flex h-16 w-16 items-center justify-center" style={{ backgroundColor: bg }}>
                  {imageUrl ? (
                    <img src={imageUrl} alt={info.icon.name} className="h-12 w-12 object-contain" />
                  ) : (
                    <svg
                      viewBox="0 0 48 48"
                      className="h-12 w-12"
                      role="img"
                      aria-label={info.icon.name}
                      style={{ color: info.threadHex || '#1a175a' }}
                      dangerouslySetInnerHTML={{ __html: info.icon.svg }}
                    />
                  )}
                </span>
              ))}
            </div>
            <p className="mt-1 max-w-32 truncate text-[10px] font-semibold text-neutral-600" title={info.icon.name}>
              {isLogo ? 'Customer logo' : info.icon.name}
            </p>
          </div>
        )}

        <dl className="grid min-w-0 flex-1 grid-cols-2 gap-x-4 gap-y-2">
          {cell('Line 1', info.line1)}
          {cell('Line 2', info.line2)}
          {cell('Pant text', info.pantText)}
          {info.hasText && cell('Lettering', info.font)}
          {(info.hasText || info.icon?.kind === 'builtin') && info.threadName && (
            <div>
              <dt className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">Thread</dt>
              <dd className="flex items-center gap-1.5 text-xs font-semibold text-neutral-900">
                {info.threadHex && (
                  <span className="h-3.5 w-3.5 shrink-0 rounded-full border border-neutral-300" style={{ backgroundColor: info.threadHex }} />
                )}
                {info.threadName}
                {info.threadHex && <span className="font-mono text-[10px] font-normal text-neutral-400">{info.threadHex}</span>}
              </dd>
            </div>
          )}
          {cell('Placement', info.placement)}
        </dl>
      </div>

      {isLogo && imageUrl && (
        <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-[#1a175a]/10 pt-2.5">
          <span className="min-w-0 flex-1 truncate text-[11px] text-neutral-600" title={info.icon.name}>
            Logo file: <strong className="text-neutral-900">{info.icon.name}</strong>
          </span>
          <a
            href={imageUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-xs font-bold text-neutral-800 hover:border-[#1a175a] hover:text-[#1a175a]"
          >
            <ExternalLink size={12} aria-hidden="true" />
            Open full size
          </a>
          <a
            href={imageUrl}
            download={info.icon.name || 'embroidery-logo'}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1a175a] px-3 py-1.5 text-xs font-bold text-white hover:bg-blue-900"
          >
            <Download size={12} aria-hidden="true" />
            Download
          </a>
        </div>
      )}
    </div>
  );
};

export default OrderEmbroideryDetails;
