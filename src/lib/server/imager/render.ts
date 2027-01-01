import type { FigureData, FigureMap } from './figureData';
import type { EffectAnimation, EffectAvatarData } from './effects';
import type { FigureLibrary, Sprite } from './library';
import type { RgbaImage } from './png';
import { DIRECTION_IS_FLIPPED, DIRECTION_TO_ANGLE, type ActionDefinition, type AnimationFrame, type AvatarStructure } from './structure';

/**
 * Draws one avatar as the renderer does (Octane-Renderer AvatarImage + AvatarStructure.getParts +
 * AvatarImageCache.collectBodyPartData, AIR's own placement): the figure's parts per body part, body parts back to
 * front for the direction, each part's asset by name with its offset, mirrored for directions 4-6, tinted with its
 * palette colour. Only the large ("h") sprites are drawn; small and big sizes are scaled from them by the caller.
 */

export type FigureParts = Map<string, { setId: number; colors: number[] }>;

export interface ActionRequest {
	/** An action state of HabboAvatarActions (std, mv, sit, lay, wave, sml, cri, usei, sign, talk, Sleep, ...). */
	state: string;
	parameter: string;
}

export interface RenderRequest {
	figure: FigureParts;
	direction: number;
	headDirection: number;
	actions: ActionRequest[];
	headOnly: boolean;
	frame: number;
}

export interface Assets {
	structure: AvatarStructure;
	figureData: FigureData;
	figureMap: FigureMap;
	/** The loaded libraries this figure needs, searched in order for an asset. */
	libraries: FigureLibrary[];
	/** Loaded effect and dance animations by name (fx.4, dance.1). */
	animations?: Map<string, EffectAnimation>;
}

interface ActiveAction {
	definition: ActionDefinition;
	parameter: string;
}

interface PartContainer {
	partType: string;
	flippedPartType: string;
	partId: string;
	color: number | null;
	isColorable: boolean;
	/** Frame indexes, or the action's frames with their own asset part definition. */
	frames: (number | AnimationFrame)[];
	/** A part an effect adds with a blend (a car's windscreen at 60%): its opacity. */
	alpha?: number;
}

export interface PlacedSprite {
	sprite: Sprite;
	x: number;
	y: number;
	flipH: boolean;
	color: number | null;
	/** Ink 33: the sprite is added to what is below it (a glow). */
	blend?: 'normal' | 'add';
	/** Opacity, 0-1 (default 1). */
	alpha?: number;
}

const RIGHT_HAND = 'rh';
const LEFT_HAND = 'lh';

const findSprite = (libraries: FigureLibrary[], name: string): Sprite | null => {
	let resolved = name;
	for (const library of libraries) {
		const target = library.resolveName(name);
		if (target !== name) {
			resolved = target;
			break;
		}
	}
	for (const library of libraries) {
		const sprite = library.getSprite(resolved);
		if (sprite) return sprite;
	}
	return null;
};

const hasAsset = (libraries: FigureLibrary[], name: string): boolean => libraries.some((library) => library.hasAsset(library.resolveName(name)));

export interface NeededLibrary {
	name: string;
	revision: number;
	/** Whether the figure map names it: without it the picture misses something. */
	listed: boolean;
}

/** What an action's number stands for: CarryItem and UseItem have their own list (hand item 1 is part 6). */
const parameterOf = (definition: ActionDefinition, parameter: string): string =>
	(definition.state === 'cri' || definition.state === 'usei') && definition.params.size ? (definition.params.get(parameter) ?? definition.defaultParameter) : parameter;

/** The libraries a figure (and the item an action carries) needs, by FigureMap, plus the face library the client always loads. */
export const librariesFor = (figure: FigureParts, actions: ActionRequest[], assets: Pick<Assets, 'figureData' | 'figureMap' | 'structure'>): NeededLibrary[] => {
	const found = new Map<string, number>();
	const add = (type: string, id: number | string) => {
		for (const library of assets.figureMap.getLibraries(type, id)) if (!found.has(library.name)) found.set(library.name, library.revision);
	};

	for (const [type, part] of figure) {
		const set = assets.figureData.getSetType(type)?.sets.get(part.setId);
		for (const figurePart of set?.parts ?? []) {
			add(figurePart.type, figurePart.id);
			const flipped = assets.structure.partDefinition(figurePart.type)?.flippedSetType;
			if (flipped && flipped !== figurePart.type) add(flipped, figurePart.id);
		}
	}

	for (const action of actions) {
		const definition = assets.structure.actionByState(action.state);
		if (!definition || !action.parameter) continue;
		const parameter = parameterOf(definition, action.parameter);
		for (const type of assets.structure.activeParts(definition)) {
			if (assets.structure.partDefinition(type)?.appendToFigure) add(type, parameter);
		}
	}

	const needed = [...found].map(([name, revision]) => ({ name, revision, listed: true }));
	return found.has('hh_human_face') ? needed : [...needed, { name: 'hh_human_face', revision: 0, listed: false }];
};

/** What placeSprites gives back: the avatar's sprites, an effect's sprites behind and in front of it, and its tint. */
export interface PlacedAvatar {
	sprites: PlacedSprite[];
	/** Effect sprites drawn behind the avatar, and in front of it (back to front). */
	behind: PlacedSprite[];
	front: PlacedSprite[];
	/** An effect's colour for the avatar itself (not its sprites), or null. */
	avatarData: EffectAvatarData | null;
	geometryType: string;
}

/** The effect animation of an action (fx.<id>, dance.<id>), when it is loaded. */
const effectOf = (definition: ActionDefinition, parameter: string, assets: Assets): EffectAnimation | null =>
	definition.isAnimation ? (assets.animations?.get(`${definition.state}.${parameter}`) ?? null) : null;

/** The figure's sprites in drawing order (back to front), placed around the avatar's origin. */
export const placeSprites = (request: RenderRequest, assets: Assets): PlacedAvatar => {
	const { structure, figureData, libraries } = assets;
	const counter = request.frame;

	// AvatarImage.appendAction / sortActions (filterActions: what an action prevents is left out).
	let mainDirection = request.direction;
	let headDirection = request.headDirection;
	const appended: ActiveAction[] = [];
	for (const action of request.actions) {
		const definition = structure.actionByState(action.state);
		if (!definition) continue;
		let parameter = parameterOf(definition, action.parameter);
		// An animation (effect, dance) is only drawn when its library is loaded; else it is left out, as the client does until it arrives.
		if (definition.isAnimation) {
			if (!parameter) parameter = '1';
			if (!effectOf(definition, parameter, assets)) continue;
		}
		if (definition.state === 'lay') mainDirection = headDirection = mainDirection === 0 ? 4 : 2;
		if (!appended.some((other) => other.definition === definition && other.parameter === parameter)) appended.push({ definition, parameter });
	}
	const preventsOf = (action: ActiveAction) => [...action.definition.prevents, ...(action.definition.types.get(action.parameter)?.prevents ?? [])];
	const prevented = new Set(appended.flatMap(preventsOf));
	// AvatarActionManager.filterActions: effects are forbidden one by one (lying down: fx.1, fx.2, ...).
	const nameOf = (action: ActiveAction) => (action.definition.state === 'fx' ? `fx.${action.parameter}` : action.definition.state);
	const actions = appended.filter((action) => !prevented.has(nameOf(action))).sort((a, b) => b.definition.precedence - a.definition.precedence);

	// The effect running: its direction offset turns the whole avatar, its sprites and colour come with it.
	// An effect can replace one of the avatar's actions with its own frames (ice skating replaces walking).
	const states = actions.map((action) => action.definition.state);
	const overrides = new Map<EffectAnimation, string | null>();
	const effects = actions
		.map((action) => ({ action, animation: effectOf(action.definition, action.parameter, assets) }))
		.filter((entry): entry is { action: ActiveAction; animation: EffectAnimation } => !!entry.animation);
	for (const { animation } of effects) overrides.set(animation, animation.overrideFor(states));
	const overrideOf = (animation: EffectAnimation) => overrides.get(animation) ?? null;
	const turning = effects.find((entry) => entry.animation.hasDirectionData);
	if (turning) {
		const offset = turning.animation.directionOffsetAt(counter, overrideOf(turning.animation));
		mainDirection = (((mainDirection + offset) % 8) + 8) % 8;
		headDirection = (((headDirection + offset) % 8) + 8) % 8;
	}
	if (actions.some((action) => action.definition.preventHeadTurn || action.definition.types.get(action.parameter)?.preventHeadTurn)) headDirection = mainDirection;

	// AvatarImageCache: every body part starts on the default action; each action then takes over the body parts of its
	// active part set (the last one wins), and a main action decides the geometry. An animation takes the body parts it
	// moves (AvatarStructure.getActiveBodyPartIds).
	let mainAction: ActiveAction = { definition: structure.defaultAction, parameter: '' };
	for (const action of actions) if (action.definition.assetPartDefinition !== '' && action.definition.isMain) mainAction = action;
	const geometryType = mainAction.definition.geometryType || 'vertical';

	// AvatarStructure.getParts: no pet on the shoulder while sitting, unless it has art for that, or while riding.
	const isSitting = actions.some((action) => action.definition.assetPartDefinition === 'sit');
	const isRiding = actions.some((action) => nameOf(action) === 'fx.77');

	const bodyPartActions = new Map<string, ActiveAction>();
	/** Parts effects add, by the body part they are aligned to. */
	const added = new Map<string, string[]>();
	for (const action of actions) {
		if (action.definition.assetPartDefinition === '') continue;
		const type = action.definition.geometryType || geometryType;
		const animation = effectOf(action.definition, action.parameter, assets);
		const ids = new Set<string>();
		if (animation) {
			for (const add of animation.adds) {
				if (!structure.geometry.hasBodyPart(type, add.align)) continue;
				added.set(add.align, [...(added.get(add.align) ?? []), add.id]);
				ids.add(add.align);
			}
			for (const id of animation.animatedBodyParts(0, overrideOf(animation))) if (structure.geometry.hasBodyPart(type, id)) ids.add(id);
		}
		if (!ids.size) {
			for (const partType of structure.activeParts(action.definition)) {
				const bodyPart = structure.geometry.bodyPartOfItem(type, partType);
				if (bodyPart) ids.add(bodyPart.id);
			}
		}
		for (const id of ids) bodyPartActions.set(id, action);
	}

	const defaultState = geometryType === 'horizontal' ? 'lay' : 'std';
	const avatarSet = request.headOnly ? 'head' : 'full';
	const headParts = new Set(structure.geometry.bodyPartIdsInSet('head'));
	const bodyParts = structure.geometry.bodyPartsAtAngle(avatarSet, DIRECTION_TO_ANGLE[mainDirection], geometryType);
	const sprites: PlacedSprite[] = [];

	for (let index = bodyParts.length - 1; index >= 0; index--) {
		const bodyPartId = bodyParts[index];
		const active = bodyPartActions.get(bodyPartId) ?? { definition: structure.defaultAction, parameter: '' };
		let direction = headParts.has(bodyPartId) ? headDirection : mainDirection;

		// AvatarImageCache.getImageContainer: an animation's layer for this body part turns it, moves it, picks its frame
		// and the action it shows.
		let action = active;
		let partsAction = active;
		let frame = counter;
		let dx = 0;
		let dy = 0;
		let removes: string[] = [];
		let items = new Map<string, string>();
		const animation = effectOf(active.definition, active.parameter, assets);
		if (animation) {
			const layer = animation.layer(counter, bodyPartId, overrideOf(animation));
			if (layer) {
				direction = (((direction + layer.dd) % 8) + 8) % 8;
				dx = layer.dx;
				dy = layer.dy;
				if (!layer.usesFrameCounter) frame = layer.frame;
				if (layer.action) {
					action = { definition: layer.action, parameter: layer.parameter };
					if (layer.type === 'bodypart') partsAction = action;
				}
				items = layer.items;
			}
			removes = animation.removes;
		}

		const containers = partsOf(bodyPartId, partsAction, geometryType, direction, request.figure, removes, items, assets);
		const first = sprites.length;

		collectBodyPartData(direction, containers, frame, action, defaultState, libraries, sprites);

		const offset = structure.animationOf(partsAction.definition)?.bodyPartOffset(direction, frame, bodyPartId) ?? { dx: 0, dy: 0 };
		for (let at = first; at < sprites.length; at++) {
			sprites[at].x = Math.trunc(sprites[at].x + offset.dx + dx);
			sprites[at].y = Math.trunc(sprites[at].y + offset.dy + dy);
		}
	}

	// AvatarVisualization: the effect's own sprites (a board, a cloud, sparkles), placed around the avatar in the room.
	const behind: PlacedSprite[] = [];
	const front: PlacedSprite[] = [];
	let avatarData: EffectAvatarData | null = null;
	for (const { animation } of effects) {
		if (animation.avatarData) avatarData = animation.avatarData;
		if (request.headOnly) continue;
		for (const effectSprite of animation.sprites) {
			const layer = animation.layer(counter, effectSprite.id, overrideOf(animation));
			let offsetX = effectSprite.dx[mainDirection] ?? 0;
			let offsetY = effectSprite.dy[mainDirection] ?? 0;
			if (layer) {
				offsetX += layer.dx;
				offsetY += layer.dy;
			}

			// The "avatar" sprite moves the avatar itself (it floats, jumps).
			if (effectSprite.id === 'avatar') {
				for (const placed of sprites) {
					placed.x += offsetX;
					placed.y += offsetY;
				}
				continue;
			}

			let dd = effectSprite.hasDirections ? mainDirection : 0;
			if (layer) dd += layer.dd;
			dd = ((dd % 8) + 8) % 8;
			const sprite = findSprite(libraries, `h_${effectSprite.member}_${dd}_${layer ? layer.frame : 0}`);
			if (!sprite) continue;

			// Room sprite: offset = asset offset (the manifest's, negated) - 32 + the sprite's offset, from the avatar's feet,
			// which are at (32, 100) of the 64 x 110 canvas; placed sprites count from (33, 100). Mirrored art is drawn
			// leftwards from its offset, as a room sprite with a negative scale.
			const width = sprite.width;
			const left = sprite.flipH ? sprite.offsetX + offsetX - width : -sprite.offsetX + offsetX;
			const placed: PlacedSprite = { sprite, x: left - 33, y: -sprite.offsetY + offsetY, flipH: sprite.flipH, color: null, blend: effectSprite.ink === 33 ? 'add' : 'normal' };
			((effectSprite.dz[mainDirection] ?? 0) < 0 ? behind : front).push(placed);
		}
	}

	return { sprites, behind, front, avatarData, geometryType };

	function partsOf(bodyPartId: string, active: ActiveAction, geometry: string, dir: number, figure: FigureParts, effectRemoves: string[], itemOverrides: Map<string, string>, all: Assets): PartContainer[] {
		const animation = effectOf(active.definition, active.parameter, all);
		const activeTypes = [...structure.activeParts(active.definition), ...(animation ? (added.get(bodyPartId) ?? []) : [])];
		const visibleTypes = structure.geometry.partsOf(geometry, bodyPartId, dir, added.get(bodyPartId) ?? []);
		const actionAnimation = structure.animationOf(active.definition);
		// An effect's parts run through its frames (AvatarStructure.getParts: defaultFrames).
		const effectFrames = animation ? animation.frameCount(overrideOf(animation)) : 0;
		const defaultFrames = effectFrames > 1 ? Array.from({ length: effectFrames }, (_, index) => index) : null;
		const containers: PartContainer[] = [];
		let removes: string[] = [...effectRemoves];
		let partColor: number | null = null;

		for (const [type, figurePart] of figure) {
			if (itemOverrides.get(type)) continue;
			const setType = figureData.getSetType(type);
			const set = setType?.sets.get(figurePart.setId);
			if (!setType || !set) continue;
			removes = removes.concat(set.hiddenLayers);

			const sittingPet = type === 'pt' && isSitting && petSits(set.parts, all.libraries);

			for (const part of set.parts) {
				if (type === 'pt' && (isSitting || isRiding) && !(sittingPet && part.type === 'pt')) continue;
				if (!visibleTypes.includes(part.type)) continue;

				const animationFrames = actionAnimation?.parts.get(part.type);
				const frames = animationFrames ?? defaultFrames ?? figurePartFrames(active.definition.assetPartDefinition, part.type, part.id, dir, all.libraries);
				const definition = structure.partDefinition(part.type);
				const flipped = definition?.flippedSetType || part.type;

				// As the renderer: a part whose colour index is past the figure's colours keeps the previous part's colour.
				if (figurePart.colors.length > part.colorLayerIndex - 1) partColor = figureData.getColor(setType.paletteId, figurePart.colors[part.colorLayerIndex - 1]);

				containers.push({ partType: part.type, flippedPartType: flipped, partId: String(part.id), color: partColor, isColorable: part.colorLayerIndex > 0 && part.type !== 'ey', frames });
			}
		}

		const sorted: PartContainer[] = [];
		for (const visibleType of visibleTypes) {
			let found = false;
			for (const container of containers) {
				if (container.partType !== visibleType) continue;
				found = true;
				if (!removes.includes(visibleType)) sorted.push(container);
			}
			if (found) continue;

			const item = itemOverrides.get(visibleType);
			if (item) {
				sorted.push({ partType: visibleType, flippedPartType: visibleType, partId: item, color: null, isColorable: false, frames: actionAnimation?.parts.get(visibleType) ?? defaultFrames ?? [0] });
				continue;
			}

			// An item the action holds (ri / li), or a part an effect adds: drawn with the action's parameter as its id.
			if (!activeTypes.includes(visibleType)) continue;
			const effectAdd = animation?.adds.find((add) => add.id === visibleType);
			if (effectAdd) {
				// AddDataContainer: a part with a blend (in percent) is see-through, as a car's windscreen.
				sorted.push({ partType: visibleType, flippedPartType: visibleType, partId: effectAdd.base === '' ? '1' : active.parameter || '1', color: null, isColorable: false, frames: defaultFrames ?? [0], alpha: effectAdd.blend < 1 ? effectAdd.blend : undefined });
				continue;
			}
			const owner = structure.geometry.bodyPartOfItem(geometry, visibleType);
			const definition = structure.partDefinition(visibleType);
			if (owner?.id === bodyPartId && definition?.appendToFigure) {
				sorted.push({ partType: visibleType, flippedPartType: visibleType, partId: active.parameter || '1', color: null, isColorable: false, frames: actionAnimation?.parts.get(visibleType) ?? defaultFrames ?? [0] });
			}
		}

		return sorted;
	}
};

/** Whether a pet has art of its own for sitting, rather than that of a standing one or an empty picture. */
const petSits = (parts: { type: string; id: number }[], libraries: FigureLibrary[]): boolean => {
	const pet = parts.find((part) => part.type === 'pt');
	if (!pet) return false;
	const sourceOf = (name: string) => libraries.map((library) => library.sourceOf(library.resolveName(name))).find((source) => source !== null) ?? null;
	return [0, 2].some((direction) => {
		const name = `h_sit_pt_${pet.id}_${direction}_0`;
		const sprite = findSprite(libraries, name);
		return !!sprite && sprite.width > 1 && sprite.height > 1 && sourceOf(name) === name && sourceOf(`h_std_pt_${pet.id}_${direction}_0`) !== name;
	});
};

/** AvatarStructure.getFigurePartFrames: how many frames of this part exist (at most 24), for the frame counter. */
const figurePartFrames = (assetPartDefinition: string, partType: string, partId: number, direction: number, libraries: FigureLibrary[]): number[] => {
	const assetDirection = direction > 3 && direction < 7 ? 6 - direction : direction;
	const base = `h_${assetPartDefinition}_${partType}_${partId}_${assetDirection}_`;
	if (!hasAsset(libraries, `${base}0`)) return [0];
	let count = 1;
	while (count < 24 && hasAsset(libraries, `${base}${count}`)) count++;
	return Array.from({ length: count }, (_, index) => index);
};

/** AvatarImageCache.collectBodyPartData: the body part's parts as placed sprites, back to front. */
const collectBodyPartData = (direction: number, containers: PartContainer[], frameCount: number, action: ActiveAction, defaultState: string, libraries: FigureLibrary[], target: PlacedSprite[]): void => {
	const isFlipped = DIRECTION_IS_FLIPPED[direction];
	let assetPartDefinition = action.definition.assetPartDefinition;

	for (let index = containers.length - 1; index >= 0; index--) {
		const container = containers[index];
		if (direction === 7 && (container.partType === 'fc' || container.partType === 'ey')) continue;
		if (container.partType === 'ri' && !container.partId) continue;

		const frame = container.frames.length ? container.frames[frameCount % container.frames.length] : 0;
		let frameNumber = 0;
		if (typeof frame === 'object') {
			frameNumber = frame.number;
			if (frame.assetPartDefinition) assetPartDefinition = frame.assetPartDefinition;
		} else frameNumber = frame;

		let partType = container.partType;
		let assetDirection = direction;
		let flipH = false;

		if (isFlipped) {
			const handFlip =
				(assetPartDefinition === 'wav' && (partType === LEFT_HAND || partType === 'ls' || partType === 'lc')) ||
				(assetPartDefinition === 'drk' && (partType === RIGHT_HAND || partType === 'rs' || partType === 'rc')) ||
				(assetPartDefinition === 'blw' && partType === RIGHT_HAND) ||
				(assetPartDefinition === 'sig' && partType === LEFT_HAND) ||
				(assetPartDefinition === 'respect' && partType === LEFT_HAND) ||
				partType === 'ri' ||
				partType === 'li' ||
				partType === 'cp';
			if (handFlip) flipH = true;
			else {
				assetDirection = direction === 4 ? 2 : direction === 5 ? 1 : direction === 6 ? 0 : direction;
				if (container.flippedPartType !== partType) partType = container.flippedPartType;
			}
		}

		const id = container.partId;
		const candidates = [
			`h_${assetPartDefinition}_${partType}_${id}_${assetDirection}_${frameNumber}`,
			`h_${assetPartDefinition}_${partType}_${id}_${assetDirection}_0`,
			`h_${defaultState}_${partType}_${id}_${assetDirection}_${frameNumber}`,
			`h_${defaultState}_${partType}_${id}_${assetDirection}_0`
		];

		let sprite: Sprite | null = null;
		for (const name of candidates) {
			sprite = findSprite(libraries, name);
			if (sprite) break;
		}
		if (!sprite) continue;

		// GraphicAsset keeps the manifest offset negated; the renderer negates it back here.
		let offsetX = sprite.offsetX;
		const offsetY = sprite.offsetY;
		if (flipH) offsetX += 65;

		let x = Math.trunc(-offsetX - 33);
		const y = Math.trunc(-offsetY);
		let drawFlipped = flipH !== sprite.flipH;

		if (assetPartDefinition === 'lay') x += 53;
		if (isFlipped) {
			drawFlipped = !drawFlipped;
			if (!flipH) x = Math.trunc(-x - sprite.width);
			else x += 65;
		}

		target.push({ sprite, x, y, flipH: drawFlipped, color: container.isColorable ? container.color : null, alpha: container.alpha });
	}
};

/** One sprite as a picture of its whole (untrimmed) size, mirrored if asked, without its colour. */
export const spriteImage = (sprite: Sprite, flipH: boolean): RgbaImage => {
	const width = Math.max(1, sprite.width);
	const height = Math.max(1, sprite.height);
	const data = new Uint8Array(width * height * 4);
	const sheet = sprite.sheet.data;
	const sheetWidth = sprite.sheet.width;
	for (let sy = 0; sy < sprite.cropHeight; sy++) {
		const ty = sprite.trimY + sy;
		if (ty >= height) continue;
		for (let sx = 0; sx < sprite.cropWidth; sx++) {
			const tx = flipH ? width - 1 - (sprite.trimX + sx) : sprite.trimX + sx;
			if (tx < 0 || tx >= width) continue;
			const from = ((sprite.y + sy) * sheetWidth + sprite.x + sx) * 4;
			data.set(sheet.subarray(from, from + 4), (ty * width + tx) * 4);
		}
	}
	return { width, height, data };
};

/** Draws the placed sprites onto a canvas with the avatar's origin at (originX, originY). Colour is AIR's multiply. */
export const compose = (sprites: PlacedSprite[], width: number, height: number, originX: number, originY: number, onto?: RgbaImage): RgbaImage => {
	const data = onto && onto.width === width && onto.height === height ? onto.data : new Uint8Array(width * height * 4);

	for (const placed of sprites) {
		const { sprite } = placed;
		const sheet = sprite.sheet.data;
		const sheetWidth = sprite.sheet.width;
		const r = placed.color === null ? 255 : (placed.color >> 16) & 0xff;
		const g = placed.color === null ? 255 : (placed.color >> 8) & 0xff;
		const b = placed.color === null ? 255 : placed.color & 0xff;
		const left = originX + placed.x;
		const top = originY + placed.y;

		// The sprite's pixels, at their place inside its whole (untrimmed) size; mirrored within that whole size.
		for (let sy = 0; sy < sprite.cropHeight; sy++) {
			const ty = top + sprite.trimY + sy;
			if (ty < 0 || ty >= height) continue;
			for (let sx = 0; sx < sprite.cropWidth; sx++) {
				const tx = left + (placed.flipH ? sprite.width - 1 - (sprite.trimX + sx) : sprite.trimX + sx);
				if (tx < 0 || tx >= width) continue;
				const from = ((sprite.y + sy) * sheetWidth + sprite.x + sx) * 4;
				const alpha = placed.alpha === undefined ? sheet[from + 3] : Math.round(sheet[from + 3] * placed.alpha);
				if (!alpha) continue;

				const to = (ty * width + tx) * 4;
				const red = (sheet[from] * r) / 255;
				const green = (sheet[from + 1] * g) / 255;
				const blue = (sheet[from + 2] * b) / 255;

				if (placed.blend === 'add') {
					// Additive (ink 33): the sprite's light is added to what is below. On a see-through picture its
					// brightness is its opacity: black adds nothing, white shines fully (the client adds it to the room).
					const light = Math.max(red, green, blue) / 255;
					if (!light) continue;
					const a = (alpha / 255) * light;
					const below = data[to + 3] / 255;
					const out = Math.min(1, a + below);
					const channel = (source: number, at: number) => Math.round(Math.min(255, (source / light) * a + data[at] * below) / out);
					data[to] = channel(red, to);
					data[to + 1] = channel(green, to + 1);
					data[to + 2] = channel(blue, to + 2);
					data[to + 3] = Math.round(out * 255);
					continue;
				}

				if (alpha === 255 || data[to + 3] === 0) {
					data[to] = Math.round(red);
					data[to + 1] = Math.round(green);
					data[to + 2] = Math.round(blue);
					data[to + 3] = alpha;
					continue;
				}

				const a = alpha / 255;
				const below = data[to + 3] / 255;
				const out = a + below * (1 - a);
				data[to] = Math.round((red * a + data[to] * below * (1 - a)) / out);
				data[to + 1] = Math.round((green * a + data[to + 1] * below * (1 - a)) / out);
				data[to + 2] = Math.round((blue * a + data[to + 2] * below * (1 - a)) / out);
				data[to + 3] = Math.round(out * 255);
			}
		}
	}

	return { width, height, data };
};

/**
 * An effect's colour for the avatar (AvatarDataContainer, as AIR's AvatarImage applies it): the avatar in grey, looked
 * up on a background-to-foreground scale (Ice: white to cyan, X-ray: dark to green); ink 37 instead multiplies the
 * colours by the foreground and draws the avatar at half opacity (Ghost).
 */
export const tintAvatar = (image: RgbaImage, avatarData: EffectAvatarData): RgbaImage => {
	const fr = (avatarData.foreground >> 16) & 0xff;
	const fg = (avatarData.foreground >> 8) & 0xff;
	const fb = avatarData.foreground & 0xff;
	const br = (avatarData.background >> 16) & 0xff;
	const bg = (avatarData.background >> 8) & 0xff;
	const bb = avatarData.background & 0xff;
	const grayscale = avatarData.ink !== 37;
	const step = (from: number, to: number, index: number) => Math.max(0, Math.min(255, Math.round(from + ((to - from) * (index + 1)) / 255)));

	const data = image.data;
	for (let at = 0; at < data.length; at += 4) {
		if (!data[at + 3]) continue;
		if (grayscale) {
			// AIR: the avatar in grey (the channels' average), that grey looked up on the background-to-foreground scale.
			const grey = Math.round((data[at] + data[at + 1] + data[at + 2]) / 3);
			data[at] = step(br, fr, grey);
			data[at + 1] = step(bg, fg, grey);
			data[at + 2] = step(bb, fb, grey);
		} else {
			data[at] = Math.round((data[at] * fr) / 255);
			data[at + 1] = Math.round((data[at + 1] * fg) / 255);
			data[at + 2] = Math.round((data[at + 2] * fb) / 255);
			data[at + 3] = Math.round(data[at + 3] / 2);
		}
	}
	return image;
};
