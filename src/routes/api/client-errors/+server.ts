import { z } from 'zod';
import { clientIp } from '#lib/server/auth/login.ts';
import { env } from '#lib/server/env.ts';
import { logError } from '#lib/server/errorLog.ts';
import { hit, ipBucket } from '#lib/server/ratelimit.ts';
import type { RequestHandler } from './$types';

/**
 * What broke in a visitor's browser (a page part that could not be shown, a failed navigation), for the
 * housekeeping's error log. Anyone may send, so it is small, JSON from this site only (another site's page cannot
 * post JSON here without the browser asking first), checked, and limited per address and overall; the log removes
 * secrets and caps a day's size itself. Nothing is sent back.
 */
const MAX_BYTES = 8 * 1024;

const report = z.object({
	where: z.string().trim().min(1).max(80),
	message: z.string().max(1000),
	stack: z.string().max(4000).default(''),
	path: z.string().max(300).startsWith('/')
});

const accepted = () => new Response(null, { status: 204 });

export const POST: RequestHandler = async (event) => {
	const { request } = event;
	if (request.headers.get('origin') !== new URL(env.origin).origin || !request.headers.get('content-type')?.startsWith('application/json')) {
		return new Response(null, { status: 403 });
	}
	if (Number(request.headers.get('content-length') ?? 0) > MAX_BYTES) return new Response(null, { status: 413 });
	// Over the limit the report is dropped quietly: the page has nothing to retry.
	if (!hit(`client-errors:${ipBucket(clientIp(event))}`, 10, 60_000) || !hit('client-errors:all', 300, 3_600_000)) return accepted();

	const text = await request.text();
	if (text.length > MAX_BYTES) return new Response(null, { status: 413 });
	let parsed: z.infer<typeof report>;
	try {
		parsed = report.parse(JSON.parse(text));
	} catch {
		return new Response(null, { status: 400 });
	}
	const error = new Error(parsed.message || 'Unknown error');
	error.stack = parsed.stack || `Error: ${error.message}`;
	logError('browser', `Browser ${parsed.where}`, error, { path: parsed.path });
	return accepted();
};
