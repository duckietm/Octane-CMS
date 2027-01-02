import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { justHappened, keepAsking, persist } from './asking';
import { snowStopped } from './snowStorm';

/** The page: hidden or not, and told when that changes. */
class Page extends EventTarget {
	hidden = false;
	show(shown: boolean) {
		this.hidden = !shown;
		this.dispatchEvent(new Event('visibilitychange'));
	}
}

describe('a game screen that keeps asking', () => {
	let page: Page;
	beforeEach(() => {
		vi.useFakeTimers();
		vi.stubGlobal('document', (page = new Page()));
	});
	afterEach(() => {
		vi.useRealTimers();
		vi.unstubAllGlobals();
	});

	/** A server that answers after 50 ms. */
	const setup = () => {
		const asked: number[] = [];
		const start = Date.now();
		const ask = async () => {
			asked.push(Date.now() - start);
			await new Promise((resolve) => setTimeout(resolve, 50));
		};
		return { asked, asking: keepAsking(ask, () => (page.hidden ? 15_000 : 100)) };
	};

	it('asks at once when the page is looked at again', async () => {
		const { asked, asking } = setup();
		page.show(false);
		await vi.advanceTimersByTimeAsync(5000);
		const before = asked.length;
		page.show(true);
		await vi.advanceTimersByTimeAsync(10);
		expect(asked.length).toBe(before + 1);
		asking.stop();
	});

	it('stays one chain of questions, however often it is called back', async () => {
		const { asked, asking } = setup();
		for (let times = 0; times < 10; times++) {
			await vi.advanceTimersByTimeAsync(160);
			asking.now();
			asking.now();
		}
		await vi.advanceTimersByTimeAsync(1000);
		const before = asked.length;
		await vi.advanceTimersByTimeAsync(1500);
		expect(asked.length - before).toBe(10);
		asking.stop();
		await vi.advanceTimersByTimeAsync(1000);
		page.show(true);
		await vi.advanceTimersByTimeAsync(1000);
		expect(asked.length - before).toBe(10);
	});

	it('goes on after a question that failed', async () => {
		let asked = 0;
		const asking = keepAsking(async () => {
			asked++;
			throw new Error('offline');
		}, () => 100);
		await vi.advanceTimersByTimeAsync(350);
		expect(asked).toBe(4);
		asking.stop();
	});

	it('sends a score again when the connection was gone for a moment, and gives up in the end', async () => {
		let tries = 0;
		const sent = persist(async () => {
			if (++tries < 3) throw new Error('offline');
			return 'counted';
		}, 3);
		await vi.advanceTimersByTimeAsync(5000);
		expect(await sent).toBe('counted');
		const failed = expect(persist(async () => Promise.reject(new Error('offline')), 3)).rejects.toThrow('offline');
		await vi.advanceTimersByTimeAsync(5000);
		await failed;
	});
});

describe('the sounds of a game', () => {
	it('are of what just happened, not of all that was missed', () => {
		const log = [{ seq: 4, ago: 200 }, { seq: 5, ago: 9000 }, { seq: 6, ago: 1400 }, { seq: 7, ago: 0 }];
		expect(justHappened(log, 4).map((event) => event.seq)).toEqual([6, 7]);
	});
});

describe('a held arrow key in SnowStorm', () => {
	it('sends the player on after a throw or a fall, not out of making a snowball', () => {
		expect(snowStopped({ path: [], doing: 'normal' }, 400)).toBe(true);
		expect(snowStopped({ path: [], doing: 'safe' }, 400)).toBe(true);
		expect(snowStopped({ path: [], doing: 'normal' }, 100)).toBe(false);
		expect(snowStopped({ path: [[3, 3]], doing: 'normal' }, 400)).toBe(false);
		expect(snowStopped({ path: [], doing: 'making' }, 400)).toBe(false);
		expect(snowStopped({ path: [], doing: 'stunned' }, 400)).toBe(false);
	});
});
