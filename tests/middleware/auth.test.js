jest.mock('../../src/models', () => ({
  User: { findByPk: jest.fn() }
}));

jest.mock('../../src/utils/auth', () => ({
  verifyToken: jest.fn(),
  areUserSessionsInvalidated: jest.fn(() => false)
}));

const { User } = require('../../src/models');
const { verifyToken } = require('../../src/utils/auth');
const { authenticate, optionalAuthenticate } = require('../../src/middleware/auth');

function makeResponse() {
  const res = {
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; }
  };
  return res;
}

function makeRequest(token = 'Bearer test-token') {
  return { header: jest.fn().mockReturnValue(token) };
}

describe('authentication middleware', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('rejects requests without a bearer token', async () => {
    const req = makeRequest(undefined);
    const res = makeResponse();
    const next = jest.fn();

    await authenticate(req, res, next);

    expect(res.statusCode).toBe(401);
    expect(next).not.toHaveBeenCalled();
  });

  test('attaches an active user when token version matches', async () => {
    const user = { id: 12, isActive: true, tokenVersion: 3, role: 'buyer' };
    verifyToken.mockReturnValue({ id: 12, tokenVersion: 3, sessionId: 'session-1' });
    User.findByPk.mockResolvedValue(user);
    const req = makeRequest();
    const res = makeResponse();
    const next = jest.fn();

    await authenticate(req, res, next);

    expect(req.user).toBe(user);
    expect(next).toHaveBeenCalledTimes(1);
  });

  test('rejects a token after its token version has been revoked', async () => {
    verifyToken.mockReturnValue({ id: 12, tokenVersion: 2, sessionId: 'session-1' });
    User.findByPk.mockResolvedValue({ id: 12, isActive: true, tokenVersion: 3 });
    const req = makeRequest();
    const res = makeResponse();
    const next = jest.fn();

    await authenticate(req, res, next);

    expect(res.statusCode).toBe(401);
    expect(res.body.message).toMatch(/revoked/i);
    expect(next).not.toHaveBeenCalled();
  });

  test('rejects deactivated accounts', async () => {
    verifyToken.mockReturnValue({ id: 12, tokenVersion: 0, sessionId: 'session-1' });
    User.findByPk.mockResolvedValue({ id: 12, isActive: false, tokenVersion: 0 });
    const req = makeRequest();
    const res = makeResponse();
    const next = jest.fn();

    await authenticate(req, res, next);

    expect(res.statusCode).toBe(403);
    expect(next).not.toHaveBeenCalled();
  });

  test('optional authentication ignores revoked tokens', async () => {
    verifyToken.mockReturnValue({ id: 12, tokenVersion: 1, sessionId: 'session-1' });
    User.findByPk.mockResolvedValue({ id: 12, isActive: true, tokenVersion: 2 });
    const req = makeRequest();
    const res = makeResponse();
    const next = jest.fn();

    await optionalAuthenticate(req, res, next);

    expect(req.user).toBeUndefined();
    expect(next).toHaveBeenCalledTimes(1);
  });
});
