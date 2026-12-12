import { containsFilteredWord } from './auth/registration';
import { memo } from './memo';
import { db } from './database';
import { settings } from './settings';
import { shownOnline } from './hiddenOnline';

/**
 * Player tags (words a player picks to describe themselves): popular tags, finding players with a tag, and the tag
 * fight (which of two tags more players carry). Tags are lower case letters, digits, - and _.
 */
export const TAG_PATTERN = /^[a-z0-9_-]{2,25}$/;

export class TagError extends Error {
	constructor(
		message: string,
		public readonly replacements: Record<string, string | number> = {}
	) {
		super(message);
	}
}

/** Lower case and trimmed (a leading # dropped); null when it is not a valid tag. */
export const normalizeTag = (value: string): string | null => {
	const tag = value.trim().replace(/^#/, '').toLowerCase();
	return TAG_PATTERN.test(tag) ? tag : null;
};

export const maxTags = async (): Promise<number> => Math.max(1, Math.min(50, Number((await settings()).get('max_user_tags')) || 8));

export const tagsOf = async (userId: number): Promise<string[]> =>
	(await db().selectFrom('website_user_tags').select('tag').where('user_id', '=', userId).orderBy('id').limit(50).execute()).map((row) => row.tag);

export const addTag = async (userId: number, value: string): Promise<void> => {
	const tag = normalizeTag(value);

	if (!tag) throw new TagError('A tag may only contain letters, numbers, dashes and underscores.');
	if (await containsFilteredWord(tag)) throw new TagError('You entered something that is not allowed on :hotel', { hotel: (await settings()).get('hotel_name') ?? '' });

	const max = await maxTags();

	await db()
		.transaction()
		.execute(async (trx) => {
			// The player row is locked, so two adds at once cannot pass the limit.
			await trx.selectFrom('users').select('id').where('id', '=', userId).forUpdate().executeTakeFirst();
			const count = Number((await trx.selectFrom('website_user_tags').select((eb) => eb.fn.countAll<number>().as('n')).where('user_id', '=', userId).executeTakeFirst())?.n ?? 0);

			if (count >= max) throw new TagError('You can have a maximum of :max tags.', { max });

			await trx.insertInto('website_user_tags').ignore().values({ user_id: userId, tag }).execute();
		});
};

export const removeTag = async (userId: number, value: string): Promise<void> => {
	const tag = normalizeTag(value);
	if (tag) await db().deleteFrom('website_user_tags').where('user_id', '=', userId).where('tag', '=', tag).execute();
};

export const popularTags = (limit = 30): Promise<{ tag: string; count: number }[]> =>
	memo(`popular-tags:${limit}`, 60_000, async () =>
	(
		await db()
			.selectFrom('website_user_tags')
			.select(['tag', (eb) => eb.fn.countAll<number>().as('count')])
			.groupBy('tag')
			.orderBy('count', 'desc')
			.orderBy('tag')
			.limit(limit)
			.execute()
	).map((row) => ({ tag: row.tag, count: Number(row.count) })));

export const playersWithTag = async (value: string, page: number, perPage = 24) => {
	const tag = normalizeTag(value);

	if (!tag) return { tag: null, users: [], total: 0, page: 1, pages: 1 };

	const total = Number((await db().selectFrom('website_user_tags').select((eb) => eb.fn.countAll<number>().as('n')).where('tag', '=', tag).executeTakeFirst())?.n ?? 0);
	const pages = Math.max(1, Math.ceil(total / perPage));
	const current = Math.min(page, pages);
	const rows = await db()
		.selectFrom('website_user_tags as t')
		.innerJoin('users as u', 'u.id', 't.user_id')
		.select(['u.username', 'u.look', 'u.motto', 'u.online'])
		.where('t.tag', '=', tag)
		.orderBy('u.online', 'desc')
		.orderBy('t.id', 'desc')
		.limit(perPage)
		.offset((current - 1) * perPage)
		.execute();

	return { tag, users: rows.map((row) => ({ username: row.username, look: row.look, motto: row.motto, online: shownOnline(row.username, row.online) })), total, page: current, pages };
};

export interface TagFight {
	first: { tag: string; count: number };
	second: { tag: string; count: number };
	winner: 'first' | 'second' | 'draw';
}

/** Which of two tags more players carry. */
export const tagFight = async (a: string, b: string): Promise<TagFight> => {
	const first = normalizeTag(a);
	const second = normalizeTag(b);

	if (!first || !second) throw new TagError('A tag may only contain letters, numbers, dashes and underscores.');

	const rows = await db()
		.selectFrom('website_user_tags')
		.select(['tag', (eb) => eb.fn.countAll<number>().as('count')])
		.where('tag', 'in', [first, second])
		.groupBy('tag')
		.execute();
	const count = (tag: string) => Number(rows.find((row) => row.tag === tag)?.count ?? 0);
	const [x, y] = [count(first), count(second)];

	return { first: { tag: first, count: x }, second: { tag: second, count: y }, winner: x === y ? 'draw' : x > y ? 'first' : 'second' };
};
