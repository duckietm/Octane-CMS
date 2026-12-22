import { N as Nitro, a as Configuration, k as AvatarScale, l as AvatarSet, i as TextureUtils } from '../nitro-renderer.edf40803.js';

const params = new URLSearchParams(location.hash.slice(1));
let items = [], requestToken = 0, rendererReady = false;
try { items = JSON.parse(decodeURIComponent(params.get('items') || '[]')); } catch {}
const send = value => window.ReactNativeWebView?.postMessage(JSON.stringify(value));
async function render(item, token) {
  let avatar, sprite;
  try {
    for (let attempt = 0; attempt < 80; attempt++) {
      if (token !== requestToken) return;
      avatar = Nitro.instance.avatar.createAvatarImage(item.look, AvatarScale.LARGE, null, { resetFigure() {}, dispose() {}, disposed: false });
      if (avatar && !avatar.isPlaceholder()) break;
      avatar?.dispose(); avatar = null;
      await new Promise(resolve => setTimeout(resolve, 125));
    }
    if (!avatar) throw new Error('placeholder');
    avatar.setDirection(AvatarSet.FULL, 3);
    avatar.initActionAppends(); avatar.appendAction('posture', 'std'); avatar.endActionAppends();
    sprite = avatar.getImageAsSprite(AvatarSet.FULL);
    if (!sprite) throw new Error('empty');
    const url = await TextureUtils.generateImageUrl(sprite);
    if (token === requestToken) send({ type: 'thumbnail', id: item.id, url });
  } catch { send({ type: 'thumbnail-error', id: item.id }); }
  finally {
    if (sprite) { for (const layer of sprite.children) layer.removeChildren?.(); sprite.destroy({ children: true }); }
    avatar?.dispose();
  }
}
async function processItems(nextItems) {
  if (!rendererReady || !Array.isArray(nextItems) || !nextItems.length || nextItems.length > 500) return;
  const token = ++requestToken;
  let cursor = 0;
  const worker = async () => {
    while (token === requestToken && cursor < nextItems.length) await render(nextItems[cursor++], token);
  };
  await Promise.all(Array.from({ length: Math.min(6, nextItems.length) }, worker));
  if (token === requestToken) send({ type: 'complete' });
}
function receive(event) {
  let message = event.data;
  try { if (typeof message === 'string') message = JSON.parse(message); } catch { return; }
  if (message?.type !== 'hitty:thumbnail-items') return;
  items = message.items;
  processItems(items);
}
window.addEventListener('message', receive);
document.addEventListener('message', receive);
async function boot() {
  const response = await fetch('/renderer-config.json'); const config = await response.json();
  for (const key of Object.keys(config)) if (typeof config[key] === 'string') config[key] = config[key].replaceAll('127.0.0.1', location.hostname);
  Configuration.parseConfiguration(config, true); Nitro.bootstrap();
  let started = false;
  Nitro.instance.avatar.events.addEventListener('AVATAR_RENDER_READY', () => {
    if (started) return; started = true; rendererReady = true;
    send({ type: 'grid-ready' });
    if (items.length) processItems(items);
  });
  Nitro.instance.avatar.init();
}
boot().catch(() => send({ type: 'failed' }));
