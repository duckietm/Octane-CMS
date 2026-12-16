import { sql } from 'kysely';
import { parseSiteLanguages, SITE_LANGUAGES_SETTING, type SiteLanguages } from '#lib/siteLanguages.ts';
import { db } from '../database';
import { env } from '../env';
import { forgetSettings, settings } from '../settings';
import { locales } from './messages';

/** The languages staff offer (website setting site_languages; every language until they choose), read with the settings. */
export const siteLanguages = async (): Promise<SiteLanguages> => parseSiteLanguages((await settings()).get(SITE_LANGUAGES_SETTING), locales(), env.defaultLocale);

/** Saves the choice as one setting; the row is made on the first save. */
export const saveSiteLanguages = async (languages: SiteLanguages): Promise<void> => {
	const value = JSON.stringify(languages);
	await sql`INSERT INTO website_settings (\`key\`, \`value\`, \`comment\`)
		VALUES (${SITE_LANGUAGES_SETTING}, ${value}, 'The languages visitors may pick and the default (Housekeeping → Languages)')
		ON DUPLICATE KEY UPDATE \`value\` = VALUES(\`value\`)`.execute(db());
	forgetSettings();
};
