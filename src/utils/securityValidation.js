function validateRegistrationInput(input = {}) {
  const role = input.role || 'buyer';
  if (!['buyer', 'seller', 'both'].includes(role)) return { valid: false, message: 'Invalid registration role.' };
  if (typeof input.email !== 'string' || input.email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email)) return { valid: false, message: 'A valid email address is required.' };
  if (typeof input.password !== 'string' || input.password.length < 10 || input.password.length > 128) return { valid: false, message: 'Password must be between 10 and 128 characters.' };
  if (typeof input.firstName !== 'string' || !input.firstName.trim() || input.firstName.length > 80) return { valid: false, message: 'A valid first name is required.' };
  if (typeof input.lastName !== 'string' || !input.lastName.trim() || input.lastName.length > 80) return { valid: false, message: 'A valid last name is required.' };
  return { valid: true, role };
}

function isAllowedProductImageUrl(value) {
  if (typeof value !== 'string' || value.length > 2048) return false;
  if (value.startsWith('/uploads/products/')) return !value.includes('..') && !value.includes('\\');
  try { return ['https:', 'http:'].includes(new URL(value).protocol); } catch (_) { return false; }
}

function isAllowedExternalUrl(value) {
  if (typeof value !== 'string' || value.length > 2048) return false;
  try { return ['https:', 'http:'].includes(new URL(value).protocol); } catch (_) { return false; }
}

module.exports = { validateRegistrationInput, isAllowedProductImageUrl, isAllowedExternalUrl };