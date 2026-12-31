const sections = [
  ['Page and buttons', [
    ['title', 'Page heading', 'Bulk orders'],
    ['description', 'Page description', 'Request a quote for your team. We will confirm pricing and delivery before you place an order.'],
    ['summary', 'Request summary heading', 'Your request'],
    ['discounts', 'Discount heading', 'Volume discounts'],
    ['whatsapp', 'WhatsApp button', 'Ask us on WhatsApp'],
    ['submit', 'Submit button', 'Request a quote'],
    ['sending', 'Submit button while sending', 'Sending...'],
    ['retry', 'Retry button', 'Retry loading discounts'],
  ]],
  ['Uniforms and quantity', [
    ['uniformHeading', 'Section heading', 'Uniforms and quantity'],
    ['category', 'Uniform category', 'Uniform category'],
    ['quantity', 'Estimated quantity', 'Estimated quantity'],
    ['embroidery', 'Embroidery / Logo Details', 'Embroidery / Logo Details'],
    ['subcategory', 'Subcategory', 'Subcategory'],
    ['product', 'Product name or SKU', 'Product name or SKU'],
    ['attach', 'Upload button', 'Attach a reference'],
    ['fileHint', 'Upload description', 'Logo or design'],
    ['remove', 'Remove file button', 'Remove'],
    ['notes', 'Colors, Sizes & Additional Notes', 'Colors, Sizes & Additional Notes'],
  ]],
  ['Contact details', [
    ['contactHeading', 'Section heading', 'Contact details'],
    ['organization', 'Organization / Hospital Name', 'Organization / Hospital Name'],
    ['person', 'Contact Person & Title', 'Contact Person & Title'],
    ['phone', 'Official Phone (India)', 'Official Phone (India)'],
    ['email', 'Work email', 'Work email'],
  ]],
  ['Delivery address', [
    ['deliveryHeading', 'Section heading', 'Delivery address'],
    ['address', 'Street address or hospital wing', 'Street address or hospital wing'],
    ['landmark', 'Area / Landmark', 'Area / Landmark'],
    ['pincode', 'Pincode', 'Pincode'],
    ['state', 'State', 'State'],
    ['district', 'District', 'District'],
    ['city', 'City', 'City'],
  ]],
  ['Request summary labels', [
    ['summaryUniform', 'Uniform', 'Uniform'],
    ['summaryQuantity', 'Quantity', 'Quantity'],
    ['summaryDelivery', 'Delivery', 'Delivery'],
    ['summaryReference', 'Reference', 'Reference'],
  ]],
];

export default function BulkPageText({ value = {}, onChange }) {
  return (
    <section className="rounded-2xl border border-brand-light bg-white p-5 shadow-sm">
      <h3 className="text-sm font-bold text-neutral-900">Bulk Order Page Content</h3>
      <p className="mt-1 mb-4 text-xs text-neutral-600">Edit the text on /bulk-order. Leave a field blank to use the default shown.</p>
      {sections.map(([group, fields]) => (
        <details key={group} className="border-t border-brand-light py-3" open={group === 'Page and buttons'}>
          <summary className="cursor-pointer text-sm font-semibold">{group}</summary>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {fields.map(([key, label, fallback]) => {
              const multiline = key === 'description';
              const Control = multiline ? 'textarea' : 'input';
              return (
                <label key={key} className={'text-xs font-medium ' + (multiline ? 'sm:col-span-2' : '')}>
                  {label}
                  <Control className="mt-1.5 block w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm font-normal"
                    maxLength={multiline ? 500 : 100} placeholder={fallback} value={value[key] ?? ''}
                    onChange={event => onChange(key, event.target.value)} />
                </label>
              );
            })}
          </div>
        </details>
      ))}
    </section>
  );
}
