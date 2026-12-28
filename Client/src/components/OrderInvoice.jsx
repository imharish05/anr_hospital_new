import { useState } from 'react';
import { getImageUrl } from '../services/api';
import useStorefrontSetting from '../hooks/useStorefrontSetting';
import logo from '../assets/anr-logo.jpg';
import { createPortal } from 'react-dom';
import { formatAddressLines } from '../utils/orderAddress';
import './orderInvoice.css';

function asObject(value) {
  while (typeof value === 'string') {
    try { value = JSON.parse(value); } catch { return {}; }
  }
  return value && typeof value === 'object' ? value : {};
}

function InvoiceDetails({ title, rows }) {
  return (
    <section className="inv-details">
      <h2>{title}</h2>
      <dl>
        {rows.map(([label, value]) => value && (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function Address({ label, value, user }) {
  const address = formatAddressLines(value, user);
  const details = asObject(value);
  const business = details.legalEntityName || details.hospitalName;
  return (
    <section>
      <h2>{label}</h2>
      {business && <div><strong>{business}</strong></div>}
      <strong>{address.name}</strong>
      {details.gstin && <div>GSTIN {details.gstin}</div>}
      <div>{address.line}</div>
      {address.phone && <div>{address.phone}</div>}
      {address.email && <div>{address.email}</div>}
    </section>
  );
}

function ProductPhoto({ item }) {
  const photos = [...new Set([item.displayImage, item.variantImage, item.variant?.image, item.productImage,
    item.image, item.product?.defaultProductImage, asObject(item.product?.images)[0]]
    .map(value => getImageUrl(value)).filter(Boolean))];
  const [index, setIndex] = useState(0);
  return photos[index] ? (
    <img src={photos[index]} alt={item.productName || item.name || 'Product'} loading="eager"
      onError={() => setIndex(current => current + 1)} />
  ) : <span className="inv-missing">No image</span>;
}

function extractVariantAttributes(item) {
  const sources = [
    asObject(item.attributes),
    asObject(item.variant?.attributes),
    asObject(item.selectedVariant),
  ];
  const merged = Object.assign({}, ...sources);
  const unwrap = (val) => {
    if (val == null) return '';
    if (typeof val === 'object') return val.label || val.name || val.value || '';
    return String(val).trim();
  };
  const options = Object.entries(merged)
    .filter(([key]) => !/^(id|sku|variantId|productId|stock|price|mrp|customEmbroidery|embroidery|hex|colorHex|gstRate|gstType|taxRate)$/i.test(key))
    .map(([key, value]) => [key, unwrap(value)]);
  for (const key of ['size', 'color', 'pocket']) {
    const val = unwrap(item[key] ?? item.variant?.[key]);
    if (val && !options.some(([name]) => name.toLowerCase() === key)) {
      options.push([key, val]);
    }
  }
  const attributes = options
    .filter(([, v]) => v !== '')
    .map(([key, val]) => `${key.charAt(0).toUpperCase() + key.slice(1)}: ${val}`);
  if (attributes.length === 0 && item.variantName) {
    attributes.push(`Variant: ${item.variantName}`);
  }
  return attributes;
}

function parseGstInfo(item, order) {
  const selectedVariant = asObject(item.selectedVariant);
  const rawRate = item.gstRate ?? item.taxRate ?? item.variant?.gstRate ?? item.product?.gstRate ?? selectedVariant.gstRate ?? order?.taxRate ?? 0;
  const parsed = typeof rawRate === 'number' ? rawRate : parseFloat(String(rawRate).replace(/[^0-9.]/g, ''));
  const gstRate = Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
  const gstType = String(item.gstType || item.product?.gstType || 'inclusive').toLowerCase() === 'exclusive'
    ? 'exclusive'
    : 'inclusive';
  const qty = Math.max(1, Number(item.quantity ?? 1));
  const unitPrice = Number(item.unitPrice ?? item.price ?? 0);
  const lineBase = Number(item.totalPrice ?? unitPrice * qty);
  const taxableValue = gstType === 'exclusive'
    ? lineBase
    : (gstRate > 0 ? lineBase / (1 + gstRate / 100) : lineBase);
  const gstAmount = gstType === 'exclusive'
    ? (taxableValue * gstRate) / 100
    : (lineBase - taxableValue);
  const lineGross = gstType === 'exclusive' ? taxableValue + gstAmount : lineBase;
  return {
    gstRate,
    gstType,
    qty,
    unitRate: taxableValue / qty,
    taxableValue,
    gstAmount,
    lineGross,
  };
}

function ItemInfo({ item }) {
  const variant = asObject(item.selectedVariant);
  const attributes = extractVariantAttributes(item);
  const emb = asObject(item.embroidery || item.customEmbroidery || variant.customEmbroidery || variant.embroidery);
  const embroidery = [
    emb.doctorName || emb.name || emb.text,
    emb.designation || emb.dept || emb.department,
    emb.bottomText,
    emb.placement,
    emb.threadColor || emb.color,
    (emb.hasLogo || emb.logoUrl || emb.customLogoUrl || emb.logoFileName) && 'Logo',
  ].filter(v => typeof v === 'string' && v);
  const sku = item.sku || item.variant?.sku || variant.sku || item.product?.sku;
  return (
    <div className="inv-item">
      <ProductPhoto item={item} />
      <div>
        <strong>{item.productName || item.name || item.product?.name || 'Garment'}</strong>
        {sku && <div className="inv-sku">SKU: {sku}</div>}
        {attributes.length > 0 && (
          <div className="inv-tags">
            {attributes.map(attr => <span key={attr} className="inv-tag">{attr}</span>)}
          </div>
        )}
        {Object.keys(emb).length > 0 && embroidery.length > 0 && (
          <div className="inv-emb">Embroidery: {embroidery.join(' / ')}</div>
        )}
      </div>
    </div>
  );
}

export async function printOrderInvoice() {
  const invoice = document.querySelector('.anr-invoice');
  if (!invoice) return;
  const deadline = Date.now() + 10000;
  const ready = async () => {
    await document.fonts.ready;
    while (Date.now() < deadline && invoice.isConnected && invoice.getAttribute('aria-busy') === 'true') {
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    for (let attempt = 0; attempt < 8; attempt++) {
      const images = Array.from(invoice.querySelectorAll('img'));
      await Promise.allSettled(images.map(image => image.decode()));
      await new Promise(resolve => requestAnimationFrame(resolve));
      if (Array.from(invoice.querySelectorAll('img')).every(img => img.complete && img.naturalWidth)) break;
    }
  };
  let timeout;
  await Promise.race([ready(), new Promise(resolve => { timeout = setTimeout(resolve, 10000); })]);
  clearTimeout(timeout);
  if (invoice.isConnected) window.print();
}

export default function OrderInvoice({ order, user }) {
  const { data: store, loading } = useStorefrontSetting('storefront');
  if (!order) return null;
  const ref = order.orderNumber || order.orderId || order.id;
  const items = order.items || [];
  const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: order.currency || 'INR' }).format;
  const processedItems = items.map(item => ({ item, gst: parseGstInfo(item, order) }));
  const totalTaxable = processedItems.reduce((sum, entry) => sum + entry.gst.taxableValue, 0);
  const computedGst = processedItems.reduce((sum, entry) => sum + entry.gst.gstAmount, 0);
  const tax = computedGst > 0 ? computedGst : Number(order.taxAmount || 0);
  const hasExclusiveGst = processedItems.some(entry => entry.gst.gstType === 'exclusive' && entry.gst.gstRate > 0);
  const subtotal = Number(order.subtotal ?? processedItems.reduce((sum, entry) => sum + entry.gst.lineGross, 0));
  const discount = Number(order.discountAmount || order.couponDiscount || 0);
  const shipping = Number(order.shippingAmount || 0);
  const total = Number(order.totalAmount ?? subtotal - discount + shipping);
  const billingObj = asObject(order.billingAddress);
  const shippingObj = asObject(order.shippingAddress);
  const buyerState = String(shippingObj.state || billingObj.state || '').trim().toUpperCase();
  const sellerState = String(store?.state || (String(store?.address || '').toUpperCase().includes('TAMIL NADU') ? 'TAMIL NADU' : '')).trim().toUpperCase();
  const isIntraState = Boolean(buyerState && sellerState && buyerState === sellerState);
  const isInterState = Boolean(buyerState && sellerState && buyerState !== sellerState);
  const date = order.createdAt && new Date(order.createdAt).toLocaleDateString('en-IN', { day:'numeric', month:'long', year:'numeric' });
  const units = items.reduce((sum, item) => sum + Number(item.quantity ?? 1), 0);
  const customer = user || order.customer;
  const paymentRef = order.razorpay_payment_id || order.razorpayPaymentId || order.paymentGatewayRef;
  const tracking = order.trackingNumber || order.awbCode;
  const timeline = asObject(order.statusTimeline);
  const day = value => new Date(value).toLocaleDateString('en-IN', { day:'numeric', month:'short', year:'numeric' });
  const paidAt = order.paidAt || timeline.PAID;
  const shippedAt = order.shippedAt || timeline.SHIPPED;
  const deliveredAt = order.deliveredAt || timeline.DELIVERED;
  const quantities = [items.length === 1 ? '1 item' : items.length + ' items',
    units === 1 ? '1 unit' : units + ' units'].join(' / ');
  const sellerGstin = store?.gstin || import.meta.env.VITE_GSTIN;
  return createPortal(
    <article className="anr-invoice" aria-busy={loading}>
      <div className="inv-head">
        <div className="inv-seller">
          <img src={logo} alt="ANR" />
          <strong>{store?.brandName || 'ANR Hospital Garments'}</strong>
          <div>{store?.address}</div>
          <div>{[store?.email, store?.phones?.[0]].filter(Boolean).join(' / ')}</div>
          {sellerGstin && <div>GSTIN {sellerGstin}</div>}
        </div>
        <div className="inv-meta">
          <h1>Invoice</h1>
          <b>{order.invoiceNumber || 'INV-' + ref}</b>
          <div>Order #{ref}</div>
          <div>Order date &middot; {date}</div>
          <div>{order.status?.replaceAll('_', ' ')}</div>
        </div>
      </div>
      <div className="inv-addresses">
        <Address label="Bill to" value={order.billingAddress || order.shippingAddress} user={customer} />
        <Address label="Ship to" value={order.shippingAddress} user={customer} />
      </div>
      <table>
        <colgroup>
          <col style={{width:'40%'}} />
          <col style={{width:'7%'}} />
          <col style={{width:'14%'}} />
          <col style={{width:'14%'}} />
          <col style={{width:'11%'}} />
          <col style={{width:'14%'}} />
        </colgroup>
        <thead>
          <tr>
            <th>Item &amp; Variants</th>
            <th>Qty</th>
            <th>Rate</th>
            <th>Taxable</th>
            <th>GST</th>
            <th>Amount</th>
          </tr>
        </thead>
        <tbody>{processedItems.map(({ item, gst }, i) => (
          <tr key={item.id ?? i}>
            <td><ItemInfo item={item} /></td>
            <td>{gst.qty}</td>
            <td>{money(gst.unitRate)}</td>
            <td>{money(gst.taxableValue)}</td>
            <td>
              {gst.gstRate > 0 ? (
                <>
                  <div className="inv-gst-rate">{gst.gstRate}% {gst.gstType === 'exclusive' ? 'excl.' : 'incl.'}</div>
                  <div>{money(gst.gstAmount)}</div>
                </>
              ) : (
                <>
                  <div className="inv-gst-rate">0% (Nil)</div>
                  <div>{money(0)}</div>
                </>
              )}
            </td>
            <td><strong>{money(gst.lineGross)}</strong></td>
          </tr>
        ))}</tbody>
      </table>
      <div className="inv-end">
        <InvoiceDetails title="Payment details" rows={[
          ['Method', order.paymentMethod],
          ['Status', order.paymentStatus?.replaceAll('_', ' ')],
          ['Payment date', paidAt && day(paidAt)],
          ['Transaction ID', paymentRef],
        ]} />
        <InvoiceDetails title="Fulfilment details" rows={[
          ['Order contents', quantities],
          ['Courier', order.courierName],
          ['Tracking no.', tracking],
          ['Dispatched', shippedAt && day(shippedAt)],
          ['Delivered', deliveredAt && day(deliveredAt)],
        ]} />
      </div>
      <div className="inv-summary">
        <section className="inv-totals">
          <div>Taxable Value <span>{money(totalTaxable)}</span></div>
          {tax === 0 ? (
            <div>GST (0%) <span>{money(0)}</span></div>
          ) : isIntraState ? (
            <>
              <div>CGST <span>{money(tax / 2)}</span></div>
              <div>SGST <span>{money(tax / 2)}</span></div>
            </>
          ) : isInterState ? (
            <div>IGST <span>{money(tax)}</span></div>
          ) : (
            <div>GST {!hasExclusiveGst ? '(Included)' : ''} <span>{money(tax)}</span></div>
          )}
          {discount > 0 && <div>Discount <span>{money(-discount)}</span></div>}
          <div>Delivery <span>{shipping === 0 ? 'FREE' : money(shipping)}</span></div>
          <div className="inv-total">
            <span>Total</span>
            <span>{money(total)}</span>
          </div>
          {tax > 0 && !hasExclusiveGst && (
            <div className="inv-gst-note">Prices are inclusive of GST</div>
          )}
        </section>
      </div>
      <div className="inv-note">Thank you for shopping with {store?.brandName || 'ANR Hospital Garments'}. Please quote order #{ref} when contacting us.</div>
    </article>, document.body
  );
}
