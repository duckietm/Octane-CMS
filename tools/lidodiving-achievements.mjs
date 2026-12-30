/**
 * Puts the Lido Diving achievement badges and their names into the hotel's client (gameAchievements.mjs says how).
 *
 * node tools/lidodiving-achievements.mjs <badge folder> <ExternalTexts.json> [en|nl]
 */
import { addAchievements } from './gameAchievements.mjs';

/** @type {Record<string, Record<string, string[]>>} */
const TEXTS = {
	en: {
		Played: ['Lido Diver', 'Make %limit% dives in Lido Diving.'],
		Great: ['Darling of the Jury', 'Get 8 points or more from the jury for %limit% dives in Lido Diving.'],
		Tricks: ['Trick Artist', 'Show all seven tricks in one dive, %limit% times, in Lido Diving.']
	},
	nl: {
		Played: ['Lido-duiker', 'Maak %limit% duiken in Lido Diving.'],
		Great: ['Lieveling van de jury', 'Krijg voor %limit% duiken 8 punten of meer van de jury in Lido Diving.'],
		Tricks: ['Trucjesartiest', 'Laat %limit% keer alle zeven trucs in één duik zien in Lido Diving.']
	}
};

await addAchievements('lidodiving', 'LidoDiving', TEXTS, process.argv.slice(2));
