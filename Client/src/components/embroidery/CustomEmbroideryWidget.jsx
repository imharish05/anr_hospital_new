import React, { useState } from 'react';
import { Scissors, Plus } from 'lucide-react';
import { CustomEmbroideryModal } from './CustomEmbroideryModal';
import { EmbroiderySummary } from './EmbroiderySummary';
import { calcEmbroideryPrice, describeEmbroidery, normalizeEmbroiderySettings } from './embroideryCatalog';

/**
 * Product-page entry point for embroidery: an "add" card until something is
 * configured, then a recap with Edit and Remove.
 *
 * `value` is the configured embroidery (or null); `onChange` receives the new one.
 */
export const CustomEmbroideryWidget = ({
  productColor = 'Navy Blue',
  garmentHex = '',
  embroideryMockupImage = '',
  bottomMockupImage = '',
  productName = '',
  pricing,
  allowTop = true,
  allowPant = true,
  value = null,
  onChange,
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const settings = normalizeEmbroiderySettings(pricing);
  const configured = Boolean(describeEmbroidery(value));
  const lowest =
    allowTop && allowPant
      ? Math.min(settings.namePrice, settings.bottomPrice)
      : allowPant
        ? settings.bottomPrice
        : settings.namePrice;

  return (
    <>
      {configured ? (
        <EmbroiderySummary
          embroidery={value}
          price={calcEmbroideryPrice(value, settings)}
          onEdit={() => setModalOpen(true)}
          onRemove={() => onChange(null)}
        />
      ) : (
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="group flex w-full items-center gap-3.5 rounded-xl border border-slate-300 bg-white p-3.5 text-left cursor-pointer transition-colors hover:border-[#1A175A] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1A175A] focus-visible:ring-offset-2"
        >
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#1A175A] text-white">
            <Scissors className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-bold text-slate-900">Add custom embroidery</span>
            <span className="block text-xs text-slate-500">
              Your name, an icon or your hospital logo, from ₹{lowest.toLocaleString('en-IN')}
            </span>
          </span>
          <span className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-lg bg-[#1A175A]/10 px-3 text-sm font-semibold text-[#1A175A] transition-colors group-hover:bg-[#1A175A] group-hover:text-white">
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add
          </span>
        </button>
      )}

      <CustomEmbroideryModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        initialData={configured ? value : null}
        productColor={productColor}
        garmentHex={garmentHex}
        embroideryMockupImage={embroideryMockupImage}
        bottomMockupImage={bottomMockupImage}
        productName={productName}
        pricing={settings}
        allowTop={allowTop}
        allowPant={allowPant}
        onConfirm={onChange}
      />
    </>
  );
};

export default CustomEmbroideryWidget;
