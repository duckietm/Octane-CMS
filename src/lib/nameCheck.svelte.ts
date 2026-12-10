/**
 * Asks the site whether a Habbo name is free while it is typed on the register form: once typing pauses for a moment,
 * and only the answer for the latest name counts. `state` is idle (nothing typed, or no answer), checking, free or
 * taken; `message` says why a name cannot be used, in the visitor's language. Registering checks the name again, so a
 * missed answer only means the player hears it on Finish.
 */
export class NameCheck {
	state = $state<'idle' | 'checking' | 'free' | 'taken'>('idle');
	message = $state<string | null>(null);
	#timer: ReturnType<typeof setTimeout> | undefined;
	#latest = 0;

	check(name: string): void {
		clearTimeout(this.#timer);
		const asked = ++this.#latest;
		const trimmed = name.trim();
		this.message = null;

		if (!trimmed) {
			this.state = 'idle';
			return;
		}

		this.state = 'checking';
		this.#timer = setTimeout(async () => {
			try {
				const response = await fetch(`/api/register/name?name=${encodeURIComponent(trimmed)}`);
				const answer = response.ok ? ((await response.json()) as { free: boolean; message?: string }) : null;
				if (asked !== this.#latest) return;
				this.state = answer ? (answer.free ? 'free' : 'taken') : 'idle';
				this.message = answer?.message ?? null;
			} catch {
				if (asked === this.#latest) this.state = 'idle';
			}
		}, 400);
	}
}
