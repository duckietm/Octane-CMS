import type { FigureParts } from './render';

/**
 * A figure string ("hd-180-1.ch-210-66.lg-270-82") read as AvatarFigureContainer does: one entry per part type, the
 * last one winning. Only two-letter part types and numeric ids and colours are accepted, with fixed limits, so the
 * text can never reach a file name or grow the work done for it. A part that cannot be read is left out, as the client
 * and Habbo's imager do: looks in a hotel's database have loose dashes ("hr-100-") and leftovers of other clients.
 */

export const MAX_FIGURE_LENGTH = 512;
const MAX_PARTS = 24;
const MAX_COLORS = 4;
const TYPE = /^[a-z]{2}$/;
const NUMBER = /^\d{1,9}$/;

export const parseFigure = (value: string): FigureParts | null => {
	if (!value || value.length > MAX_FIGURE_LENGTH) return null;

	const parts: FigureParts = new Map();
	const pieces = value.split('.');
	if (pieces.length > MAX_PARTS) return null;

	for (const piece of pieces) {
		const [type, setId = '', ...rest] = piece.split('-');
		if (!TYPE.test(type) || !NUMBER.test(setId)) continue;
		// An open place keeps its number: the colour after it is still the second one. At the end as well: a part with a
		// colour nobody knows is not coloured, while one without any takes over that of the part before it.
		const colors = rest.slice(0, MAX_COLORS).map((color) => (NUMBER.test(color) ? Number(color) : 0));
		parts.delete(type);
		parts.set(type, { setId: Number(setId), colors });
	}

	return parts.size ? parts : null;
};

/** The figure written back in one fixed form (the cache key): same parts, same order, no stray dots or extra colours. */
export const figureString = (parts: FigureParts): string =>
	[...parts].map(([type, part]) => [type, part.setId, ...part.colors].join('-')).join('.');
