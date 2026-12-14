/**
 * Who may read a group's forum on the website, by the game's own rules (Polaris): the group's read_forum setting
 * (everyone, members, admins) against the reader's place in the group. Pure, so it is tested apart.
 */

/** guilds_members.level_id: 0 owner, 1 admin, 2 member; 3 (asked to join) and 4 (left) are not members. */
export type GroupRole = 'owner' | 'admin' | 'member';

export const roleOf = (level: number | null | undefined): GroupRole | null => (level === 0 ? 'owner' : level === 1 ? 'admin' : level === 2 ? 'member' : null);

export type ForumAccess = 'EVERYONE' | 'MEMBERS' | 'ADMINS';

export const canReadForum = (access: string, role: GroupRole | null): boolean =>
	access === 'EVERYONE' ? true : access === 'MEMBERS' ? role !== null : role === 'owner' || role === 'admin';

/** A thread or post in state 10 or 20 was hidden by staff or by the group's admins: the website never shows it. */
export const isVisible = (state: number): boolean => state < 10;

/** guilds.state: 0 open, 1 asks to join, 2 closed; 3 and 4 are the large versions of open and closed. */
export const joinRule = (state: number): 'open' | 'request' | 'closed' => (state === 1 ? 'request' : state === 2 || state === 4 ? 'closed' : 'open');
