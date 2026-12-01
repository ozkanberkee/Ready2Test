const path = require('node:path');

module.exports = {
  port: Number(process.env.PORT || 3300),
  dbFile: process.env.DB_FILE || path.join(__dirname, '..', 'data', 'sandbox.db'),
  sessionSecret: process.env.SESSION_SECRET || 'sandbox-dev-secret',
  tokenTtlHours: 8,
};
