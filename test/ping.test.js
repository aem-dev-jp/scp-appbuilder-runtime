/*
 * @license Apache-2.0
 */

const { main: ping } = require('../actions/ping/index.js');

describe('ping action', () => {
  test('returns statusCode, headers, and JSON string body (Web action shape)', () => {
    const res = ping();
    expect(res.statusCode).toBe(200);
    expect(res.headers['Content-Type']).toBe('application/json');
    expect(JSON.parse(res.body)).toEqual({ ok: true });
  });
});
