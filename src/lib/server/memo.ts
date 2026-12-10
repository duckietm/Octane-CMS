/**
 * Results of heavy public queries kept for a short while, and one query for many requests at once: a script loading a
 * page in a loop then costs the database one query per period instead of one per request. At most MAX_ENTRIES
 * results are kept (the oldest go first).
 */
const entries = new Map<string, { until: number; value: Promise<unknown> }>();
const MAX_ENTRIES = 1000;

/** Drops the kept results whose key starts with `prefix` (after a change the site must show at once). */
export const forget = (prefix: string): void => {
	for (const name of [...entries.keys()]) if (name.startsWith(prefix)) entries.delete(name);
};

export const memo = <T>(key: string, ms: number, load: () => Promise<T>): Promise<T> => {
	const now = Date.now();
	const entry = entries.get(key);
	if (entry && entry.until > now) return entry.value as Promise<T>;

	const value = load();
	entries.delete(key);
	entries.set(key, { until: now + ms, value });
	// A failed query is not kept: the next request tries again.
	value.catch(() => entries.get(key)?.value === value && entries.delete(key));

	for (const name of entries.keys()) {
		if (entries.size <= MAX_ENTRIES) break;
		entries.delete(name);
	}
	return value;
};

/**
 * For lists with a page number in the key: only the first pages are kept, so asking for thousands of different
 * pages cannot push everything else out of the store. Later pages are simply read each time.
 */
export const memoPage = <T>(key: string, page: number, ms: number, load: () => Promise<T>): Promise<T> => (page <= 25 ? memo(`${key}:${page}`, ms, load) : load());
