// Runs before every test file. Gives the JWT module a deterministic secret
// and keeps tests from reading a developer's real .env values.
process.env.JWT_SECRET = 'test-secret-that-is-long-enough-for-hs256-tests';
process.env.JWT_EXPIRES_IN = '1h';
process.env.FRONTEND_URL = 'http://localhost:3000';
process.env.OPENAI_API_KEY = '';
process.env.AI_TIMEOUT_MS = '1000';
