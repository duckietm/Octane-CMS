import { fail } from '@sveltejs/kit';
import { SECTIONS } from '#lib/server/housekeeping/access.ts';
import { audit } from '#lib/server/housekeeping/audit.ts';
import { rankList } from '#lib/server/housekeeping/hotel.ts';
import { allPermissions, savePermissions } from '#lib/server/housekeeping/settings.ts';
import { isTopRank } from '#lib/server/housekeeping/users.ts';
import { translate } from '#lib/server/i18n/translate.ts';
import { setting } from '#lib/server/settings.ts';
import type { Actions, PageServerLoad } from './$types';

/**
 * Housekeeping → Permissions: every website permission against every rank, and what each rank opens in the
 * housekeeping. Saved by the same rules as the list on the settings page (savePermissions).
 */
export const load: PageServerLoad = async ({ locals }) => {
	const rank = locals.user!.rank;
	const [ranks, permissions, owner, minStaff] = await Promise.all([rankList(), allPermissions(), isTopRank(rank), setting('min_staff_rank', '4')]);
	return {
		ranks: ranks.map((r) => ({ id: r.id, name: r.rank_name, players: r.players })),
		permissions: permissions.map((p) => ({ key: p.permission, minRank: p.min_rank ?? null, description: p.description ?? '' })),
		sections: Object.entries(SECTIONS).map(([section, permission]) => ({ section, permission })),
		actor: { rank, owner, minStaff: Number(minStaff) || 4 }
	};
};

export const actions: Actions = {
	default: async (event) => {
		const form = await event.request.formData();
		const values = new Map([...form.entries()].filter(([key]) => key.startsWith('permission:')).map(([key, value]) => [key.slice('permission:'.length), String(value)]));
		const rank = event.locals.user!.rank;
		const result = await savePermissions(values, rank, await isTopRank(rank));

		if (Object.keys(result.errors).length > 0) {
			return fail(422, { errors: Object.fromEntries(Object.entries(result.errors).map(([key, reason]) => [key, translate(event.locals.locale, reason)])) });
		}
		for (const change of result.changed) await audit(event, 'permission.update', change.key, { from: change.from, to: change.to });
		return { success: translate(event.locals.locale, ':count permissions saved.', { count: result.changed.length }) };
	}
};
