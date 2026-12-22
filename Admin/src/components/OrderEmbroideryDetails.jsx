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

  const specCard = (label, value, extra = null) =>
    value ? (
      <div className="rounded-lg border border-neutral-200/80 bg-white px-2.5 py-2">
        <dt className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">{label}</dt>
        <dd className="mt-0.5 flex items-center gap-1.5 text-xs font-semibold text-neutral-900 break-words">
          {extra}
          <span>{value}</span>
        </dd>
      </div>
    ) : null;

  return (
    <div
      className="mt-3 w-full max-w-2xl overflow-hidden rounded-xl border border-[#1a175a]/15 bg-[#f8f9fc] shadow-2xs"
      data-order-embroidery
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1a175a]/10 bg-[#1a175a]/[0.04] px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[#1a175a] text-white">
            <Scissors size={13} aria-hidden="true" />
          </span>
          <span className="text-xs font-bold tracking-tight text-[#1a175a]">Custom Embroidery</span>
          {info.price > 0 && (
            <span className="rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-blue-700">
              +₹{info.price.toLocaleString('en-IN')} / garment
            </span>
          )}
        </div>

        {isLogo && imageUrl && (
          <div className="flex items-center gap-1.5">
            <a
              href={imageUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-lg border border-neutral-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-neutral-700 transition-colors hover:border-[#1a175a] hover:text-[#1a175a]"
              title="Open logo in new tab"
            >
              <ExternalLink size={11} aria-hidden="true" />
              View Logo
            </a>
            <a
              href={imageUrl}
              download={info.icon.name || 'embroidery-logo'}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-lg bg-[#1a175a] px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-blue-900"
              title="Download logo file"
            >
              <Download size={11} aria-hidden="true" />
              Download
            </a>
          </div>
        )}
      </div>

      {/* Body */}
      <div className="flex flex-col sm:flex-row items-start gap-3.5 p-3.5">
        {info.icon && (
          <div className="shrink-0">
            {imageUrl ? (
              <a
                href={imageUrl}
                target="_blank"
                rel="noopener noreferrer"
                title="Click to view full-size artwork"
                className="group relative flex h-24 w-24 items-center justify-center overflow-hidden rounded-xl border border-neutral-200 bg-white p-1.5 shadow-2xs transition-colors hover:border-[#1a175a]"
              >
                <img src={imageUrl} alt={info.icon.name} className="h-full w-full object-contain" />
                <span className="pointer-events-none absolute inset-x-0 bottom-0 bg-neutral-900/70 py-0.5 text-center text-[9px] font-semibold text-white opacity-0 transition-opacity group-hover:opacity-100">
                  Full size
                </span>
              </a>
            ) : (
              <div className="flex h-24 w-24 items-center justify-center rounded-xl border border-neutral-200 bg-white p-2 shadow-2xs">
                <svg
                  viewBox="0 0 48 48"
                  className="h-14 w-14"
                  role="img"
                  aria-label={info.icon.name}
                  style={{ color: '#1a175a' }}
                  dangerouslySetInnerHTML={{ __html: info.icon.svg }}
                />
              </div>
            )}
            <p className="mt-1.5 w-24 truncate text-center text-[10px] font-semibold text-neutral-600" title={info.icon.name}>
              {isLogo ? 'Customer Logo' : info.icon.name}
            </p>
          </div>
        )}

        <dl className="grid min-w-0 flex-1 grid-cols-2 gap-2 w-full">
          {specCard('Line 1', info.line1)}
          {specCard('Line 2', info.line2)}
          {specCard('Pant Text', info.pantText)}
          {info.hasText && specCard('Lettering', info.font)}
          {(info.hasText || info.icon?.kind === 'builtin') &&
            info.threadName &&
            specCard(
              'Thread',
              info.threadName,
              info.threadHex ? (
                <span
                  className="h-4 w-4 shrink-0 rounded-full border border-neutral-400 shadow-2xs ring-1 ring-inset ring-black/10"
                  style={{ backgroundColor: info.threadHex }}
                  title={`${info.threadName} (${info.threadHex})`}
                />
              ) : null
            )}
          {specCard('Placement', info.placement)}
        </dl>
      </div>
    </div>
  );
};

export default OrderEmbroideryDetails;
