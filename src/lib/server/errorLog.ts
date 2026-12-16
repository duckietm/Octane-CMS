import { createHash, randomUUID } from 'node:crypto';
import { appendFile, mkdir, readdir, readFile, stat, unlink, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { env } from './env';

/**
 * What went wrong in the website, for the housekeeping's error log (System → Errors): unexpected server errors
 * (hooks.server.ts handleError) and errors in visitors' browsers (/api/client-errors). One JSON line per error in a
 * file per UTC day under STORAGE_DIR/errors, kept seven days and at most 10 MB a day. Passwords, tokens, cookies and
 * credentials in addresses are removed before anything is written. The same error is one group (by fingerprint);
 * a group marked handled opens again when it happens after that.
 */

const RETENTION_DAYS = 7;
const DAY_LIMIT = 10 * 1024 * 1024;
const MAX_READ = 1000;
const DAY_FILE = /^\d{4}-\d{2}-\d{2}\.jsonl$/;
const MARK_FILE = /^\d{4}-\d{2}-\d{2}\.[a-f0-9]{16}\.handled$/;

export type ErrorSource = 'server' | 'browser';

export interface ErrorRecord {
	at: string;
	source: ErrorSource;
	/** Where it happened: the route, or what the browser says. */
	event: string;
	message: string;
	stack: string;
	fingerprint: string;
	context: Record<string, string | number | boolean | null>;
}

const folder = () => resolve(env.storageDir, 'errors');

/** Text with secrets taken out: credentials in addresses, query strings, password=…, tokens, bearer headers. */
export const scrub = (value: string): string =>
	value
		.slice(0, 12_000)
		.replace(/(https?:\/\/|mysql:\/\/|redis:\/\/)[^\s/@]+:[^\s/@]+@/gi, '$1[removed]@')
		.replace(/([?&])[^\s#)]+/g, '$1[removed]')
		.replace(/((?:password|secret|token|authorization|cookie|api[_-]?key|sso)\s*[:=]\s*)(?:"[^"]*"|'[^']*'|[^\s,;]+)/gi, '$1[removed]')
		.replace(/Bearer\s+[^\s,;]+/gi, 'Bearer [removed]');

/**
 * What an error says. A failed connection is an AggregateError with an empty message (one attempt per address): its
 * attempts, or the error's code (ECONNREFUSED, ETIMEDOUT, ...), say what went wrong instead.
 */
export const errorText = (error: unknown): string => {
	if (typeof error === 'string') return error;
	if (!(error instanceof Error)) return 'Unknown error';
	if (error.message) return error.message;
	const code = (e: Error) => {
		const value = (e as { code?: unknown }).code;
		return typeof value === 'string' ? value : '';
	};
	const inner = error instanceof AggregateError ? [...new Set(error.errors.map((e: unknown) => (e instanceof Error ? e.message || code(e) : String(e))))].filter(Boolean) : [];
	return inner.length > 0 ? inner.join('; ') : code(error) || error.name;
};

/** Context worth keeping: scalars only, never anything that could hold a secret or a body. */
const safeContext = (context: Record<string, unknown>): ErrorRecord['context'] =>
	Object.fromEntries(
		Object.entries(context)
			.slice(0, 16)
			.map(([key, value]) => [
				key,
				/password|secret|token|cookie|authorization|body|query|mail|api[_-]?key|sso/i.test(key)
					? '[removed]'
					: typeof value === 'string'
						? scrub(value).slice(0, 500)
						: typeof value === 'number' || typeof value === 'boolean' || value === null
							? value
							: '[not shown]'
			])
	);

export const errorRecord = (source: ErrorSource, event: string, error: unknown, context: Record<string, unknown> = {}, now = new Date()): ErrorRecord => {
	const message = scrub(errorText(error));
	const stack = error instanceof Error ? scrub(error.stack ?? '') : '';
	const where = scrub(event).slice(0, 160);
	return {
		at: now.toISOString(),
		source,
		event: where,
		message,
		stack,
		fingerprint: createHash('sha256').update(`${source}:${where}:${message}:${stack.split('\n')[1] ?? ''}`).digest('hex').slice(0, 16),
		context: safeContext(context)
	};
};

let queue: Promise<void> = Promise.resolve();
let lastWarning = 0;

const append = async (record: ErrorRecord): Promise<void> => {
	const dir = folder();
	await mkdir(dir, { recursive: true });
	const cutoff = new Date(Date.now() - RETENTION_DAYS * 86_400_000).toISOString().slice(0, 10);
	for (const name of await readdir(dir)) {
		if ((DAY_FILE.test(name) || MARK_FILE.test(name)) && name.slice(0, 10) < cutoff) await unlink(join(dir, name)).catch(() => {});
	}
	const file = join(dir, `${record.at.slice(0, 10)}.jsonl`);
	const size = await stat(file).then((s) => s.size).catch(() => 0);
	if (size >= DAY_LIMIT) return;
	await appendFile(file, `${JSON.stringify(record)}\n`, { mode: 0o600 });
};

/** Keeps an error for the housekeeping. Never throws and never waits: logging must not break the page. */
export const logError = (source: ErrorSource, event: string, error: unknown, context: Record<string, unknown> = {}): void => {
	if (process.env.VITEST) return;
	const record = errorRecord(source, event, error, context);
	queue = queue
		.then(() => append(record))
		.catch(() => {
			if (Date.now() - lastWarning > 60_000) {
				lastWarning = Date.now();
				console.error(`[octane-cms] could not write the error log under ${folder()}`);
			}
		});
};

interface StoredRecord extends ErrorRecord {
	handled: boolean;
}

/** The kept records, newest first (at most 1,000), each with whether it happened before its group was marked handled. */
export const readErrors = async (): Promise<{ records: StoredRecord[]; truncated: boolean }> => {
	const dir = folder();
	const names = await readdir(dir).catch(() => [] as string[]);
	const marks = new Map<string, string>();
	for (const name of names.filter((n) => MARK_FILE.test(n)).sort()) {
		marks.set(name.split('.')[1]!, (await readFile(join(dir, name), 'utf8')).trim());
	}
	const records: StoredRecord[] = [];
	for (const name of names.filter((n) => DAY_FILE.test(n)).sort().reverse()) {
		const lines = (await readFile(join(dir, name), 'utf8')).trim().split('\n').reverse();
		for (const line of lines) {
			try {
				const record = JSON.parse(line) as ErrorRecord;
				if (!record.fingerprint) continue;
				records.push({ ...record, handled: (marks.get(record.fingerprint) ?? '') >= record.at });
			} catch {
				// An interrupted last line.
			}
			if (records.length >= MAX_READ) return { records, truncated: true };
		}
	}
	return { records, truncated: false };
};

export interface ErrorGroup {
	fingerprints: string[];
	source: ErrorSource;
	event: string;
	message: string;
	count: number;
	first: string;
	last: string;
	handled: boolean;
	stack: string;
	context: ErrorRecord['context'];
}

/** Records (newest first) as groups, most recent first: the same source, place and message are one kind. */
export const groupErrors = (records: StoredRecord[]): ErrorGroup[] => {
	const groups = new Map<string, ErrorGroup>();
	for (const record of records) {
		const key = `${record.source}|${record.event}|${record.message}`;
		const group = groups.get(key);
		if (group) {
			group.count += 1;
			group.first = record.at;
			if (!group.fingerprints.includes(record.fingerprint)) group.fingerprints.push(record.fingerprint);
			continue;
		}
		groups.set(key, {
			fingerprints: [record.fingerprint],
			source: record.source,
			event: record.event,
			message: record.message,
			count: 1,
			first: record.at,
			last: record.at,
			// The newest occurrence decides: one after the mark opens the group again.
			handled: record.handled,
			stack: record.stack,
			context: record.context
		});
	}
	return [...groups.values()];
};

/** Marks groups handled; a fingerprint no longer kept is skipped. Returns how many were marked. */
export const markHandled = async (fingerprints: readonly string[]): Promise<number> => {
	const wanted = [...new Set(fingerprints)].filter((f) => /^[a-f0-9]{16}$/.test(f));
	if (wanted.length === 0) return 0;
	const { records } = await readErrors();
	const kept = new Set(records.map((r) => r.fingerprint));
	const now = new Date().toISOString();
	let marked = 0;
	for (const fingerprint of wanted) {
		if (!kept.has(fingerprint)) continue;
		await writeFile(join(folder(), `${now.slice(0, 10)}.${fingerprint}.handled`), now, { mode: 0o600 });
		marked += 1;
	}
	return marked;
};

/** For the status page: errors in the last day, and how many kinds are still open. */
export const errorSummary = async (now = Date.now()) => {
	const { records } = await readErrors();
	const since = new Date(now - 86_400_000).toISOString();
	return { lastDay: records.filter((r) => r.at >= since).length, open: groupErrors(records).filter((g) => !g.handled).length };
};
