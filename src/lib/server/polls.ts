import { db } from './database';

/**
 * Polls on the site (Community → Polls; written in the housekeeping, polls.ts there). A draft is never shown; an
 * active poll takes votes between its optional dates; a closed one, or one past its end, shows its results. Results
 * show once the player voted, when the poll is closed, or always when staff switched "show results" on: not before,
 * so the tally cannot steer the vote. A player answers each question once (a unique key backs this up).
 */

export type QuestionType = 'single' | 'multiple' | 'text';
export type Phase = 'upcoming' | 'open' | 'closed';

const TEXT_MAX = 500;
const LIST = 50;

/** Choices as stored: one per line, trimmed, no empty ones. */
export const lines = (raw: string): string[] =>
	raw
		.split('\n')
		.map((line) => line.trim())
		.filter(Boolean);

/** Where a poll stands now for a player: active ones not started yet are "upcoming", not closed. */
export const phaseOf = (poll: { status: string; starts_at: Date | null; ends_at: Date | null }, now = Date.now()): Phase => {
	if (poll.status !== 'active') return 'closed';
	if (poll.ends_at && poll.ends_at.getTime() < now) return 'closed';
	if (poll.starts_at && poll.starts_at.getTime() > now) return 'upcoming';
	return 'open';
};

export type VoteRefusal = 'question' | 'required' | 'choice' | 'long';

/**
 * A ballot checked against the poll's questions: every question answered, a choice that exists, free text not too
 * long. Returns the answers as stored (several choices one per line, each once) or why it is refused.
 */
export const checkBallot = (
	questions: { id: number; type: QuestionType; options: string }[],
	answers: Map<number, string[]>
): { ok: true; rows: { questionId: number; answer: string }[] } | { ok: false; reason: VoteRefusal } => {
	for (const id of answers.keys()) if (!questions.some((q) => q.id === id)) return { ok: false, reason: 'question' };
	const rows: { questionId: number; answer: string }[] = [];
	for (const question of questions) {
		const given = (answers.get(question.id) ?? []).map((a) => a.trim()).filter(Boolean);
		if (given.length === 0) return { ok: false, reason: 'required' };
		if (question.type === 'text') {
			const text = given.join('\n');
			if (text.length > TEXT_MAX) return { ok: false, reason: 'long' };
			rows.push({ questionId: question.id, answer: text });
			continue;
		}
		const choices = lines(question.options);
		const picked = [...new Set(given)];
		if (question.type === 'single' && picked.length !== 1) return { ok: false, reason: 'choice' };
		if (picked.some((p) => !choices.includes(p))) return { ok: false, reason: 'choice' };
		rows.push({ questionId: question.id, answer: picked.join('\n') });
	}
	return { ok: true, rows };
};

/** Votes per choice, in the choices' order; a multiple answer counts each of its choices. */
export const tally = (question: { type: QuestionType; options: string }, answers: string[]): number[] => {
	const choices = lines(question.options);
	const picks = answers.flatMap((answer) => (question.type === 'multiple' ? lines(answer) : [answer.trim()]));
	return choices.map((choice) => picks.filter((pick) => pick === choice).length);
};

/** The polls the site lists (not drafts), newest first, each with how many questions it has and where it stands. */
export const sitePolls = async () => {
	const polls = await db()
		.selectFrom('octane_cms_polls as p')
		.select((eb) => [
			'p.id',
			'p.title',
			'p.status',
			'p.starts_at',
			'p.ends_at',
			eb.selectFrom('octane_cms_poll_questions as q').whereRef('q.poll_id', '=', 'p.id').select((e) => e.fn.countAll<number>().as('n')).as('questions')
		])
		.where('p.status', '!=', 'draft')
		.orderBy('p.id', 'desc')
		.limit(LIST)
		.execute();
	return polls.map((poll) => ({
		id: poll.id,
		title: poll.title,
		questions: Number(poll.questions ?? 0),
		phase: phaseOf(poll),
		startsAt: poll.starts_at?.toISOString() ?? null,
		endsAt: poll.ends_at?.toISOString() ?? null
	}));
};

/** One poll for the site: its questions, and the results when this player may see them. Null for a draft or none. */
export const sitePoll = async (id: number, viewerId: number | null) => {
	const poll = await db().selectFrom('octane_cms_polls').selectAll().where('id', '=', id).where('status', '!=', 'draft').executeTakeFirst();
	if (!poll) return null;
	const questions = await db().selectFrom('octane_cms_poll_questions').selectAll().where('poll_id', '=', id).orderBy('sort_order').orderBy('id').execute();
	const ids = questions.map((q) => q.id);
	const votes = ids.length ? await db().selectFrom('octane_cms_poll_votes').select(['question_id', 'user_id', 'answer']).where('question_id', 'in', ids).execute() : [];
	const voted = viewerId !== null && votes.some((v) => v.user_id === viewerId);
	const phase = phaseOf(poll);
	const results = voted || phase === 'closed' || poll.show_results === 1;
	return {
		id: poll.id,
		title: poll.title,
		description: poll.description ?? '',
		phase,
		startsAt: poll.starts_at?.toISOString() ?? null,
		endsAt: poll.ends_at?.toISOString() ?? null,
		voted,
		canVote: phase === 'open' && viewerId !== null && !voted,
		voters: new Set(votes.map((v) => v.user_id)).size,
		questions: questions.map((question) => {
			const answers = votes.filter((v) => v.question_id === question.id).map((v) => v.answer);
			return {
				id: question.id,
				question: question.question,
				type: question.type,
				options: lines(question.options),
				// Written answers are for staff; the site shows how many there are.
				results: results ? { total: answers.length, counts: question.type === 'text' ? [] : tally(question, answers) } : null
			};
		})
	};
};

export type VoteResult = 'voted' | 'closed' | 'already' | VoteRefusal;

/** A player's ballot: only while the poll is open, once, every question answered with what it allows. */
export const vote = async (pollId: number, userId: number, answers: Map<number, string[]>): Promise<VoteResult> => {
	const poll = await db().selectFrom('octane_cms_polls').select(['status', 'starts_at', 'ends_at']).where('id', '=', pollId).executeTakeFirst();
	if (!poll || phaseOf(poll) !== 'open') return 'closed';
	const questions = await db().selectFrom('octane_cms_poll_questions').select(['id', 'type', 'options']).where('poll_id', '=', pollId).execute();
	if (questions.length === 0) return 'closed';
	const checked = checkBallot(questions, answers);
	if (!checked.ok) return checked.reason;
	try {
		await db()
			.transaction()
			.execute((trx) => trx.insertInto('octane_cms_poll_votes').values(checked.rows.map((row) => ({ question_id: row.questionId, user_id: userId, answer: row.answer }))).execute());
	} catch (error) {
		// The unique key: this player already answered (two clicks at once, or a second tab).
		if ((error as { code?: string }).code === 'ER_DUP_ENTRY') return 'already';
		throw error;
	}
	return 'voted';
};
