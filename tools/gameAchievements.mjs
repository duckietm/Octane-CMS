/**
 * What the tools for the achievements of the website's games share: puts the badges of a game into the hotel's badge
 * folder and their names into the client's ExternalTexts.json (a copy of the file before is kept next to it). Badges
 * and texts that are there already stay as they are, so it can be run again.
 */
import { constants } from 'node:fs';
import { copyFile, readdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];

/** @type {(message: string) => never} */
const stop = (message) => {
	console.error(message);
	process.exit(1);
};

/**
 * @param {string} game the name of its folder in docs (<game>-achievements)
 * @param {string} prefix what the names of its achievements start with
 * @param {Record<string, Record<string, string[]>>} texts by language and achievement: the name and what to do
 * @param {string[]} given what was given to the tool: <badge folder> <ExternalTexts.json> [language]
 */
export const addAchievements = async (game, prefix, texts, given) => {
	const [folder, file, language = 'en'] = given;
	if (!folder || !file || !texts[language]) stop(`Use: node tools/${game}-achievements.mjs <badge folder> <ExternalTexts.json> [en|nl]`);
	if (!(await stat(folder).catch(() => null))?.isDirectory()) stop(`${folder} is not a folder.`);

	// Read first: nothing is changed when the texts are not what they should be.
	const before = await readFile(file, 'utf8').catch(() => stop(`${file} can not be read.`));
	/** @type {any} */
	let client;
	try {
		client = JSON.parse(before.replace(/^\uFEFF/, ''));
	} catch {
		stop(`${file} is not JSON.`);
	}
	if (typeof client !== 'object' || client === null || Array.isArray(client)) stop(`${file} is not a list of texts.`);

	const source = fileURLToPath(new URL(`../docs/${game}-achievements/badges/`, import.meta.url));
	let badges = 0;
	for (const badge of (await readdir(source)).filter((name) => name.endsWith('.gif'))) {
		await copyFile(join(source, badge), join(folder, badge), constants.COPYFILE_EXCL).then(
			() => badges++,
			(cause) => cause.code !== 'EEXIST' && stop(`${badge} can not be copied: ${cause.message}`)
		);
	}

	let added = 0;
	for (const [kind, [name, description]] of Object.entries(texts[language])) {
		ROMAN.forEach((roman, index) => {
			const code = `ACH_${prefix}${kind}${index + 1}`;
			for (const [key, text] of [
				[`badge_name_${code}`, `${name} ${roman}`],
				[`badge_desc_${code}`, description]
			]) {
				if (key in client) continue;
				client[key] = text;
				added++;
			}
		});
	}
	if (added) {
		await writeFile(`${file}.before-${game}`, before);
		await writeFile(`${file}.tmp`, `${JSON.stringify(client, null, 4)}\n`);
		await rename(`${file}.tmp`, file);
	}
	console.log(`${badges} badges copied, ${added} texts added.`);
};
