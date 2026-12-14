// Delivery charge shown in the cart and at checkout.
// This number MUST match the server rule in Server/controllers/orderController.js
// ("Standard Shipping Calculation"), which is what the customer is actually charged.
export const SHIPPING_FEE = 99;

/**
 * @param {number} subtotal  cart value before any coupon discount
 */
export const getShippingCharge = (subtotal) => {
  const value = Number(subtotal) || 0;
  return value > 0 ? SHIPPING_FEE : 0;
};
