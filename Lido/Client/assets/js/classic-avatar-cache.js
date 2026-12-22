// Use the same renderer instance as the classic client, never a second game build.
import { N as Nitro, k as AvatarScale, l as AvatarSet, i as TextureUtils } from '../nitro-renderer.edf40803.js';

const cms = new URL(location.href);
cms.port = location.port === '8081' ? '8080' : location.port;
cms.hostname = cms.hostname.replace(/^nitro\./i, '');
const pending = new Set();

async function renderHead(look) {
    if (pending.has(look)) return;
    pending.add(look);
    let avatar;
    let sprite;
    try {
        let incomplete = false;
        avatar = Nitro.instance.avatar.createAvatarImage(look, AvatarScale.LARGE, null, {
            resetFigure: () => { incomplete = true; }, dispose: null, disposed: false,
        });
        if (!avatar || avatar.isPlaceholder()) return;
        avatar.setDirection(AvatarSet.HEAD, 3);
        sprite = avatar.getImageAsSprite(AvatarSet.HEAD);
        if (!sprite || incomplete) return;
        const image = await TextureUtils.generateImageUrl(sprite);
        if (typeof image !== 'string' || !image.startsWith('data:image/png;base64,')) return;
        await fetch(new URL('/mobile/avatar-cache', cms), {
            method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ look, image, headOnly: true }),
        });
    } finally {
        sprite?.destroy({ children: true });
        avatar?.dispose();
        pending.delete(look);
    }
}

let polling = false;
async function refreshHeads() {
    if (polling || !Nitro.instance?.isReady) return;
    polling = true;
    try {
        const response = await fetch(new URL('/mobile/avatar-pending', cms), { credentials: 'include', cache: 'no-store' });
        if (!response.ok) return;
        const data = await response.json();
        for (const look of Array.isArray(data.figures) ? data.figures : []) {
            if (typeof look === 'string') await renderHead(look);
        }
    } catch {
        // Pending figures remain queued on the server for the next attempt.
    } finally { polling = false; }
}
const timer = setInterval(refreshHeads, 4000);
window.addEventListener('pagehide', () => clearInterval(timer), { once: true });
