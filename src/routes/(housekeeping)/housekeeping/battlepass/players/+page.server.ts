import { fail, type RequestEvent } from '@sveltejs/kit';
import { levelOf } from '#lib/battlePass.ts';
import { addXp, playerPass, seasonRewards, setGoldByStaff } from '#lib/server/battlePass.ts';
import { db } from '#lib/server/database.ts';
import { audit } from '#lib/server/housekeeping/audit.ts';
import { isTopRank } from '#lib/server/housekeeping/users.ts';
import type { Actions, PageServerLoad } from './$types';
import { storedUserName } from '#lib/server/userNames.ts';

/** Battle pass → Players: one player's pass in a season; staff can give or take XP and the Gold pass. */
const seasonList = async () =>
	(await db().selectFrom('octane_cms_bp_seasons').select(['id', 'name', 'starts_at', 'ends_at', 'tier_xp', 'tier_growth', 'max_tier', 'published']).orderBy('starts_at', 'desc').limit(50).execute()).map((row) => ({
		id: Number(row.id),
		name: row.name,
		running: new Date(row.starts_at) <= new Date() && new Date(row.ends_at) > new Date(),
		published: Number(row.published) === 1,
		curve: { tierXp: Number(row.tier_xp), tierGrowth: Number(row.tier_growth), maxTier: Math.max(1, Number(row.max_tier)) }
	}));

export const load: PageServerLoad = async ({ url }) => {
	const seasons = await seasonList();
	const wanted = Number(url.searchParams.get('season'));
	const season = seasons.find((each) => each.id === wanted) ?? seasons.find((each) => each.published && each.running) ?? seasons[0] ?? null;
	const name = (url.searchParams.get('user') ?? '').trim().slice(0, 50);

	const top = season
		? (
				await db()
					.selectFrom('octane_cms_bp_players as p')
					.innerJoin('users as u', 'u.id', 'p.user_id')
					.select(['u.id', 'u.username', 'p.xp', 'p.gold'])
					.where('p.season_id', '=', season.id)
					.orderBy('p.xp', 'desc')
					.limit(25)
					.execute()
			).map((row) => ({ id: Number(row.id), username: row.username, xp: Number(row.xp), gold: Number(row.gold) === 1, tier: levelOf(season.curve, Number(row.xp)).tier }))
		: [];

	let player = null;
	if (season && name) {
		const user = await db().selectFrom('users').select(['id', 'username', 'look']).where('username', '=', await storedUserName(name)).executeTakeFirst();
		if (user) {
			const [pass, rewards, log] = await Promise.all([
				playerPass(season.id, user.id),
				seasonRewards(season.id),
				db().selectFrom('octane_cms_bp_xp_log').select(['xp', 'source', 'created_at']).where('season_id', '=', season.id).where('user_id', '=', user.id).orderBy('id', 'desc').limit(30).execute()
			]);
			const level = levelOf(season.curve, pass.xp);
			player = {
				id: user.id,
				username: user.username,
				look: user.look,
				xp: pass.xp,
				gold: pass.gold,
				level,
				claimed: rewards.filter((reward) => pass.claimed.includes(reward.id)).map((reward) => ({ id: reward.id, tier: reward.tier, track: reward.track, label: reward.label, type: reward.type, amount: reward.amount })),
				open: rewards.filter((reward) => reward.tier <= level.tier && !pass.claimed.includes(reward.id) && (reward.track === 'free' || pass.gold)).length,
				log: log.map((row) => ({ xp: Number(row.xp), source: row.source, at: new Date(row.created_at).toISOString() }))
			};
		}
	}

	return { seasons: seasons.map(({ id, name, running }) => ({ id, name, running })), season: season ? { id: season.id, name: season.name } : null, name, player, top };
};

/** The season and player a form is about (both checked against the database). */
const target = async (form: FormData) => {
	const seasonId = Number(form.get('season'));
	const userId = Number(form.get('user_id'));
	if (!Number.isInteger(seasonId) || !Number.isInteger(userId) || seasonId < 1 || userId < 1) return null;
	const [season, user] = await Promise.all([
		db().selectFrom('octane_cms_bp_seasons').select(['id', 'name']).where('id', '=', seasonId).executeTakeFirst(),
		db().selectFrom('users').select(['id', 'username', 'rank']).where('id', '=', userId).executeTakeFirst()
	]);
	return season && user ? { season, user } : null;
};

/**
 * XP and the Gold pass lead to rewards (currency, badges, furni): as with gifts on a player's page, only for players
 * below one's own rank, and for oneself only as the hotel's owner (top rank).
 */
const mayChange = async (event: RequestEvent, player: { id: number; rank: number }): Promise<boolean> => {
	const me = event.locals.user!;
	return player.id === me.id ? isTopRank(me.rank) : player.rank < me.rank;
};

export const actions: Actions = {
	xp: async (event) => {
		const form = await event.request.formData();
		const found = await target(form);
		if (!found) return fail(404, { error: 'Unknown player or season.' });
		if (!(await mayChange(event, found.user))) return fail(403, { error: 'You can only change players below your own rank.' });
		const amount = Number(form.get('amount'));
		if (!Number.isInteger(amount) || amount === 0 || Math.abs(amount) > 1_000_000) return fail(422, { error: 'Enter a whole number of XP (negative takes XP away).' });
		const reason = String(form.get('reason') ?? '').trim().slice(0, 80);
		await addXp(found.season.id, found.user.id, amount, `Staff ${event.locals.user!.username}${reason ? `: ${reason}` : ''}`);
		await audit(event, 'battlepass.players.xp', found.user.id, { season: found.season.id, user: found.user.username, xp: amount, reason });
		return { success: amount > 0 ? ':user got :xp XP.' : ':xp XP was taken from :user.', values: { user: found.user.username, xp: Math.abs(amount) } };
	},
	gold: async (event) => {
		const form = await event.request.formData();
		const found = await target(form);
		if (!found) return fail(404, { error: 'Unknown player or season.' });
		if (!(await mayChange(event, found.user))) return fail(403, { error: 'You can only change players below your own rank.' });
		const gold = form.get('gold') === '1';
		await setGoldByStaff(found.season.id, found.user.id, gold);
		await audit(event, 'battlepass.players.gold', found.user.id, { season: found.season.id, user: found.user.username, gold });
		return { success: gold ? ':user now has the Gold pass.' : ':user no longer has the Gold pass.', values: { user: found.user.username } };
	}
};
