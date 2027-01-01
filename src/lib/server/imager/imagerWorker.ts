import { parentPort, workerData } from 'node:worker_threads';
import { drawPng, getGamedata, ImagerUnavailable, setLibraryBudget } from './renderer';
import type { WorkerReply, WorkerTask } from './imagerPool';

/**
 * One of the imager's worker threads: draws the pictures the site asks for, with its own figure data and clothes,
 * so drawing and compressing never hold up pages, logins or forms on the site's main thread.
 */
const port = parentPort;
if (!port) throw new Error('the avatar imager worker runs as a worker thread');

const budget = Number((workerData as { libraryCacheMb?: unknown } | null)?.libraryCacheMb);
if (Number.isFinite(budget) && budget > 0) setLibraryBudget(budget);

port.on('message', async (task: WorkerTask) => {
	let reply: WorkerReply;
	try {
		const { png, complete, version } = await drawPng(task.query, task.figure, await getGamedata(task.version));
		// A copy of its own, so its memory can be handed over instead of copied again.
		const bytes = new Uint8Array(png);
		port.postMessage({ id: task.id, png: bytes, complete, version } satisfies WorkerReply, [bytes.buffer]);
		return;
	} catch (error) {
		reply = { id: task.id, error: (error as Error).message ?? String(error), unavailable: error instanceof ImagerUnavailable };
	}
	port.postMessage(reply);
});
