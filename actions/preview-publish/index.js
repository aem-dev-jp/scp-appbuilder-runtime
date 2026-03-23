/*
 * Adobe I/O Runtime: Preview → Publish via AEM Admin API（サーバー側）。
 * Sidekick パレットの ?orchestrator= から POST する想定。
 * @see https://www.aem.live/docs/admin.html
 */

const ADMIN = 'https://admin.hlx.page';

function sleep(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function adminPathSegments(webPath) {
  let p = (webPath || '/').trim();
  if (!p || p === '/') return 'index';
  if (p.startsWith('/')) p = p.slice(1);
  return p.split('/').filter(Boolean).map((s) => encodeURIComponent(s)).join('/');
}

/**
 * Web アクションの HTTP 応答。OpenWhisk では Content-Type: application/json のとき
 * `body` は有効な JSON の文字列である必要がある（adobeio-static 経由で検証エラーになることがある）。
 * @param {number} statusCode
 * @param {object} bodyObj
 */
function httpJsonResponse(statusCode, bodyObj) {
  return {
    statusCode: Number(statusCode),
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(bodyObj),
  };
}

function jsonSafeReturn(obj) {
  try {
    return JSON.parse(JSON.stringify(obj));
  } catch {
    return httpJsonResponse(500, { error: 'serialization_failed' });
  }
}

function getAuthHeaders(params) {
  const raw = params.ADMIN_API_AUTH_HEADER;
  if (!raw || String(raw).trim() === '') {
    throw new Error('ADMIN_API_AUTH_HEADER is not configured on the action');
  }
  const s = String(raw).trim();
  const authorization = s.startsWith('Bearer ') ? s : `Bearer ${s}`;
  return { Authorization: authorization };
}

async function resolveWebPathFromEditUrl(org, site, ref, editUrl, authHeaders, candidates = ['index'], index = 0) {
  if (!editUrl || index >= candidates.length) return null;
  const seg = candidates[index];
  const url = new URL(`${ADMIN}/status/${encodeURIComponent(org)}/${encodeURIComponent(site)}/${encodeURIComponent(ref)}/${seg}`);
  url.searchParams.set('editUrl', editUrl);
  const res = await fetch(url.toString(), { headers: authHeaders });
  if (res.ok) {
    const data = await res.json();
    if (data.webPath) return data.webPath;
    if (typeof data.resourcePath === 'string') {
      return data.resourcePath.replace(/\.md$/i, '') || '/';
    }
  }
  return resolveWebPathFromEditUrl(org, site, ref, editUrl, authHeaders, candidates, index + 1);
}

async function postPreview(org, site, ref, webPath, authHeaders, attempt = 0) {
  const seg = adminPathSegments(webPath);
  const url = `${ADMIN}/preview/${encodeURIComponent(org)}/${encodeURIComponent(site)}/${encodeURIComponent(ref)}/${seg}`;
  const res = await fetch(url, { method: 'POST', headers: authHeaders });
  if (res.status === 503 && attempt < 3) {
    await sleep(2000 * (attempt + 1));
    return postPreview(org, site, ref, webPath, authHeaders, attempt + 1);
  }
  return res;
}

async function waitForPreviewReady(org, site, ref, webPath, authHeaders, attempt = 0) {
  const maxAttempts = 18;
  if (attempt >= maxAttempts) {
    throw new Error('プレビューが規定時間内に完了しませんでした。');
  }
  await sleep(1500);
  const seg = adminPathSegments(webPath);
  const statusUrl = `${ADMIN}/status/${encodeURIComponent(org)}/${encodeURIComponent(site)}/${encodeURIComponent(ref)}/${seg}`;
  const res = await fetch(statusUrl, { headers: authHeaders });
  if (res.ok) {
    const data = await res.json();
    if (data.preview?.status === 200) return data;
  }
  return waitForPreviewReady(org, site, ref, webPath, authHeaders, attempt + 1);
}

async function postLive(org, site, ref, webPath, authHeaders) {
  const seg = adminPathSegments(webPath);
  const url = `${ADMIN}/live/${encodeURIComponent(org)}/${encodeURIComponent(site)}/${encodeURIComponent(ref)}/${seg}`;
  return fetch(url, { method: 'POST', headers: authHeaders });
}

function deriveLiveUrl(data, org, site, ref, webPath) {
  if (data.links?.live) return data.links.live;
  const wp = data.webPath || webPath;
  const path = typeof wp === 'string' && wp.startsWith('/') ? wp : `/${wp || ''}`;
  return `https://${ref}--${site}--${org}.aem.live${path === '//' ? '/' : path}`;
}

function tryParseJsonObject(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const direct = parseJsonStringToObject(raw);
  if (direct) return direct;
  // Adobe Runtime: __ow_body は JSON の場合 base64 になることがある（Creating Actions / HTTP context）
  try {
    const decoded = Buffer.from(raw, 'base64').toString('utf8');
    return parseJsonStringToObject(decoded);
  } catch {
    return null;
  }
}

function parseJsonStringToObject(s) {
  try {
    const o = JSON.parse(s);
    if (o && typeof o === 'object' && !Array.isArray(o)) return o;
  } catch {
    /* ignore */
  }
  return null;
}

/**
 * Web アクションではクエリが params 直下にマージされない場合、__ow_query にだけ載る。
 * @param {object} params
 * @returns {Record<string, string>}
 */
function queryParamsFromOw(params) {
  const raw = params.__ow_query;
  if (!raw || typeof raw !== 'string') return {};
  try {
    return Object.fromEntries(new URLSearchParams(raw));
  } catch {
    return {};
  }
}

/** クエリが __ow_query にしか無い環境向けに params 直下とマージして読む */
function getParam(params, name) {
  if (params && params[name] !== undefined && params[name] !== null && String(params[name]) !== '') {
    return String(params[name]);
  }
  const q = queryParamsFromOw(params);
  return q[name] ? String(q[name]) : '';
}

/** diag=1 時のみ返す安全なスナップショット（シークレット系キー名は列挙から除外） */
function diagParamsSnapshot(params) {
  const keys = Object.keys(params || {}).sort();
  const keysSafe = keys.filter((k) => !/(AUTH|SECRET|TOKEN|KEY|PASSWORD|CREDENTIAL)/i.test(k));
  const snap = {
    hasOwBody: Boolean(params.__ow_body),
    hasOwQuery: Boolean(params.__ow_query),
    owQueryLen: typeof params.__ow_query === 'string' ? params.__ow_query.length : 0,
    owBodyLen: typeof params.__ow_body === 'string' ? params.__ow_body.length : 0,
    keys: keysSafe.slice(0, 50),
  };
  if (params.__ow_method != null) snap.__ow_method = String(params.__ow_method);
  return snap;
}

/** 切り分け diag=2: スナップショット付き body */
function diagResponse(params, method, fmt) {
  return {
    ok: true,
    diag: true,
    format: fmt,
    method: String(method),
    received: diagParamsSnapshot(params),
  };
}

/**
 * JSON は __ow_body または body にあり得る。ゲートウェイが同一フィールドを params 直下にもマージする場合がある。
 * parse 結果が {} や不完全なとき、params から補完しないと org/site が欠けて 400 になる。
 * @param {object} params
 * @returns {object}
 */
function mergeRequestBody(params) {
  const fromJson = tryParseJsonObject(params.__ow_body) || tryParseJsonObject(params.body) || {};
  const q = queryParamsFromOw(params);
  return {
    org: fromJson.org || fromJson.owner || params.org || params.owner || q.org || q.owner,
    site: fromJson.site || fromJson.repo || params.site || params.repo || q.site || q.repo,
    ref: fromJson.ref || params.ref || q.ref,
    path: fromJson.path !== undefined ? fromJson.path : (params.path !== undefined ? params.path : q.path),
    referrer:
      fromJson.referrer !== undefined
        ? fromJson.referrer
        : params.referrer !== undefined
          ? params.referrer
          : q.referrer,
    secret:
      fromJson.secret !== undefined ? fromJson.secret : params.secret !== undefined ? params.secret : q.secret,
  };
}

/**
 * @param {object} params
 * @returns {Promise<object>}
 */
async function mainInner(params) {
  const method = (params.__ow_method || 'GET').toLowerCase();

  const diag = getParam(params, 'diag');
  if (diag === '1') {
    return httpJsonResponse(200, { ping: true });
  }
  if (diag === '2') {
    const fmt = getParam(params, 'format') || 'json';
    return httpJsonResponse(200, diagResponse(params, method, fmt));
  }

  const { Core } = require('@adobe/aio-sdk');
  const logger = Core.Logger('preview-publish');

  if (method === 'options') {
    return { statusCode: 204 };
  }

  if (method !== 'post') {
    return httpJsonResponse(405, { error: 'Method Not Allowed' });
  }

  const body = mergeRequestBody(params);

  const org = String(body.org || body.owner || '').trim();
  const site = String(body.site || body.repo || '').trim();
  const ref = body.ref || 'main';
  let webPath = (body.path || '/').trim() || '/';
  const referrer = body.referrer || '';

  const secretEnv = params.ORCHESTRATOR_SECRET;
  if (secretEnv && String(secretEnv).trim() !== '') {
    const h = params.__ow_headers || {};
    const headerSecret = h['x-orchestrator-secret'] || h['X-Orchestrator-Secret'];
    if (headerSecret !== secretEnv && body.secret !== secretEnv) {
      return httpJsonResponse(403, { error: 'Forbidden' });
    }
  }

  if (!org || !site) {
    return httpJsonResponse(400, { error: 'Missing org/owner or site/repo' });
  }

  let authHeaders;
  try {
    authHeaders = getAuthHeaders(params);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    logger.error(msg);
    return httpJsonResponse(500, { error: msg });
  }

  try {
    if (referrer && (webPath === '/' || webPath === '/index')) {
      const resolved = await resolveWebPathFromEditUrl(org, site, ref, referrer, authHeaders);
      if (resolved) {
        webPath = resolved.startsWith('/') ? resolved : `/${resolved}`;
      }
    }

    const previewRes = await postPreview(org, site, ref, webPath, authHeaders);
    if (!previewRes.ok) {
      const errText = await previewRes.text();
      throw new Error(errText || `プレビュー失敗 (${previewRes.status})`);
    }

    await waitForPreviewReady(org, site, ref, webPath, authHeaders);

    const liveRes = await postLive(org, site, ref, webPath, authHeaders);
    if (!liveRes.ok) {
      const errText = await liveRes.text();
      throw new Error(errText || `公開失敗 (${liveRes.status})`);
    }

    const liveData = await liveRes.json();
    const liveUrl = deriveLiveUrl(liveData, org, site, ref, webPath);
    return httpJsonResponse(200, { liveUrl });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    logger.error(msg);
    return httpJsonResponse(500, { error: msg });
  }
}

async function main(params) {
  try {
    return jsonSafeReturn(await mainInner(params));
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return jsonSafeReturn(httpJsonResponse(500, { error: msg }));
  }
}

exports.main = main;
