const { validateRegistrationInput, isAllowedProductImageUrl, isAllowedExternalUrl } = require('../src/utils/securityValidation');

describe('registration validation', () => {
  const valid = { email: 'member@example.com', password: 'long-enough-password', firstName: 'Test', lastName: 'Member' };
  test('accepts normal buyer registration', () => {
    expect(validateRegistrationInput(valid)).toEqual({ valid: true, role: 'buyer' });
  });
  test('rejects administrator self-assignment', () => {
    expect(validateRegistrationInput({ ...valid, role: 'admin' }).valid).toBe(false);
  });
  test('rejects weak passwords', () => {
    expect(validateRegistrationInput({ ...valid, password: 'short' }).valid).toBe(false);
  });
});

describe('product image URL validation', () => {
  test('accepts supported local uploads', () => expect(isAllowedProductImageUrl('/uploads/products/image.webp')).toBe(true));
  test('rejects traversal paths', () => expect(isAllowedProductImageUrl('/uploads/products/../secret')).toBe(false));
  test('rejects javascript URLs', () => expect(isAllowedProductImageUrl('javascript:alert(1)')).toBe(false));
  test('accepts HTTPS images', () => expect(isAllowedProductImageUrl('https://example.com/image.jpg')).toBe(true));
});
describe('external URL validation', () => {
  test('accepts HTTPS event links', () => expect(isAllowedExternalUrl('https://meet.example.com/event')).toBe(true));
  test('rejects script URLs', () => expect(isAllowedExternalUrl('javascript:alert(1)')).toBe(false));
});
