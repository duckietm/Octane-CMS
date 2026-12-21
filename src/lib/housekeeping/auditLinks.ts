/**
 * Where an audit log entry's target leads: the page of what the action changed, when the target is that page's id.
 * Actions whose target is not an id (canned replies, chat log filters, settings) or is gone (a deleted room) get no
 * link.
 */
const LINKS: [RegExp, (target: string) => string][] = [
	[/^user\./, (id) => `/housekeeping/users/${id}`],
	[/^ticket\.(reply|close|reopen|delete|reply\.delete)$/, (id) => `/housekeeping/tickets/${id}`],
	[/^report\./, (id) => `/housekeeping/reports/${id}`],
	[/^ban\.appeal\.(accept|reject)$/, () => '/housekeeping/bans/appeals?status=all'],
	[/^room\.(?!delete$)/, (id) => `/housekeeping/rooms/${id}`],
	[/^application\./, () => '/housekeeping/applications?status=all']
];

export const targetLink = (action: string, target: string | null): string | null => {
	if (!target || !/^\d+$/.test(target)) return null;

	const match = LINKS.find(([pattern]) => pattern.test(action));
	return match ? match[1](target) : null;
};
