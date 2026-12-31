const money = amount => Math.round(amount * 100) / 100;

export function salesRows(order, category) {
  const items = order.items || [];
  const total = items.reduce((n,i)=>n+Number(i.totalPrice),0);
  let allocated = 0;
  let runningGross = 0;
  return items.map((item,index)=>{
    const gross = Number(item.totalPrice);
    runningGross += gross;
    const cumulative = index === items.length - 1 ? order.discount
      : total ? money(order.discount * runningGross / total) : 0;
    const discount = money(cumulative - allocated);
    allocated = cumulative;
    const variant = item.variant || item.product?.variants?.find(v => item.variantId && String(v.id) === String(item.variantId));
    const attributes = {...variant?.attributes, ...item.selectedVariant};
    const option = pattern => Object.entries(attributes).find(([key]) => pattern.test(key))?.[1] || '-';
    return {
      'Order ID': order.id, Date: order.date, ProductID: item.productId || '', Product: item.productName,
      SKU: variant?.sku || item.product?.sku || '-',
      Size: option(/size/i), Colour: option(/colou?r/i),
      Category: item.product?.category?.name || '-', Subcategory: item.product?.subcategory?.name || '-', Units: Number(item.quantity),
      Currency: order.currency, Gross: gross, Discount: discount, 'Net Sales': money(gross - discount),
      'Payment Status': order.paymentStatus, Revenue: order.isRevenue ? money(gross - discount) : 0,
    };
  }).filter(line=>category === 'All Categories' || line.Category === category);
}

export function detailedSales(rows, inventory, category, period) {
  const products = new Map();
  const periods = new Map();
  const lines = [];
  const sold = new Set();
  for (const row of rows) {
    for (const {ProductID, ...visible} of row.lines) lines.push(visible);
    if (!row.isRevenue) continue;
    for (const line of row.lines) {
      const key = (line.ProductID || line.Product) + ':' + row.currency;
      const entry = products.get(key) || { Product: line.Product, Currency: row.currency, Units: 0, Revenue: 0 };
      entry.Units += line.Units;
      entry.Revenue = money(entry.Revenue + line.Revenue);
      products.set(key,entry);
      sold.add(String(line.ProductID));
    }
    const day = new Date(row.date + 'T00:00:00Z');
    if (!Number.isFinite(day.getTime())) continue;
    if (period === 'Week') day.setUTCDate(day.getUTCDate() - (day.getUTCDay()+6)%7);
    const date = day.toISOString().slice(0,period === 'Year' ? 4 : period === 'Month' ? 7 : 10);
    const key = date + row.currency;
    const entry = periods.get(key) || { [period]: date, Currency: row.currency, Orders: 0, Revenue: 0 };
    entry.Orders++;
    entry.Revenue = money(entry.Revenue + row.net);
    periods.set(key,entry);
  }
  for (const item of inventory) {
    const id = item.id.split(':')[0];
    if (sold.has(id) || (category !== 'All Categories' && item.category !== category)) continue;
    products.set(id,{Product:item.name, Currency:'-', Units:0, Revenue:0});
  }
  return {
    'Product sales': [...products.values()].sort((a,b)=>b.Units-a.Units),
    'Order items': lines,
    'Sales Overview': [...periods.values()].sort((a,b)=>String(b[period]).localeCompare(a[period])),
  };
}
