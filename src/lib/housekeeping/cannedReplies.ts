/** A saved answer staff insert into a reply with one click. */
export interface CannedReply {
	id: string;
	title: string;
	text: string;
}

/** The placeholder a canned reply may hold, replaced with the player's name when it is inserted. */
export const PLAYER_PLACEHOLDER = '{player}';

export const fillIn = (text: string, player: string | null): string => text.replaceAll(PLAYER_PLACEHOLDER, player ?? '');

/** Where an inserted reply goes: in an empty field it is the answer, otherwise it is added below what is written. */
export const insertReply = (current: string, reply: string): string => (current.trim() === '' ? reply : `${current.trimEnd()}\n\n${reply}`);
