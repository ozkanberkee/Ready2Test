const crypto = require('node:crypto');
const { getDb } = require('../db');
const { tokenTtlHours } = require('../config');

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  return `${salt}:${crypto.scryptSync(password, salt, 32).toString('hex')}`;
}

function verifyPassword(password, stored) {
  const [salt, hash] = stored.split(':');
  const candidate = crypto.scryptSync(password, salt, 32);
  return crypto.timingSafeEqual(candidate, Buffer.from(hash, 'hex'));
}

const toActor = (u) => u && { id: u.id, email: u.email, role: u.role, merchantId: u.merchant_id };

function login(email, password) {
  const user = getDb().prepare('SELECT * FROM users WHERE email = ?').get(String(email || '').toLowerCase());
  if (!user || !verifyPassword(String(password || ''), user.password_hash)) return null;
  return toActor(user);
}

function issueToken(userId) {
  const token = crypto.randomBytes(24).toString('hex');
  const expires = new Date(Date.now() + tokenTtlHours * 3600_000).toISOString();
  getDb().prepare('INSERT INTO tokens (token, user_id, expires_at) VALUES (?, ?, ?)').run(token, userId, expires);
  return { accessToken: token, expiresAt: expires };
}

function actorFromToken(token) {
  const row = getDb()
    .prepare('SELECT u.* FROM tokens t JOIN users u ON u.id = t.user_id WHERE t.token = ? AND t.expires_at > ?')
    .get(token, new Date().toISOString());
  return toActor(row);
}

function actorById(id) {
  return toActor(getDb().prepare('SELECT * FROM users WHERE id = ?').get(id));
}

module.exports = { hashPassword, login, issueToken, actorFromToken, actorById };
