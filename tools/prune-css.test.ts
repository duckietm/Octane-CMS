import { describe, expect, it } from 'vitest';
import { canMatch, pruneCss } from './prune-css.mjs';

const words = new Set(['card', 'title', 'login-view', 'is-open']);

describe('prune-css', () => {
	it('keeps a selector only when every class it needs is used', () => {
		expect(canMatch('.card .title', words)).toBe(true);
		expect(canMatch('.card .catalog-window', words)).toBe(false);
		expect(canMatch('div > p', words)).toBe(true);
		expect(canMatch('.card[data-open] .title:hover::before', words)).toBe(true);
	});

	it('does not need the classes inside :not(), and needs one option of :is() and :where()', () => {
		expect(canMatch('.card:not(.wired)', words)).toBe(true);
		expect(canMatch(':where(.login-view) input', words)).toBe(true);
		expect(canMatch(':is(.catalog, .card) .title', words)).toBe(true);
		expect(canMatch(':is(.catalog, .groups) .title', words)).toBe(false);
		expect(canMatch('.card :where(*):not(svg, .unknown *)', words)).toBe(true);
		expect(canMatch('.card:has(.unknown)', words)).toBe(false);
	});

	it('drops unused rules and emptied @media blocks, and keeps the rest as written', () => {
		const css = `/* header */\n.card { color: red; }\n.catalog { color: blue; }\n.card, .groups { margin: 0; }\n@media (max-width: 400px) { .catalog { color: green; } }\n@keyframes spin { from { opacity: 0; } }\n@font-face { font-family: X; src: url(x.woff2); }\n`;
		const { css: out, removed } = pruneCss(css, words);
		expect(removed).toBe(2);
		expect(out).toContain('/* header */');
		expect(out).toContain('.card { color: red; }');
		expect(out).toContain('.card { margin: 0; }');
		expect(out).not.toContain('catalog');
		expect(out).not.toContain('@media');
		expect(out).toContain('@keyframes spin');
		expect(out).toContain('@font-face');
	});
});
