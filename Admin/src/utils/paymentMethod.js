export function paymentMethodLabel({ cod, method, gatewayMethod, ref }) {
  if (cod) return method;
  const instrument = gatewayMethod || method || '';
  const label = [
    [/\bupi\b/i, 'UPI'],
    [/\bcard\b/i, 'Card'],
    [/\bnet[ -]?banking\b/i, 'Net Banking'],
    [/\bwallet\b/i, 'Wallet'],
    [/\bemi\b/i, 'EMI'],
    [/\bpaylater\b/i, 'Pay Later'],
  ].find(([pattern]) => pattern.test(instrument))?.[1];
  if (label) return 'Prepaid (' + label + ')';
  return gatewayMethod || /^pay_/.test(ref) || /razorpay|prepaid|online/i.test(method) ? 'Prepaid' : method;
}
