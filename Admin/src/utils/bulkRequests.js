export const stages = {
  PENDING: 'New request', IN_PROGRESS: 'In discussion', QUOTED: 'Quote sent',
  CONFIRMED: 'Confirmed', PRODUCTION: 'In production', DISPATCHED: 'Dispatched',
  DELIVERED: 'Delivered', RESOLVED: 'Closed', CANCELLED: 'Cancelled'
};

export const parseBulkEnquiry = (item) => {
  const raw = String(item?.message || '');
  const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const out = {
    organization: '',
    estimatedUnits: '',
    category: '', subcategory: '', product: '',
    embroidery: '',
    deliveryAddress: '',
    customization: '',
    uniforms: [],
    extraNotes: [],
  };

  for (const line of lines) {
    if (line === '[BULK INSTITUTIONAL ENQUIRY]') continue;
    if (line.startsWith('Organization:')) out.organization = line.replace('Organization:', '').trim();
    else if (line.startsWith('Estimated Units:')) out.estimatedUnits = line.replace('Estimated Units:', '').trim();
    else if (line.startsWith('Apparel Category:') && !out.category) out.category = line.replace('Apparel Category:', '').trim();
    else if (line.startsWith('Embroidery Required:')) out.embroidery = line.replace('Embroidery Required:', '').trim();
    else if (line.startsWith('Delivery Address:')) out.deliveryAddress = line.replace('Delivery Address:', '').trim();
    else if (/^Uniform \d+: /.test(line)) out.uniforms.push(line);
    else if (line.startsWith('Subcategory:') && !out.subcategory) out.subcategory = line.slice(12).trim();
    else if (line.startsWith('Product:') && !out.product) out.product = line.slice(8).trim();
    else if (line.startsWith('Embroidery Details:')) out.customization = line.replace('Embroidery Details:', '').trim();
    else if (line.startsWith('Customization:')) out.customization = line.replace('Customization:', '').trim();
    else if (line.startsWith('Colors, Sizes & Notes:')) {
      const rest = line.replace('Colors, Sizes & Notes:', '').trim();
      if (rest) out.extraNotes.push(rest);
    } else if (line.startsWith('Notes:')) {
      const rest = line.replace('Notes:', '').trim();
      if (rest.startsWith('Delivery Address:')) {
        out.deliveryAddress = rest.replace('Delivery Address:', '').trim();
      } else if (rest) {
        out.extraNotes.push(rest);
      }
    } else {
      out.extraNotes.push(line);
    }
  }
  return out;
};
