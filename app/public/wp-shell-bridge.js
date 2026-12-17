// =============================================================================
// WEIGHT PRO native shell bridge (Android WebView helper).
// =============================================================================
// Loaded via a relative <script> tag injected into every exported page next to
// wp-ai-bridge.js. It does three things, all optional and failure-safe:
//
// 1. Back navigation: the app is a SPA that uses replaceState, so the WebView
//    history never grows and the hardware back button exits the app. We watch
//    the persisted current-page key and push a history entry per navigation;
//    on popstate we move the in-app store back and reload.
// 2. Downloads: blob: downloads (XLSX export) are invisible to the WebView
//    DownloadListener, so we intercept them, base64-encode the blob and hand
//    it to the native WeightProNative.saveFile bridge, which writes it to the
//    device Downloads folder.
// 3. Nothing else. No network calls, no keys, no logging of user data.
//
// This file never stores or transmits user data anywhere.
// =============================================================================
(function () {
  'use strict';
  if (typeof window === 'undefined') return;

  var PAGE_KEY = 'healthtracker_currentPage';
  var HISTORY_KEY = 'healthtracker_navigationHistory';
  var native = null;
  try {
    native = window.WeightProNative || null;
  } catch (e) { native = null; }

  // ------------------------------------------------------------------
  // 1. Back navigation support
  // ------------------------------------------------------------------
  var lastPage = null;
  try { lastPage = localStorage.getItem(PAGE_KEY); } catch (e) { /* no storage */ }

  setInterval(function () {
    try {
      var page = localStorage.getItem(PAGE_KEY);
      if (page && page !== lastPage) {
        lastPage = page;
        // Push a shell history entry so the hardware back button can unwind
        // in-app navigation instead of closing the app.
        window.history.pushState({ wpPage: page }, '', window.location.href);
      }
    } catch (e) { /* ignore */ }
  }, 400);

  window.addEventListener('popstate', function () {
    try {
      var raw = localStorage.getItem(HISTORY_KEY);
      var stack = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(stack) || stack.length === 0) {
        // No in-app history left: let the WebView fall through (may close).
        return;
      }
      var previous = stack.pop();
      localStorage.setItem(HISTORY_KEY, JSON.stringify(stack));
      localStorage.setItem(PAGE_KEY, previous);
      lastPage = previous;
      // The store re-reads these keys on load, so a reload lands on the
      // previous screen. The app only reads navigation state at boot.
      window.location.reload();
    } catch (e) { /* ignore */ }
  });

  // ------------------------------------------------------------------
  // 2. Blob download -> native file save
  // ------------------------------------------------------------------
  function saveBlob(blob, filename) {
    if (!native || typeof native.saveFile !== 'function') return false;
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var dataUrl = String(reader.result || '');
        var idx = dataUrl.indexOf(',');
        if (idx < 0) return;
        var b64 = dataUrl.slice(idx + 1);
        if (b64.length >= 40 * 1024 * 1024) return; // keep native side safe
        native.saveFile(filename, b64, blob.type || 'application/octet-stream');
      } catch (e) { /* ignore */ }
    };
    reader.onerror = function () { /* ignore */ };
    reader.readAsDataURL(blob);
    return true;
  }

  document.addEventListener('click', function (ev) {
    if (!native) return;
    try {
      var el = ev.target;
      while (el && el !== document.body) {
        if (el.tagName === 'A' && typeof el.getAttribute === 'function') {
          var href = el.getAttribute('href') || '';
          if (href.indexOf('blob:') === 0) {
            var name = el.getAttribute('download') ||
              ('weightpro-export-' + new Date().toISOString().slice(0, 10) + '.xlsx');
            ev.preventDefault();
            ev.stopPropagation();
            fetch(href).then(function (res) { return res.blob(); }).then(function (blob) {
              if (!saveBlob(blob, name)) {
                // Native bridge missing — fall back to the normal click flow.
                window.location.href = href;
              }
            }).catch(function () { /* ignore */ });
            return;
          }
        }
        el = el.parentElement;
      }
    } catch (e) { /* ignore */ }
  }, true);
})();
