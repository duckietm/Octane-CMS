import { notStaff } from './rankings';
import { sql } from 'kysely';
import { memo, memoPage } from './memo';
import { db, now } from './database';
import { cleanHtml } from './html';
import { hasPermission } from './permissions';
import { isTruthy, settings } from './settings';
import { containsFilteredWord } from './auth/registration';
import { ARTICLE_MORPH, articleIdsWithTag, tagsForArticles } from './articleTags';
import { hit } from './ratelimit';
import { shownOnline } from './hiddenOnline';

/** Public user fields everywhere on the community pages (AtomCMS' PublicUserData). */
export interface PublicUser {
	username: string;
	look: string;
	motto: string;
	online: boolean;
}

const publicUser = (row: { username: string | null; look: string | null; motto: string | null; online: string | null }): PublicUser | null =>
	row.username === null ? null : { username: row.username, look: row.look ?? '', motto: row.motto ?? '', online: shownOnline(row.username, row.online) };

/** The reactions AtomCMS offers (config habbo.reactions); the images are /assets/images/icons/reactions/<name>.png. */
export const REACTIONS = [
	'bad', 'crying', 'good', 'happy', 'taut', 'impatient', 'inlove', 'laugh', 'proud', 'wow', 'shameful', 'shameless', 'sleeping', 'smile',
	'tongue', 'wink', 'disgusted', 'angry', 'lgbt', 'heart2', 'bobba', 'poop', 'like', 'unlike', 'fire', 'eyes', 'crown', 'star', 'heart'
] as const;

// ---------------------------------------------------------------- articles

const authorJoin = sql`CAST(a.user_id AS UNSIGNED)`;

/** The category an article row carries (joined as category_name, category_slug, category_color), or null. */
const categoryOf = (row: { category_name: string | null; category_slug: string | null; category_color: string | null }) =>
	row.category_name && row.category_slug ? { name: row.category_name, slug: row.category_slug, color: /^#[0-9a-fA-F]{6}$/.test(row.category_color ?? '') ? row.category_color! : '#327fa8' } : null;

export type ArticleSort = 'latest' | 'popular' | 'comments';

export interface ArticleFilter {
	/** Only articles by this author (username). */
	author?: string | null;
	/** Only articles in this category (id). */
	categoryId?: number | null;
	/** Newest first (default), most read first or most commented first. */
	sort?: ArticleSort;
}

const commentCount = sql<number>`(SELECT COUNT(*) FROM website_article_comments c WHERE c.article_id = a.id)`;
const reactionCount = sql<number>`(SELECT COUNT(*) FROM website_article_reactions r WHERE r.article_id = a.id)`;

export const articlePage = async (page: number, search: string, perPage = 8, tagId: number | null = null, filter: ArticleFilter = {}) => {
	let query = db()
		.selectFrom('website_articles as a')
		.leftJoin('users as u', (join) => join.on(sql`u.id`, '=', authorJoin))
		.leftJoin('octane_cms_article_categories as cat', 'cat.id', 'a.category_id')
		.where('a.deleted_at', 'is', null);

	if (tagId !== null) query = query.where('a.id', 'in', articleIdsWithTag(tagId));
	if (filter.author) query = query.where('u.username', '=', filter.author);
	if (filter.categoryId) query = query.where('a.category_id', '=', filter.categoryId);

	if (search) {
		const like = `%${search.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
		query = query.where((eb) => eb.or([eb('a.title', 'like', like), eb('a.short_story', 'like', like)]));
	}

	let listed = query.select(['a.id', 'a.slug', 'a.title', 'a.short_story', 'a.image', 'a.created_at', 'a.views', 'u.username', 'u.look', 'u.motto', 'u.online', 'cat.name as category_name', 'cat.slug as category_slug', 'cat.color as category_color', commentCount.as('comments'), reactionCount.as('reactions')]);
	if (filter.sort === 'popular') listed = listed.orderBy('a.views', 'desc');
	else if (filter.sort === 'comments') listed = listed.orderBy(commentCount, 'desc');

	const [rows, total] = await Promise.all([
		listed.orderBy('a.created_at', 'desc').orderBy('a.id', 'desc').limit(perPage).offset((page - 1) * perPage).execute(),
		query.select((eb) => eb.fn.countAll<number>().as('count')).executeTakeFirst()
	]);

	const tags = await tagsForArticles(rows.map((row) => row.id));

	return {
		articles: rows.map((row) => ({
			id: row.id,
			slug: row.slug,
			title: row.title,
			shortStory: row.short_story,
			image: row.image,
			createdAt: row.created_at?.toISOString() ?? null,
			author: publicUser(row),
			tags: tags.get(row.id) ?? [],
			views: Number(row.views ?? 0),
			comments: Number(row.comments ?? 0),
			reactions: Number(row.reactions ?? 0),
			category: categoryOf(row)
		})),
		page,
		total: Number(total?.count ?? 0),
		pages: Math.max(1, Math.ceil(Number(total?.count ?? 0) / perPage))
	};
};

/**
 * What the newsroom shows around the list: how many articles each category (tag) has, every author, and the most
 * read articles. Kept a minute.
 */
export const newsroomOverview = () =>
	memo('newsroom-overview', 60_000, async () => {
		const [tagCounts, authors, popular, total] = await Promise.all([
			sql<{ tag_id: number; n: number }>`
				SELECT x.tag_id, COUNT(*) AS n FROM taggables x INNER JOIN website_articles a ON a.id = x.taggable_id AND a.deleted_at IS NULL
				WHERE x.taggable_type = ${ARTICLE_MORPH} GROUP BY x.tag_id`
				.execute(db())
				.then((result) => result.rows),
			sql<{ username: string }>`
				SELECT DISTINCT u.username FROM website_articles a INNER JOIN users u ON u.id = CAST(a.user_id AS UNSIGNED)
				WHERE a.deleted_at IS NULL ORDER BY u.username LIMIT 100`
				.execute(db())
				.then((result) => result.rows.map((row) => row.username)),
			db()
				.selectFrom('website_articles as a')
				.select(['a.slug', 'a.title', 'a.image'])
				.where('a.deleted_at', 'is', null)
				.orderBy('a.views', 'desc')
				.orderBy(reactionCount, 'desc')
				.orderBy('a.id', 'desc')
				.limit(3)
				.execute(),
			db().selectFrom('website_articles').select((eb) => eb.fn.countAll<number>().as('n')).where('deleted_at', 'is', null).executeTakeFirst()
		]);

		return {
			total: Number(total?.n ?? 0),
			tagCounts: Object.fromEntries(tagCounts.map((row) => [Number(row.tag_id), Number(row.n)])) as Record<number, number>,
			authors,
			popular: popular.map((row) => ({ slug: row.slug, title: row.title, image: row.image }))
		};
	});

/** Counts a read: once per visitor per article every six hours, so reloading does not pump the number up. */
export const countArticleView = async (articleId: number, visitor: string): Promise<void> => {
	if (!hit(`article-view:${articleId}:${visitor}`, 1, 6 * 3_600_000)) return;
	await db()
		.updateTable('website_articles')
		.set((eb) => ({ views: eb('views', '+', 1) }))
		.where('id', '=', articleId)
		.execute()
		.catch(() => {});
};

export const articleBySlug = async (slug: string) => {
	const row = await db()
		.selectFrom('website_articles as a')
		.leftJoin('users as u', (join) => join.on(sql`u.id`, '=', authorJoin))
		.leftJoin('permission_ranks as p', 'p.id', 'u.rank')
		.leftJoin('octane_cms_article_categories as cat', 'cat.id', 'a.category_id')
		.select(['a.id', 'a.slug', 'a.title', 'a.short_story', 'a.full_story', 'a.image', 'a.can_comment', 'a.created_at', 'u.username', 'u.look', 'u.motto', 'u.online', 'u.hidden_staff', 'p.rank_name', 'p.staff_background', 'cat.name as category_name', 'cat.slug as category_slug', 'cat.color as category_color'])
		.where('a.slug', '=', slug)
		.where('a.deleted_at', 'is', null)
		.executeTakeFirst();

	if (!row) return null;

	return {
		id: row.id,
		slug: row.slug,
		title: row.title,
		shortStory: row.short_story,
		body: cleanHtml(row.full_story),
		image: row.image,
		canComment: row.can_comment === 1,
		createdAt: row.created_at?.toISOString() ?? null,
		author: publicUser(row),
		authorRank: row.username && !row.hidden_staff ? (row.rank_name ?? 'Member') : 'Member',
		authorBackground: row.staff_background ?? 'staff-bg.png',
		tags: (await tagsForArticles([row.id])).get(row.id) ?? [],
		category: categoryOf(row)
	};
};

export const otherArticles = async (slug: string, limit = 15) =>
	(await db().selectFrom('website_articles').select(['slug', 'title', 'image', 'created_at']).where('slug', '!=', slug).where('deleted_at', 'is', null).orderBy('id', 'desc').limit(limit).execute()).map((row) => ({
		slug: row.slug,
		title: row.title,
		image: row.image,
		createdAt: row.created_at?.toISOString() ?? null
	}));

/** Newest articles that share a tag with this one (none when it has no tags). */
export const relatedArticles = async (articleId: number, tagIds: number[], limit = 5) => {
	if (tagIds.length === 0) return [];

	const rows = await db()
		.selectFrom('website_articles as a')
		.select(['a.slug', 'a.title', 'a.created_at'])
		.where('a.id', '!=', articleId)
		.where('a.deleted_at', 'is', null)
		.where('a.id', 'in', db().selectFrom('taggables').select('taggable_id').where('taggable_type', '=', ARTICLE_MORPH).where('tag_id', 'in', tagIds.slice(0, 20)))
		.orderBy('a.id', 'desc')
		.limit(limit)
		.execute();

	return rows.map((row) => ({ slug: row.slug, title: row.title, createdAt: row.created_at?.toISOString() ?? null }));
};

// ---------------------------------------------------------------- comments

export const articleComments = async (articleId: number, viewer: { id: number; rank: number } | null) => {
	const rows = await db()
		.selectFrom('website_article_comments as c')
		.leftJoin('users as u', 'u.id', 'c.user_id')
		.select(['c.id', 'c.user_id', 'c.comment', 'c.created_at', 'u.username', 'u.look', 'u.motto', 'u.online'])
		.where('c.article_id', '=', articleId)
		.orderBy('c.id', 'desc')
		.limit(200)
		.execute();
	// The newest 200, shown oldest first: a comment just written is always among them.
	rows.reverse();
	const moderator = viewer ? await hasPermission(viewer, 'delete_article_comments') : false;

	return rows.map((row) => ({
		id: row.id,
		comment: row.comment,
		createdAt: row.created_at?.toISOString() ?? null,
		author: publicUser(row),
		canDelete: viewer !== null && (row.user_id === viewer.id || moderator)
	}));
};

export class CommunityError extends Error {
	constructor(message: string, public readonly replacements: Record<string, string | number> = {}) {
		super(message);
	}
}

/** A comment as AtomCMS' CommentService::store: 2-255 characters, word filter, per-article limit, unlocked article. */
export const addComment = async (userId: number, articleId: number, text: string): Promise<void> => {
	const comment = text.trim();

	if (comment.length < 2 || comment.length > 255) throw new CommunityError('The comment field must be between 2 and 255 characters.');
	if (await containsFilteredWord(comment)) throw new CommunityError('You entered something that is not allowed on :hotel', { hotel: (await settings()).get('hotel_name') ?? '' });

	const limit = Number((await settings()).get('max_comment_per_article')) || 0;

	await db()
		.transaction()
		.execute(async (trx) => {
			const article = await trx.selectFrom('website_articles').select(['id', 'can_comment']).where('id', '=', articleId).where('deleted_at', 'is', null).forUpdate().executeTakeFirst();

			if (!article) throw new CommunityError('This article does not exist.');

			const mine = await trx.selectFrom('website_article_comments').select((eb) => eb.fn.countAll<number>().as('count')).where('article_id', '=', articleId).where('user_id', '=', userId).executeTakeFirst();

			if (Number(mine?.count ?? 0) >= limit) throw new CommunityError('You can only comment :amount times per article', { amount: limit });
			if (article.can_comment !== 1) throw new CommunityError('This article has been locked from receiving comments');

			const stamp = new Date();
			await trx.insertInto('website_article_comments').values({ article_id: articleId, user_id: userId, comment, created_at: stamp, updated_at: stamp }).execute();
		});
};

/** The author, or a player whose rank has delete_article_comments. */
export const deleteComment = async (viewer: { id: number; rank: number }, commentId: number): Promise<boolean> => {
	const comment = await db().selectFrom('website_article_comments').select(['id', 'user_id']).where('id', '=', commentId).executeTakeFirst();

	if (!comment || (comment.user_id !== viewer.id && !(await hasPermission(viewer, 'delete_article_comments')))) return false;

	await db().deleteFrom('website_article_comments').where('id', '=', commentId).execute();

	return true;
};

// ---------------------------------------------------------------- reactions

export const articleReactions = async (articleId: number, viewerId: number | null) => {
	const rows = await db()
		.selectFrom('website_article_reactions as r')
		.leftJoin('users as u', 'u.id', 'r.user_id')
		.select(['r.reaction', 'r.user_id', 'u.username'])
		.where('r.article_id', '=', articleId)
		.where('r.active', '=', 1)
		.execute();
	const counts: Record<string, { count: number; users: string[]; mine: boolean }> = {};

	for (const row of rows) {
		const entry = (counts[row.reaction] ??= { count: 0, users: [], mine: false });
		entry.count++;
		if (row.username) entry.users.push(row.username);
		if (row.user_id === viewerId) entry.mine = true;
	}

	return counts;
};

/** Turns one reaction of the player on or off (AtomCMS' ReactionService::toggleReaction). */
export const toggleReaction = async (userId: number, articleId: number, reaction: string): Promise<void> => {
	if (!(REACTIONS as readonly string[]).includes(reaction)) throw new CommunityError('This reaction does not exist.');

	const stamp = new Date();
	const existing = await db().selectFrom('website_article_reactions').select(['id', 'active']).where('article_id', '=', articleId).where('user_id', '=', userId).where('reaction', '=', reaction).executeTakeFirst();

	if (existing) {
		await db().updateTable('website_article_reactions').set({ active: existing.active === 1 ? 0 : 1, updated_at: stamp }).where('id', '=', existing.id).execute();
		return;
	}

	await db().insertInto('website_article_reactions').values({ article_id: articleId, user_id: userId, reaction, active: 1, created_at: stamp, updated_at: stamp }).execute();
};

// ---------------------------------------------------------------- staff, teams

interface Group {
	id: number;
	name: string;
	badge: string | null;
	color: string | null;
	background: string | null;
	description: string | null;
	users: PublicUser[];
}

/** Ranks from min_staff_rank up, highest first, with their players (hidden ones only for min_rank_to_see_hidden_staff). */
export const staffPositions = async (viewerRank: number): Promise<Group[]> => {
	const values = await settings();
	const includeHidden = viewerRank >= (Number(values.get('min_rank_to_see_hidden_staff')) || Number.MAX_SAFE_INTEGER);
	const minStaff = Number(values.get('min_staff_rank')) || 4;
	let ranks = db().selectFrom('permission_ranks').select(['id', 'rank_name', 'badge', 'staff_color', 'staff_background', 'job_description']).where('id', '>=', minStaff);

	if (!includeHidden) ranks = ranks.where('hidden_rank', '=', 0);

	const rankRows = await ranks.orderBy('id', 'desc').execute();

	if (rankRows.length === 0) return [];

	let users = db().selectFrom('users').select(['rank', 'username', 'look', 'motto', 'online']).where('rank', 'in', rankRows.map((rank) => rank.id));

	if (!includeHidden) users = users.where('hidden_staff', '=', 0);

	const userRows = await users.orderBy('username').execute();

	return rankRows.map((rank) => ({
		id: rank.id,
		name: rank.rank_name,
		badge: rank.badge,
		color: rank.staff_color,
		background: rank.staff_background,
		description: rank.job_description,
		users: userRows.filter((user) => user.rank === rank.id).map((user) => publicUser(user)!)
	}));
};

export const teams = async (): Promise<Group[]> => {
	const teamRows = await db().selectFrom('website_teams').select(['id', 'rank_name', 'badge', 'staff_color', 'staff_background', 'job_description']).where('hidden_rank', '=', 0).orderBy('id', 'desc').execute();

	if (teamRows.length === 0) return [];

	const userRows = await db().selectFrom('users').select(['team_id', 'username', 'look', 'motto', 'online']).where('team_id', 'in', teamRows.map((team) => team.id)).orderBy('username').execute();

	return teamRows.map((team) => ({
		id: team.id,
		name: team.rank_name,
		badge: team.badge,
		color: team.staff_color,
		background: team.staff_background,
		description: team.job_description,
		users: userRows.filter((user) => user.team_id === team.id).map((user) => publicUser(user)!)
	}));
};

// ---------------------------------------------------------------- leaderboards

interface Entry {
	user: PublicUser;
	value: number;
}

let boardCache: { at: number; staff: boolean; boards: Record<string, Entry[]> } | null = null;

/** The top nine per board, staff left out unless leaderboard_show_staff is on (AtomCMS' CommunityReadService::leaderboards); kept a minute. */
export const leaderboards = async (): Promise<Record<string, Entry[]>> => {
	const values = await settings();
	// Staff are left out (as AtomCMS), unless the hotel turned leaderboard_show_staff on; a change shows at once.
	const staff = isTruthy(values.get('leaderboard_show_staff'));
	if (boardCache && boardCache.staff === staff && Date.now() - boardCache.at < 60_000) return boardCache.boards;

	const minStaff = staff ? Number.MAX_SAFE_INTEGER : Number(values.get('min_staff_rank')) || 4;
	const fields = ['u.username', 'u.look', 'u.motto', 'u.online'] as const;
	const toEntries = (rows: { username: string; look: string; motto: string; online: string; value: number }[]) => rows.map((row) => ({ user: publicUser(row)!, value: Number(row.value) }));

	const credits = db().selectFrom('users as u').select([...fields, 'u.credits as value']).where(notStaff('u.id', minStaff)).orderBy('u.credits', 'desc').limit(9).execute();
	const currency = (type: number) =>
		db().selectFrom('users_currency as c').innerJoin('users as u', 'u.id', 'c.user_id').select([...fields, 'c.amount as value']).where('c.type', '=', type).where(notStaff('c.user_id', minStaff)).orderBy('c.amount', 'desc').limit(9).execute();
	const stat = (column: 'online_time' | 'respects_received' | 'achievement_score') =>
		db().selectFrom('users_settings as s').innerJoin('users as u', 'u.id', 's.user_id').select([...fields, `s.${column} as value`]).where(notStaff('s.user_id', minStaff)).orderBy(`s.${column}`, 'desc').limit(9).execute();

	const [c, d, dia, online, respects, achievements] = await Promise.all([credits, currency(0), currency(5), stat('online_time'), stat('respects_received'), stat('achievement_score')]);

	boardCache = {
		at: Date.now(),
		staff,
		boards: {
			credits: toEntries(c),
			duckets: toEntries(d),
			diamonds: toEntries(dia),
			mostOnline: toEntries(online),
			respectsReceived: toEntries(respects),
			achievementScores: toEntries(achievements)
		}
	};

	return boardCache.boards;
};

// ---------------------------------------------------------------- photos, rules

export const photoPage = async (page: number, perPage = 8, viewerId: number | null = null) => {
	// Only pictures on the web or on this site (the emulator writes the camera's URL; anything else is skipped).
	const base = db()
		.selectFrom('camera_web as c')
		.leftJoin('users as u', 'u.id', 'c.user_id')
		.where('c.visible', '=', 1)
		.where((eb) => eb.or([eb('c.url', 'like', 'https://%'), eb('c.url', 'like', 'http://%'), eb('c.url', 'like', '/%')]));
	// The same for every viewer: kept 30 seconds (the likes below are the viewer's own).
	const [rows, total] = await memoPage(`photos:${perPage}`, page, 30_000, () =>
		Promise.all([
			base.select(['c.id', 'c.url', 'c.timestamp', 'u.username', 'u.look', 'u.motto', 'u.online']).orderBy('c.id', 'desc').limit(perPage).offset((page - 1) * perPage).execute(),
			base.select((eb) => eb.fn.countAll<number>().as('count')).executeTakeFirst()
		])
	);
	const likes = rows.length
		? await db()
				.selectFrom('website_photo_likes as l')
				.innerJoin('users as u', 'u.id', 'l.user_id')
				.select(['l.photo_id', 'l.user_id', 'u.username'])
				.where('l.photo_id', 'in', rows.map((row) => row.id))
				.orderBy('l.id', 'desc')
				.execute()
		: [];

	return {
		photos: rows.map((row) => {
			const mine = likes.filter((like) => like.photo_id === row.id);
			return {
				id: row.id,
				url: row.url,
				takenAt: row.timestamp,
				author: publicUser(row),
				likes: mine.length,
				liked: viewerId !== null && mine.some((like) => like.user_id === viewerId),
				/** The latest five who liked it, for the tooltip. */
				likers: mine.slice(0, 5).map((like) => like.username)
			};
		}),
		page,
		pages: Math.max(1, Math.ceil(Number(total?.count ?? 0) / perPage))
	};
};

/** Likes a published photo, or takes the like back when the player already liked it; false when the photo is not there. */
export const togglePhotoLike = async (userId: number, photoId: number): Promise<boolean> => {
	const photo = await db().selectFrom('camera_web').select('id').where('id', '=', photoId).where('visible', '=', 1).executeTakeFirst();
	if (!photo) return false;

	const removed = await db().deleteFrom('website_photo_likes').where('photo_id', '=', photoId).where('user_id', '=', userId).executeTakeFirst();
	if (Number(removed.numDeletedRows) === 0) {
		await sql`INSERT IGNORE INTO website_photo_likes (photo_id, user_id) VALUES (${photoId}, ${userId})`.execute(db());
	}
	return true;
};

export const rules = async () => {
	const [categories, rows] = await Promise.all([
		db().selectFrom('website_rule_categories').select(['id', 'name', 'description', 'badge']).orderBy('id').execute(),
		db().selectFrom('website_rules').select(['id', 'category_id', 'paragraph', 'rule']).orderBy('paragraph').execute()
	]);

	return categories.map((category) => ({ ...category, rules: rows.filter((rule) => rule.category_id === category.id).map((rule) => ({ id: rule.id, paragraph: rule.paragraph, rule: rule.rule })) }));
};

export const pageNumber = (value: string | null): number => Math.max(1, Math.min(10_000, Number.parseInt(value ?? '1', 10) || 1));

export { now };
