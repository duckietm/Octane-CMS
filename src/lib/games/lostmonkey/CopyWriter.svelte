<script lang="ts">
	import { onMount } from 'svelte';
	import type { Translate } from '#lib/i18n.ts';
	import { COPYWRITER_LETTERS, COPYWRITER_REFUSALS, COPYWRITER_SEATS, COPYWRITER_SILENT, type CopyWriterAction, type CopyWriterView } from '../lostMonkey';
	import type { LostMonkeySheet } from './sheet';

	/**
	 * Copy Writer, from the Lost Monkey island (ported from the hotel client's CopyWriterView): the parrot shows a row
	 * of letters on the five coins; everybody types it back (keys A, B, X, Y, Z, or a click on the coins). Each round
	 * the row grows; a mistake sends the monkey to sleep, the last one awake wins. Played at the server's tables
	 * (/api/games/lostmonkey/copywriter), with others or robots, or alone for practice.
	 */
	let { sheet, assets, zoom, t, shown, onleave }: { sheet: LostMonkeySheet; assets: string; zoom: number; t: Translate; shown: boolean; onleave: () => void } = $props();

	const API = '/api/games/lostmonkey/copywriter';
	const W = 960;
	const H = 640;
	/** On the screen, as on a pad: A B X Y Z. */
	const COINS = ['A', 'B', 'X', 'Y', 'Z'];

	let view = $state<CopyWriterView | null>(null);
	let problem = $state('');
	let busy = $state(false);
	let size = $state(COPYWRITER_SEATS.default);
	let typed = $state('');
	let sent = $state(false);
	let now = $state(0);
	let receivedAt = $state(0);
	/** The row as the parrot showed it (the server stops sending it while one types). */
	let row = $state('');
	let round = '';

	const table = $derived(view?.table ?? null);
	const playing = $derived(table?.state === 'playing');
	const phase = $derived(table?.phase ?? '');
	const me = $derived(table?.players.find((player) => player.you) ?? null);
	const length = $derived(table?.length ?? 0);
	const canType = $derived(playing && phase === 'answer' && !!me?.awake && !me.answered && !sent);
	const since = $derived(now - receivedAt);

	const take = (next: CopyWriterView) => {
		const board = next.table;
		if (board?.row) row = board.row;

		// A new round: the typing starts again.
		const key = `${board?.id ?? 0}:${board?.round ?? 0}:${board?.length ?? 0}`;
		if (key !== round) {
			round = key;
			typed = '';
			sent = false;
		}

		receivedAt = performance.now();
		now = receivedAt;
		view = next;
	};

	const send = async (action: CopyWriterAction | null, extra: Record<string, unknown> = {}) => {
		const response = await fetch(API, action ? { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify({ action, ...extra }) } : { headers: { accept: 'application/json' } });
		const answer = await response.json().catch(() => null);
		if (response.ok && answer) return take(answer);
		if (response.status === 401) problem = 'Your session has expired. Reload the page and try again.';
		else if (response.status === 409 && answer?.refused) {
			if (!COPYWRITER_SILENT.includes(answer.refused)) problem = COPYWRITER_REFUSALS[answer.refused] ?? 'Something went wrong, try again.';
		} else if (response.status !== 429) problem = 'Something went wrong, try again.';
	};

	const act = async (action: CopyWriterAction, extra: Record<string, unknown> = {}) => {
		if (busy) return;
		busy = true;
		problem = '';
		try {
			await send(action, extra);
		} catch {
			problem = 'Something went wrong, try again.';
		} finally {
			busy = false;
		}
	};

	const type = (letter: string) => {
		if (!canType) return;
		const next = typed + letter;
		const wrong = row.length > 0 && row[next.length - 1] !== letter;
		typed = next;

		if (wrong || next.length >= length) {
			sent = true;
			send('type', { keys: next }).catch(() => undefined);
		}
	};

	const leave = async () => {
		if (table) await act('leave');
		onleave();
	};

	onMount(() => {
		let stopped = false;
		let timer: ReturnType<typeof setTimeout> | undefined;
		let raf = 0;

		const loop = async () => {
			if (stopped) return;
			if (!busy && shown) await send(null).catch(() => undefined);
			if (stopped) return;
			const state = view?.table?.state;
			timer = setTimeout(loop, document.hidden || !shown ? 15_000 : state === 'playing' ? 250 : state ? 1000 : 3000);
		};
		const frame = () => {
			now = performance.now();
			raf = requestAnimationFrame(frame);
		};
		const key = (event: KeyboardEvent) => {
			const target = event.target as HTMLElement | null;
			const letter = event.key.toUpperCase();
			if (!canType || event.repeat || event.ctrlKey || event.metaKey || event.altKey || !COPYWRITER_LETTERS.includes(letter) || letter.length !== 1) return;
			if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
			event.preventDefault();
			event.stopPropagation();
			type(letter);
		};

		void loop();
		raf = requestAnimationFrame(frame);
		window.addEventListener('keydown', key, true);
		return () => {
			stopped = true;
			clearTimeout(timer);
			cancelAnimationFrame(raf);
			window.removeEventListener('keydown', key, true);
		};
	});

	$effect(() => {
		if (!problem) return;
		const timer = setTimeout(() => (problem = ''), 4000);
		return () => clearTimeout(timer);
	});

	// ---- what the stage shows now
	const elapsed = $derived((table?.elapsed ?? 0) + since);
	const stepMs = $derived(table?.stepMs ?? 760);
	const showing = $derived(phase === 'show' ? Math.floor((elapsed - 900) / stepMs) : -1);
	const lit = $derived(showing >= 0 && showing < row.length && (elapsed - 900) % stepMs < stepMs * 0.72 ? row[showing] : '');
	const pressed = $derived(phase === 'answer' && typed.length ? typed[typed.length - 1] : '');
	const timeLeft = $derived(Math.max(0, (table?.timeLeft ?? 0) - since));
	const players = $derived(table?.players ?? []);
	const spacing = $derived(Math.min(118, (W - 40) / Math.max(1, players.length)));
	const first = $derived((W - spacing * (players.length - 1)) / 2);
	const letters = $derived(
		Array.from({ length }, (_, index) => (phase === 'answer' ? (typed[index] ?? '') : phase === 'result' || phase === 'end' ? (row[index] ?? '') : index < showing || (index === showing && lit) ? (row[index] ?? '') : ''))
	);
	const info = $derived(
		!playing
			? ''
			: phase === 'intro'
				? t('Watch the parrot!')
				: phase === 'show'
					? t('Watch: :n letters', { n: length })
					: phase === 'answer'
						? me?.awake
							? me.answered || sent
								? t('Waiting for the others...')
								: t('Your turn: type the row! :s s', { s: Math.ceil(timeLeft / 1000) })
							: t('Your monkey is asleep: watch the others!')
						: phase === 'result'
							? t('The row was: :row', { row: row.split('').join(' ') })
							: ''
	);
	const ranking = $derived(
		[...players]
			.map((player, seat) => ({ player, seat }))
			.sort((a, b) => b.player.reached - a.player.reached)
			.map((entry, _, all) => ({ ...entry, place: 1 + all.findIndex((other) => other.player.reached === entry.player.reached) }))
	);
	const leftNote = $derived(table?.note?.startsWith('left:') ? t(':name left the game.', { name: table.note.slice(5) }) : table?.note?.startsWith('timeout:') ? t(':name fell asleep: too slow.', { name: table.note.slice(8) }) : '');
</script>

<div class="lm-cw">
	<div class="lm-game" style="width: {W * zoom}px; height: {H * zoom}px">
		<div class="lm-game__inner" style="width: {W}px; height: {H}px; transform: scale({zoom}); background-image: url('{assets}/lm-jungle.png')">
			<img class="lm-cw__title" src="{assets}/lm-title.png" alt="" draggable="false" />
			<img class="lm-cw__logo" src="{assets}/lm-logo.png" alt="" draggable="false" />
			<img class={['lm-cw__parrot', lit && 'is-talking']} src="{assets}/lm-parrot.png" alt="" draggable="false" />
			{#if lit}<span class="lm-cw__bubble">{lit}</span>{/if}

			<div class="lm-cw__coins">
				{#each COINS as letter (letter)}
					<button type="button" class={['lm-cw__coin', canType && 'is-clickable']} disabled={!canType} style={sheet.coin(letter, lit === letter || pressed === letter ? 1 : canType ? 2 : 0)} aria-label={letter} onclick={() => type(letter)}></button>
				{/each}
			</div>

			{#if playing && phase !== 'intro'}
				<div class="lm-cw__row">
					{#each letters as letter, index (index)}
						{#if letter}<span class="lm-cw__small" style={sheet.coin(letter, 1, 0.42)}></span>{:else}<span class="lm-cw__dot"></span>{/if}
					{/each}
				</div>
			{/if}

			{#if playing && phase === 'answer'}
				<div class="lm-cw__timer"><span style="width: {Math.min(100, (100 * timeLeft) / Math.max(1, table?.answerMs ?? 1))}%"></span></div>
			{/if}

			{#each players as player, seat (player.userId)}
				<div class={['lm-cw__player', player.you && 'is-you']} style="left: {first + seat * spacing}px">
					{#if playing && phase === 'answer' && player.answered && player.awake}<span class="lm-cw__done">✓</span>{/if}
					<span class="lm-cw__monkey" style={sheet.monkey(player.colour, table?.state !== 'waiting' && !player.awake)}></span>
					<span class="lm-cw__name">{player.bot ? '🤖 ' : ''}{player.name}</span>
				</div>
			{/each}

			{#if info}<span class="lm-cw__info">{info}</span>{/if}
		</div>
	</div>

	{#if !table}
		<div class="lm-panel">
			<h3>{t('Copy Writer')}</h3>
			<p>{t('The parrot shows a row of letters on the coins: type it back (keys A, B, X, Y and Z, or click the coins). Each round the row grows by one; one mistake and your monkey falls asleep. The last monkey awake wins!')}</p>
			{#if view?.tables.length}
				<ul class="lm-panel__tables">
					{#each view.tables as each (each.id)}
						<li>
							<span>{t(':name\'s table', { name: each.host })} · {each.players}/{each.size}</span>
							{#if each.state === 'playing'}<em>{t('Playing')}</em>{:else}<button type="button" class="lm-button" disabled={busy || each.players >= each.size} onclick={() => act('join', { tableId: each.id })}>{t('Join')}</button>{/if}
						</li>
					{/each}
				</ul>
			{/if}
			<div class="lm-panel__row">
				<label>{t('Seats')} <select bind:value={size}>{#each Array.from({ length: COPYWRITER_SEATS.max }, (_, index) => index + 1) as seats (seats)}<option value={seats}>{seats}</option>{/each}</select></label>
				<button type="button" class="lm-button is-go" disabled={busy} onclick={() => act('create', { size })}>{t('New table')}</button>
				<button type="button" class="lm-button" onclick={leave}>{t('Back to the island')}</button>
			</div>
		</div>
	{:else if table.state === 'waiting'}
		<div class="lm-panel">
			<h3>{t('Copy Writer')} · {players.length}/{table.size}</h3>
			<p>{table.host ? t('Add robots or wait for others, then start. Alone, you play until your monkey falls asleep.') : t('Waiting for the host to start...')}</p>
			<div class="lm-panel__row">
				{#if table.host}
					<label>{t('Seats')} <select value={table.size} disabled={busy} onchange={(event) => act('size', { size: Number(event.currentTarget.value) })}>{#each Array.from({ length: COPYWRITER_SEATS.max }, (_, index) => index + 1) as seats (seats)}<option value={seats}>{seats}</option>{/each}</select></label>
					<button type="button" class="lm-button" disabled={busy || players.length >= table.size} onclick={() => act('bot')}>+ {t('Robot')}</button>
					<button type="button" class="lm-button" disabled={busy || !players.some((player) => player.bot)} onclick={() => act('bot-remove')}>− {t('Robot')}</button>
					<button type="button" class="lm-button is-go" disabled={busy} onclick={() => act('start')}>{t('Start')}</button>
				{/if}
				<button type="button" class="lm-button" disabled={busy} onclick={leave}>{t('Leave')}</button>
			</div>
		</div>
	{:else if table.state === 'finished'}
		<div class="lm-panel">
			<h3>{t('The last monkey awake')}</h3>
			{#if leftNote}<p>{leftNote}</p>{/if}
			<ol class="lm-panel__results">
				{#each ranking as { player, place } (player.userId)}
					<li class={[table.winners.includes(player.userId) && 'is-winner', player.you && 'is-you']}><b>{place}.</b> {player.name}<span>{t(':n letters', { n: player.reached })}</span></li>
				{/each}
			</ol>
			<div class="lm-panel__row">
				{#if table.host}<button type="button" class="lm-button is-go" disabled={busy} onclick={() => act('start')}>{t('Play again')}</button>{/if}
				<button type="button" class="lm-button" disabled={busy} onclick={leave}>{t('Back to the island')}</button>
			</div>
		</div>
	{:else}
		<div class="lm-cw__bar">
			<button type="button" class="lm-button" onclick={leave}>{t('Leave')}</button>
		</div>
	{/if}

	{#if problem}<div class="lm-toast" role="alert">{t(problem)}</div>{/if}
</div>
