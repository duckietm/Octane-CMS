import { fail } from '@sveltejs/kit';
import { audit } from '#lib/server/housekeeping/audit.ts';
import { locales } from '#lib/server/i18n/messages.ts';
import { saveSiteLanguages, siteLanguages } from '#lib/server/i18n/siteLanguages.ts';
import { translate } from '#lib/server/i18n/translate.ts';
import { env } from '#lib/server/env.ts';
import { languageName } from '#lib/siteLanguages.ts';
import type { Actions, PageServerLoad } from './$types';

/** Housekeeping → Languages: which languages visitors may pick, and the one they get when nothing else decides. */
export const load: PageServerLoad = async () => {
	const current = await siteLanguages();
	return {
		default: current.default,
		appLocale: env.defaultLocale,
		languages: locales().map((code) => ({ code, name: languageName(code), offered: current.offered.includes(code) }))
	};
};

export const actions: Actions = {
	default: async (event) => {
		const t = (text: string, replacements?: Record<string, string | number>) => translate(event.locals.locale, text, replacements);
		const form = await event.request.formData();
		const all = locales();
		const wanted = new Set(form.getAll('offered').map(String));
		const offered = all.filter((code) => wanted.has(code));
		const chosen = String(form.get('default') ?? '');

		if (offered.length === 0) return fail(400, { error: t('Offer at least one language.') });
		if (!offered.includes(chosen)) return fail(400, { error: t('The default language must be one of those offered.') });

		const before = await siteLanguages();
		if (before.default === chosen && before.offered.join() === offered.join()) return { success: t('Nothing changed.') };

		await saveSiteLanguages({ offered, default: chosen });
		await audit(event, 'languages.save', null, { offered, default: chosen, before });
		return { success: t('Languages saved.') };
	}
};
