/*
 * 最小のプレースホルダ UI（本番利用は Sidekick の ?orchestrator= Web アクション）。
 */
import './index.css';

const root = document.getElementById('root');
if (root) {
  root.innerHTML = [
    '<h1>singleactionpublish</h1>',
    '<p>Preview &amp; Publish は AEM Admin API を呼び出す Runtime Web Action <code>preview-publish</code> として提供されます。</p>',
    '<p>Sidekick の <code>tools/sidekick/preview-publish.html?orchestrator=&lt;このアクションの URL&gt;</code> から利用してください。</p>',
  ].join('');
}
