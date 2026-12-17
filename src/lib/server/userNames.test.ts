import { describe, expect, it, vi } from 'vitest';
import { ValueNode, type Kysely, type RawBuilder } from 'kysely';
import type { Database } from './db/schema';

vi.mock('./database', () => ({ db: () => undefined }));

const { storedUserName } = await import('./userNames');

/** The value in a raw sql fragment such as sql`LOWER(${typed})`. */
const rawValue = (value: unknown): string => {
	const [parameter] = (value as RawBuilder<unknown>).toOperationNode().parameters;
	return ValueNode.is(parameter) ? String(parameter.value) : '';
};

/** A users table with a binary username collation: '=' matches only the exact name, LOWER matches any case. */
const users = (...names: string[]) => {
	const query = () => {
		let typed = '';
		let exact = true;
		const chain = {
			select: () => chain,
			where: (column: unknown, _op: string, value: unknown) => {
				exact = column === 'username';
				typed = exact ? String(value) : rawValue(value);
				return chain;
			},
			limit: () => chain,
			executeTakeFirst: async () => (exact && names.includes(typed) ? { id: 1 } : undefined),
			execute: async () => names.filter((name) => name.toLowerCase() === typed.toLowerCase()).map((username) => ({ username }))
		};
		return chain;
	};
	return { selectFrom: query } as unknown as Kysely<Database>;
};

describe('storedUserName', () => {
	it('logs in a name typed in another case as the stored name', async () => {
		expect(await storedUserName('duckietm', users('DuckieTM'))).toBe('DuckieTM');
	});

	it('uses an exact match as it is', async () => {
		expect(await storedUserName('DuckieTM', users('DuckieTM', 'DUCKIETM'))).toBe('DuckieTM');
	});

	it('does not guess between two names that differ only in case', async () => {
		expect(await storedUserName('duckietm', users('DuckieTM', 'DUCKIETM'))).toBe('duckietm');
	});

	it('leaves an unknown name as typed', async () => {
		expect(await storedUserName('nobody', users('DuckieTM'))).toBe('nobody');
	});
});
