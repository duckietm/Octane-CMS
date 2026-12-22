import { N as Nitro, a as Configuration, k as AvatarScale, l as AvatarSet, i as TextureUtils } from '../nitro-renderer.edf40803.js';

let look = new URLSearchParams(location.hash.slice(1)).get('look') || '';
const initialEffect = Number(new URLSearchParams(location.hash.slice(1)).get('effect')) || 0;
const stage = document.getElementById('stage');
const image = document.getElementById('avatar');
const status = document.getElementById('status');
let avatar, direction = 3, dance = '0', effect = initialEffect, effectRetries = 0, posture = 'std', expression = '', sign = '', dirty = true, rendering = false, disposed = false;
let renderRevision = 0, pendingRebuild = false, pendingThumbnailItems = null, rebuildToken = 0, thumbnailToken = 0, thumbnailRendering = false;
const thumbnailCache = new Map();
const rawFigureLibraries = new Map();
let rawFigureMapPromise = null;
const thumbnailDirections = [2, 6, 0, 4, 3, 1, 7, 5];
const thumbnailActions = ['std', 'wav', 'sit', 'wlk'];
const thumbnailDrawOrder = [
  'li', 'lh', 'ls', 'lc', 'bd', 'sh', 'lg', 'ch', 'ca', 'cc', 'cp', 'wa',
  'rh', 'rs', 'rc', 'hd', 'fc', 'ey', 'hr', 'hrb', 'fa', 'ea', 'ha', 'he',
  'ri', 'pt', 'ptl', 'ptr', 'mc', 'mcl', 'mcr',
];
let timer, loadingTimer;
let effectLoadToken = 0;
const cleanCanvas = document.createElement('canvas');
const cleanContext = cleanCanvas.getContext('2d', { willReadFrequently: true });
async function cleanAtlasEdge(url, additiveFrame = null) {
  const frame = new Image(); frame.src = url; await frame.decode();
  cleanCanvas.width = frame.naturalWidth; cleanCanvas.height = frame.naturalHeight;
  cleanContext.clearRect(0, 0, cleanCanvas.width, cleanCanvas.height);
  cleanContext.drawImage(frame, 0, 0);
  const { width, height } = cleanCanvas;
  const imageData = cleanContext.getImageData(0, 0, width, height);
  const pixels = imageData.data;
  if (additiveFrame?.canvas) {
    const baseContext = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    baseContext.canvas.width = width; baseContext.canvas.height = height;
    baseContext.drawImage(additiveFrame.canvas, additiveFrame.x, additiveFrame.y);
    const basePixels = baseContext.getImageData(0, 0, width, height).data;
    // ADD sprites are authored over the opaque room canvas. On a transparent
    // preview their black source pixels become a black rectangle/circle. Keep
    // the emitted light, but make zero-light pixels transparent outside the
    // regular avatar exactly as the room background would behave.
    for (let i = 0; i < pixels.length; i += 4) {
      if (basePixels[i + 3] > 8) continue;
      const light = Math.max(pixels[i], pixels[i + 1], pixels[i + 2]);
      if (light <= 12) pixels[i + 3] = 0;
      else pixels[i + 3] = Math.min(pixels[i + 3], light);
    }
    cleanContext.putImageData(imageData, 0, 0);
  }
  const alpha = (x, y) => y < 0 || y >= height ? 0 : pixels[(y * width + x) * 4 + 3];
  // A mirrored atlas part leaks a short isolated black column at the outer edge.
  // Remove only that detached column; never crop the figure or accessories.
  for (const x of [0, width - 1]) {
    const neighbor = x === 0 ? 1 : width - 2;
    for (let y = 0; y < height; y++) {
      const start = y;
      while (y < height && alpha(x, y) > 240 && alpha(neighbor, y) === 0) {
        const i = (y * width + x) * 4;
        if (pixels[i] + pixels[i + 1] + pixels[i + 2] > 15) break;
        y++;
      }
      const length = y - start;
      if (length >= 2 && length <= 8 && alpha(x, start - 1) === 0 && alpha(x, y) === 0) cleanContext.clearRect(x, start, 1, length);
    }
  }
  // Some side-facing gestures leave a detached one-pixel grey guide below an
  // animated limb. Remove only isolated vertical runs surrounded by transparency.
  for (let x = 1; x < width - 1; x++) {
    for (let y = 1; y < height - 1; y++) {
      const start = y;
      while (y < height - 1) {
        const i = (y * width + x) * 4;
        const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2], a = pixels[i + 3];
        const grey = a > 40 && Math.max(r, g, b) - Math.min(r, g, b) <= 12 && r >= 55 && r <= 225;
        if (!grey || alpha(x - 1, y) > 20 || alpha(x + 1, y) > 20) break;
        y++;
      }
      const length = y - start;
      if (length >= 2 && length <= 48 && alpha(x, start - 1) < 20 && alpha(x, y) < 20) {
        cleanContext.clearRect(x, start, 1, length);
      }
    }
  }
  return cleanCanvas.toDataURL('image/png');
}
function createAvatarComposition() {
  const seed = avatar.getImageAsSprite(AvatarSet.FULL);
  if (!seed) return null;

  const canvas = seed.children?.[0];
  const SpriteClass = canvas?.constructor;
  const ContainerClass = seed.constructor;
  const bodyTexture = avatar.getImage?.(AvatarSet.FULL, false, 1, false);
  if (!SpriteClass || !bodyTexture) { seed.destroy({ children: true }); return null; }
  const body = new SpriteClass(bodyTexture);
  const bodyWidth = bodyTexture.width || canvas?.width || seed.width || 0;
  const bodyHeight = bodyTexture.height || canvas?.height || seed.height || 0;
  const canvasOffsets = avatar.getCanvasOffsets?.() || [0, 0, 0];
  const root = new ContainerClass();
  const renderScale = avatar.getScale?.() === AvatarScale.LARGE ? 64 : 32;
  const visuals = [];
  let hasAdditiveLayer = false;

  // These are the exact offsets used by AvatarVisualization in the room client.
  // The positioning scale is 64/32, not the rendered texture width (often 90).
  body.x = (-bodyWidth / 2) + (canvasOffsets[0] || 0);
  body.y = -bodyHeight + (renderScale / 4) + (canvasOffsets[1] || 0);
  visuals.push({ node: body, depth: canvasOffsets[2] || 0 });
  const avatarDirection = avatar.getDirection?.() ?? direction;
  const avatarScale = avatar.getScale?.() ?? AvatarScale.LARGE;
  const spriteCount = (avatar.getSprites?.().length || 0) + 2;
  for (const spriteData of avatar.getSprites?.() || []) {
    if (!spriteData) continue;

    const layerData = avatar.getLayerData?.(spriteData);
    if (spriteData.id === 'avatar') {
      let offsetX = spriteData.getDirectionOffsetX?.(avatarDirection) || 0;
      let offsetY = spriteData.getDirectionOffsetY?.(avatarDirection) || 0;
      if (layerData) { offsetX += layerData.dx || 0; offsetY += layerData.dy || 0; }
      if (renderScale < 48) { offsetX /= 2; offsetY /= 2; }
      body.x += offsetX; body.y += offsetY;
      continue;
    }
    let frame = layerData?.animationFrame || 0;
    let offsetX = spriteData.getDirectionOffsetX?.(avatarDirection) || 0;
    let offsetY = spriteData.getDirectionOffsetY?.(avatarDirection) || 0;
    const offsetZ = spriteData.getDirectionOffsetZ?.(avatarDirection) || 0;
    let assetDirection = spriteData.hasDirections ? avatarDirection : 0;
    if (layerData) {
      offsetX += layerData.dx || 0;
      offsetY += layerData.dy || 0;
      assetDirection += layerData.dd || 0;
    }
    if (renderScale < 48) {
      offsetX /= 2;
      offsetY /= 2;
    }
    assetDirection = ((assetDirection % 8) + 8) % 8;

    const asset = avatar.getAsset?.(`${avatarScale}_${spriteData.member}_${assetDirection}_${frame}`);
    if (!asset?.texture) continue;
    const layer = new SpriteClass(asset.texture);
    layer.x = asset.offsetX - (renderScale / 2) + offsetX;
    layer.y = asset.offsetY + offsetY;
    layer.scale.x = asset.flipH ? -1 : 1;
    layer.scale.y = asset.flipV ? -1 : 1;
    // Pixi's numeric blend modes are NORMAL=0 and ADD=1 in this renderer.
    layer.blendMode = spriteData.ink === 33 ? 1 : 0;
    hasAdditiveLayer ||= spriteData.ink === 33;
    visuals.push({ node: layer, depth: -(0.001 * spriteCount * offsetZ) });
  }

  // RoomObjectSpriteVisualization sorts descending depth before rendering;
  // preserve that order so rear layers stay behind the avatar.
  visuals.sort((a, b) => b.depth - a.depth);
  for (const visual of visuals) root.addChild(visual.node);
  const bounds = root.getLocalBounds();
  const baseCanvas = hasAdditiveLayer ? TextureUtils.generateCanvas(bodyTexture) : null;
  seed.destroy({ children: true });
  return {
    additiveFrame: baseCanvas ? { canvas: baseCanvas, x: Math.round(body.x - bounds.x), y: Math.round(body.y - bounds.y) } : null,
    bodyTexture,
    sprite: root,
  };
}
const started = Date.now();
const cachedFrameKey = 'hitty-avatar-preview-v3:' + look + ':' + initialEffect;
let savedFrame = false, readyPosted = false;
try {
  const cached = localStorage.getItem(cachedFrameKey);
  if (cached?.startsWith('data:image/png;base64,')) {
    image.src = cached;
    image.hidden = false;
    status.hidden = true;
    window.ReactNativeWebView?.postMessage('avatar-ready'); readyPosted = true;
  }
} catch {}
function fail() { status.hidden = false; status.textContent = 'No se pudo cargar el avatar. Toca para reintentar.'; status.onclick = () => location.reload(); }
function actions() {
  if (!avatar) return;
  try {
    avatar.setDirection(AvatarSet.FULL, direction);
    avatar.initActionAppends();
    avatar.appendAction('posture', posture);
    if (dance !== '0') avatar.appendAction('dance', dance);
    if (expression) avatar.appendAction(expression);
    if (sign) avatar.appendAction('sign', sign);
    // Full-body effects can cover the figure entirely. Keep the selected effect,
    // but yield while the user is performing an action so that it stays visible.
    if (effect > 0 && dance === '0' && !expression && !sign && posture === 'std') avatar.appendAction('fx', effect);
    avatar.endActionAppends();
  } catch {
    try { avatar.initActionAppends(); avatar.appendAction('posture', posture); avatar.endActionAppends(); } catch {}
    // appendAction starts loading an effect library asynchronously. Do not
    // discard the selected enable on that first miss; retry while the .nitro
    // file is being decoded and report failure only after a bounded window.
    if (effect > 0 && effectRetries++ < 20) setTimeout(actions, 350);
    else if (effect > 0) window.ReactNativeWebView?.postMessage('avatar-effect-unavailable');
  }
  renderRevision++;
  dirty = true;
}
function rotate(delta) { direction = (direction + delta + 8) % 8; actions(); }
function applyEffectWhenReady(selectedEffect) {
  if (!selectedEffect) return;
  const token = ++effectLoadToken;
  const startedWaiting = Date.now();
  const check = () => {
    if (disposed || token !== effectLoadToken || effect !== selectedEffect) return;
    const manager = Nitro.instance?.avatar?._effectAssetDownloadManager;
    if (manager?.isAvatarEffectReady?.(selectedEffect)) {
      // The first append starts the download. Once Nitro reports the library as
      // decoded, append the action again so the existing avatar resolves its
      // new aliases. This mirrors the room-client enable flow without rebuilding.
      avatar?.forceActionUpdate?.();
      actions();
      // Images created before the alias collection was refreshed keep the old
      // body-part cache. Replace it once, only after the requested library is
      // actually ready (never on arbitrary timers).
      rebuildAvatar();
      return;
    }
    if (Date.now() - startedWaiting < 15000) setTimeout(check, 120);
    else window.ReactNativeWebView?.postMessage('avatar-effect-unavailable');
  };
  setTimeout(check, 0);
}
function rebuildAvatar() {
  const token = ++rebuildToken;
  tryRebuildAvatar(token, 0);
}
function tryRebuildAvatar(token, attempt) {
  if (token !== rebuildToken) return;
  if (!Nitro.instance?.avatar || disposed) return;
  if (rendering) { pendingRebuild = true; return; }
  try {
    const candidate = Nitro.instance.avatar.createAvatarImage(look, AvatarScale.LARGE, null, { resetFigure() {}, dispose() {}, disposed: false });
    if (!candidate || candidate.isPlaceholder()) {
      candidate?.dispose();
      if (attempt < 250) setTimeout(() => tryRebuildAvatar(token, attempt + 1), 60);
      else window.ReactNativeWebView?.postMessage('avatar-look-unavailable');
      return;
    }
    const previous = avatar;
    avatar = candidate;
    actions();
    previous?.dispose();
  } catch {}
}
function sortThumbnailParts(a, b) {
  const orderA = thumbnailDrawOrder.indexOf(a.type);
  const orderB = thumbnailDrawOrder.indexOf(b.type);
  if (orderA !== orderB) return orderA - orderB;
  return (a.index || 0) - (b.index || 0);
}
async function waitForThumbnailFigure(manager, item, token) {
  const figure = manager.createFigureContainer(`${item.setType}-${item.setId}`);
  if (manager.isFigureContainerReady(figure)) return true;
  try {
    manager.downloadAvatarFigure(figure, {
      resetFigure() {},
      dispose() {},
      disposed: false,
    });
  } catch {}
  for (let attempt = 0; attempt < 240; attempt++) {
    if (disposed || token !== thumbnailToken) return false;
    // resetFigure can fire before the aliases have been registered in slower
    // Android WebViews. The manager readiness check is the reliable signal.
    if (manager.isFigureContainerReady(figure)) return true;
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  return false;
}
function drawThumbnailLayer(context, asset, tint = null) {
  const texture = asset?.texture;
  const frame = texture?.frame;
  const source = texture?.baseTexture?.resource?.source;
  if (!source || !frame?.width || !frame?.height) return false;
  const trim = texture.trim;
  const x = Math.round(asset.offsetX + (trim?.x || 0));
  const y = Math.round(asset.offsetY + (trim?.y || 0));
  const width = Math.round(frame.width);
  const height = Math.round(frame.height);
  const layer = document.createElement('canvas');
  layer.width = width;
  layer.height = height;
  const layerContext = layer.getContext('2d');
  layerContext.imageSmoothingEnabled = false;
  layerContext.drawImage(source, frame.x, frame.y, frame.width, frame.height, 0, 0, width, height);
  if (tint !== null) {
    layerContext.globalCompositeOperation = 'multiply';
    layerContext.fillStyle = `#${tint.toString(16).padStart(6, '0')}`;
    layerContext.fillRect(0, 0, width, height);
    layerContext.globalCompositeOperation = 'destination-in';
    layerContext.drawImage(source, frame.x, frame.y, frame.width, frame.height, 0, 0, width, height);
    layerContext.globalCompositeOperation = 'source-over';
  }
  context.drawImage(layer, x, y);
  return true;
}
function findThumbnailAssets(manager, parts) {
  const layers = [];
  for (const part of parts) {
    let asset = null;
    search: for (const action of thumbnailActions) {
      for (const direction of thumbnailDirections) {
        for (let frame = 0; frame < 4; frame++) {
          asset = manager.getAssetByName(`h_${action}_${part.type}_${part.id}_${direction}_${frame}`);
          if (asset?.texture?.baseTexture?.resource?.source) break search;
        }
      }
    }
    if (asset?.texture?.baseTexture?.resource?.source) layers.push({ asset, part });
  }
  return layers;
}
function cropThumbnailCanvas(source) {
  const context = source.getContext('2d', { willReadFrequently: true });
  const { data } = context.getImageData(0, 0, source.width, source.height);
  let left = source.width, top = source.height, right = -1, bottom = -1;
  for (let y = 0; y < source.height; y++) for (let x = 0; x < source.width; x++) {
    if (data[(y * source.width + x) * 4 + 3] < 4) continue;
    left = Math.min(left, x); top = Math.min(top, y); right = Math.max(right, x); bottom = Math.max(bottom, y);
  }
  if (right < left || bottom < top) return null;
  const canvas = document.createElement('canvas');
  canvas.width = right - left + 1; canvas.height = bottom - top + 1;
  canvas.getContext('2d').drawImage(source, left, top, canvas.width, canvas.height, 0, 0, canvas.width, canvas.height);
  return canvas;
}
function cdmUrl(path) {
  const origin = location.origin.replace('://nitro.', '://cdm.').replace(':8081', ':8082');
  return `${origin}${path}`;
}
async function inflateNitroEntry(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
async function loadRawFigureLibrary(libraryId) {
  if (rawFigureLibraries.has(libraryId)) return rawFigureLibraries.get(libraryId);
  const promise = (async () => {
    const bytes = new Uint8Array(await (await fetch(cdmUrl(`/assets/figure/${libraryId}.nitro`))).arrayBuffer());
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const decoder = new TextDecoder();
    const entries = new Map();
    let offset = 0;
    const count = view.getUint16(offset); offset += 2;
    for (let index = 0; index < count; index++) {
      const nameLength = view.getUint16(offset); offset += 2;
      const name = decoder.decode(bytes.subarray(offset, offset + nameLength)); offset += nameLength;
      const dataLength = view.getUint32(offset); offset += 4;
      entries.set(name, await inflateNitroEntry(bytes.subarray(offset, offset + dataLength))); offset += dataLength;
    }
    const jsonEntry = [...entries.entries()].find(([name]) => name.endsWith('.json'));
    const imageEntry = [...entries.entries()].find(([name]) => name.endsWith('.png'));
    if (!jsonEntry || !imageEntry) return null;
    const data = JSON.parse(decoder.decode(jsonEntry[1]));
    const url = URL.createObjectURL(new Blob([imageEntry[1]], { type: 'image/png' }));
    const atlas = new Image(); atlas.src = url; await atlas.decode(); URL.revokeObjectURL(url);
    return { atlas, data };
  })().catch(() => null);
  rawFigureLibraries.set(libraryId, promise);
  return promise;
}
async function renderRawThumbnail(item, parts, token) {
  rawFigureMapPromise ||= fetch(cdmUrl('/assets/gamedata/FigureMap.json')).then(response => response.json()).catch(() => null);
  const map = await rawFigureMapPromise;
  if (!map || token !== thumbnailToken) return null;
  const layers = [];
  for (const part of parts) {
    const library = map.libraries?.find(entry => entry.parts?.some(value => Number(value.id) === Number(part.id) && value.type === part.type));
    if (!library) continue;
    const raw = await loadRawFigureLibrary(library.id);
    if (!raw || token !== thumbnailToken) continue;
    let assetName = null;
    search: for (const action of thumbnailActions) for (const direction of thumbnailDirections) for (let frame = 0; frame < 4; frame++) {
      const candidate = `h_${action}_${part.type}_${part.id}_${direction}_${frame}`;
      if (raw.data.assets?.[candidate]) { assetName = candidate; break search; }
    }
    if (!assetName) continue;
    const frameData = raw.data.spritesheet?.frames?.[`${library.id}_${assetName}`];
    const assetData = raw.data.assets[assetName];
    if (!frameData?.frame) continue;
    const frame = frameData.frame;
    const sprite = document.createElement('canvas'); sprite.width = frame.w; sprite.height = frame.h;
    const context = sprite.getContext('2d'); context.imageSmoothingEnabled = false;
    context.drawImage(raw.atlas, frame.x, frame.y, frame.w, frame.h, 0, 0, frame.w, frame.h);
    if (item.useColors && part.colorLayerIndex > 0) {
      context.globalCompositeOperation = 'multiply'; context.fillStyle = `#${item.colorHex || 'FFFFFF'}`; context.fillRect(0, 0, frame.w, frame.h);
      context.globalCompositeOperation = 'destination-in'; context.drawImage(raw.atlas, frame.x, frame.y, frame.w, frame.h, 0, 0, frame.w, frame.h);
      context.globalCompositeOperation = 'source-over';
    }
    layers.push({ canvas: sprite, x: -Number(assetData.x || 0) + Number(frameData.spriteSourceSize?.x || 0), y: -Number(assetData.y || 0) + Number(frameData.spriteSourceSize?.y || 0) });
  }
  if (!layers.length) return null;
  const bounds = layers.reduce((value, layer) => ({ left: Math.min(value.left, layer.x), top: Math.min(value.top, layer.y), right: Math.max(value.right, layer.x + layer.canvas.width), bottom: Math.max(value.bottom, layer.y + layer.canvas.height) }), { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity });
  const canvas = document.createElement('canvas'); canvas.width = bounds.right - bounds.left; canvas.height = bounds.bottom - bounds.top;
  const context = canvas.getContext('2d'); context.imageSmoothingEnabled = false;
  for (const layer of layers) context.drawImage(layer.canvas, layer.x - bounds.left, layer.y - bounds.top);
  return canvas.toDataURL('image/png');
}
async function renderComposedThumbnail(manager, item, token) {
  let preview = null;
  try {
    const figure = `${item.setType}-${item.setId}-${Number(item.colorId) || 1}`;
    preview = manager.createAvatarImage(figure, AvatarScale.LARGE, null, { resetFigure() {}, dispose() {}, disposed: false });
    if (!preview || preview.isPlaceholder?.() || token !== thumbnailToken) return null;
    preview.setDirection(AvatarSet.FULL, 2);
    preview.initActionAppends();
    preview.appendAction('posture', 'std');
    preview.endActionAppends();
    for (let attempt = 0; attempt < 20; attempt++) {
      if (disposed || token !== thumbnailToken) return null;
      const texture = preview.getImage?.(AvatarSet.FULL, false, 1, false);
      if (texture) {
        const cropped = cropThumbnailCanvas(TextureUtils.generateCanvas(texture));
        if (cropped) return cropped.toDataURL('image/png');
      }
      await new Promise(resolve => setTimeout(resolve, 40));
    }
  } catch {}
  finally { preview?.dispose?.(); }
  return null;
}
async function renderThumbnail(item, token) {
  try {
    const manager = Nitro.instance?.avatar;
    const cacheKey = `${item.setType}-${item.setId}-${item.useColors ? item.colorHex : 'base'}`;
    const cached = thumbnailCache.get(cacheKey);
    if (cached) {
      if (!disposed && token === thumbnailToken) window.ReactNativeWebView?.postMessage(JSON.stringify({ type: 'thumbnail', id: item.id, url: cached }));
      return;
    }
    if (!manager?.structureData) {
      return;
    }
    if (!await waitForThumbnailFigure(manager, item, token)) return;
    const setType = manager.structureData.getSetType(item.setType);
    const partSet = setType?.getPartSet(item.setId);
    if (!partSet?.parts?.length || token !== thumbnailToken) {
      return;
    }

    const parts = partSet.parts.concat().sort(sortThumbnailParts);
    let layers = findThumbnailAssets(manager, parts);
    for (let attempt = 0; !layers.length && attempt < 40; attempt++) {
      if (disposed || token !== thumbnailToken) return;
      await new Promise(resolve => setTimeout(resolve, 25));
      layers = findThumbnailAssets(manager, parts);
    }
    if (!layers.length) {
      const composedUrl = await renderRawThumbnail(item, parts, token) || await renderComposedThumbnail(manager, item, token);
      if (composedUrl) thumbnailCache.set(cacheKey, composedUrl);
      if (composedUrl && !disposed && token === thumbnailToken) window.ReactNativeWebView?.postMessage(JSON.stringify({ type: 'thumbnail', id: item.id, url: composedUrl }));
      else if (!disposed && token === thumbnailToken) window.ReactNativeWebView?.postMessage(JSON.stringify({ type: 'thumbnail-missing', id: item.id }));
      return;
    }
    const bounds = layers.reduce((value, { asset }) => {
      const texture = asset.texture;
      const trim = texture.trim;
      const x = Math.round(asset.offsetX + (trim?.x || 0));
      const y = Math.round(asset.offsetY + (trim?.y || 0));
      return {
        left: Math.min(value.left, x),
        top: Math.min(value.top, y),
        right: Math.max(value.right, x + texture.frame.width),
        bottom: Math.max(value.bottom, y + texture.frame.height),
      };
    }, { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.ceil(bounds.right - bounds.left));
    canvas.height = Math.max(1, Math.ceil(bounds.bottom - bounds.top));
    const context = canvas.getContext('2d');
    context.imageSmoothingEnabled = false;
    context.translate(-bounds.left, -bounds.top);
    const tint = Number.parseInt(item.colorHex || 'FFFFFF', 16);
    for (const { asset, part } of layers) {
      drawThumbnailLayer(context, asset, item.useColors && part.colorLayerIndex > 0 && Number.isFinite(tint) ? tint : null);
    }
    const url = canvas.toDataURL('image/png');
    if (url) thumbnailCache.set(cacheKey, url);
    if (url && !disposed && token === thumbnailToken) window.ReactNativeWebView?.postMessage(JSON.stringify({ type: 'thumbnail', id: item.id, url }));
  } catch (error) {
    console.error('Avatar thumbnail failed', item?.id, error);
    window.ReactNativeWebView?.postMessage(JSON.stringify({ type: 'thumbnail-debug', phase: 'error', id: item?.id, detail: String(error?.stack || error) }));
  }
}
async function renderThumbnails(items) {
  if (!Array.isArray(items) || !items.length || items.length > 32) return;
  if (!avatar) {
    // A cached main frame can notify React Native before Nitro has built the
    // live avatar. Preserve the requested page and render it after acquisition.
    pendingThumbnailItems = items;
    return;
  }
  pendingThumbnailItems = null;
  const token = ++thumbnailToken;
  let cursor = 0;
  const worker = async () => {
    while (!disposed && token === thumbnailToken && cursor < items.length) await renderThumbnail(items[cursor++], token);
  };
  await Promise.all(Array.from({ length: Math.min(8, items.length) }, worker));
}
function receiveAction(event) {
  let message = event.data;
  try { if (typeof message === 'string') message = JSON.parse(message); } catch { return; }
  if (message?.type === 'hitty:thumbnail-items') {
    renderThumbnails(message.items);
    return;
  }
  if (message?.type !== 'hitty:avatar-action') return;
  if (message.name === 'dance') dance = String(message.value || '0');
  if (message.name === 'stand') { posture = 'std'; dance = '0'; }
  if (message.name === 'sit') { posture = 'sit'; dance = '0'; }
  if (['wave', 'laugh', 'blow', 'idle'].includes(message.name)) {
    expression = message.name;
    setTimeout(() => { expression = ''; actions(); }, message.name === 'idle' ? 3200 : 1800);
  }
  if (message.name === 'sign') { sign = String(message.value || '1'); setTimeout(() => { sign = ''; actions(); }, 2200); }
  if (message.name === 'effect') {
    // Effects and enables are mutually exclusive with several temporary avatar
    // actions. Selecting one must always leave the avatar in a renderable base
    // state instead of silently retaining a previous dance or posture.
    dance = '0'; posture = 'std'; expression = ''; sign = '';
    effect = Number(message.value) || 0; effectRetries = 0;
    effectLoadToken++;
  }
  if (message.name === 'look') {
    const nextLook = String(message.value || '');
    if (!/^[a-z0-9._-]{1,500}$/i.test(nextLook) || nextLook === look) return;
    look = nextLook;
    dance = '0'; posture = 'std'; expression = ''; sign = '';
    rebuildAvatar();
    return;
  }
  if (message.name === 'rotate') { rotate(Number(message.value) || 0); return; }
  actions();
  if (message.name === 'effect') applyEffectWhenReady(effect);
}
window.addEventListener('message', receiveAction);
document.addEventListener('message', receiveAction);
let pointerStartX = null, pointerStartY = null, dragX = null, pointerMoved = false;
stage.onpointerdown = e => { pointerStartX = e.clientX; pointerStartY = e.clientY; dragX = e.clientX; pointerMoved = false; stage.setPointerCapture(e.pointerId); };
stage.onpointermove = e => {
  if (pointerStartX === null || !avatar) return;
  if (Math.abs(e.clientX - pointerStartX) > 8 || Math.abs(e.clientY - pointerStartY) > 8) pointerMoved = true;
  const steps = Math.trunc((e.clientX - dragX) / 28);
  if (steps !== 0) { rotate(steps); dragX += steps * 28; }
};
stage.onpointerup = e => {
  const bounds = image.getBoundingClientRect();
  const hitsAvatar = e.clientX >= bounds.left && e.clientX <= bounds.right && e.clientY >= bounds.top && e.clientY <= bounds.bottom;
  if (!pointerMoved && hitsAvatar) window.ReactNativeWebView?.postMessage('avatar-tap');
  pointerStartX = null; pointerStartY = null; dragX = null; pointerMoved = false;
};
stage.onpointercancel = () => { pointerStartX = null; pointerStartY = null; dragX = null; pointerMoved = false; };
async function draw() {
  if (disposed || rendering || thumbnailRendering || !avatar || document.hidden || (!dirty && dance === '0' && !expression && !sign && effect === 0)) return;
  rendering = true;
  const frameRevision = renderRevision;
  let composition;
  try {
    avatar.updateAnimationByFrames(1);
    composition = createAvatarComposition();
    if (!composition) return;
    const url = await cleanAtlasEdge(await TextureUtils.generateImageUrl(composition.sprite), composition.additiveFrame);
    if (!disposed && frameRevision === renderRevision) {
      image.src = url; image.hidden = false; status.hidden = true; dirty = false;
      if (!readyPosted) { window.ReactNativeWebView?.postMessage('avatar-ready'); readyPosted = true; }
      if (!savedFrame && dance === '0' && direction === 3 && url.startsWith('data:image/png;base64,')) {
        try { localStorage.setItem(cachedFrameKey, url); savedFrame = true; } catch {}
      }
    }
  } catch (error) { console.error('Avatar preview frame failed', error); fail(); }
  finally {
    // The figure cache owns the body-part sprites. Detach them before disposing
    // the temporary composition, otherwise the next animation frame is broken.
    if (composition?.sprite) {
      for (const layer of composition.sprite.children) layer.removeChildren?.();
      composition.sprite.destroy({ children: true });
    }
    rendering = false;
    if (pendingRebuild) { pendingRebuild = false; rebuildAvatar(); }
  }
}
async function boot() {
  if (!/^[a-z0-9._-]{1,500}$/i.test(look)) throw new Error('Invalid figure');
  const response = await fetch('/renderer-config.json', { signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error('Config unavailable');
  const config = await response.json();
  for (const key of Object.keys(config)) {
    if (typeof config[key] !== 'string') continue;
    // Renderer resources live on the CDN virtual host. Replacing only the
    // hostname made effect requests hit nitro.hitty.fun:8082, where enables
    // such as 32 (DespicableMe) and 33 (BBRed) do not exist.
    config[key] = config[key]
      .replaceAll('http://127.0.0.1:8082', 'https://cdn.hitty.fun')
      .replaceAll('http://127.0.0.1', `https://${location.hostname}`);
  }
  Configuration.parseConfiguration(config, true);
  // Bootstrap the graphics context, but never Nitro.init()/communication.init():
  // the launcher preview must not connect to a room or create a game session.
  Nitro.bootstrap();
  Nitro.instance.avatar.events.addEventListener('AVATAR_RENDER_READY', () => {
    const acquire = () => {
      if (disposed) return;
      if (Date.now() - started > 30000) { clearInterval(loadingTimer); fail(); return; }
      const candidate = Nitro.instance.avatar.createAvatarImage(look, AvatarScale.LARGE, null, { resetFigure() {}, dispose() {}, disposed: false });
      if (!candidate || candidate.isPlaceholder()) { candidate?.dispose(); return; }
      clearInterval(loadingTimer);
      avatar = candidate;
      actions();
      applyEffectWhenReady(effect);
      if (pendingThumbnailItems) renderThumbnails(pendingThumbnailItems);
      timer = setInterval(draw, 72);
      draw();
    };
    loadingTimer = setInterval(acquire, 250);
    acquire();
  });
  Nitro.instance.avatar.init();
}
const deadline = setTimeout(() => { if (!avatar && !disposed) fail(); }, 30000);
window.addEventListener('pagehide', () => { disposed = true; clearTimeout(deadline); clearInterval(timer); clearInterval(loadingTimer); avatar?.dispose(); }, { once: true });
boot().catch(fail);
