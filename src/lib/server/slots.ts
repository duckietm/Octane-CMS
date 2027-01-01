/**
 * Work that keeps one database connection (a named lock, an open transaction) while it asks for a second one. With
 * ten of those at once every connection of the pool is held by somebody who waits for another: nothing is ever given
 * back and the whole website stands still. So only a few run at a time, far fewer than the pool has connections, and
 * the others wait here, where waiting costs nothing.
 *
 * Every kind of such work has slots of its own: one kind may run inside another (a Gold pass paid from a wallet), and
 * with shared slots those two would wait for each other. All sizes together stay well below the pool (database.ts).
 */
interface Waiting {
	keys: string[];
	start: () => void;
}

export type Slots = <T>(keys: (string | number)[], work: () => Promise<T>, busy: () => Error) => Promise<T>;

/** At most `size` at once and one at a time per key (a player); who waits longer than `waitMs` gets the `busy` error. */
export const createSlots = (size: number, waitMs = 5_000): Slots => {
	const taken = new Set<string>();
	const queue: Waiting[] = [];
	let running = 0;

	const next = () => {
		for (let index = 0; index < queue.length && running < size; ) {
			const waiting = queue[index];
			if (waiting.keys.some((key) => taken.has(key))) {
				index++;
				continue;
			}
			queue.splice(index, 1);
			running++;
			for (const key of waiting.keys) taken.add(key);
			waiting.start();
		}
	};

	return async (given, work, busy) => {
		const keys = [...new Set(given.map(String))];

		await new Promise<void>((resolve, reject) => {
			const waiting: Waiting = {
				keys,
				start: () => {
					clearTimeout(timer);
					resolve();
				}
			};
			const timer = setTimeout(() => {
				queue.splice(queue.indexOf(waiting), 1);
				reject(busy());
			}, waitMs);
			queue.push(waiting);
			next();
		});

		try {
			return await work();
		} finally {
			running--;
			for (const key of keys) taken.delete(key);
			next();
		}
	};
};
