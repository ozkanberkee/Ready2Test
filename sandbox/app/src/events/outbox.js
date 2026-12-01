const { getDb } = require('../db');

function publish(type, payload) {
  getDb().prepare('INSERT INTO outbox (type, payload) VALUES (?, ?)').run(type, JSON.stringify(payload));
}

function pending() {
  return getDb()
    .prepare('SELECT * FROM outbox WHERE processed_at IS NULL ORDER BY id')
    .all()
    .map((e) => ({ ...e, payload: JSON.parse(e.payload) }));
}

function markProcessed(id, error = null) {
  getDb().prepare("UPDATE outbox SET processed_at = datetime('now'), error = ? WHERE id = ?").run(error, id);
}

module.exports = { publish, pending, markProcessed };
