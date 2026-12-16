import { sql } from 'kysely';
import { z } from 'zod';
import { db } from '../database';
import { lines, tally } from '../polls';

/**
 * Housekeeping → Polls. A poll's questions change freely until someone votes; after that only its title, text,
 * state and dates do, so no vote ends up counted under a question it was not given for. Staff read the results,
 * written answers included (with who wrote them).
 */

const WRITTEN_SHOWN = 300;

export const pollInput = z
	.object({
		title: z.string().trim().min(1).max(255),
		description: z.string().trim().max(5000),
		status: z.enum(['draft', 'active', 'closed']),
		showResults: z.boolean(),
		startsAt: z.iso.datetime().nullable(),
		endsAt: z.iso.datetime().nullable(),
		questions: z
			.array(
				z.object({
					question: z.string().trim().min(1).max(500),
					type: z.enum(['single', 'multiple', 'text']),
					options: z.array(z.string().trim().min(1).max(200)).max(30)
				})
			)
			.min(1)
			.max(30)
	})
	.refine((poll) => !poll.startsAt || !poll.endsAt || Date.parse(poll.endsAt) > Date.parse(poll.startsAt), { path: ['endsAt'], message: 'dates' });

export type PollInput = z.infer<typeof pollInput>;
export type SaveRefusal = 'choices' | 'duplicate' | 'missing';

/** A choice question needs two choices, each once; a free-text one needs none. */
export const choicesProblem = (questions: PollInput['questions']): SaveRefusal | null => {
	for (const question of questions) {
		if (question.type === 'text') continue;
		if (question.options.length < 2) return 'choices';
		if (new Set(question.options).size !== question.options.length) return 'duplicate';
	}
	return null;
};

export const housekeepingPolls = async () => {
	const result = await sql<{ id: number; title: string; status: string; starts_at: Date | null; ends_at: Date | null; questions: number; voters: number }>`
		SELECT p.id, p.title, p.status, p.starts_at, p.ends_at,
			(SELECT COUNT(*) FROM octane_cms_poll_questions q WHERE q.poll_id = p.id) AS questions,
			(SELECT COUNT(DISTINCT v.user_id) FROM octane_cms_poll_votes v JOIN octane_cms_poll_questions q ON q.id = v.question_id WHERE q.poll_id = p.id) AS voters
		FROM octane_cms_polls p ORDER BY p.id DESC LIMIT 200`.execute(db());
	return result.rows.map((row) => ({
		id: row.id,
		title: row.title,
		status: row.status,
		startsAt: row.starts_at?.toISOString() ?? null,
		endsAt: row.ends_at?.toISOString() ?? null,
		questions: Number(row.questions),
		voters: Number(row.voters)
	}));
};

/** One poll for its editor: fields, questions and, per question, the votes per choice or what players wrote. */
export const pollForEdit = async (id: number) => {
	const poll = await db().selectFrom('octane_cms_polls').selectAll().where('id', '=', id).executeTakeFirst();
	if (!poll) return null;
	const questions = await db().selectFrom('octane_cms_poll_questions').selectAll().where('poll_id', '=', id).orderBy('sort_order').orderBy('id').execute();
	const ids = questions.map((q) => q.id);
	const votes = ids.length
		? await db()
				.selectFrom('octane_cms_poll_votes as v')
				.leftJoin('users as u', 'u.id', 'v.user_id')
				.select(['v.question_id', 'v.user_id', 'v.answer', 'v.created_at', 'u.username'])
				.where('v.question_id', 'in', ids)
				.orderBy('v.id', 'desc')
				.execute()
		: [];
	return {
		id: poll.id,
		title: poll.title,
		description: poll.description ?? '',
		status: poll.status,
		showResults: poll.show_results === 1,
		startsAt: poll.starts_at?.toISOString() ?? null,
		endsAt: poll.ends_at?.toISOString() ?? null,
		voters: new Set(votes.map((v) => v.user_id)).size,
		questions: questions.map((question) => {
			const answers = votes.filter((v) => v.question_id === question.id);
			return {
				question: question.question,
				type: question.type,
				options: lines(question.options),
				answers: answers.length,
				results: question.type === 'text' ? [] : tally(question, answers.map((a) => a.answer)),
				written:
					question.type === 'text'
						? answers.slice(0, WRITTEN_SHOWN).map((a) => ({ userId: a.user_id, username: a.username ?? null, answer: a.answer, at: new Date(a.created_at).toISOString() }))
						: []
			};
		})
	};
};

/** Creates (no id) or updates a poll; the questions are replaced only while nobody has voted. */
export const savePoll = async (input: PollInput, id: number | null, actorId: number): Promise<{ ok: true; id: number; locked: boolean } | { ok: false; reason: SaveRefusal }> => {
	const problem = choicesProblem(input.questions);
	if (problem) return { ok: false, reason: problem };
	const fields = {
		title: input.title,
		description: input.description,
		status: input.status,
		show_results: input.showResults ? 1 : 0,
		starts_at: input.startsAt ? new Date(input.startsAt) : null,
		ends_at: input.endsAt ? new Date(input.endsAt) : null,
		updated_at: new Date()
	};
	return db()
		.transaction()
		.execute(async (trx) => {
			let pollId = id;
			let locked = false;
			if (pollId === null) {
				const created = await trx.insertInto('octane_cms_polls').values({ ...fields, created_by: actorId }).executeTakeFirstOrThrow();
				pollId = Number(created.insertId);
			} else {
				const updated = await trx.updateTable('octane_cms_polls').set(fields).where('id', '=', pollId).executeTakeFirst();
				if (Number(updated.numUpdatedRows) === 0) return { ok: false as const, reason: 'missing' as const };
				const voted = await sql<{ n: number }>`SELECT COUNT(*) AS n FROM octane_cms_poll_votes v JOIN octane_cms_poll_questions q ON q.id = v.question_id WHERE q.poll_id = ${pollId}`.execute(trx);
				locked = Number(voted.rows[0]?.n ?? 0) > 0;
				// Once someone voted, the questions stay as they were.
				if (!locked) await trx.deleteFrom('octane_cms_poll_questions').where('poll_id', '=', pollId).execute();
			}
			if (!locked) {
				for (const [index, question] of input.questions.entries()) {
					await trx
						.insertInto('octane_cms_poll_questions')
						.values({ poll_id: pollId, question: question.question, type: question.type, options: question.type === 'text' ? '' : question.options.join('\n'), sort_order: index })
						.execute();
				}
			}
			return { ok: true as const, id: pollId, locked };
		});
};

/** A poll with its questions and every vote. */
export const deletePoll = async (id: number): Promise<boolean> =>
	db()
		.transaction()
		.execute(async (trx) => {
			await sql`DELETE v FROM octane_cms_poll_votes v JOIN octane_cms_poll_questions q ON q.id = v.question_id WHERE q.poll_id = ${id}`.execute(trx);
			await trx.deleteFrom('octane_cms_poll_questions').where('poll_id', '=', id).execute();
			const deleted = await trx.deleteFrom('octane_cms_polls').where('id', '=', id).executeTakeFirst();
			return Number(deleted.numDeletedRows) > 0;
		});
