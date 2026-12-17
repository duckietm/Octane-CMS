import { error, fail, redirect, type RequestEvent } from '@sveltejs/kit';
import { audit } from '#lib/server/housekeeping/audit.ts';
import { changeMember, deleteRole, playerById, playerByName, roleDetail, updateRole } from '#lib/server/housekeeping/roles.ts';
import { StaffActionError } from '#lib/server/housekeeping/users.ts';
import { translate } from '#lib/server/i18n/translate.ts';
import type { Actions, PageServerLoad } from './$types';

const actor = (event: { locals: App.Locals }) => ({ id: event.locals.user!.id, rank: event.locals.user!.rank });
const roleId = (event: { params: { id?: string } }) => Number(event.params.id) || 0;

export const load: PageServerLoad = async (event) => {
	const detail = await roleDetail(actor(event), roleId(event));

	if (!detail) error(404, 'Role not found');

	return { ...detail, notice: event.url.searchParams.has('created') ? 'The role has been made. Choose its permissions.' : null };
};

/** Runs a change and turns a refused one into the page's error. */
const run = async (event: RequestEvent, action: () => Promise<string>) => {
	try {
		return { success: translate(event.locals.locale, await action()) };
	} catch (problem) {
		if (problem instanceof StaffActionError) return fail(422, { error: translate(event.locals.locale, problem.message) });
		throw problem;
	}
};

export const actions: Actions = {
	save: (event) =>
		run(event, async () => {
			const form = await event.request.formData();
			const change = await updateRole(actor(event), roleId(event), {
				name: String(form.get('name') ?? ''),
				description: String(form.get('description') ?? ''),
				color: String(form.get('color') ?? ''),
				permissions: form.getAll('permission').map(String)
			});
			await audit(event, 'role.update', roleId(event), change);
			return 'The role has been saved.';
		}),
	add: (event) =>
		run(event, async () => {
			const username = String((await event.request.formData()).get('username') ?? '');
			const target = await playerByName(username);
			await changeMember(actor(event), roleId(event), target, true);
			await audit(event, 'role.member.add', roleId(event), { user: target?.id, username });
			return 'The role has been given.';
		}),
	remove: (event) =>
		run(event, async () => {
			const userId = Number((await event.request.formData()).get('user_id')) || 0;
			await changeMember(actor(event), roleId(event), await playerById(userId), false);
			await audit(event, 'role.member.remove', roleId(event), { user: userId });
			return 'The role has been taken away.';
		}),
	delete: async (event) => {
		const result = await run(event, async () => {
			await deleteRole(actor(event), roleId(event));
			await audit(event, 'role.delete', roleId(event));
			return '';
		});
		if ('success' in result) redirect(303, '/housekeeping/roles');
		return result;
	}
};
