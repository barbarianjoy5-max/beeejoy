/** 設定画面と同じ端末のテーマを初回準備ページへ反映する。 */
(() => {
  const apply = value => { document.documentElement.dataset.grabitTheme = value === 'dark' ? 'dark' : 'light'; };
  if (typeof chrome === 'undefined' || !chrome.storage?.local) return;
  let changed = false;
  chrome.storage.onChanged.addListener((changes, area) => { if (area === 'local' && changes.grabitUiTheme) { changed = true; apply(changes.grabitUiTheme.newValue); } });
  chrome.storage.local.get('grabitUiTheme', values => { if (!chrome.runtime.lastError && !changed) apply(values.grabitUiTheme); });
})();
