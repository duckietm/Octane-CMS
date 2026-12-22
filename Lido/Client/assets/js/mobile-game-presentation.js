const portrait = globalThis.matchMedia?.('(orientation: portrait)');
let activeGame = null;

export function presentMobileGame(shell) {
 if (!document.documentElement.classList.contains('hitty-touch-web')) return null;

 const host = document.createElement('div');
 host.className = 'hitty-mobile-game';
 const surface = document.createElement('div');
 surface.className = 'hitty-mobile-game-surface';
 shell.before(host);
 host.append(surface);
 surface.append(shell);
 activeGame = host;

 let requested = false;
 function enterFullscreen() {
  if (requested || document.fullscreenElement || !document.fullscreenEnabled ||
      !host.requestFullscreen || navigator.userActivation?.isActive === false) return;
  requested = true;
  host.requestFullscreen({ navigationUI: 'hide' }).then(() => {
   if (activeGame !== host || document.fullscreenElement !== host) return;
   const orientation = screen.orientation;
   const landscape = orientation?.type.startsWith('landscape') ? orientation.type : 'landscape-primary';
   return orientation?.lock?.(landscape);
  }).catch(() => {
   // The game surface keeps its landscape layout if the browser declines.
  });
 }

 // An opener reached through a message may need the first in-game gesture.
 host.addEventListener('click', enterFullscreen, true);
 enterFullscreen();

 return () => {
  host.removeEventListener('click', enterFullscreen, true);
  if (activeGame === host) activeGame = null;
  if (document.fullscreenElement === host) {
   screen.orientation?.unlock?.();
   document.exitFullscreen().catch(() => {});
  }
  host.remove();
 };
}

function isTurned(element) {
 return portrait?.matches && !!element.closest('.hitty-mobile-game-surface');
}

export function gameCanvasBounds(canvas) {
 const box = canvas.getBoundingClientRect();
 return isTurned(canvas) ? { width: box.height, height: box.width } : box;
}

export function gameCanvasPoint(canvas, clientX, clientY) {
 const box = canvas.getBoundingClientRect();
 return isTurned(canvas)
  ? [clientY - box.top, box.right - clientX]
  : [clientX - box.left, clientY - box.top];
}
