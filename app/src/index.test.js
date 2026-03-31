const request = require('supertest');
const { app, server } = require('./index');

afterAll((done) => {
  server.close(done);
});

describe('GET /', () => {
  it('should return running status', async () => {
    const res = await request(app).get('/');
    expect(res.statusCode).toBe(200);
    expect(res.body.status).toBe('running');
  });
});

describe('GET /health', () => {
  it('should return healthy', async () => {
    const res = await request(app).get('/health');
    expect(res.statusCode).toBe(200);
    expect(res.body.status).toBe('healthy');
  });
});

describe('GET /metrics', () => {
  it('should return prometheus metrics', async () => {
    const res = await request(app).get('/metrics');
    expect(res.statusCode).toBe(200);
    expect(res.text).toContain('nodejs_heap_used_bytes');
  });
});
