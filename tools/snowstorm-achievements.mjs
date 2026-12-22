/**
 * Puts the SnowStorm achievement badges into the hotel's badge folder and their names into the client's
 * ExternalTexts.json (a copy of the file before is kept next to it). Badges and texts that are there already stay as
 * they are, so it can be run again.
 *
 * node tools/snowstorm-achievements.mjs <badge folder> <ExternalTexts.json> [en|nl]
 */
import { constants } from 'node:fs';
import { copyFile, readdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** @type {Record<string, Record<string, string[]>>} */
const TEXTS = {
	en: {
		Played: ['SnowStorm Fighter', 'Play %limit% matches of SnowStorm to the end.'],
		Winner: ['SnowStorm Champion', 'Win %limit% matches of SnowStorm.'],
		Knockout: ['Snowball Sniper', 'Put %limit% opponents in the snow in SnowStorm.']
	},
	nl: {
		Played: ['SnowStorm-vechter', 'Speel %limit% potjes SnowStorm tot het einde.'],
		Winner: ['SnowStorm-kampioen', 'Win %limit% potjes SnowStorm.'],
		Knockout: ['Sneeuwbalschutter', 'Leg %limit% tegenstanders in de sneeuw in SnowStorm.']
	}
};
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];

/** @type {(message: string) => never} */
const stop = (message) => {
	console.error(message);
	process.exit(1);
};

const [folder, file, language = 'en'] = process.argv.slice(2);
if (!folder || !file || !TEXTS[language]) stop('Use: node tools/snowstorm-achievements.mjs <badge folder> <ExternalTexts.json> [en|nl]');
if (!(await stat(folder).catch(() => null))?.isDirectory()) stop(`${folder} is not a folder.`);

// Read first: nothing is changed when the texts are not what they should be.
const before = await readFile(file, 'utf8').catch(() => stop(`${file} can not be read.`));
/** @type {any} */
let texts;
try {
	texts = JSON.parse(before.replace(/^\uFEFF/, ''));
} catch {
	stop(`${file} is not JSON.`);
}
if (typeof texts !== 'object' || texts === null || Array.isArray(texts)) stop(`${file} is not a list of texts.`);

const source = fileURLToPath(new URL('../docs/snowstorm-achievements/badges/', import.meta.url));
let badges = 0;
for (const badge of (await readdir(source)).filter((name) => name.endsWith('.gif'))) {
	await copyFile(join(source, badge), join(folder, badge), constants.COPYFILE_EXCL).then(
		() => badges++,
		(cause) => cause.code !== 'EEXIST' && stop(`${badge} can not be copied: ${cause.message}`)
	);
}

let added = 0;
for (const [kind, [name, description]] of Object.entries(TEXTS[language])) {
	ROMAN.forEach((roman, index) => {
		const code = `ACH_SnowStorm${kind}${index + 1}`;
		for (const [key, text] of [
			[`badge_name_${code}`, `${name} ${roman}`],
			[`badge_desc_${code}`, description]
		]) {
			if (key in texts) continue;
			texts[key] = text;
			added++;
		}
	});
}
if (added) {
	await writeFile(`${file}.before-snowstorm`, before);
	await writeFile(`${file}.tmp`, `${JSON.stringify(texts, null, 4)}\n`);
	await rename(`${file}.tmp`, file);
}
console.log(`${badges} badges copied, ${added} texts added.`);
