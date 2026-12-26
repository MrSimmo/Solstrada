// Service worker registration, install prompt and update notice. Everything here is optional:
// the game runs without it, and never waits for the network.
export function registerPWA(ui) {
  const install = document.getElementById('b-install'); let prompt = null;
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); prompt = e; install.hidden = false; });
  addEventListener('appinstalled', () => { install.hidden = true; });
  install.addEventListener('click', async () => { if (!prompt) return; prompt.prompt(); await prompt.userChoice.catch(() => {}); prompt = null; install.hidden = true; });
  // Ask the browser not to evict the saved game when space runs low.
  navigator.storage?.persist?.().catch(() => {});
  if (!('serviceWorker' in navigator)) return;
  let had = !!navigator.serviceWorker.controller, accepted = false, reloading = false;
  navigator.serviceWorker.register(new URL('../../sw.js', import.meta.url), { updateViaCache: 'none' }).then((reg) => {
    if (!reg) return;
    const offer = (w) => { ui.updateReady = true; ui.showUpdate(); document.getElementById('b-update').onclick = () => { accepted = true; w.postMessage('activate'); }; };
    if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
    reg.addEventListener('updatefound', () => { const w = reg.installing; w?.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) offer(w); }); });
  }).catch((e) => console.warn('Offline mode unavailable:', e.message));
  // A new version took over, from here or from another tab. Restart into it, but never mid-drive.
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloading) return; if (!had && !accepted) { had = true; return; } // the first worker taking control is not an update
    reloading = true; const idle = () => { if (accepted || ui.screen === 'title') location.reload(); else setTimeout(idle, 1000); }; idle();
  });
}
