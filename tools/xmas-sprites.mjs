// @ts-nocheck -- a plain Node script, run outside the app (no types needed).
/**
 * Draws the pixel sprites of the X-Mas corner scene (lib/components/Presents.svelte) in the Habbo style: every part a
 * flat colour with hard pixel edges, a lighter top edge, a darker side and a one-pixel outline of its own (a darker
 * shade of its colour), so parts stand apart the way Habbo's furni do. A part that moves is a strip of frames, the way
 * Habbo animates, not a vector turned at an angle.
 *
 * Run it after changing the scene below: node tools/xmas-sprites.mjs
 * It needs Playwright's Chromium (npm i -D playwright && npx playwright install chromium), which draws the shapes. It
 * writes static/assets/xmas/<sprite>.png and src/lib/components/xmasSprites.ts (where each sprite goes); both are
 * committed, so the website itself needs nothing of this.
 *
 * Coordinates are scene units, one unit one pixel: the scene runs from x -300 to 742 and y -40 to 112 (the ground).
 */
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(join(ROOT, 'package.json'));

/** A part of a sprite: SVG shapes, drawn and outlined together. outline and shade default to true. */
const part = (svg, { outline = true, shade = true } = {}) => ({ svg, outline, shade });
/** Several things of one kind, no outline or shading: faces, small dots, thin lines on a part. */
const detail = (svg) => part(svg, { outline: false, shade: false });
/** Turns a sprite's frame: SVG wrapped in a rotation around a point. */
const turned = (angle, x, y, parts) => parts.map((each) => ({ ...each, svg: `<g transform="rotate(${angle} ${x} ${y})">${each.svg}</g>` }));
/** A colour mixed with white (amount 0..1). */
const lighter = (hex, amount) => {
	const n = parseInt(hex.slice(1), 16);
	const mix = (c) => Math.round(c + (255 - c) * amount);
	return '#' + [n >> 16, (n >> 8) & 255, n & 255].map((c) => mix(c).toString(16).padStart(2, '0')).join('');
};

// ---------------------------------------------------------------------------------------------------------------
// The scene. Each sprite: its parts per frame, back to front. Positions are worked out from what is drawn.
// ---------------------------------------------------------------------------------------------------------------

const sleighBack = [
	// The traces and the reins, to the reindeer's harness (they run under its body).
	detail(`<path d="M-226 70 Q-214 76 -196 67" stroke="#5a2a10" stroke-width="1.6" fill="none" /><path d="M-239 60 Q-218 64 -197 57" stroke="#5a2a10" stroke-width="1.2" fill="none" />`),
	part(`<path d="M-282 88 L-282 98 M-263 88 L-263 98 M-244 88 L-244 98" stroke="#c89300" stroke-width="2" /><path d="M-294 98 L-236 98 Q-220 98 -219 87 Q-218 78 -226 79 Q-231 81 -228 85" stroke="#e0a800" stroke-width="2.6" stroke-linecap="round" fill="none" />`, { shade: false }),
	part(`<ellipse cx="-281" cy="52" rx="10" ry="13" fill="#a5703c" />`),
	part(`<path d="M-285 39.5 q4 -6 8 0" stroke="#7a4d29" stroke-width="2.4" stroke-linecap="round" fill="none" />`, { shade: false }),
	part(`<path d="M-289 43 q5 -3 10 -2 q5 1 7 5" stroke="#ffffff" stroke-width="2.6" stroke-linecap="round" fill="none" />`, { shade: false }),
	part(`<rect x="-236" y="59" width="10" height="10" fill="#23ad59" /><rect x="-232" y="59" width="2" height="10" fill="#ffcf3f" /><path d="M-231 59 q-4 -4 -5.5 -1 q2.5 1.6 5.5 1 q4 -4 5.5 -1 q-2.5 1.6 -5.5 1" fill="#ffcf3f" />`)
];

const santa = [
	part(`<ellipse cx="-257" cy="58" rx="12.5" ry="13" fill="#d72631" /><rect x="-259" y="46" width="4" height="24" fill="#ffffff" /><rect x="-269" y="61" width="25" height="4" fill="#2b2b2b" /><rect x="-259" y="60" width="5" height="5" fill="none" stroke="#ffcf3f" stroke-width="1.2" />`),
	part(`<path d="M-249 51 Q-243 55 -240 59" stroke="#c11f2a" stroke-width="6" stroke-linecap="round" fill="none" /><path d="M-243.5 55.5 L-241 53" stroke="#ffffff" stroke-width="3" stroke-linecap="round" /><circle cx="-239" cy="60" r="2.8" fill="#2b2b2b" />`, { shade: false }),
	part(`<circle cx="-256" cy="37" r="7.5" fill="#f6c9a4" /><path d="M-264 37 Q-265 50 -256 54 Q-247 50 -248 37 Q-252 43 -256 43 Q-260 43 -264 37 Z" fill="#ffffff" />`, { shade: false }),
	detail(`<path d="M-256 40.5 q-3 -2 -6 0.5 q3 1.5 6 -0.5 q3 -2 6 0.5 q-3 1.5 -6 -0.5" fill="#e3e9ef" /><circle cx="-256" cy="39" r="1.5" fill="#e88a7a" /><rect x="-260" y="35" width="2" height="2" fill="#2b2b2b" /><rect x="-254" y="35" width="2" height="2" fill="#2b2b2b" /><rect x="-262" y="38" width="2" height="1" fill="#f2a6a0" /><rect x="-251" y="38" width="2" height="1" fill="#f2a6a0" />`),
	part(`<path d="M-263.5 32 C-263 20 -251 18 -248.5 32 Z" fill="#d72631" /><path d="M-258 21 Q-267 17 -271 25" stroke="#d72631" stroke-width="4.5" stroke-linecap="round" fill="none" />`),
	part(`<circle cx="-271" cy="26" r="3.2" fill="#ffffff" /><rect x="-265" y="30" width="18" height="4.5" rx="2" fill="#ffffff" />`, { shade: false })
];

const sleighFront = [
	part(`<path d="M-290 46 L-290 80 Q-290 90 -279 90 L-240 90 Q-225 90 -223 72 L-223 66 Q-238 72 -254 69 L-270 65 L-279 47 Q-284 40 -290 46 Z" fill="#c8202b" />`),
	detail(`<path d="M-290 46 Q-284 40 -279 47 L-270 65 L-254 69 Q-238 72 -223 66" fill="none" stroke="#ffcf3f" stroke-width="2.2" stroke-linejoin="round" /><path d="M-272 80 q4 -8 10 -3 q4 4 -1 6 q-3 0 -2 -3 M-252 80 q4 -8 10 -3 q4 4 -1 6 q-3 0 -2 -3" stroke="#ffcf3f" stroke-width="1.5" fill="none" />`),
	part(`<circle cx="-289" cy="45" r="3.5" fill="#ffcf3f" />`, { shade: false }),
	part(`<path d="M-293 46 q3 -6 8 -4 q4 0 6 5 q-7 -2 -14 -1z" fill="#ffffff" />`, { shade: false })
];

const bell = [part(`<path d="M-223 66 L-223 70" stroke="#7a4d29" stroke-width="1.2" /><circle cx="-223" cy="72.5" r="3" fill="#ffcf3f" />`, { shade: false })];

const reindeer = [
	part(`<rect x="-191" y="72" width="4.5" height="28" fill="#7a4d29" /><rect x="-169" y="72" width="4.5" height="28" fill="#7a4d29" />`),
	part(`<rect x="-198" y="72" width="5" height="28" fill="#8f5d34" /><rect x="-176" y="72" width="5" height="28" fill="#8f5d34" />`),
	part(`<rect x="-198.5" y="97" width="6" height="4" fill="#3a2414" /><rect x="-176.5" y="97" width="6" height="4" fill="#3a2414" /><rect x="-191.5" y="97" width="5.5" height="4" fill="#3a2414" /><rect x="-169.5" y="97" width="5.5" height="4" fill="#3a2414" />`, { shade: false }),
	part(`<ellipse cx="-205" cy="58" rx="4" ry="3" fill="#f3e6d4" transform="rotate(-30 -205 58)" />`, { shade: false }),
	part(`<ellipse cx="-182" cy="65" rx="23" ry="13" fill="#9a6a3f" />`),
	detail(`<ellipse cx="-181" cy="71" rx="15" ry="5" fill="#c99d6e" />`),
	part(`<path d="M-196 53.5 Q-199 65 -196 76.5" stroke="#d72631" stroke-width="3.2" fill="none" />`, { shade: false }),
	part(`<path d="M-171 62 L-163 38 L-153 41 L-158 66 Z" fill="#9a6a3f" />`),
	part(`<path d="M-169.5 55 L-157.5 58" stroke="#d72631" stroke-width="4" stroke-linecap="round" />`, { shade: false }),
	part(`<circle cx="-163" cy="60.5" r="2.6" fill="#ffcf3f" />`, { shade: false })
];

const reindeerHead = [
	part(`<path d="M-157 31 L-161 18 L-167 12 M-161 18 L-157 11 M-163.5 15 L-169 17.5 M-152 31 L-150 17 L-145 11 M-150 17 L-154 10.5 M-148.5 14 L-143 15.5" stroke="#6b4423" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" fill="none" />`, { shade: false }),
	part(`<ellipse cx="-162" cy="32" rx="4.5" ry="2" fill="#8a5a32" transform="rotate(-25 -162 32)" />`, { shade: false }),
	part(`<ellipse cx="-155" cy="38" rx="9" ry="7.5" fill="#a8744a" />`),
	part(`<ellipse cx="-146.5" cy="42" rx="6.5" ry="4.8" fill="#c99d6e" />`, { shade: false }),
	detail(`<rect x="-156" y="34" width="2" height="3" fill="#2b2b2b" /><rect x="-155" y="34" width="1" height="1" fill="#ffffff" />`),
	part(`<circle cx="-141" cy="41" r="3" fill="#e0262f" />`)
];

const BAUBLES = [
	{ x: -116, y: 24, r: 2.6, fill: '#e23b3b' },
	{ x: -104, y: 33, r: 2.6, fill: '#2f86e0' },
	{ x: -122, y: 49, r: 3, fill: '#ffcf3f' },
	{ x: -106, y: 58, r: 3, fill: '#e23b3b' },
	{ x: -97, y: 47, r: 2.6, fill: '#ffffff' },
	{ x: -129, y: 76, r: 3.2, fill: '#2f86e0' },
	{ x: -114, y: 84, r: 3.2, fill: '#ffcf3f' },
	{ x: -98, y: 74, r: 3.2, fill: '#e23b3b' }
];
const STAR = 'M0.0 -7.0 L1.8 -2.4 L6.7 -2.2 L2.9 0.9 L4.1 5.7 L0.0 3.0 L-4.1 5.7 L-2.9 0.9 L-6.7 -2.2 L-1.8 -2.4 Z';
/** The tree; in its second frame every other bauble lights up and the star sparkles. */
const tree = (lit) => [
	part(`<rect x="-117" y="88" width="10" height="14" fill="#7a4a24" />`),
	part(`<path d="M-112 36 L-84 92 Q-112 97 -140 92 Z" fill="#1f7a3a" />`),
	part(`<path d="M-140 92 q5 -4 10 -1 q6 -3 11 0 q6 -3 12 0 q6 -3 11 0 q6 -3 12 1 q-28 5 -56 0z" fill="#ffffff" />`, { shade: false }),
	part(`<path d="M-112 18 L-89 66 Q-112 71 -135 66 Z" fill="#23893f" />`),
	part(`<path d="M-135 66 q5 -4 10 -1 q6 -3 11 0 q6 -3 11 0 q6 -3 11 1 q-22 4 -43 0z" fill="#ffffff" />`, { shade: false }),
	part(`<path d="M-112 2 L-94 40 Q-112 44 -130 40 Z" fill="#299647" />`),
	part(`<path d="M-130 40 q4 -3 9 -1 q5 -3 9 0 q5 -3 9 0 q5 -2 9 1 q-18 4 -36 0z" fill="#ffffff" />`, { shade: false }),
	detail(`<path d="M-124 30 Q-112 38 -100 28 M-128 56 Q-112 64 -95 52 M-133 82 Q-112 92 -91 78" stroke="#ffcf3f" stroke-width="1.4" fill="none" stroke-dasharray="2 2" />`),
	part(BAUBLES.map((b, i) => `<circle cx="${b.x}" cy="${b.y}" r="${b.r}" fill="${lit && i % 2 === 0 ? lighter(b.fill, 0.5) : b.fill}" />`).join(''), { shade: false }),
	detail(BAUBLES.map((b) => `<rect x="${Math.round(b.x - b.r * 0.5)}" y="${Math.round(b.y - b.r * 0.5)}" width="1" height="1" fill="#ffffff" />`).join('')),
	part(`<path transform="translate(-112 1)" d="${STAR}" fill="${lit ? '#ffe680' : '#ffd23f'}" />`, { shade: false }),
	...(lit ? [detail(`<rect x="-121" y="-4" width="1" height="1" fill="#ffffff" /><rect x="-103" y="-3" width="1" height="1" fill="#ffffff" /><rect x="-112" y="-9" width="1" height="1" fill="#ffffff" /><rect x="-118" y="6" width="1" height="1" fill="#ffffff" />`)] : [])
];

const snowman = [
	part(`<path d="M-53 52 L-72 40 M-66 44 L-70 36 M-66 44 L-75 45" stroke="#6b4423" stroke-width="2.2" stroke-linecap="round" fill="none" />`, { shade: false }),
	part(`<circle cx="-38" cy="86" r="22" fill="#ffffff" />`),
	part(`<circle cx="-38" cy="52" r="16" fill="#ffffff" />`),
	part(`<circle cx="-38" cy="25" r="12" fill="#ffffff" />`),
	detail(`<rect x="-39" y="46" width="3" height="3" fill="#2b2b2b" /><rect x="-39" y="54" width="3" height="3" fill="#2b2b2b" /><rect x="-39" y="62" width="3" height="3" fill="#2b2b2b" /><rect x="-44" y="21" width="3" height="3" fill="#2b2b2b" /><rect x="-35" y="21" width="3" height="3" fill="#2b2b2b" /><rect x="-44" y="30" width="2" height="2" fill="#2b2b2b" /><rect x="-41" y="31" width="2" height="2" fill="#2b2b2b" /><rect x="-38" y="32" width="2" height="2" fill="#2b2b2b" /><rect x="-35" y="31" width="2" height="2" fill="#2b2b2b" />`),
	part(`<path d="M-38 25.5 L-26 28 L-38 29.5 Z" fill="#f28a1d" />`, { shade: false }),
	part(`<rect x="-51" y="34" width="26" height="6" fill="#d72631" />`),
	part(`<rect x="-33" y="37" width="6" height="17" fill="#c11f2a" transform="rotate(-10 -30 37)" /><rect x="-33" y="47" width="6" height="2.5" fill="#ffffff" transform="rotate(-10 -30 37)" />`, { shade: false }),
	part(`<rect x="-46" y="-4" width="16" height="17" fill="#2a2a2a" /><rect x="-46" y="8" width="16" height="3" fill="#d72631" />`),
	part(`<rect x="-51" y="12" width="26" height="4" fill="#222222" />`)
];

/** The snowman's waving arm, turned around his shoulder. */
const snowmanArm = [part(`<path d="M-23 52 L-5 38 M-11 43 L-9 34 M-11 43 L-2 45" stroke="#6b4423" stroke-width="2.2" stroke-linecap="round" fill="none" />`, { shade: false })];

const bow = (x, y, loop, knot) =>
	part(`<g transform="translate(${x} ${y})"><ellipse cx="-6" cy="-4" rx="7" ry="4.5" transform="rotate(-28 -6 -4)" fill="${loop}" /><ellipse cx="6" cy="-4" rx="7" ry="4.5" transform="rotate(28 6 -4)" fill="${loop}" /><circle cx="0" cy="-1.5" r="3.2" fill="${knot}" /></g>`, { shade: false });

const presents = [
	part(`<rect x="76" y="32" width="40" height="68" fill="#1e9b4f" /><rect x="92" y="32" width="8" height="68" fill="#e23b3b" />`),
	part(`<rect x="72" y="23" width="48" height="12" fill="#23ad59" /><rect x="92" y="23" width="8" height="12" fill="#f04848" />`),
	part(`<rect x="18" y="50" width="60" height="50" fill="#d72631" /><rect x="44" y="50" width="8" height="50" fill="#ffcf3f" /><rect x="18" y="70" width="60" height="7" fill="#ffcf3f" />`),
	part(`<rect x="14" y="41" width="68" height="12" fill="#e8343f" /><rect x="44" y="41" width="8" height="12" fill="#ffd95e" />`),
	part(`<path d="M14 43 q4 -5 9 -2 q5 -4 10 -1 q6 -4 11 0 q3 -3 8 0 q5 -4 11 -1 q5 -3 9 1 q4 -2 6 2 l0 2 q-34 3 -68 0z" fill="#ffffff" />`, { shade: false }),
	part(`<path d="M72 25 q4 -5 9 -1 q4 -4 8 -1 q6 -3 10 0 q5 -4 10 -1 q4 -2 7 2 q2 0 4 2 l0 1 q-24 3 -48 0z" fill="#ffffff" />`, { shade: false }),
	bow(48, 41, '#ffcf3f', '#f2b705'),
	bow(96, 23, '#e23b3b', '#c32121')
];

const presentBlue = [
	part(`<rect x="112" y="68" width="36" height="32" fill="#2f86e0" /><rect x="126" y="68" width="8" height="32" fill="#ffffff" />`),
	part(`<rect x="108" y="59" width="44" height="11" fill="#3b95f0" /><rect x="126" y="59" width="8" height="11" fill="#ffffff" />`),
	part(`<path d="M108 61 q4 -5 9 -1 q5 -4 10 -1 q5 -3 9 0 q5 -3 9 0 q4 -1 7 2 l0 1 q-22 3 -44 0z" fill="#ffffff" />`, { shade: false }),
	bow(130, 59, '#ffffff', '#d5dee7')
];

/** The gingerbread house; its windows glow brighter in the second frame. */
const house = (glow) => [
	part(`<rect x="208" y="34" width="10" height="20" fill="#b8733a" />`),
	part(`<rect x="206.5" y="32" width="13" height="4.5" fill="#ffffff" />`, { shade: false }),
	part(`<rect x="170" y="62" width="52" height="38" fill="#b8733a" />`),
	detail(`<path d="M171 63 L196 41 L221 63 Z" fill="#c4803f" /><path d="M170 92 q3.25 4 6.5 0 q3.25 4 6.5 0 q3.25 4 6.5 0 q3.25 4 6.5 0 q3.25 4 6.5 0 q3.25 4 6.5 0 q3.25 4 6.5 0 q3.25 4 6.5 0" stroke="#ffffff" stroke-width="1.4" fill="none" />`),
	part(`<circle cx="196" cy="53" r="4.5" fill="#ffffff" /><path d="M196 49 L196 57 M192 53 L200 53" stroke="#e23b3b" stroke-width="1.2" />`, { shade: false }),
	part(`<path d="M162 66 L196 32 L230 66 L224 70 L196 42 L168 70 Z" fill="#6e3815" />`),
	detail(`<path d="M168 70 L196 42 L224 70" stroke="#ffffff" stroke-width="1.8" stroke-linejoin="round" fill="none" /><path d="M172 66 l0 3 M178 60 l0 4 M184 54 l0 3 M190 48 l0 4 M202 48 l0 4 M208 54 l0 3 M214 60 l0 4 M220 66 l0 3" stroke="#ffffff" stroke-width="1.6" />`),
	part(`<path d="M162.5 65.5 L196 32.5 L229.5 65.5" stroke="#ffffff" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" fill="none" />`, { shade: false }),
	part(`<circle cx="175" cy="60" r="2" fill="#e23b3b" /><circle cx="185" cy="50" r="2" fill="#23ad59" /><circle cx="196" cy="39" r="2" fill="#ffcf3f" /><circle cx="207" cy="50" r="2" fill="#2f86e0" /><circle cx="217" cy="60" r="2" fill="#e23b3b" />`, { shade: false }),
	...[175, 207].map((x) =>
		part(`<rect x="${x}" y="70" width="10" height="10" fill="#ffffff" /><rect x="${x + 1}" y="71" width="8" height="8" fill="${glow ? '#ffb347' : '#ffd76a'}" /><rect x="${x + 4.5}" y="71" width="1" height="8" fill="#ffffff" /><rect x="${x + 1}" y="74.5" width="8" height="1" fill="#ffffff" />`, { shade: false })
	),
	part(`<path d="M190 100 L190 84 Q196 76 202 84 L202 100 Z" fill="#ffffff" /><path d="M191.5 100 L191.5 84.5 Q196 78.5 200.5 84.5 L200.5 100 Z" fill="#6b3414" />`, { shade: false }),
	detail(`<rect x="198" y="91" width="2" height="2" fill="#ffcf3f" />`),
	...[{ x: 186, hook: -1 }, { x: 206, hook: 1 }].map((cane) =>
		part(`<path d="M${cane.x} 100 L${cane.x} 86 q0 -4 ${cane.hook * 3.5} -4 q${cane.hook * 3.5} 0 ${cane.hook * 3.5} 3.5" stroke="#ffffff" stroke-width="2.4" fill="none" /><path d="M${cane.x} 100 L${cane.x} 86 q0 -4 ${cane.hook * 3.5} -4 q${cane.hook * 3.5} 0 ${cane.hook * 3.5} 3.5" stroke="#e23b3b" stroke-width="2.4" stroke-dasharray="2 2" fill="none" />`, { shade: false })
	)
];

/**
 * A snow globe on the penguin's hill: a little pine and a snow mound under glass on a red base. Inside, the snow falls
 * through its frames (each flake a few pixels lower than in the frame before, coming back in at the top).
 */
const GLOBE = { x: 332, y: 46, r: 18 };
const GLOBE_FLAKES = [
	[324, 32], [337, 30], [344, 40], [320, 44], [330, 40], [340, 50], [326, 52], [335, 36], [347, 47], [318, 37], [331, 48], [342, 34]
];
const globe = (frame) => {
	const clip = `<clipPath id="inside"><circle cx="${GLOBE.x}" cy="${GLOBE.y}" r="${GLOBE.r - 1}" /></clipPath>`;
	const flakes = GLOBE_FLAKES.map(([x, y]) => [x, 28 + ((y - 28 + frame * 3) % 30)])
		.filter(([x, y]) => (x - GLOBE.x) ** 2 + (y - GLOBE.y) ** 2 < (GLOBE.r - 3) ** 2 && y < 56)
		.map(([x, y]) => `<rect x="${x}" y="${y}" width="2" height="2" fill="#ffffff" />`)
		.join('');
	return [
		part(`<path d="M317 72 L347 72 L344 61 L320 61 Z" fill="#a3202c" />`),
		detail(`<rect x="320" y="64" width="24" height="2" fill="#ffcf3f" /><rect x="331" y="66" width="2" height="2" fill="#ffcf3f" />`),
		part(`<circle cx="${GLOBE.x}" cy="${GLOBE.y}" r="${GLOBE.r}" fill="#b9e0f5" />`, { shade: false }),
		detail(`${clip}<g clip-path="url(#inside)"><rect x="310" y="26" width="44" height="12" fill="#a6d5f0" /><ellipse cx="${GLOBE.x}" cy="62" rx="20" ry="8" fill="#ffffff" /></g>`),
		part(`<path d="M332 33 L340 53 L324 53 Z" fill="#2e8b47" /><rect x="331" y="53" width="3" height="4" fill="#7a4a24" />`, { shade: false }),
		detail(`<rect x="331" y="31" width="2" height="2" fill="#ffd23f" /><rect x="328" y="45" width="2" height="2" fill="#e23b3b" /><rect x="335" y="48" width="2" height="2" fill="#2f86e0" /><rect x="333" y="40" width="1" height="1" fill="#ffcf3f" />`),
		detail(flakes),
		// The glass's shine: a curve of white pixels at the top left.
		detail(`<path d="M318 44 Q318 34 327 30" stroke="#ffffff" stroke-width="2" fill="none" /><rect x="320" y="49" width="2" height="2" fill="#ffffff" />`)
	];
};

/**
 * An ice rink right of the snow globe: two by two Habbo floor tiles (each 64 by 32), isometric the way Habbo's floors are
 * (lines two pixels across for one down). A diamond of ice on a slab, white boards with a red rail all round (the back
 * ones drawn behind the skater, the front ones in front), shine and skate marks on the ice.
 */
const RINK = { left: [358, 78], top: [422, 46], right: [486, 78], bottom: [422, 110] };
const corners = (...points) => points.map(([x, y]) => `${x},${y}`).join(' ');
/** A board along an edge: a wall `height` pixels tall over the line from a to b, with a red rail on top. */
const board = ([ax, ay], [bx, by], height) =>
	part(`<polygon points="${corners([ax, ay], [bx, by], [bx, by - height], [ax, ay - height])}" fill="#f4f7fa" /><polygon points="${corners([ax, ay - height + 2], [bx, by - height + 2], [bx, by - height], [ax, ay - height])}" fill="#d72631" />`);
const rinkBack = [
	part(`<polygon points="${corners(RINK.left, RINK.bottom, RINK.right, [486, 84], [422, 116], [358, 84])}" fill="#7fa6c2" />`),
	part(`<polygon points="${corners(RINK.left, RINK.top, RINK.right, RINK.bottom)}" fill="#cdeefc" />`, { shade: false }),
	detail(`<path d="M384 86 q16 -8 34 -5 q16 3 26 -5 M398 66 q14 6 30 0 M392 96 q20 4 40 -6" stroke="#a9d8ef" stroke-width="1" fill="none" /><path d="M376 80 l12 -6 M410 100 l16 -8 M440 62 l10 -5 M456 86 l10 -5" stroke="#ffffff" stroke-width="1" />`),
	board(RINK.left, RINK.top, 8),
	board(RINK.top, RINK.right, 8)
];
const rinkFront = [board(RINK.left, RINK.bottom, 5), board(RINK.bottom, RINK.right, 5)];

/**
 * A Habbo-style avatar at Habbo's own size (about 95 pixels with its hat), turned to the front right the way Habbo's
 * direction 2 is: a big rounded head with an ear, dash eyes and a little mouth, a beanie with a fold and a pom-pom, a
 * hoodie with its hood and strings, arms hanging at its sides, straight legs and sneakers (or skates). Drawn around its
 * feet at (0, 0); every part outlined in a darker shade of its own colour, as Habbo draws them.
 *
 * pose: 'stand', 'skate' (a leg back, arms out for balance), 'hold' (a snowball in the front hand), 'throw' (the
 * front arm up, as Habbo's wave), 'patLow' or 'patHigh' (the front arm reaching forward, down or up, to pat snow).
 */
const SKIN = '#f6c7a0';
const habbo = ({ hoodie, beanie, band, pom, pants, shoes, pose, scarf }) => {
	const skates = shoes === 'skate';
	const shoe = (x, y, w) =>
		skates
			? `<rect x="${x}" y="${y - 5}" width="${w}" height="5" fill="#ffffff" /><rect x="${x - 1}" y="${y}" width="${w + 3}" height="1.5" fill="#9aa8b5" />`
			: `<rect x="${x}" y="${y - 5}" width="${w}" height="5" rx="2" fill="${shoes}" /><rect x="${x}" y="${y - 1.5}" width="${w}" height="1.5" fill="#d9dee4" />`;
	const backLeg = pose === 'skate' ? `<path d="M-3 -32 L-10 -9" stroke="${pants}" stroke-width="7" fill="none" />` : `<rect x="-7" y="-33" width="7" height="28" fill="${pants}" />`;
	const backShoe = pose === 'skate' ? shoe(-15, -5, 9) : shoe(-8, -1, 9);
	const sleeve = (x, top, bottom) => `<rect x="${x}" y="${top}" width="5" height="${bottom - top}" rx="2" fill="${hoodie}" />`;
	const hand = (x, y) => `<rect x="${x}" y="${y}" width="5" height="4" rx="1.5" fill="${SKIN}" />`;
	const backArm = pose === 'skate' ? `<path d="M-6 -54 L-16 -42" stroke="${hoodie}" stroke-width="5" stroke-linecap="round" fill="none" />${hand(-19, -42)}` : `${sleeve(-12, -56, -34)}${hand(-12, -35)}`;
	const frontArm = {
		stand: `${sleeve(8, -56, -34)}${hand(8, -35)}`,
		skate: `<path d="M9 -54 L19 -46" stroke="${hoodie}" stroke-width="5" stroke-linecap="round" fill="none" />${hand(18, -47)}`,
		hold: `${sleeve(8, -56, -36)}${hand(8, -37)}`,
		throw: `${sleeve(10, -84, -52)}${hand(10, -88)}`,
		patLow: `<path d="M9 -53 L19 -38" stroke="${hoodie}" stroke-width="5" stroke-linecap="round" fill="none" />${hand(18, -38)}`,
		patHigh: `<path d="M9 -53 L21 -50" stroke="${hoodie}" stroke-width="5" stroke-linecap="round" fill="none" />${hand(21, -53)}`
	}[pose];
	return [
		part(backArm, { shade: false }),
		part(backLeg),
		part(backShoe, { shade: false }),
		part(`<rect x="0" y="-33" width="7" height="28" fill="${pants}" />`),
		part(shoe(0, 0, 11), { shade: false }),
		part(`<ellipse cx="-5" cy="-56" rx="6" ry="3.5" fill="${hoodie}" />`),
		part(`<path d="M-9 -51 Q-9 -58 -3 -58 L6 -58 Q11 -58 11 -51 L11 -31 L-9 -31 Z" fill="${hoodie}" />`),
		detail(`<rect x="2" y="-56" width="1" height="6" fill="#ffffff" /><rect x="6" y="-56" width="1" height="5" fill="#ffffff" />`),
		...(scarf ? [part(`<rect x="-8" y="-60" width="19" height="4" fill="${scarf}" /><rect x="-9" y="-58" width="4" height="10" fill="${scarf}" />`, { shade: false })] : []),
		...(pose === 'throw' ? [] : [part(frontArm, { shade: false })]),
		...(pose === 'hold' ? [part(`<circle cx="10.5" cy="-31" r="3.2" fill="#ffffff" />`, { shade: false })] : []),
		part(`<rect x="-12" y="-71" width="5" height="7" rx="2" fill="${SKIN}" />`, { shade: false }),
		part(`<path d="M-10 -74 Q-10 -85 2 -85 Q14 -85 14 -74 L14 -65 Q14 -57 6 -57 L-4 -57 Q-10 -57 -10 -64 Z" fill="${SKIN}" />`),
		detail(`<rect x="4" y="-71" width="1" height="3" fill="#2b2b2b" /><rect x="9" y="-71" width="1" height="3" fill="#2b2b2b" /><rect x="12" y="-67" width="2" height="1" fill="#e0a884" /><rect x="6" y="-62" width="4" height="1" fill="#b5695a" />`),
		part(`<path d="M-12 -72 Q-13 -91 2 -91 Q16 -91 15 -73 Z" fill="${beanie}" />`),
		part(`<rect x="-12" y="-77" width="27" height="5" fill="${band}" />`, { shade: false }),
		part(`<circle cx="-2" cy="-92" r="5" fill="${pom}" />`),
		// The thrown snowball is its own sprite, leaving this hand.
		...(pose === 'throw' ? [part(frontArm, { shade: false })] : [])
	];
};
/** An avatar's parts moved to stand at (x, y), turned round when `mirror`. */
const standing = (parts, x, y, mirror = false) =>
	parts.map((each) => ({ ...each, svg: `<g transform="translate(${x} ${y})${mirror ? ' scale(-1 1)' : ''}">${each.svg}</g>` }));

/** The skater, facing right (the page turns it round to skate back): a blue hoodie, a red scarf, a white beanie. */
const skater = standing(habbo({ hoodie: '#3d8bd6', beanie: '#f4f7fa', band: '#d9e2ea', pom: '#d72631', pants: '#2f3a52', shoes: 'skate', pose: 'skate', scarf: '#d72631' }), 392, 82);

/**
 * A snowball fight right of the rink: two Habbo avatars, each behind a low fort of snow blocks, throwing in turn. The
 * left one faces right; the right one is turned round (MIRROR is twice the middle between them), in other clothes. Their
 * frames: holding a snowball, then the arm up to throw (the snowball leaves the raised hand at x 533, y 13). The snowball flies
 * on its own sprite, and bursts into a splat on the other fort.
 */
const MIRROR = 1140;
const mirrored = (parts) => parts.map((each) => ({ ...each, svg: `<g transform="translate(${MIRROR} 0) scale(-1 1)">${each.svg}</g>` }));
const fighter = (pose, clothes) => standing(habbo({ ...clothes, pose }), 521, 100);
const LEFT_KID = { hoodie: '#f0b429', beanie: '#2b2b2b', band: '#3a3a3a', pom: '#2b2b2b', pants: '#2b2b2b', shoes: '#f4f7fa' };
const RIGHT_KID = { hoodie: '#d72631', beanie: '#23ad59', band: '#1e9b4f', pom: '#ffffff', pants: '#34405a', shoes: '#3a3a3a' };
/** A fort: a low row of snow blocks, each outlined, up to the fighter's shins. */
const fort = [...[505, 516, 527].map((x) => part(`<rect x="${x}" y="86" width="11" height="14" fill="#f4f8fb" />`))];
const snowball = [part(`<circle cx="533.5" cy="13" r="3.2" fill="#ffffff" />`, { shade: false })];
/** Where a snowball bursts: on top of the other kid's fort, a blob with drops flying off. */
const splat = (x) => [
	part(`<ellipse cx="${x}" cy="84" rx="5" ry="3" fill="#ffffff" />${[[-7, -3], [7, -3], [0, -6], [-8, 1], [8, 1]].map(([dx, dy]) => `<rect x="${x + dx - 1}" y="${84 + dy - 1}" width="2" height="2" fill="#ffffff" />`).join('')}`, { shade: false })
];

/**
 * Right of the fight, a Habbo avatar builds a snowman, patting it into shape as it grows: the bottom ball, then the
 * middle, then the head, and at last its face, buttons, scarf and a bucket for a hat. The snowman's frames: done (first,
 * so a page without motion shows it finished), then the three stages; the builder's: standing, patting low, patting high.
 */
const BUILDER_X = 680;
const BUILDER = { hoodie: '#7c4dcc', beanie: '#f28a1d', band: '#d9761a', pom: '#ffffff', pants: '#3a4a6b', shoes: '#f4f7fa' };
const builder = (pose) => standing(habbo({ ...BUILDER, pose }), BUILDER_X, 100);
const SNOWMAN_X = 712;
const snowBall = (y, r) => part(`<circle cx="${SNOWMAN_X}" cy="${y}" r="${r}" fill="#ffffff" />`);
const snowmanStage = (stage) => [
	snowBall(86, 14),
	...(stage >= 2 ? [snowBall(64, 10)] : []),
	...(stage >= 3 ? [snowBall(48, 7.5)] : []),
	...(stage >= 4
		? [
				detail(`<rect x="${SNOWMAN_X - 4}" y="46" width="2" height="2" fill="#2b2b2b" /><rect x="${SNOWMAN_X + 1}" y="46" width="2" height="2" fill="#2b2b2b" /><rect x="${SNOWMAN_X - 1}" y="60" width="2" height="2" fill="#2b2b2b" /><rect x="${SNOWMAN_X - 1}" y="66" width="2" height="2" fill="#2b2b2b" /><rect x="${SNOWMAN_X - 1}" y="80" width="2" height="2" fill="#2b2b2b" /><rect x="${SNOWMAN_X - 1}" y="87" width="2" height="2" fill="#2b2b2b" />`),
				part(`<path d="M${SNOWMAN_X - 1} 49 L${SNOWMAN_X - 9} 51.5 L${SNOWMAN_X - 1} 52 Z" fill="#f28a1d" />`, { shade: false }),
				part(`<rect x="${SNOWMAN_X - 9}" y="54" width="18" height="4" fill="#23ad59" /><rect x="${SNOWMAN_X + 3}" y="56" width="4" height="9" fill="#1e9b4f" />`, { shade: false }),
				part(`<path d="M${SNOWMAN_X - 7} 42 L${SNOWMAN_X - 5} 33 L${SNOWMAN_X + 5} 33 L${SNOWMAN_X + 7} 42 Z" fill="#d72631" />`),
				part(`<path d="M${SNOWMAN_X - 11} 63 L${SNOWMAN_X - 17} 58 M${SNOWMAN_X + 9} 63 L${SNOWMAN_X + 18} 56 M${SNOWMAN_X + 15} 58 L${SNOWMAN_X + 17} 52" stroke="#6b4423" stroke-width="2" stroke-linecap="round" fill="none" />`, { shade: false })
			]
		: [])
];

const smoke = [part(`<circle cx="213" cy="30" r="3.5" fill="#eef2f5" />`, { shade: false })];

/** The penguin on its sled, drawn on the slope of its hill. */
const onSlope = (svg) => `<g transform="translate(288 80.5) rotate(-25.7)">${svg}</g>`;
const penguin = [
	part(onSlope(`<path d="M-11 -2 L-11 0 M0 -2 L0 0 M10 -2 L10 0" stroke="#8a5a32" stroke-width="1.6" /><path d="M14 0 L-14 0 Q-20 0 -20 -5 Q-20 -8 -17 -7.5" stroke="#8a5a32" stroke-width="2" fill="none" />`), { shade: false }),
	part(onSlope(`<rect x="-15" y="-5.5" width="28" height="4" fill="#d72631" />`)),
	part(onSlope(`<ellipse cx="-9" cy="-6.5" rx="3.5" ry="1.8" fill="#f28a1d" />`), { shade: false }),
	part(onSlope(`<ellipse cx="1" cy="-15" rx="8.5" ry="10" fill="#23303d" />`)),
	detail(onSlope(`<ellipse cx="-1.5" cy="-13.5" rx="5.5" ry="7.5" fill="#ffffff" />`)),
	part(onSlope(`<ellipse cx="8" cy="-24" rx="2.4" ry="6" transform="rotate(35 8 -24)" fill="#23303d" />`), { shade: false }),
	part(onSlope(`<circle cx="0" cy="-27" r="6.5" fill="#23303d" />`)),
	detail(onSlope(`<ellipse cx="-2.5" cy="-26" rx="3.8" ry="3.6" fill="#ffffff" /><rect x="-4.5" y="-28" width="2" height="2" fill="#2b2b2b" />`)),
	part(onSlope(`<path d="M-6 -25.5 L-10.5 -24.2 L-6 -23 Z" fill="#f28a1d" />`), { shade: false }),
	part(onSlope(`<rect x="-6" y="-22" width="13" height="3.4" fill="#d72631" /><path d="M6 -21 q5 -1 9 -4 q-1 3 -8 6.5 Z" fill="#d72631" />`), { shade: false }),
	part(onSlope(`<path d="M-6.5 -30 Q0 -41 6.5 -30 Z" fill="#2f86e0" />`)),
	part(onSlope(`<rect x="-7" y="-31.5" width="14" height="3" fill="#ffffff" /><circle cx="1.5" cy="-37.5" r="2.4" fill="#ffffff" />`), { shade: false })
];

/** The snow they all stand in, and the penguin's hill. */
const ground = [
	part(
		[
			'M-300 113 L-300 101 q12 -6 24 -3 q14 -5 28 0 q12 -4 24 2 L-216 113 Z',
			'M-216 113 L-216 101 q12 -6 24 -3 q12 -5 26 0 q12 -3 22 4 L-144 113 Z',
			'M-144 113 L-144 102 q10 -7 22 -4 q12 -5 24 0 q10 -3 20 4 L-78 113 Z',
			'M-78 113 L-78 102 q12 -8 26 -5 q14 -5 28 0 q12 -3 24 3 L0 113 Z',
			'M0 113 L0 100 q10 -8 24 -4 q14 -6 30 -1 q16 -6 32 -1 q16 -5 30 0 q14 -5 26 0 q10 -3 18 2 L160 113 Z',
			'M160 113 L160 102 q12 -6 24 -3 q14 -5 28 0 q12 -4 22 3 L234 113 Z',
			'M232 113 L232 104 Q238 101 246 101 L302 74 Q306 72 312 72 L346 72 Q352 72 354 76 L490 76 Q496 76 500 82 L742 82 L742 113 Z'
		]
			.map((d) => `<path d="${d}" fill="#ffffff" />`)
			.join(''),
		{ shade: false }
	)
];

/** name → its frames (each a list of parts). */
const SPRITES = {
	sleighBack: [sleighBack],
	santa: [santa],
	sleighFront: [sleighFront],
	bell: [0, -24, 20, -12].map((angle) => turned(angle, -223, 66, bell)),
	reindeer: [reindeer],
	reindeerHead: [0, 7, 14].map((angle) => turned(angle, -160, 46, reindeerHead)),
	tree: [tree(false), tree(true)],
	snowmanArm: [0, -11, -22, 6].map((angle) => turned(angle, -23, 52, snowmanArm)),
	snowman: [snowman],
	presents: [presents],
	presentBlue: [presentBlue],
	smoke: [smoke],
	house: [house(false), house(true)],
	ground: [ground],
	penguin: [penguin],
	globe: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(globe),
	rinkBack: [rinkBack],
	skater: [skater],
	rinkFront: [rinkFront],
	fighterLeft: ['hold', 'throw'].map((pose) => fighter(pose, LEFT_KID)),
	fighterRight: ['hold', 'throw'].map((pose) => mirrored(fighter(pose, RIGHT_KID))),
	fortLeft: [fort],
	fortRight: [mirrored(fort)],
	snowball: [snowball],
	splatLeft: [splat(521.5)],
	splatRight: [splat(MIRROR - 521.5)],
	builtSnowman: [4, 1, 2, 3].map(snowmanStage),
	builder: ['stand', 'patLow', 'patHigh'].map(builder)
};

// ---------------------------------------------------------------------------------------------------------------
// Drawing: each part on its own, snapped to its colours, shaded and outlined, then laid over the parts before it.
// ---------------------------------------------------------------------------------------------------------------

/** The drawing area: the scene and a margin for outlines. */
const AREA = { x: -310, y: -50, width: 1067, height: 170 };

const draw = async (page) =>
	page.evaluate(
		async ({ sprites, area }) => {
			const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
			const mix = (a, b, t) => a.map((c, i) => Math.round(c + (b[i] - c) * t));
			const light = (c) => (c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11) / 255;
			/** Habbo's outline: a dark shade of the colour beside it; a cool grey-blue for white and pale things. */
			const outlineOf = (c) => (light(c) > 0.8 ? mix(c, [74, 99, 128], 0.5) : mix(c, [27, 36, 51], 0.62));
			const highlightOf = (c) => mix(c, [255, 255, 255], 0.28);
			const shadowOf = (c) => (light(c) > 0.8 ? mix(c, [159, 179, 200], 0.45) : mix(c, [20, 24, 40], 0.22));

			const canvas = (w, h) => {
				const c = document.createElement('canvas');
				c.width = w;
				c.height = h;
				return c;
			};
			const render = async (svg) => {
				const image = new Image();
				image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${area.width}" height="${area.height}" viewBox="${area.x} ${area.y} ${area.width} ${area.height}">${svg}</svg>`);
				await image.decode();
				const c = canvas(area.width, area.height);
				const context = c.getContext('2d');
				context.drawImage(image, 0, 0);
				return context.getImageData(0, 0, area.width, area.height);
			};

			const W = area.width;
			const H = area.height;
			const layer = async (each) => {
				const palette = [...new Set(each.svg.match(/#[0-9a-f]{6}\b/gi))].map(hex);
				const source = (await render(each.svg)).data;
				const colour = new Array(W * H).fill(null);
				for (let i = 0; i < W * H; i++) {
					if (source[i * 4 + 3] < 128) continue;
					const c = [source[i * 4], source[i * 4 + 1], source[i * 4 + 2]];
					let best = palette[0];
					let distance = Infinity;
					for (const p of palette) {
						const d = (p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2 + (p[2] - c[2]) ** 2;
						if (d < distance) [best, distance] = [p, d];
					}
					colour[i] = best;
				}
				const filled = (x, y) => x >= 0 && y >= 0 && x < W && y < H && colour[y * W + x] !== null;
				const out = new Array(W * H).fill(null);
				for (let y = 0; y < H; y++) {
					for (let x = 0; x < W; x++) {
						const c = colour[y * W + x];
						if (c) {
							if (!each.shade) out[y * W + x] = c;
							else if (!filled(x, y - 1)) out[y * W + x] = highlightOf(c);
							else if (!filled(x + 1, y) || !filled(x, y + 1)) out[y * W + x] = shadowOf(c);
							else out[y * W + x] = c;
						} else if (each.outline) {
							const next = [colour[(y - 1) * W + x], x > 0 ? colour[y * W + x - 1] : null, x < W - 1 ? colour[y * W + x + 1] : null, colour[(y + 1) * W + x]].find((n) => n);
							if (next) out[y * W + x] = outlineOf(next);
						}
					}
				}
				return out;
			};

			const result = {};
			for (const [name, frames] of Object.entries(sprites)) {
				const pictures = [];
				for (const parts of frames) {
					const picture = new Array(W * H).fill(null);
					for (const each of parts) {
						const drawn = await layer(each);
						for (let i = 0; i < W * H; i++) if (drawn[i]) picture[i] = drawn[i];
					}
					pictures.push(picture);
				}
				// The box: what any frame draws.
				let [left, top, right, bottom] = [W, H, -1, -1];
				for (const picture of pictures)
					for (let y = 0; y < H; y++)
						for (let x = 0; x < W; x++)
							if (picture[y * W + x]) [left, top, right, bottom] = [Math.min(left, x), Math.min(top, y), Math.max(right, x), Math.max(bottom, y)];
				const w = right - left + 1;
				const h = bottom - top + 1;
				const strip = canvas(w * pictures.length, h);
				const context = strip.getContext('2d');
				const pixels = context.createImageData(strip.width, h);
				pictures.forEach((picture, f) => {
					for (let y = 0; y < h; y++)
						for (let x = 0; x < w; x++) {
							const c = picture[(y + top) * W + x + left];
							if (!c) continue;
							const i = (y * strip.width + f * w + x) * 4;
							[pixels.data[i], pixels.data[i + 1], pixels.data[i + 2], pixels.data[i + 3]] = [c[0], c[1], c[2], 255];
						}
				});
				context.putImageData(pixels, 0, 0);
				result[name] = { x: left + area.x, y: top + area.y, w, h, frames: pictures.length, png: strip.toDataURL('image/png') };
			}
			return result;
		},
		{ sprites: SPRITES, area: AREA }
	);

let chromium;
try {
	({ chromium } = require('playwright'));
} catch {
	console.error('xmas-sprites: Playwright is missing. Install it with: npm i -D playwright && npx playwright install chromium');
	process.exit(1);
}

const browser = await chromium.launch();
const page = await browser.newPage();
const sprites = await draw(page);
await browser.close();

const folder = join(ROOT, 'static/assets/xmas');
mkdirSync(folder, { recursive: true });
const entries = [];
for (const [name, sprite] of Object.entries(sprites)) {
	const file = name.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase()) + '.png';
	writeFileSync(join(folder, file), Buffer.from(sprite.png.split(',')[1], 'base64'));
	entries.push(`\t${name}: { src: '/assets/xmas/${file}', x: ${sprite.x}, y: ${sprite.y}, w: ${sprite.w}, h: ${sprite.h}, frames: ${sprite.frames} }`);
	console.log(`xmas-sprites: ${file} ${sprite.w}x${sprite.h}, ${sprite.frames} frame(s)`);
}
writeFileSync(
	join(ROOT, 'src/lib/components/xmasSprites.ts'),
	`/**\n * The X-Mas corner scene's pixel sprites (lib/components/Presents.svelte): where each goes, in scene units (one unit one\n * pixel; the scene runs from x -300 to 742 and y -40 to 112), and how many frames its picture holds side by side.\n * Written by tools/xmas-sprites.mjs: change the drawing there and run it again, not this file.\n */\nexport const XMAS_SPRITES = {\n${entries.join(',\n')}\n} as const;\n\nexport type XmasSprite = keyof typeof XMAS_SPRITES;\n`
);
