/** Dynamic zero-fee UPI deep-link generator. */

export function buildUpiUri(params: {
  vpa: string;
  shopName: string;
  amount: number;
  orderId: string;
}): string {
  const shortId = params.orderId.replace(/-/g, '').slice(0, 8).toUpperCase();
  const q = new URLSearchParams({
    pa: params.vpa.trim(),
    pn: params.shopName.trim(),
    am: params.amount.toFixed(2),
    cu: 'INR',
    tn: `Order-${shortId}`,
  });
  return `upi://pay?${q.toString()}`;
}

export function shortOrderId(orderId: string): string {
  return orderId.replace(/-/g, '').slice(0, 8).toUpperCase();
}
