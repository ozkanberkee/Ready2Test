const { getDb } = require('../db');
const { notFound, forbidden } = require('../domain/errors');

const toDto = (m) => m && { id: m.id, name: m.name, email: m.email, verified: !!m.verified, createdAt: m.created_at };

function list({ verified } = {}) {
  let sql = 'SELECT * FROM merchants';
  const args = [];
  if (verified === 'yes' || verified === 'no') {
    sql += ' WHERE verified = ?';
    args.push(verified === 'yes' ? 1 : 0);
  }
  return getDb().prepare(`${sql} ORDER BY id`).all(...args).map(toDto);
}

function get(id) {
  const m = getDb().prepare('SELECT * FROM merchants WHERE id = ?').get(id);
  if (!m) throw notFound('Satıcı');
  return toDto(m);
}

/** Doğrulama geri alınamaz; zaten doğrulanmışsa işlem idempotenttir. */
function verify(actor, id) {
  if (actor.role !== 'admin') throw forbidden();
  get(id);
  getDb().prepare('UPDATE merchants SET verified = 1 WHERE id = ?').run(id);
  return get(id);
}

module.exports = { list, get, verify };
