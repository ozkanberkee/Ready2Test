// İzin verilen durum geçişleri. Burada olmayan her geçiş yasaktır.
const PRODUCT_TRANSITIONS = {
  draft: ['pending'],
  pending: ['approved', 'rejected'],
  rejected: ['draft'],
  approved: [],
};

const ORDER_TRANSITIONS = {
  created: ['approved'],
  approved: ['shipped', 'cancelled'], // cancelled: yalnızca sistem (stok yetersiz)
  shipped: [],
  cancelled: [],
};

const canTransition = (table, from, to) => (table[from] || []).includes(to);

module.exports = { PRODUCT_TRANSITIONS, ORDER_TRANSITIONS, canTransition };
