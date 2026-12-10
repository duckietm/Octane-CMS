import { db } from '#lib/server/database.ts';
import { redirect } from '@sveltejs/kit';
import { clearSessionCookie, endSession } from '#lib/server/auth/session.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = () => {
	redirect(303, '/');
};

export const actions: Actions = {
	default: async ({ locals, cookies }) => {
		if (locals.sessionId) {
			await endSession(locals.sessionId);
		}
		// Signing out also throws away the game client's sign-in ticket.
		if (locals.user) {
			await db().updateTable('users').set({ auth_ticket: '' }).where('id', '=', locals.user.id).execute();
		}

		clearSessionCookie(cookies);
		redirect(303, '/');
	}
};
