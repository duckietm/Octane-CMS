import { Worker } from 'node:worker_threads';
import { env } from '../env';
import type { AvatarQuery } from './params';
import type { FigureParts } from './render';
import { type Drawing, ImagerUnavailable } from './renderer';

/**
 * The imager's worker threads (AVATAR_WORKERS, 2 by default): every new picture is drawn in one of them, so the site's
 * main thread only hands the work over and gets the PNG back. At most one picture per worker at a time; others wait
 * in a short line (a full line is "busy"). A worker that stops or takes too long is replaced.
 *
 * The worker is its own file in the build (vite.config.ts puts it next to the server code); in `vite dev` and the
 * tests there is none, and the imager draws on the main thread as before.
 */

export interface WorkerTask {
	id: number;
	query: AvatarQuery;
	figure: FigureParts;
	/** The version of the figure data the picture is to be drawn with. */
	version: string;
}

export type WorkerReply = ({ id: number } & Drawing) | { id: number; error: string; unavailable: boolean };

/** Replaced by the build with the worker file's address; still this text when there is no built worker. */
const WORKER_URL: string = '__OCTANE_IMAGER_WORKER__';
const TASK_TIMEOUT_MS = 30_000;

interface Task extends WorkerTask {
	resolve: (drawing: Drawing) => void;
	reject: (error: Error) => void;
}

interface Slot {
	worker: Worker;
	task: Task | null;
	timer: NodeJS.Timeout | null;
}

export class ImagerPool {
	private readonly slots: Slot[] = [];
	private readonly queue: Task[] = [];
	private nextId = 1;
	private failures: number[] = [];

	constructor(
		private readonly url: URL,
		private readonly size: number,
		private readonly maxQueue: number,
		private readonly busy: () => Error
	) {}

	/** The picture, drawn in a worker. Rejects with `busy()` when the line is full. */
	draw(query: AvatarQuery, figure: FigureParts, version: string): Promise<Drawing> {
		if (this.queue.length >= this.maxQueue) return Promise.reject(this.busy());
		return new Promise<Drawing>((resolve, reject) => {
			this.queue.push({ id: this.nextId++, query, figure, version, resolve, reject });
			this.pump();
		});
	}

	private pump(): void {
		while (this.queue.length) {
			let slot = this.slots.find((candidate) => candidate.task === null);
			if (!slot && this.slots.length < this.size) slot = this.spawn();
			if (!slot) return;
			this.run(slot, this.queue.shift()!);
		}
	}

	private spawn(): Slot {
		const worker = new Worker(this.url, {
			workerData: { libraryCacheMb: Math.max(16, Math.floor(env.avatarLibraryCacheMb / this.size)) },
			// A picture needs far less; this keeps one broken figure from taking the machine's memory.
			resourceLimits: { maxOldGenerationSizeMb: 1024 }
		});
		const slot: Slot = { worker, task: null, timer: null };
		worker.unref();
		worker.on('message', (reply: WorkerReply) => this.finish(slot, reply));
		worker.on('error', (error) => this.lose(slot, error));
		worker.on('exit', (code) => this.lose(slot, new Error(`the avatar worker stopped (${code})`)));
		this.slots.push(slot);
		return slot;
	}

	private run(slot: Slot, task: Task): void {
		slot.task = task;
		slot.timer = setTimeout(() => {
			// Stuck on this picture: the worker goes, the next one starts clean.
			void slot.worker.terminate();
			this.lose(slot, new Error('drawing the avatar took too long'));
		}, TASK_TIMEOUT_MS);
		try {
			slot.worker.postMessage({ id: task.id, query: task.query, figure: task.figure, version: task.version } satisfies WorkerTask);
		} catch (error) {
			// Never sent, so never answered: the worker is free for the next one.
			this.free(slot);
			task.reject(error as Error);
		}
	}

	private finish(slot: Slot, reply: WorkerReply): void {
		const task = slot.task;
		if (!task || task.id !== reply.id) return;
		this.free(slot);
		if ('png' in reply) task.resolve({ png: reply.png, complete: reply.complete, version: reply.version });
		else task.reject(reply.unavailable ? new ImagerUnavailable(reply.error) : new Error(reply.error));
		this.pump();
	}

	private free(slot: Slot): void {
		if (slot.timer) clearTimeout(slot.timer);
		slot.timer = null;
		slot.task = null;
	}

	/** A worker that failed or stopped: its picture fails, it is replaced on the next picture. */
	private lose(slot: Slot, error: Error): void {
		const index = this.slots.indexOf(slot);
		if (index === -1) return;
		this.slots.splice(index, 1);
		const task = slot.task;
		this.free(slot);
		slot.worker.removeAllListeners();
		slot.worker.on('error', () => undefined);
		void slot.worker.terminate();
		console.warn('[octane-cms] avatar imager worker:', error.message);
		this.failures = [...this.failures.filter((at) => Date.now() - at < 60_000), Date.now()];
		task?.reject(error);
		// Workers that keep failing at once (a broken install) are not restarted in a tight loop: the waiting
		// pictures fail, and the next request tries again.
		if (this.failures.length > 10) {
			for (const waiting of this.queue.splice(0)) waiting.reject(error);
			return;
		}
		this.pump();
	}

	/** Ends every worker (tests, shutdown). */
	async close(): Promise<void> {
		for (const slot of this.slots.splice(0)) {
			slot.worker.removeAllListeners();
			await slot.worker.terminate();
		}
	}
}

let pool: ImagerPool | null | undefined;

/** The worker pool, or null when pictures are drawn on the main thread (no built worker, or AVATAR_WORKERS=0). */
export const imagerPool = (maxQueue: number, busy: () => Error): ImagerPool | null => {
	if (pool !== undefined) return pool;
	const size = env.avatarWorkers;
	pool = WORKER_URL.startsWith('__') || size < 1 ? null : new ImagerPool(new URL(WORKER_URL), size, maxQueue, busy);
	return pool;
};
