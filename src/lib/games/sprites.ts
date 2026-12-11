/**
 * A game's own sprite sheet: one picture with every frame on it and a JSON atlas that says where each frame is.
 * The atlas is `{ image?, width, height, frames: { name: [x, y, w, h, anchorX, anchorY] } }`: `width` and `height`
 * are the size the frames were measured on, so a smaller or larger copy of the picture still lines up. `image` is
 * the picture next to the atlas (sprites.png when left out). Without a sheet the games draw their own pictures.
 */

export interface SpriteFrame {
  x: number;
  y: number;
  w: number;
  h: number;
  /** Its registration point, from its top left corner (0, 0 when the atlas has none). */
  ax: number;
  ay: number;
}

export interface SpriteSheet {
  url: string;
  width: number;
  height: number;
  frames: Map<string, SpriteFrame>;
}

const sheets = new Map<string, Promise<SpriteSheet | null>>();

const number = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

/** Reads an atlas; frames that are not four numbers or more are left out. Null when it is not an atlas at all. */
export const readAtlas = (raw: unknown, base: string): SpriteSheet | null => {
  const atlas = (raw ?? {}) as {
    image?: unknown;
    width?: unknown;
    height?: unknown;
    frames?: unknown;
  };
  if (
    !number(atlas.width) ||
    !number(atlas.height) ||
    atlas.width <= 0 ||
    atlas.height <= 0 ||
    !atlas.frames ||
    typeof atlas.frames !== "object"
  )
    return null;

  const frames = new Map<string, SpriteFrame>();
  for (const [name, value] of Object.entries(
    atlas.frames as Record<string, unknown>,
  )) {
    if (
      !Array.isArray(value) ||
      value.length < 4 ||
      !value.slice(0, 4).every(number)
    )
      continue;
    const [x, y, w, h, ax = 0, ay = 0] = (value as unknown[]).map((part) =>
      number(part) ? part : 0,
    );
    if (w > 0 && h > 0) frames.set(name, { x, y, w, h, ax, ay });
  }

  // Only a plain file name next to the atlas: an atlas can not point the browser somewhere else.
  const image =
    typeof atlas.image === "string" &&
    /^[\w.-]+\.(png|webp|gif|jpe?g)$/i.test(atlas.image)
      ? atlas.image
      : "sprites.png";
  return frames.size
    ? {
        url: `${base}/${image}`,
        width: atlas.width,
        height: atlas.height,
        frames,
      }
    : null;
};

/** Loads `<base>/sprites.json` and its picture once a page; null when either is missing or broken. */
export const loadSpriteSheet = (base: string): Promise<SpriteSheet | null> => {
  if (!sheets.has(base)) {
    sheets.set(
      base,
      (async () => {
        try {
          const response = await fetch(`${base}/sprites.json`, {
            headers: { accept: "application/json" },
          });
          if (!response.ok) return null;
          const sheet = readAtlas(await response.json(), base);
          if (!sheet) return null;
          const picture = new Image();
          picture.src = sheet.url;
          await picture.decode();
          return sheet;
        } catch {
          return null;
        }
      })(),
    );
  }
  return sheets.get(base)!;
};

/** The frames `<prefix>1`, `<prefix>2`, ... that the sheet has, in order (an animation). */
export const framesOf = (
  sheet: SpriteSheet | null,
  prefix: string,
): string[] => {
  const names: string[] = [];
  for (let index = 1; sheet?.frames.has(`${prefix}${index}`); index++)
    names.push(`${prefix}${index}`);
  return names;
};
