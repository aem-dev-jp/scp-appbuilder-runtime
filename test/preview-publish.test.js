/*
 * @license Apache-2.0
 */

const { main } = require('../actions/preview-publish/index.js');

/** @param {object} res */
function bodyJson(res) {
  if (typeof res.body === 'string') {
    return JSON.parse(res.body);
  }
  return res.body;
}

describe('preview-publish action', () => {
  test('OPTIONS returns 204', async () => {
    const res = await main({ __ow_method: 'options' });
    expect(res).toEqual({ statusCode: 204 });
  });

  test('GET returns Method Not Allowed', async () => {
    const res = await main({ __ow_method: 'get' });
    expect(res.statusCode).toBe(405);
    expect(bodyJson(res).error).toBe('Method Not Allowed');
  });

  test('diag=1 returns ping in body', async () => {
    const res = await main({
      __ow_method: 'get',
      diag: '1',
      __ow_query: 'diag=1',
    });
    expect(res.statusCode).toBe(200);
    expect(bodyJson(res).ping).toBe(true);
  });

  test('diag=2 returns snapshot in body', async () => {
    const res = await main({
      __ow_method: 'get',
      diag: '2',
      format: 'json',
      __ow_query: 'diag=2&format=json',
    });
    expect(res.statusCode).toBe(200);
    const b = bodyJson(res);
    expect(b.ok).toBe(true);
    expect(b.diag).toBe(true);
    expect(b.received.keys).toBeDefined();
  });

  test('POST resolves org/site from __ow_query (not only params.org)', async () => {
    const res = await main({
      __ow_method: 'post',
      __ow_query: 'org=testorg&site=testrepo&ref=main',
    });
    expect(res.statusCode).toBe(500);
    expect(bodyJson(res).error).toMatch(/ADMIN_API_AUTH_HEADER/);
  });

  test('POST parses base64-encoded JSON __ow_body per Runtime HTTP context', async () => {
    const payload = JSON.stringify({ org: 'o', site: 's', ref: 'main' });
    const res = await main({
      __ow_method: 'post',
      __ow_body: Buffer.from(payload, 'utf8').toString('base64'),
    });
    expect(res.statusCode).toBe(500);
    expect(bodyJson(res).error).toMatch(/ADMIN_API_AUTH_HEADER/);
  });
});
