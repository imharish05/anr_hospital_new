export const formatAddressLines = (value, fallbackUser) => {
  let addr = value;
  while (typeof addr === 'string') {
    try { addr = JSON.parse(addr); } catch { addr = null; }
  }
  if (!addr || typeof addr !== 'object' || Array.isArray(addr)) {
    return {
      name: fallbackUser?.name || 'Customer',
      line: 'Address details unavailable',
      phone: fallbackUser?.phone || '',
      email: fallbackUser?.email || '',
    };
  }
  const name = addr.fullName || addr.name || fallbackUser?.name || 'Customer';
  const parts = [
    addr.addressLine1 || addr.addressLine || addr.line1 || addr.street || addr.address,
    addr.addressLine2 || addr.line2 || addr.apartment,
    addr.city,
    addr.district?.trim().toLowerCase() !== addr.city?.trim().toLowerCase() && addr.district,
    addr.state,
    addr.pincode || addr.postalCode || addr.zip,
  ].filter(Boolean);
  if (parts.length) parts.push(addr.country || 'India');
  return {
    name,
    line: parts.join(', ') || 'Address details unavailable',
    phone: addr.phone || addr.mobile || fallbackUser?.phone || '',
    email: addr.email || fallbackUser?.email || '',
  };
};
