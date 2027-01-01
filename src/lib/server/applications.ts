import { sql } from 'kysely';
import { db } from './database';

/**
 * Open positions and applications, as AtomCMS' CommunityReadService / SubmitStaffApplication: a position is a rank
 * (permission_id) or a team (team_id), open between apply_from and apply_to; one application per player per rank or
 * team (application_key "rank:<user>:<rank>" / "team:<user>:<team>", unique in the table).
 */
export type PositionKind = 'rank' | 'team';

export interface Position {
	id: number;
	kind: PositionKind;
	targetId: number;
	name: string;
	badge: string | null;
	color: string | null;
	description: string;
	groupDescription: string | null;
	applyTo: string | null;
	status: string | null;
}

const open = sql<boolean>`(p.apply_from IS NULL OR p.apply_from <= NOW()) AND (p.apply_to IS NULL OR p.apply_to > NOW())`;

interface PositionRow {
	id: number;
	target_id: number | null;
	description: string;
	apply_to: Date | null;
	rank_name: string;
	badge: string | null;
	staff_color: string | null;
	job_description: string | null;
}

const positionRows = async (kind: PositionKind, positionId?: number): Promise<PositionRow[]> => {
	if (kind === 'team') {
		let query = db()
			.selectFrom('website_open_positions as p')
			.innerJoin('website_teams as g', 'g.id', 'p.team_id')
			.select(['p.id', 'p.team_id as target_id', 'p.description', 'p.apply_to', 'g.rank_name', 'g.badge', 'g.staff_color', 'g.job_description'])
			.where('p.position_kind', '=', 'team')
			.where(open);

		if (positionId !== undefined) query = query.where('p.id', '=', positionId);

		return query.orderBy('p.id', 'desc').execute();
	}

	let query = db()
		.selectFrom('website_open_positions as p')
		.innerJoin('permission_ranks as g', 'g.id', 'p.permission_id')
		.select(['p.id', 'p.permission_id as target_id', 'p.description', 'p.apply_to', 'g.rank_name', 'g.badge', 'g.staff_color', 'g.job_description'])
		.where('p.position_kind', '=', 'rank')
		.where(open);

	if (positionId !== undefined) query = query.where('p.id', '=', positionId);

	return query.orderBy('p.id', 'desc').execute();
};

const key = (kind: PositionKind, userId: number, targetId: number) => `${kind}:${userId}:${targetId}`;

export const openPositions = async (kind: PositionKind, userId: number | null, positionId?: number): Promise<Position[]> => {
	const rows = await positionRows(kind, positionId);
	const keys = userId === null ? [] : rows.map((row) => key(kind, userId, Number(row.target_id)));
	const applied = keys.length === 0 ? [] : await db().selectFrom('website_staff_applications').select(['application_key', 'status']).where('application_key', 'in', keys).execute();

	return rows.map((row) => ({
		id: row.id,
		kind,
		targetId: Number(row.target_id),
		name: row.rank_name,
		badge: row.badge,
		color: row.staff_color,
		description: row.description,
		groupDescription: row.job_description,
		applyTo: row.apply_to ? new Date(row.apply_to).toISOString() : null,
		status: userId === null ? null : (applied.find((application) => application.application_key === key(kind, userId, Number(row.target_id)))?.status ?? null)
	}));
};

export class ApplicationError extends Error {}

/** 10 to 5000 characters; a second application for the same rank or team is refused. */
export const apply = async (userId: number, kind: PositionKind, positionId: number, content: string): Promise<void> => {
	const text = content.trim();

	if (text.length < 10 || text.length > 5000) throw new ApplicationError('The content field must be between 10 and 5000 characters.');

	const [position] = await openPositions(kind, userId, positionId);

	if (!position) throw new ApplicationError('This position is not open.');
	if (position.status !== null) throw new ApplicationError(kind === 'rank' ? 'You have already applied for this position.' : 'You have already applied for this team.');

	const stamp = new Date();

	try {
		await db()
			.insertInto('website_staff_applications')
			.values({
				application_key: key(kind, userId, position.targetId),
				user_id: userId,
				rank_id: kind === 'rank' ? position.targetId : null,
				team_id: kind === 'team' ? position.targetId : null,
				content: text,
				status: 'pending',
				created_at: stamp,
				updated_at: stamp
			})
			.execute();
	} catch (error) {
		// Two submits at once: the unique application_key keeps one.
		if ((error as { code?: string }).code === 'ER_DUP_ENTRY') throw new ApplicationError('You have already applied for this position.');
		throw error;
	}
};
