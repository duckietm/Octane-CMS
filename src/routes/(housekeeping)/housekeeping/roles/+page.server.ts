import { fail, redirect } from '@sveltejs/kit';
import { audit } from '#lib/server/housekeeping/audit.ts';
import { createRole, listRoles } from '#lib/server/housekeeping/roles.ts';
import { StaffActionError } from '#lib/server/housekeeping/users.ts';
import { translate } from '#lib/server/i18n/translate.ts';
import type { Actions, PageServerLoad } from './$types';

/** Housekeeping → Website roles: every role, what it holds and how many players have it; a new role starts empty. */
export const load: PageServerLoad = async () => ({ roles: await listRoles() });

export const actions: Actions = {
	create: async (event) => {
		const form = await event.request.formData();
		let id: number;

		try {
			id = await createRole({ name: String(form.get('name') ?? ''), description: String(form.get('description') ?? ''), color: String(form.get('color') ?? '') });
		} catch (problem) {
			if (problem instanceof StaffActionError) return fail(422, { error: translate(event.locals.locale, problem.message) });
			throw problem;
		}

		await audit(event, 'role.create', id, { name: String(form.get('name') ?? '').trim() });
		redirect(303, `/housekeeping/roles/${id}?created`);
	}
};
