#!/usr/bin/env node
// npm run theme:prune-css -- <theme> <file.css> [--dry-run]
// Leaves out the rules of a CSS file copied from somewhere else (such as simple-theme's reception.css, taken from the
// Octane client) that can never match on the website: rules that need a class no theme or site file uses. Run it again
// after copying a new version of the file in. --dry-run only tells what it would leave out.
//
// A class counts as used when its name appears anywhere in the theme's files, its fallback Atom-Theme or src/, so a
// class put together in code ("login-" + name) is only kept when the whole name is written somewhere. Classes inside
// :not(...) are not needed for a match; :is(...) and :where(...) need one of their options; @keyframes, @font-face and
// rules without classes are always kept.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import postcss from 'postcss';

const SOURCE = /\.(svelte|ts|js|mjs|html)$/;

/**
 * Every word that could be a class name in the files under these folders.
 * @param {string[]} folders
 */
export const usedWords = (folders) => {
	/** @type {Set<string>} */
	const words = new Set();
	/** @param {string} folder */
	const walk = (folder) => {
		for (const entry of readdirSync(folder, { withFileTypes: true })) {
			const path = join(folder, entry.name);
			if (entry.isDirectory()) {
				if (entry.name !== 'node_modules' && !entry.name.startsWith('.')) walk(path);
			} else if (SOURCE.test(entry.name)) {
				for (const word of readFileSync(path, 'utf8').match(/[A-Za-z_][\w-]*/g) ?? []) words.add(word);
			}
		}
	};
	for (const folder of folders) walk(folder);
	return words;
};

/**
 * Splits a selector list on its top-level commas (not those inside (...) or [...]).
 * @param {string} list
 */
const splitList = (list) => {
	/** @type {string[]} */
	const parts = [];
	let depth = 0;
	let current = '';
	for (const char of list) {
		if (char === '(' || char === '[') depth++;
		if (char === ')' || char === ']') depth--;
		if (char === ',' && depth === 0) {
			parts.push(current);
			current = '';
		} else current += char;
	}
	parts.push(current);
	return parts;
};

/**
 * Whether one selector (no top-level commas) can match a page whose class names are all in `words`.
 * @param {string} selector
 * @param {Set<string>} words
 * @returns {boolean}
 */
export const canMatch = (selector, words) => {
	const plain = selector.replace(/\[[^\]]*\]/g, '');
	let rest = '';
	let i = 0;
	while (i < plain.length) {
		const pseudo = /^:(not|is|where|has|matches|-webkit-any)\(/.exec(plain.slice(i));
		if (!pseudo) {
			rest += plain[i++];
			continue;
		}
		let depth = 1;
		let end = i + pseudo[0].length;
		const start = end;
		while (depth > 0 && end < plain.length) {
			if (plain[end] === '(') depth++;
			else if (plain[end] === ')') depth--;
			end++;
		}
		const inner = plain.slice(start, end - 1);
		// :not(.x) matches exactly when .x is missing; the others need at least one option that can match.
		if (pseudo[1] !== 'not' && !splitList(inner).some((option) => canMatch(option, words))) return false;
		i = end;
	}
	return (rest.match(/\.(-?[A-Za-z_][\w-]*)/g) ?? []).every((name) => words.has(name.slice(1).replace(/^-/, '')));
};

/**
 * The CSS without the rules that cannot match, and how many rules were left out.
 * @param {string} css
 * @param {Set<string>} words
 */
export const pruneCss = (css, words) => {
	const root = postcss.parse(css);
	let removed = 0;
	root.walkRules((rule) => {
		if (rule.parent?.type === 'atrule' && /keyframes$/i.test(rule.parent.name)) return;
		const kept = rule.selectors.filter((selector) => canMatch(selector, words));
		if (kept.length === 0) {
			removed++;
			rule.remove();
		} else if (kept.length !== rule.selectors.length) rule.selectors = kept;
	});
	// @media and @supports blocks that lost all their rules.
	let emptied = true;
	while (emptied) {
		emptied = false;
		root.walkAtRules((rule) => {
			if (/^(media|supports|container|layer)$/i.test(rule.name) && rule.nodes && rule.nodes.length === 0) {
				rule.remove();
				emptied = true;
			}
		});
	}
	return { css: root.toString(), removed };
};

const isMain = process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename);

if (isMain) {
	const args = process.argv.slice(2);
	const dryRun = args.includes('--dry-run');
	const [theme, file] = args.filter((arg) => !arg.startsWith('--'));
	const root = resolve(import.meta.dirname, '..');

	if (!theme || !file || !/^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(theme)) {
		console.error('Usage: npm run theme:prune-css -- <theme> <file.css> [--dry-run]   (file inside themes/<theme>)');
		process.exit(1);
	}

	const themeDir = join(root, 'themes', theme);
	const path = resolve(themeDir, file);
	if (relative(themeDir, path).startsWith('..')) {
		console.error('The CSS file must be inside the theme folder.');
		process.exit(1);
	}

	const before = readFileSync(path, 'utf8');
	const words = usedWords([themeDir, join(root, 'themes', 'Atom-Theme'), join(root, 'src')]);
	const { css, removed } = pruneCss(before, words);
	/** @param {string} text */
	const kb = (text) => `${Math.round(Buffer.byteLength(text) / 1024)} KB`;

	console.log(`${relative(root, path)}: ${kb(before)} -> ${kb(css)}, ${removed} rule${removed === 1 ? '' : 's'} left out${dryRun ? ' (dry run, nothing written)' : ''}.`);
	if (!dryRun && css !== before) {
		writeFileSync(path, css);
		console.log('Look over the pages that use it (and their error messages and windows) before you ship it.');
	}
}
