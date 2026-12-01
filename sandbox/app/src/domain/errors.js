class AppError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

const unauthenticated = () => new AppError(401, 'UNAUTHENTICATED', 'Kimlik doğrulama gerekli');
const forbidden = () => new AppError(403, 'FORBIDDEN', 'Bu işlem için yetkiniz yok');
const notFound = (what = 'Kayıt') => new AppError(404, 'NOT_FOUND', `${what} bulunamadı`);
const validation = (details) => new AppError(422, 'VALIDATION_FAILED', 'Geçersiz alanlar var', details);
const illegalTransition = (from, to) =>
  new AppError(409, 'ILLEGAL_TRANSITION', `"${from}" durumundan "${to}" durumuna geçilemez`, [{ from, to }]);
const ruleViolation = (rule, message) => new AppError(409, 'RULE_VIOLATION', message, [{ rule }]);
const conflict = (message) => new AppError(409, 'CONFLICT', message);

module.exports = { AppError, unauthenticated, forbidden, notFound, validation, illegalTransition, ruleViolation, conflict };
