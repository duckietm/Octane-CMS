import { sql } from 'kysely';
import { pendingAppealCount } from '../banAppeals';
import { db } from '../database';
import type { Section } from './access';

/**
 * What waits for staff in a section, shown as a number next to it in the housekeeping menu:
 * - tickets: open help tickets whose last word is the player's (no reply yet, or the player answered last);
 * - applications: staff and team applications not yet approved or rejected;
 * - reports: hotel reports nobody has picked up;
 * - bans: ban appeals waiting for an answer (the number on the bans page's Appeals button).
 */
const COUNTERS = {
	tickets: async () =>
		Number(
			(
				await sql<{ n: number }>`SELECT COUNT(*) AS n FROM website_help_center_tickets t
					WHERE t.open = 1 AND t.user_id IS NOT NULL
					AND COALESCE((SELECT r.user_id FROM website_help_center_ticket_replies r WHERE r.ticket_id = t.id ORDER BY r.id DESC LIMIT 1), t.user_id) = t.user_id`.execute(db())
			).rows[0]?.n ?? 0
		),
	applications: async () =>
		Number(
			(
				await db()
					.selectFrom('website_staff_applications')
					.select((eb) => eb.fn.countAll<number>().as('n'))
					.where((eb) => eb.or([eb('status', '=', 'pending'), eb('status', 'is', null)]))
					.executeTakeFirst()
			)?.n ?? 0
		),
	bans: () => pendingAppealCount(),
	reports: async () => Number((await db().selectFrom('support_tickets').select((eb) => eb.fn.countAll<number>().as('n')).where('state', '=', 1).executeTakeFirst())?.n ?? 0)
} satisfies Partial<Record<Section, () => Promise<number>>>;

export type CountedSection = keyof typeof COUNTERS;

/** The counts are the same for every staff member: read at most every 15 seconds, not on every page. */
const CACHE_MS = 15_000;
let cached: { at: number; counts: Record<CountedSection, number> } | null = null;

const allCounts = async (): Promise<Record<CountedSection, number>> => {
	if (cached && Date.now() - cached.at < CACHE_MS) return cached.counts;

	const entries = await Promise.all(Object.entries(COUNTERS).map(async ([section, count]) => [section, await count().catch(() => 0)] as const));
	cached = { at: Date.now(), counts: Object.fromEntries(entries) as Record<CountedSection, number> };

	return cached.counts;
};

/** Forget the cached counts (after a staff member answered something, so the menu shows it at once). */
export const forgetNavCounts = (): void => {
	cached = null;
};

/** Only the sections the staff member may open, and only those with something waiting. */
export const visibleCounts = (counts: Partial<Record<string, number>>, sections: readonly string[]): Record<string, number> =>
	Object.fromEntries(Object.entries(counts).filter(([section, n]) => sections.includes(section) && typeof n === 'number' && n > 0)) as Record<string, number>;

export const navCounts = async (sections: readonly string[]): Promise<Record<string, number>> => {
	if (!Object.keys(COUNTERS).some((section) => sections.includes(section))) return {};
	return visibleCounts(await allCounts(), sections);
};
