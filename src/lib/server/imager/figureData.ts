/**
 * The hotel's FigureData.json (set types, sets, palettes) and FigureMap.json (which library holds which part), read
 * the way the renderer reads them (Octane-Renderer packages/avatar/src/structure/figure, AvatarAssetDownloadManager).
 */

export interface FigurePart {
	id: number;
	type: string;
	index: number;
	/** 1-based index into the figure's colours for this part; 0 or less = not coloured. */
	colorLayerIndex: number;
}

export interface FigurePartSet {
	id: number;
	parts: FigurePart[];
	hiddenLayers: string[];
}

export interface SetType {
	type: string;
	paletteId: number;
	sets: Map<number, FigurePartSet>;
}

export class FigureData {
	private readonly setTypes = new Map<string, SetType>();
	private readonly palettes = new Map<number, Map<number, number>>();

	constructor(data: unknown) {
		const root = data as { palettes?: unknown[]; setTypes?: unknown[] };
		if (!root || !Array.isArray(root.palettes) || !Array.isArray(root.setTypes)) throw new Error('FigureData.json has no palettes or setTypes');

		for (const item of root.palettes) {
			const palette = item as { id?: number; colors?: { id?: number; hexCode?: string }[] };
			if (!Number.isInteger(palette?.id)) continue;
			const colors = new Map<number, number>();
			for (const color of palette.colors ?? []) {
				if (Number.isInteger(color?.id) && /^[0-9a-fA-F]{6}$/.test(color.hexCode ?? '')) colors.set(color.id as number, parseInt(color.hexCode as string, 16));
			}
			this.palettes.set(palette.id as number, colors);
		}

		for (const item of root.setTypes) {
			const setType = item as { type?: string; paletteId?: number; sets?: unknown[] };
			if (typeof setType?.type !== 'string') continue;
			const sets = new Map<number, FigurePartSet>();

			for (const rawSet of setType.sets ?? []) {
				const set = rawSet as { id?: number; parts?: { id?: number; type?: string; index?: number; colorindex?: number }[]; hiddenLayers?: { partType?: string }[] };
				if (!Number.isInteger(set?.id)) continue;
				const parts: FigurePart[] = [];

				for (const rawPart of set.parts ?? []) {
					if (!Number.isInteger(rawPart?.id) || typeof rawPart.type !== 'string') continue;
					const part: FigurePart = { id: rawPart.id as number, type: rawPart.type, index: Number(rawPart.index) || 0, colorLayerIndex: rawPart.colorindex ?? -1 };
					// FigurePartSet: a part goes before the first part of its own type whose index is not above its own.
					const at = parts.findIndex((existing) => existing.type === part.type && existing.index <= part.index);
					if (at === -1) parts.push(part);
					else parts.splice(at, 0, part);
				}

				sets.set(set.id as number, { id: set.id as number, parts, hiddenLayers: (set.hiddenLayers ?? []).map((layer) => layer?.partType).filter((type): type is string => typeof type === 'string') });
			}

			this.setTypes.set(setType.type, { type: setType.type, paletteId: Number(setType.paletteId), sets });
		}
	}

	getSetType(type: string): SetType | null {
		return this.setTypes.get(type) ?? null;
	}

	/** The colour (0xRRGGBB) with this id in the palette, or null. */
	getColor(paletteId: number, colorId: number): number | null {
		if (!Number.isInteger(colorId) || colorId < 0) return null;
		return this.palettes.get(paletteId)?.get(colorId) ?? null;
	}
}

export interface LibraryRef {
	name: string;
	revision: number;
}

export class FigureMap {
	private readonly parts = new Map<string, LibraryRef[]>();

	constructor(data: unknown) {
		const root = data as { libraries?: { id?: string; revision?: number; parts?: { id?: number; type?: string }[] }[] };
		if (!root || !Array.isArray(root.libraries)) throw new Error('FigureMap.json has no libraries');

		const names = new Set<string>();
		for (const library of root.libraries) {
			// Library names become file names: only plain names are accepted.
			if (typeof library?.id !== 'string' || !/^[A-Za-z0-9_-]{1,96}$/.test(library.id) || names.has(library.id)) continue;
			names.add(library.id);
			const ref = { name: library.id, revision: Number(library.revision) || 0 };
			for (const part of library.parts ?? []) {
				if (!Number.isInteger(part?.id) || typeof part.type !== 'string') continue;
				const key = `${part.type}:${part.id}`;
				this.parts.set(key, [...(this.parts.get(key) ?? []), ref]);
			}
		}
	}

	/**
	 * Every library with this part, as the client loads them all and takes what the first one has. NFT libraries repeat
	 * the common parts (a body, hands): they only count for a part no other library has.
	 */
	getLibraries(type: string, id: number | string): LibraryRef[] {
		const all = this.parts.get(`${type}:${id}`) ?? [];
		const standard = all.filter((ref) => !ref.name.toLowerCase().includes('nft'));
		return standard.length ? standard : all;
	}
}
