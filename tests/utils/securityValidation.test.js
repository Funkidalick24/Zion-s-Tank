const { validateRegistrationInput, isAllowedProductImageUrl, isAllowedExternalUrl } = require('../../src/utils/securityValidation');

describe('security validation helpers', () => {
  test('accepts valid member registration details', () => {
    expect(validateRegistrationInput({
      email: 'member@example.com',
      password: 'a-secure-password',
      firstName: 'Farai',
      lastName: 'Dandara',
      role: 'buyer'
    }).valid).toBe(true);
  });

  test('rejects admin self-registration', () => {
    expect(validateRegistrationInput({
      email: 'member@example.com',
      password: 'a-secure-password',
      firstName: 'Member',
      lastName: 'Account',
      role: 'admin'
    }).valid).toBe(false);
  });

  test('rejects passwords shorter than the server policy', () => {
    expect(validateRegistrationInput({
      email: 'member@example.com',
      password: 'short',
      firstName: 'Member',
      lastName: 'Account'
    }).valid).toBe(false);
  });

  test('allows safe product image URLs and rejects traversal paths', () => {
    expect(isAllowedProductImageUrl('/uploads/products/photo.png')).toBe(true);
    expect(isAllowedProductImageUrl('/uploads/products/../secret')).toBe(false);
    expect(isAllowedProductImageUrl('javascript:alert(1)')).toBe(false);
  });

  test('allows only HTTP(S) external URLs', () => {
    expect(isAllowedExternalUrl('https://example.com/document.pdf')).toBe(true);
    expect(isAllowedExternalUrl('javascript:alert(1)')).toBe(false);
  });
});
