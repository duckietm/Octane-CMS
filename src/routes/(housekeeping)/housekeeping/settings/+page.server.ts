import { fail } from '@sveltejs/kit';
import { audit } from '#lib/server/housekeeping/audit.ts';
import { allPermissions, allSettings, choicesOf, CLEAR, isFlag, isMultiline, savePermissions, saveSettings, SECRET_SETTINGS } from '#lib/server/housekeeping/settings.ts';
import { reloadEmulator } from '#lib/server/housekeeping/hotel.ts';
import { isTopRank } from '#lib/server/housekeeping/users.ts';
import { translate } from '#lib/server/i18n/translate.ts';
import { SITE_LANGUAGES_SETTING } from '#lib/siteLanguages.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async () => {
	const settings = await allSettings();

	return {
		// Theme settings and the languages have a page of their own (Theme settings, Languages).
		// A secret (captcha secret keys) never goes to the page: only whether one is saved.
		settings: settings
			.filter((row) => !row.key.startsWith('theme:') && row.key !== SITE_LANGUAGES_SETTING)
			.map((row) => {
				const secret = SECRET_SETTINGS.has(row.key);
				return { key: row.key, value: secret ? '' : (row.value ?? ''), emulator: row.emulator, comment: row.comment, flag: isFlag(row.key), multiline: isMultiline(row.key), choices: choicesOf(row.key), secret, saved: secret && !!row.value };
			}),
		permissions: await allPermissions()
	};
};

const formValues = (form: FormData, prefix: string) =>
	new Map([...form.entries()].filter(([key]) => key.startsWith(prefix)).map(([key, value]) => [key.slice(prefix.length), String(value)]));

export const actions: Actions = {
	settings: async (event) => {
		const form = await event.request.formData();
		const values = formValues(form, 'setting:');

		// An unticked flag sends nothing: count it as 0.
		for (const key of form.getAll('flags').map(String)) if (!values.has(key)) values.set(key, '0');
		// A ticked "remove" box takes the saved secret away (here and in emulator_settings).
		for (const key of form.getAll('clear').map(String)) if (SECRET_SETTINGS.has(key)) values.set(key, CLEAR);

		const result = await saveSettings(values, await isTopRank(event.locals.user!.rank));

		// Each refused setting with its reason, in the staff member's language (shown at the top and under the field).
		if (Object.keys(result.errors).length > 0) {
			return fail(422, { action: 'settings', errors: Object.fromEntries(Object.entries(result.errors).map(([key, reason]) => [key, translate(event.locals.locale, reason)])) });
		}

		// The log never holds a secret: only that it was set or removed.
		const shown = (key: string, value: string) => (SECRET_SETTINGS.has(key) ? (value ? '(secret)' : '') : value);
		for (const change of result.changed) await audit(event, 'setting.update', change.key, { from: shown(change.key, change.from), to: shown(change.key, change.to) });

		const t = (text: string) => translate(event.locals.locale, text);
		const saved = translate(event.locals.locale, ':count settings saved.', { count: result.changed.length });
		if (!result.emulatorChanged) return { action: 'settings', success: saved };
		// The game server keeps some of these too (Turnstile's keys): it reloads its settings to use them now.
		const reload = await reloadEmulator('config');
		const note = reload === 'reloaded' ? t('The emulator uses the new keys now.') : t('The emulator could not be reached: it uses the new keys after its next restart or :update_config.');
		return { action: 'settings', success: `${saved} ${note}` };
	},
	permissions: async (event) => {
		const result = await savePermissions(formValues(await event.request.formData(), 'permission:'), event.locals.user!.rank, await isTopRank(event.locals.user!.rank));

		if (Object.keys(result.errors).length > 0) return fail(422, { action: 'permissions', errors: result.errors });

		for (const change of result.changed) await audit(event, 'permission.update', change.key, { from: change.from, to: change.to });

		return { action: 'permissions', success: translate(event.locals.locale, ':count permissions saved.', { count: result.changed.length }) };
	}
};
