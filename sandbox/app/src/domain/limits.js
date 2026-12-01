// Alan sınırları — docs/requirements.md ile aynı tutulur.
module.exports = {
  title: { min: 3, max: 100 },
  sku: { min: 3, max: 32, pattern: /^[A-Z0-9-]+$/ },
  price: { min: 0.01, max: 100000 }, // her iki sınır dahil
  stock: { min: 0, max: 10000 },
  quantity: { min: 1, max: 10 },
  rejectReason: { min: 10, max: 500 },
  pageSize: { default: 20, max: 50 },
};
