/** Canvas atlas player. Draw normal and additive layers separately. */
export class WowVfxPlayer {
    static async load(url) {
        const response = await fetch(url);
        if (!response.ok) throw new Error(`No se pudo cargar ${url}`);
        const effect = await response.json();
        if (effect.format !== 'hitty-vfx-atlas-v1') throw new Error('Formato de efecto desconocido');
        const base = new URL(url, location.href);
        const directions = await Promise.all(effect.directions.map(async direction => ({
            ...direction,
            layers: await Promise.all(direction.layers.map(async layer => {
                let img;
                for (let attempt = 0; attempt < 3; attempt++) {
                    img = new Image();
                    const url = new URL(layer.image, base);
                    // A failed/partial image cache must not disable a spell for the whole session.
                    if (attempt) url.searchParams.set('hittyRetry', String(attempt));
                    img.src = url.href;
                    try { await img.decode(); break; }
                    catch (error) { if (attempt === 2) throw error; }
                }
                return {...layer, img};
            }))
        })));
        return new WowVfxPlayer(effect, directions);
    }
    constructor(effect, directions) { this.effect = effect; this.directions = directions; }
    draw(ctx, elapsedMs, {direction = 0, x = 0, y = 0, scale = 1, repeat = this.effect.loop} = {}) {
        const effect = this.effect;
        if (!repeat && elapsedMs >= effect.duration_ms) return false;
        const time = Math.max(0, elapsedMs) % effect.duration_ms;
        const frame = Math.min(effect.frame_count - 1, Math.floor(time / effect.duration_ms * effect.frame_count));
        const facing = this.directions[direction % this.directions.length];
        const [w, h] = effect.frame_size;
        ctx.save();
        for (const layer of facing.layers) {
            ctx.globalCompositeOperation = layer.blend === 'add' ? 'lighter' : 'source-over';
            ctx.drawImage(layer.img, frame % effect.columns * w, Math.floor(frame / effect.columns) * h,
                w, h, x - facing.anchor[0] * w * scale, y - facing.anchor[1] * h * scale, w * scale, h * scale);
        }
        ctx.restore();
        return true;
    }
}
