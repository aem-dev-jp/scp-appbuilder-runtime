/******/ (() => { // webpackBootstrap
var __webpack_exports__ = {};
// This entry needs to be wrapped in an IIFE because it uses a non-standard name for the exports (exports).
(() => {
var exports = __webpack_exports__;
/*
 * デプロイ／.json 応答の切り分け用（依存ゼロ・同期）。
 * OpenWhisk: Content-Type が application/json のとき body は JSON 文字列（オブジェクトのままだとゲートウェイ検証で失敗することがある）。
 * @see https://github.com/apache/openwhisk/blob/master/docs/webactions.md
 */
function main() {
  return {
    statusCode: 200,
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ ok: true }),
  };
}

exports.main = main;

})();

module.exports = __webpack_exports__;
/******/ })()
;