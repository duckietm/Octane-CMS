/**
 * Puts the SnowStorm achievement badges and their names into the hotel's client (gameAchievements.mjs says how).
 *
 * node tools/snowstorm-achievements.mjs <badge folder> <ExternalTexts.json> [en|nl]
 */
import { addAchievements } from './gameAchievements.mjs';

/** @type {Record<string, Record<string, string[]>>} */
const TEXTS = {
	en: {
		Win_: ['SnowStorm Champion', 'Win %limit% matches of SnowStorm.'],
		Hit_: ['Snowball Fighter', 'Hit opponents with %limit% snowballs in SnowStorm.'],
		Throw_: ['Snowball Sniper', 'Hit opponents %limit% times in matches of SnowStorm that you win.']
	},
	nl: {
		Win_: ['Snowhow', 'Voor het winnen van %limit% SnowStorm-spellen.'],
		Hit_: ['Sneeuwgevecht en de geziene doelen', 'Voor het raken van tegenstanders met %limit% sneeuwballen in SnowStorm-spellen.'],
		Throw_: ['Niet eens dichtbij', 'Omdat je %limit% keer in de roos hebt gegooid tijdens het winnen in SnowStorm.']
	}
};

await addAchievements('snowstorm', 'SnowStorm', TEXTS, process.argv.slice(2));
