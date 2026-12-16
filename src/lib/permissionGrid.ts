/**
 * The permissions grid (Housekeeping → Permissions), shared by the page and its tests. A website permission is held by
 * every rank from its min_rank up; one without a rank number is held by nobody. Pure, so the browser can show what a
 * rank would see while staff change the grid, by the same rule the housekeeping applies.
 */

export interface SectionRule {
	section: string;
	/** The permission the section needs on top of housekeeping_access; null for everyone who gets in. */
	permission: string | null;
}

/** The rank a permission starts at, or null when nobody holds it. */
export const startRank = (minRank: string | null | undefined): number | null =>
	minRank != null && /^\d+$/.test(minRank.trim()) ? Number(minRank.trim()) : null;

export const holds = (minRank: string | null | undefined, rank: number): boolean => {
	const start = startRank(minRank);
	return start !== null && rank >= start;
};

/** The housekeeping sections a rank opens with these thresholds: none without housekeeping_access. */
export const sectionsOpen = (thresholds: Record<string, string | null>, sections: SectionRule[], rank: number): string[] =>
	holds(thresholds.housekeeping_access, rank) ? sections.filter((s) => s.permission === null || holds(thresholds[s.permission], rank)).map((s) => s.section) : [];

/** The permissions whose threshold differs from the saved one. */
export const changedPermissions = (saved: Record<string, string | null>, edited: Record<string, string | null>): string[] =>
	Object.keys(edited)
		.filter((key) => (edited[key] ?? '').trim() !== (saved[key] ?? '').trim())
		.sort();

/**
 * Which ranks a staff member may pick for a permission: the rules of savePermissions, so a choice the page offers is
 * one the save accepts. Nobody else touches a permission above their rank or held by nobody; nobody gives one to a rank
 * above their own; only the owner gives a housekeeping permission to ranks below the staff ranks.
 */
export const allowedRanks = (permission: string, current: string | null, ranks: number[], actor: { rank: number; owner: boolean; minStaff: number }): number[] => {
	const start = startRank(current);
	if (!actor.owner && (start === null || start > actor.rank)) return [];
	return ranks.filter((rank) => {
		if (rank > actor.rank) return false;
		if (!actor.owner && permission.startsWith('housekeeping') && rank < actor.minStaff && (start === null || rank < start)) return false;
		return true;
	});
};
