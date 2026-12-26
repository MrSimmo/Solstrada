// Runs before the modules. If they cannot load or start (very old browser, blocked GPU), say so
// instead of leaving a loading bar for ever.
(function () {
  var shown = false;
  // `late` is for failures after the game has started, such as losing the GPU.
  window.__bootFail = function (message, late) {
    if (shown || (window.__booted && !late)) return;
    shown = true;
    var boot = document.getElementById('boot'), text = document.getElementById('boot-text');
    if (!boot || !text) return;
    boot.hidden = false;
    boot.className = 'failed';
    text.textContent = message;
  };
  var OLD = 'This browser cannot run Solstrada. It needs WebGL 2 or WebGPU: update the browser, or turn on hardware acceleration, then reload.';
  if (!('noModule' in HTMLScriptElement.prototype) || !window.WebAssembly || !window.DecompressionStream) window.__bootFail(OLD);
  window.__bootOld = OLD;
  window.addEventListener('error', function (e) {
    if (e.target && e.target.tagName === 'SCRIPT') window.__bootFail('Part of the game did not download. Check the connection and reload.');
  }, true);
})();
