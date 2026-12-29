export function calculatePurchaseTotal(quantity, unitPrice) {
  if (quantity === "" || quantity === null || quantity === undefined
    || unitPrice === "" || unitPrice === null || unitPrice === undefined) return null;
  const parsedQuantity = Number(quantity);
  const parsedUnitPrice = Number(unitPrice);
  if (!Number.isFinite(parsedQuantity) || parsedQuantity <= 0
    || !Number.isFinite(parsedUnitPrice) || parsedUnitPrice < 0) return null;
  return Math.round(parsedQuantity * parsedUnitPrice * 100) / 100;
}

export function purchaseTotalCost(purchase) {
  const calculated = calculatePurchaseTotal(purchase?.quantityPurchased, purchase?.purchasePrice);
  if (calculated !== null) return calculated;
  return Number.isFinite(purchase?.totalAmount) && purchase.totalAmount >= 0 ? purchase.totalAmount : null;
}

export function summarizePurchaseCosts(purchases) {
  let total = 0;
  let pricedPurchases = 0;
  for (const purchase of purchases) {
    const cost = purchaseTotalCost(purchase);
    if (cost === null) continue;
    total += cost;
    pricedPurchases += 1;
  }
  return {
    total: Math.round(total * 100) / 100,
    pricedPurchases,
    unpricedPurchases: purchases.length - pricedPurchases,
  };
}
