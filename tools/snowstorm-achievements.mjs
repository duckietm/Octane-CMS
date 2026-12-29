/**
 * Puts the SnowStorm achievement badges and their names into the hotel's client (gameAchievements.mjs says how).
 *
 * node tools/snowstorm-achievements.mjs <badge folder> <ExternalTexts.json> [en|nl]
 */
import { addAchievements } from './gameAchievements.mjs';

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

await addAchievements('snowstorm', 'SnowStorm', TEXTS, process.argv.slice(2));
