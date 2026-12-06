process.env.NODE_ENV = 'test';
process.env.ACCESS_SECRET_KEY = 'test-access-secret';
process.env.REFRESH_SECRET_KEY = 'test-refresh-secret';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const validateRequest = require('../backend/helpers/validate');

let jwt = null;
let authenticateAccessToken = null;
let isPasswordMatch = null;
let hasNpmDeps = true;

try {
    jwt = require('jsonwebtoken');
    authenticateAccessToken = require('../backend/helpers/auth-middleware');
    ({ isPasswordMatch } = require('../backend/endpoints/auth-endpoints'));
} catch {
    hasNpmDeps = false;
}

function createMockRes() {
    return {
        statusCode: 200,
        body: null,
        status(code) {
            this.statusCode = code;
            return this;
        },
        json(payload) {
            this.body = payload;
            return this;
        },
    };
}

describe('validateRequest middleware', () => {
    it('passes valid create payload', () => {
        const req = { body: { name: 'Іван', amount: 250 }, params: {} };
        const res = createMockRes();
        let nextCalled = false;

        validateRequest(req, res, () => {
            nextCalled = true;
        });

        assert.equal(nextCalled, true);
    });

    it('allows amount = 0 on update', () => {
        const req = {
            body: { name: 'Іван', amount: 0 },
            params: { id: 'a'.repeat(24) },
        };
        const res = createMockRes();
        let nextCalled = false;

        validateRequest(req, res, () => {
            nextCalled = true;
        });

        assert.equal(nextCalled, true);
    });

    it('rejects empty or whitespace-only name', () => {
        const req = { body: { name: '   ', amount: 100 }, params: {} };
        const res = createMockRes();
        let nextCalled = false;

        validateRequest(req, res, () => {
            nextCalled = true;
        });

        assert.equal(nextCalled, false);
        assert.equal(res.statusCode, 400);
    });

    it('rejects negative amount', () => {
        const req = { body: { name: 'Іван', amount: -5 }, params: {} };
        const res = createMockRes();
        let nextCalled = false;

        validateRequest(req, res, () => {
            nextCalled = true;
        });

        assert.equal(nextCalled, false);
        assert.equal(res.statusCode, 400);
    });

    it('rejects invalid id length', () => {
        const req = { body: { name: 'Іван', amount: 100 }, params: { id: 'short' } };
        const res = createMockRes();
        let nextCalled = false;

        validateRequest(req, res, () => {
            nextCalled = true;
        });

        assert.equal(nextCalled, false);
        assert.equal(res.statusCode, 400);
    });
});

describe('authenticateAccessToken middleware', { skip: !hasNpmDeps ? 'node_modules not installed' : false }, () => {
    it('returns 401 when authorization header is missing', () => {
        const req = { headers: {} };
        const res = createMockRes();
        let nextCalled = false;

        authenticateAccessToken(req, res, () => {
            nextCalled = true;
        });

        assert.equal(nextCalled, false);
        assert.equal(res.statusCode, 401);
    });

    it('returns 401 when token is invalid', () => {
        const req = { headers: { authorization: 'Bearer invalid.token.here' } };
        const res = createMockRes();
        let nextCalled = false;

        authenticateAccessToken(req, res, () => {
            nextCalled = true;
        });

        assert.equal(nextCalled, false);
        assert.equal(res.statusCode, 401);
    });

    it('calls next() for valid JWT token', () => {
        const token = jwt.sign({ role: 'admin' }, process.env.ACCESS_SECRET_KEY, { expiresIn: '5m' });
        const req = { headers: { authorization: `Bearer ${token}` } };
        const res = createMockRes();
        let nextCalled = false;

        authenticateAccessToken(req, res, () => {
            nextCalled = true;
        });

        assert.equal(nextCalled, true);
        assert.equal(req.user.role, 'admin');
    });
});

describe('isPasswordMatch helper', { skip: !hasNpmDeps ? 'node_modules not installed' : false }, () => {
    it('returns true for matching passwords', () => {
        assert.equal(isPasswordMatch('secret123', 'secret123'), true);
    });

    it('returns false for mismatched passwords', () => {
        assert.equal(isPasswordMatch('secret123', 'secret124'), false);
        assert.equal(isPasswordMatch('short', 'much-longer-password'), false);
    });

    it('returns false for empty or non-string inputs', () => {
        assert.equal(isPasswordMatch('', ''), false);
        assert.equal(isPasswordMatch(undefined, 'secret'), false);
        assert.equal(isPasswordMatch('secret', undefined), false);
    });
});
