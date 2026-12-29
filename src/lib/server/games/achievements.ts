import { sql } from 'kysely';
import { db } from '../database';
import { memo } from '../memo';
import { RconOutcomeUnknownError, RconUnreachableError, sendCommand } from '../rcon';

/**
 * The hotel's achievements for the games of the website. The hotel keeps the progress and gives the badges and the
 * rewards: to a player in the hotel at once, to anybody else at their next login. Battle Ball counts for the
 * achievements of the hotel's own Battle Banzai, SnowStorm and Lido Diving each for their own three
 * (docs/snowstorm-achievements, docs/lidodiving-achievements). One the hotel does not have is skipped.
 */

/** The number the hotel knows an achievement by: that of its first level. Null: the hotel does not have it. */
const idOf = (name: string): Promise<number | null> =>
	memo(`games:achievement:${name}`, 5 * 60_000, async () => {
		const row = await db().selectFrom('achievements').select('id').where('name', '=', name).orderBy('level').limit(1).executeTakeFirst();
		return row ? Number(row.id) : null;
	});

const progress = async (userId: number, name: string, amount: number): Promise<void> => {
	const id = await idOf(name);
	if (id === null) return;
	try {
		const answer = await sendCommand('progressachievement', { user_id: userId, achievement_id: id, progress: amount });
		if (answer.status !== 0) console.warn(`[games] the hotel refused ${name} for user ${userId}: ${answer.message}`);
	} catch (cause) {
		// No answer: the hotel may have counted it, so it is not sent twice.
		if (cause instanceof RconOutcomeUnknownError) console.warn(`[games] ${name} for user ${userId} got no answer from the hotel:`, cause.message);
		else if (cause instanceof RconUnreachableError) {
			// The hotel is down: on its own list for the next login, where it puts the progress of who is offline itself.
			await sql`INSERT INTO users_achievements_queue (user_id, achievement_id, amount) VALUES (${userId}, ${id}, ${amount})
				ON DUPLICATE KEY UPDATE amount = LEAST(2147483647, CAST(amount AS SIGNED) + ${amount})`.execute(db());
		} else throw cause;
	}
};

/** Adds to a player's achievements, one after the other; what fails is logged and does not stop the rest. */
export const progressAchievements = async (userId: number, amounts: Record<string, number>): Promise<void> => {
	for (const [name, amount] of Object.entries(amounts)) {
		if (userId <= 0 || !Number.isInteger(amount) || amount <= 0) continue;
		await progress(userId, name, amount).catch((cause) => console.error(`[games] could not count ${name} for user ${userId}:`, (cause as Error).message));
	}
};
