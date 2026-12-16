import { fail } from '@sveltejs/kit';
import { audit } from '#lib/server/housekeeping/audit.ts';
import { saveSeasons, seasonSwitches } from '#lib/server/seasons.ts';
import { translate } from '#lib/server/i18n/translate.ts';
import { saveThemeValues, storedThemeValues, themeManifests, validThemeValue } from '#lib/server/themeSettings.ts';
import { storeImage, UploadError } from '#lib/server/uploads.ts';
import { themeName } from '#lib/theme.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ url }) => {
	const themes = themeManifests();
	const requested = url.searchParams.get('theme');
	const selected = themes.find((theme) => theme.name === requested) ?? themes.find((theme) => theme.name === themeName) ?? themes[0];

	return {
		themes: themes.map((theme) => ({ name: theme.name, description: theme.description, count: theme.settings.length })),
		active: themeName,
		/** Seasons every theme wears, whichever is in use (not a theme's own setting). */
		seasons: await seasonSwitches(),
		theme: selected ? { ...selected, values: await storedThemeValues(selected.name) } : null
	};
};

export const actions: Actions = {
	/** Seasons: X-Mas and its parts (snow, Christmas lights, Santa hat, presents), for the whole website and every theme. */
	seasons: async (event) => {
		const form = await event.request.formData();
		const changed = await saveSeasons({ xmas: form.has('xmas'), snow: form.has('snow'), lights: form.has('lights'), hat: form.has('hat'), presents: form.has('presents') });
		for (const change of changed) await audit(event, 'theme_setting.update', change.key, { from: change.from, to: change.to });
		return { seasonsSaved: translate(event.locals.locale, changed.length ? ':count settings saved.' : 'Nothing changed.', { count: changed.length }) };
	},
	save: async (event) => {
		const t = (text: string, replacements?: Record<string, string | number>) => translate(event.locals.locale, text, replacements);
		const form = await event.request.formData();
		const theme = themeManifests().find((entry) => entry.name === String(form.get('theme') ?? ''));
		if (!theme) return fail(404, { errors: { theme: t('This theme does not exist.') } as Record<string, string> });

		const values: Record<string, string> = {};
		const errors: Record<string, string> = {};

		for (const setting of theme.settings) {
			let value = String(form.get(`value:${setting.key}`) ?? '').trim();
			// A switch sends its value only when on.
			if (setting.type === 'toggle') value = form.has(`value:${setting.key}`) ? '1' : '0';

			// A picture can be uploaded instead of given as an address; "default" empties it.
			const file = form.get(`upload:${setting.key}`);
			if (setting.type === 'image' && file instanceof File && file.size > 0) {
				try {
					value = `/storage/${await storeImage(file, 'themes')}`;
				} catch (error) {
					if (!(error instanceof UploadError)) throw error;
					errors[setting.key] = t(error.message);
					continue;
				}
			}
			if (form.get(`reset:${setting.key}`) !== null) value = '';

			if (!validThemeValue(setting.type, value)) {
				errors[setting.key] =
					setting.type === 'color' ? t('Use a colour like #6eadc8.') : setting.type === 'image' ? t('Use a path on this site (/...) or an http(s) address.') : t('This value is not allowed.');
				continue;
			}
			values[setting.key] = value;
		}

		if (Object.keys(errors).length) return fail(422, { errors });

		const changed = await saveThemeValues(theme.name, values);
		for (const change of changed) await audit(event, 'theme_setting.update', change.key, { from: change.from, to: change.to });

		return { success: t(':count settings saved.', { count: changed.length }) };
	}
};
