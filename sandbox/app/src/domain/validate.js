const L = require('./limits');
const { validation } = require('./errors');

/** Basit alan doğrulayıcı: kurallar [{field, check: (v) => rule|null}] */
function check(input, rules) {
  const details = [];
  for (const [field, fn] of rules) {
    const rule = fn(input[field]);
    if (rule) details.push({ field, rule });
  }
  if (details.length) throw validation(details);
}

const required = (v) => v === undefined || v === null || v === '';

const str = (min, max, pattern) => (v) => {
  if (required(v)) return 'required';
  if (typeof v !== 'string') return 'type';
  if (v.trim().length < min) return 'minLength';
  if (v.length > max) return 'maxLength';
  if (pattern && !pattern.test(v)) return 'pattern';
  return null;
};

const int = (min, max) => (v) => {
  if (required(v)) return 'required';
  if (!Number.isInteger(v)) return 'type';
  if (v < min) return 'min';
  if (v > max) return 'max';
  return null;
};

const price = (v) => {
  if (required(v)) return 'required';
  if (typeof v !== 'number' || Number.isNaN(v)) return 'type';
  if (v < L.price.min) return 'min';
  if (v >= L.price.max) return 'max';
  return null;
};

const optional = (fn) => (v) => (v === undefined ? null : fn(v));

module.exports = {
  check,
  productCreate: (b) =>
    check(b, [
      ['title', str(L.title.min, L.title.max)],
      ['sku', str(L.sku.min, L.sku.max, L.sku.pattern)],
      ['price', price],
      ['stock', int(L.stock.min, L.stock.max)],
    ]),
  productUpdate: (b) =>
    check(b, [
      ['title', optional(str(L.title.min, L.title.max))],
      ['price', optional(price)],
      ['stock', optional(int(L.stock.min, L.stock.max))],
    ]),
  rejectReason: (b) => check(b, [['reason', str(L.rejectReason.min, L.rejectReason.max)]]),
  orderCreate: (b) =>
    check(b, [
      ['productId', int(1, Number.MAX_SAFE_INTEGER)],
      ['quantity', int(L.quantity.min, L.quantity.max)],
    ]),
};
