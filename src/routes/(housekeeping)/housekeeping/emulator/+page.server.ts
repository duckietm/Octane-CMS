import { audit } from '#lib/server/housekeeping/audit.ts';
import { emulatorSettings, emulatorTexts, reloadEmulator, saveEmulatorValues } from '#lib/server/housekeeping/hotel.ts';
import { isTopRank } from '#lib/server/housekeeping/users.ts';
import { pageOf } from '#lib/server/housekeeping/moderation.ts';
import { translate } from '#lib/server/i18n/translate.ts';
import type { Actions, PageServerLoad, RequestEvent } from './$types';

export const load: PageServerLoad = async ({ url, locals }) => {
	const tab = url.searchParams.get('tab') === 'texts' ? 'texts' : 'settings';
	const search = (url.searchParams.get('q') ?? '').trim().slice(0, 100);
	const page = pageOf(url.searchParams.get('page'));

	return tab === 'settings'
		? { tab, search, page, settings: await emulatorSettings(search, await isTopRank(locals.user?.rank ?? 0)), texts: null }
		: { tab, search, page, settings: null, texts: await emulatorTexts(search, page) };
};

const values = async (event: RequestEvent) => {
	const changes = new Map<string, string>();
	for (const [name, value] of (await event.request.formData()).entries()) {
		if (name.startsWith('value:') && typeof value === 'string') changes.set(name.slice(6), value.replace(/\r\n/g, '\n'));
	}
	return changes;
};

const save = (table: 'emulator_settings' | 'emulator_texts', max: number, target: 'config' | 'texts') => async (event: RequestEvent) => {
	const t = (text: string, replacements?: Record<string, string | number>) => translate(event.locals.locale, text, replacements);
	const changed = await saveEmulatorValues(table, await values(event), max, await isTopRank(event.locals.user?.rank ?? 0));

	if (changed.length === 0) return { success: t('Nothing was changed.') };

	const reload = await reloadEmulator(target);
	await audit(event, target === 'config' ? 'emulator.settings.update' : 'emulator.texts.update', changed.map((change) => change.key).join(', ').slice(0, 255), { changed, reload });

	return {
		success:
			reload === 'reloaded'
				? t(':n changed; the emulator uses them now.', { n: changed.length })
				: t(':n changed; the emulator uses them after its next restart (it could not be reached to reload).', { n: changed.length })
	};
};

export const actions: Actions = {
	settings: save('emulator_settings', 512, 'config'),
	texts: save('emulator_texts', 4096, 'texts')
};
