/**
 * The Prime accent colour and the shades the old layout made from it (layouts/app.blade.php): a lighter hover
 * colour, a darker strong colour, the text colour that reads on it, and the CSS variables carrying them.
 */
const hexToRgb = (hex: string): [number, number, number] => {
	const value = hex.replace('#', '');
	return [Number.parseInt(value.slice(0, 2), 16), Number.parseInt(value.slice(2, 4), 16), Number.parseInt(value.slice(4, 6), 16)];
};

const mix = (rgb: [number, number, number], target: [number, number, number], weight: number): string =>
	'#' + rgb.map((channel, index) => Math.max(0, Math.min(255, Math.round(channel + (target[index] - channel) * weight))).toString(16).padStart(2, '0')).join('');

export const DEFAULT_ACCENT = '#8edb32';

export const accentVariables = (accent: string | undefined, backgroundImage: string | undefined): string => {
	const colour = accent && /^#[0-9a-fA-F]{6}$/.test(accent) ? accent.toLowerCase() : DEFAULT_ACCENT;
	const rgb = hexToRgb(colour);
	const hover = mix(rgb, [255, 255, 255], 0.16);
	const strong = mix(rgb, [0, 0, 0], 0.25);
	const text = (rgb[0] * 299 + rgb[1] * 587 + rgb[2] * 114) / 1000 > 150 ? '#071005' : '#ffffff';
	const variables = [
		`--prime-accent:${colour}`,
		`--prime-accent-rgb:${rgb.join(',')}`,
		`--prime-accent-hover:${hover}`,
		`--prime-accent-strong:${strong}`,
		`--prime-accent-text:${text}`,
		`--hp-green:${colour}`,
		`--hp-green-2:${hover}`,
		`--hps-green:${colour}`,
		`--hps-green-bright:${hover}`
	];
	// Theme settings images are checked when saved and read (no quotes or brackets): safe inside url("...").
	if (backgroundImage) variables.push(`--hp-global-bg-image:url("${backgroundImage}")`);
	return variables.join(';');
};

/** Today's site design as the old layout applied a season: the extra variables and the body classes. */
export interface DesignLike {
	slug: string;
	secondary: string;
	surface: string;
	surfaceRaised: string;
	surfaceDeep: string;
}

export const designVariables = (design: DesignLike | null): string => {
	if (!design) return '';
	const rgb = hexToRgb(design.secondary);
	return [
		`--prime-seasonal-secondary:${design.secondary}`,
		`--prime-seasonal-secondary-rgb:${rgb.join(',')}`,
		`--prime-seasonal-surface:${design.surface}`,
		`--prime-seasonal-surface-raised:${design.surfaceRaised}`,
		`--prime-seasonal-surface-deep:${design.surfaceDeep}`
	].join(';');
};

export const designClasses = (design: DesignLike | null): string[] => (design ? ['hp-seasonal-theme', `hp-seasonal-theme--${design.slug}`] : []);
