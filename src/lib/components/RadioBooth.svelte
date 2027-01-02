<script lang="ts">
	import { formatClock } from '#lib/datetime.ts';
	import { useTranslator } from '#lib/i18n.ts';
	import { radio } from '#lib/radio.svelte.ts';
	import type { LayoutData } from '#lib/theme.ts';

	/**
	 * The hotel radio as a DJ booth (the player's own page and /community/radio): the DJ on the air behind the decks,
	 * else the player's own avatar. In its own night-club colours, a different glow per station, so it fits every
	 * theme. The lights only move while there is sound; the bars are for show (a stream of another server can not be
	 * measured).
	 */
	let { data, link = true }: { data: LayoutData; link?: boolean } = $props();
	const translate = useTranslator();
	const t = $derived(translate());

	const site = $derived(data.siteRadio!);
	const ready = $derived(radio.ready);
	const stations = $derived(ready ? radio.stations : site.now.stations);
	const now = $derived(ready ? radio.now : site.now);
	const station = $derived(radio.station ?? stations.find((each: { id: number }) => each.id === now.live?.stationId) ?? stations[0]);
	const live = $derived(now.live?.stationId === station?.id ? now.live : null);
	const elsewhere = $derived(now.live && !live ? now.live : null);
	const pressed = $derived(radio.on && !radio.waiting);
	const hue = $derived(((station?.id ?? 0) * 137 + 185) % 360);
	const BARS = Array.from({ length: 26 }, (_, i) => ({ height: 30 + ((i * 47) % 65), time: 0.42 + ((i * 29) % 45) / 100, wait: -((i * 13) % 80) / 100 }));

	const figure = $derived(live?.look ?? data.user?.look ?? '');
	const avatar = (extra: string) => `${data.site.avatarImager}${encodeURI(figure)}&size=l${extra}`;
	const nextDay = (iso: string) => new Intl.DateTimeFormat(data.locale, { weekday: 'long' }).format(new Date(iso));

	let listOpen = $state(false);
	let asking = $state(false);
	let kind = $state('song');
	let message = $state('');
	let note = $state<{ good: boolean; text: string } | null>(null);
	let busy = $state(false);

	const like = async () => {
		const problem = await radio.like();
		note = problem ? { good: false, text: problem } : null;
	};
	const send = async (event: SubmitEvent) => {
		event.preventDefault();
		if (busy) return;
		busy = true;
		const problem = await radio.request(kind, message);
		busy = false;
		note = problem ? { good: false, text: problem } : { good: true, text: t('Sent to the DJ!') };
		if (!problem) {
			message = '';
			asking = false;
		}
	};
</script>

{#if station}
<section class={['rb', radio.playing && 'is-playing', live && 'is-live']} style:--rb-hue={hue} aria-label={t('Radio')} data-radio-ui>
	<div class="rb-stage" aria-hidden="true">
		<div class="rb-aurora"></div>
		<div class="rb-beams"><i></i><i></i><i></i><i></i></div>
		<div class="rb-bars">
			{#each BARS as bar, i (i)}<i style:height={`${bar.height}%`} style:animation-duration={`${bar.time}s`} style:animation-delay={`${bar.wait}s`}></i>{/each}
		</div>
		{#if station.logo}<div class="rb-sign"><img src={station.logo} alt="" /></div>{/if}
		{#if figure}
			<div class="rb-dj">
				<img src={avatar('&direction=2&head_direction=3&gesture=sml')} alt="" />
				<img src={avatar('&direction=4&head_direction=3&gesture=sml&action=wav')} alt="" />
			</div>
		{/if}
		<div class="rb-notes"><i>♪</i><i>♫</i><i>♪</i><i>♬</i></div>
		<div class="rb-desk">
			<span class="rb-disc">{#if station.logo}<img src={station.logo} alt="" />{/if}</span>
			<span class="rb-mixer"><i></i><i></i><i></i></span>
			<span class="rb-disc">{#if station.logo}<img src={station.logo} alt="" />{/if}</span>
		</div>
	</div>

	<header class="rb-top">
		<span class={['rb-badge', live && 'is-live']}>{#if live}<i></i>{t('Live')}{:else}{t('Radio')}{/if}</span>
		{#if link}<a href="/community/radio">{t('Shows')} →</a>{/if}
	</header>

	<div class="rb-panel">
		<div class="rb-now">
			<button type="button" class="rb-play" onclick={() => radio.toggle()} title={pressed ? t('Stop the radio') : t('Play the radio')} aria-label={pressed ? t('Stop the radio') : t('Play the radio')}>
				<svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d={pressed ? 'M5 5h10v10H5z' : 'M6 3.5v13l11-6.5z'} /></svg>
			</button>
			<div class="rb-what">
				<strong>{live ? live.title : station.name}</strong>
				<span>{#if live}{live.dj ? `DJ ${live.dj} · ` : ''}{t('until :time', { time: formatClock(live.endsAt, data.locale) })}{:else}{station.genre ?? ''}{/if}</span>
			</div>
			{#if live}
				<button type="button" class={['rb-round', live.liked && 'is-liked']} onclick={like} disabled={live.own} aria-pressed={live.liked === true} aria-label={t('I like this show')} title={t('I like this show')}>♥ <b>{live.likes}</b></button>
			{/if}
		</div>

		{#if elsewhere}
			<button type="button" class="rb-elsewhere" onclick={() => radio.choose(elsewhere.stationId)}><i></i><span><b>{elsewhere.title}</b>{elsewhere.dj ? `DJ ${elsewhere.dj}` : ''}</span><em>{t('Listen live')}</em></button>
		{/if}

		<div class="rb-row">
			{#if stations.length > 1}
				<button type="button" class="rb-small" onclick={() => radio.step(-1)} aria-label={t('Previous station')} title={t('Previous station')}>‹</button>
				<button type="button" class="rb-small rb-station" aria-expanded={listOpen} onclick={() => (listOpen = !listOpen)}>{live ? station.name : t('Stations')} <small aria-hidden="true">{listOpen ? '▴' : '▾'}</small></button>
				<button type="button" class="rb-small" onclick={() => radio.step(1)} aria-label={t('Next station')} title={t('Next station')}>›</button>
			{/if}
			{#if radio.canVolume}
				<label class="rb-volume"><span aria-hidden="true">{radio.volume === 0 ? '🔇' : '🔊'}</span><input type="range" min="0" max="100" value={radio.volume} oninput={(event) => radio.setVolume(Number(event.currentTarget.value))} style:--rb-level={`${radio.volume}%`} aria-label={t('Volume')} /></label>
			{/if}
		</div>

		{#if listOpen}
			<ul class="rb-list">
				{#each stations as each (each.id)}
					<li>
						<button type="button" aria-current={each.id === station.id} onclick={() => { radio.choose(each.id); listOpen = false; }}>
							{#if each.logo}<img src={each.logo} alt="" loading="lazy" />{:else}<span class="rb-nologo" aria-hidden="true">♪</span>{/if}
							<span class="rb-what"><strong>{each.name}</strong>{#if each.genre}<span>{each.genre}</span>{/if}</span>
							{#if now.live?.stationId === each.id}<em class="rb-badge is-live"><i></i>{t('Live')}</em>{/if}
						</button>
					</li>
				{/each}
			</ul>
		{/if}

		<p class="rb-status" role="status">
			{#if radio.failed}{t('This station can not be played right now.')}{:else if radio.away}{t('Playing in another window')}{:else if radio.waiting}{t('Click anywhere to start the music')}{:else if radio.trouble === 'mute'}{t('The music comes in, but this device plays no sound. Check your speakers or headphones.')}{:else if radio.trouble === 'loading'}{t('The station is loading...')}{/if}
		</p>

		{#if live}
			{#if asking}
				<form class="rb-ask" onsubmit={send}>
					<div role="group" aria-label={t('Request')}>
						<button type="button" class="rb-small" aria-pressed={kind === 'song'} onclick={() => (kind = 'song')}>🎵 {t('Song')}</button>
						<button type="button" class="rb-small" aria-pressed={kind === 'shoutout'} onclick={() => (kind = 'shoutout')}>📣 {t('Shout-out')}</button>
					</div>
					<input type="text" maxlength="140" required bind:value={message} placeholder={kind === 'song' ? t('Artist and song') : t('Say hi to your friends')} aria-label={kind === 'song' ? t('Artist and song') : t('Say hi to your friends')} />
					<button class="rb-send" disabled={busy}>{t('Send to the DJ')}</button>
				</form>
			{:else}
				<button type="button" class="rb-send" onclick={() => { asking = true; note = null; }}>🎧 {t('Request a song')}</button>
			{/if}
		{:else if now.next}
			<p class="rb-next">📅 <span><b>{now.next.title}</b>{now.next.dj ? ` · DJ ${now.next.dj}` : ''}<small>{nextDay(now.next.startsAt)} {formatClock(now.next.startsAt, data.locale)}</small></span></p>
		{/if}
		{#if note}<p class={['rb-note', note.good && 'is-good']} role="alert">{note.text}</p>{/if}
	</div>
</section>
{:else if !link}
	<p class="rb-off">{t('The radio is off right now.')}</p>
{/if}

<style>
	.rb-off {
		padding: 16px;
		border-radius: 14px;
		background: #120c22;
		color: #fff;
	}
	.rb {
		--rb-a: hsl(var(--rb-hue) 100% 62%);
		--rb-b: hsl(calc(var(--rb-hue) + 75) 95% 62%);
		container-type: inline-size;
		position: relative;
		overflow: hidden;
		border-radius: 14px;
		background: #0b0716;
		color: #fff;
		font-size: 14px;
		line-height: 1.3;
		text-align: left;
		box-shadow:
			inset 0 0 0 1px color-mix(in srgb, var(--rb-a) 45%, transparent),
			0 10px 30px -10px color-mix(in srgb, var(--rb-a) 55%, transparent);
		transition: box-shadow 0.6s;
	}
	.rb.is-playing {
		box-shadow:
			inset 0 0 0 1px var(--rb-a),
			0 12px 38px -8px var(--rb-a);
	}
	.rb button,
	.rb input {
		margin: 0;
		font: inherit;
	}
	.rb button {
		cursor: pointer;
	}
	.rb :is(button, a, input):focus-visible {
		outline: 2px solid #fff;
		outline-offset: 2px;
	}

	/* ---- the stage */
	.rb-stage {
		position: relative;
		height: 190px;
		overflow: hidden;
	}
	.rb-aurora {
		position: absolute;
		inset: -40%;
		background:
			radial-gradient(closest-side, color-mix(in srgb, var(--rb-a) 75%, transparent), transparent) 20% 30% / 60% 60% no-repeat,
			radial-gradient(closest-side, color-mix(in srgb, var(--rb-b) 70%, transparent), transparent) 80% 40% / 60% 60% no-repeat;
		opacity: 0.45;
		filter: blur(12px);
		animation: rb-drift 14s linear infinite paused;
	}
	.rb-beams i {
		position: absolute;
		top: -14px;
		left: 12%;
		width: 74px;
		height: 230px;
		clip-path: polygon(46% 0, 54% 0, 100% 100%, 0 100%);
		background: linear-gradient(var(--rb-a), transparent 85%);
		opacity: 0.12;
		transform-origin: 50% 0;
		animation: rb-sweep 3.4s ease-in-out infinite alternate paused;
	}
	.rb-beams i:nth-child(2) {
		left: 32%;
		background: linear-gradient(var(--rb-b), transparent 85%);
		animation-duration: 2.7s;
		animation-direction: alternate-reverse;
	}
	.rb-beams i:nth-child(3) {
		left: 52%;
		animation-duration: 3s;
	}
	.rb-beams i:nth-child(4) {
		left: 72%;
		background: linear-gradient(var(--rb-b), transparent 85%);
		animation-duration: 2.4s;
		animation-direction: alternate-reverse;
	}
	.rb-bars {
		position: absolute;
		inset: 60px 0 38px;
		display: flex;
		align-items: flex-end;
		gap: 3px;
		padding: 0 6px;
	}
	.rb-bars i {
		flex: 1;
		border-radius: 3px 3px 0 0;
		background: linear-gradient(var(--rb-b), var(--rb-a));
		transform: scaleY(0.06);
		transform-origin: bottom;
		opacity: 0.5;
	}
	/* The station's logo as a lit sign over the DJ. */
	.rb-sign {
		position: absolute;
		top: 10px;
		right: 96px;
		left: 96px;
		display: flex;
		justify-content: center;
	}
	.rb-sign img {
		width: auto;
		max-width: 100%;
		height: 44px;
		border-radius: 7px;
		background: #fff;
		object-fit: contain;
		box-shadow:
			0 0 0 2px var(--rb-a),
			0 0 18px var(--rb-a);
	}
	.rb-dj {
		position: absolute;
		bottom: 8px;
		left: 50%;
		width: 128px;
		height: 220px;
		margin-left: -64px;
		filter: drop-shadow(0 0 10px var(--rb-a));
		transform-origin: 50% 100%;
	}
	.rb-dj img {
		position: absolute;
		inset: 0;
		width: 128px;
		height: 220px;
		max-width: none;
		object-fit: contain;
		transform: translateY(48px);
		image-rendering: pixelated;
	}
	.rb-dj img + img {
		opacity: 0;
	}
	.rb-desk {
		position: absolute;
		right: 0;
		bottom: 0;
		left: 0;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 14px;
		height: 62px;
		border-top: 2px solid var(--rb-a);
		background: linear-gradient(#221a38, #120c22);
		box-shadow: 0 -6px 24px color-mix(in srgb, var(--rb-a) 60%, transparent);
	}
	.rb-disc {
		position: relative;
		display: grid;
		place-items: center;
		width: 78px;
		height: 78px;
		margin-top: -22px;
		border-radius: 50%;
		background:
			conic-gradient(from 20deg, transparent 0 8%, rgba(255, 255, 255, 0.28) 12%, transparent 17% 50%, transparent 58%, rgba(255, 255, 255, 0.28) 62%, transparent 67%),
			repeating-radial-gradient(circle, #16131d 0 2px, #26222f 2px 3px);
		box-shadow:
			0 0 0 3px #3a3052,
			0 4px 14px rgba(0, 0, 0, 0.6);
		animation: rb-spin 1.8s linear infinite paused;
	}
	.rb-disc::before {
		content: '♪';
		position: absolute;
		display: grid;
		place-items: center;
		width: 30px;
		height: 30px;
		border-radius: 50%;
		background: linear-gradient(135deg, var(--rb-a), var(--rb-b));
		color: #120c22;
		font-weight: 700;
	}
	.rb-disc img {
		position: relative;
		width: 30px;
		height: 30px;
		border-radius: 50%;
		background: #fff;
		object-fit: contain;
	}
	.rb-mixer {
		display: flex;
		gap: 6px;
	}
	.rb-mixer i {
		position: relative;
		width: 5px;
		height: 36px;
		border-radius: 3px;
		background: #05030a;
	}
	.rb-mixer i::after {
		content: '';
		position: absolute;
		left: -3px;
		width: 11px;
		height: 7px;
		border-radius: 2px;
		background: var(--rb-b);
		transform: translateY(20px);
		animation: rb-fade 2.2s ease-in-out infinite alternate paused;
	}
	.rb-mixer i:nth-child(2)::after {
		background: var(--rb-a);
		animation-duration: 1.6s;
	}
	.rb-notes i {
		position: absolute;
		bottom: 70px;
		left: 20%;
		color: #fff;
		font-size: 20px;
		font-style: normal;
		opacity: 0;
		text-shadow: 0 0 8px var(--rb-a);
	}
	.rb-notes i:nth-child(2) {
		left: 74%;
	}
	.rb-notes i:nth-child(3) {
		left: 34%;
	}
	.rb-notes i:nth-child(4) {
		left: 62%;
	}

	/* ---- the music is on */
	.is-playing :is(.rb-aurora, .rb-disc, .rb-beams i, .rb-mixer i::after) {
		animation-play-state: running;
	}
	.is-playing .rb-aurora {
		opacity: 0.85;
	}
	.is-playing .rb-beams i {
		opacity: 0.4;
	}
	.is-playing .rb-bars i {
		opacity: 0.85;
		animation: rb-bar 0.6s ease-in-out infinite alternate;
	}
	.is-playing .rb-sign img {
		animation: rb-glow 1s ease-in-out infinite alternate;
	}
	.is-playing .rb-dj {
		animation: rb-bob 0.5s ease-in-out infinite alternate;
	}
	.is-playing .rb-dj img {
		animation: rb-swap 4s steps(1) infinite;
	}
	.is-playing .rb-dj img + img {
		animation-name: rb-swap-other;
	}
	.is-playing .rb-notes i {
		animation: rb-float 3.2s ease-out infinite;
	}
	.is-playing .rb-notes i:nth-child(2) {
		animation-delay: 0.8s;
	}
	.is-playing .rb-notes i:nth-child(3) {
		animation-delay: 1.6s;
	}
	.is-playing .rb-notes i:nth-child(4) {
		animation-delay: 2.4s;
	}

	/* ---- the words and buttons */
	.rb-top {
		position: absolute;
		top: 10px;
		right: 12px;
		left: 12px;
		display: flex;
		align-items: center;
		justify-content: space-between;
	}
	.rb-top a {
		padding: 3px 10px;
		border-radius: 999px;
		background: rgba(8, 4, 18, 0.72);
		color: #fff !important;
		font-size: 12px;
		font-weight: 600;
		text-decoration: none;
	}
	.rb-badge {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 3px 10px;
		border-radius: 999px;
		background: rgba(8, 4, 18, 0.72);
		color: #fff;
		font-size: 12px;
		font-style: normal;
		font-weight: 700;
	}
	.rb-badge.is-live {
		background: #d4144f;
	}
	.rb-badge i,
	.rb-elsewhere i {
		flex: none;
		width: 8px;
		height: 8px;
		border-radius: 50%;
		background: #fff;
		animation: rb-blink 1.2s ease-in-out infinite;
	}
	.rb-panel {
		display: flex;
		flex-direction: column;
		gap: 10px;
		padding: 12px;
		background: linear-gradient(#120c22, #0b0716);
	}
	.rb-now {
		display: flex;
		align-items: center;
		gap: 12px;
	}
	.rb-play {
		display: grid;
		flex: none;
		place-items: center;
		width: 52px;
		height: 52px;
		border: 0;
		border-radius: 50%;
		background: linear-gradient(135deg, var(--rb-a), var(--rb-b));
		color: #0b0716;
		transition: transform 0.15s;
	}
	.rb-play:hover {
		transform: scale(1.07);
	}
	.is-playing .rb-play {
		animation: rb-pulse 1s ease-out infinite;
	}
	.rb-play svg {
		width: 24px;
		height: 24px;
	}
	.rb-what {
		display: flex;
		flex: 1;
		flex-direction: column;
		min-width: 0;
	}
	.rb-what strong {
		overflow: hidden;
		color: #fff;
		font-size: 16px;
		font-weight: 700;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.rb-what span {
		overflow: hidden;
		color: #c9c1dc;
		font-size: 13px;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.rb-round,
	.rb-small {
		min-height: 34px;
		padding: 4px 11px;
		border: 0;
		border-radius: 9px;
		background: #2a2140;
		color: #fff;
		font-size: 13px;
		font-weight: 600;
	}
	.rb-round:hover,
	.rb-small:hover {
		background: #3a2e58;
	}
	.rb-round {
		border-radius: 999px;
	}
	.rb-round:disabled {
		cursor: default;
	}
	.rb-round.is-liked {
		background: #d4144f;
	}
	.rb-small[aria-pressed='true'] {
		background: #fff;
		color: #0b0716;
	}
	.rb-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 6px;
	}
	.rb-station {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.rb-volume {
		display: flex;
		flex: 1 1 100%;
		align-items: center;
		gap: 8px;
		margin: 0;
	}
	.rb-volume input {
		flex: 1;
		min-width: 0;
		width: 100%;
		height: 6px;
		padding: 0;
		border: 0;
		border-radius: 3px;
		appearance: none;
		background: linear-gradient(90deg, var(--rb-a), var(--rb-b)) 0 / var(--rb-level) 100% no-repeat #3a2e58;
		cursor: pointer;
	}
	.rb-volume input::-webkit-slider-thumb {
		width: 18px;
		height: 18px;
		border: 0;
		border-radius: 50%;
		appearance: none;
		background: #fff;
	}
	.rb-volume input::-moz-range-thumb {
		width: 18px;
		height: 18px;
		border: 0;
		border-radius: 50%;
		background: #fff;
	}
	.rb-list {
		display: grid;
		gap: 2px;
		max-height: 230px;
		margin: 0;
		padding: 0;
		overflow: auto;
		list-style: none;
	}
	.rb-list button {
		display: flex;
		align-items: center;
		gap: 10px;
		width: 100%;
		padding: 7px;
		border: 0;
		border-radius: 9px;
		background: transparent;
		color: #fff;
		text-align: left;
	}
	.rb-list button:hover {
		background: #2a2140;
	}
	.rb-list button[aria-current='true'] {
		background: color-mix(in srgb, var(--rb-a) 28%, #0b0716);
	}
	.rb-list img,
	.rb-nologo {
		display: grid;
		flex: none;
		place-items: center;
		width: 34px;
		height: 34px;
		border-radius: 8px;
		background: #2a2140;
		object-fit: contain;
	}
	.rb-list .rb-what strong {
		font-size: 14px;
	}
	.rb-status:empty {
		display: none;
	}
	.rb-status,
	.rb-next,
	.rb-note {
		margin: 0;
		color: #d9d2e8;
		font-size: 13px;
	}
	.rb-next {
		display: flex;
		gap: 8px;
	}
	.rb-next b {
		color: #fff;
	}
	.rb-next small {
		display: block;
		font-size: 12px;
	}
	.rb-note {
		color: #ffb3c4;
	}
	.rb-note.is-good {
		color: #8ef0b5;
	}
	.rb-elsewhere {
		display: flex;
		align-items: center;
		gap: 10px;
		width: 100%;
		padding: 8px 11px;
		border: 0;
		border-radius: 10px;
		background: #a80f3e;
		color: #fff;
		font-size: 13px;
		text-align: left;
	}
	.rb-elsewhere span {
		flex: 1;
		min-width: 0;
	}
	.rb-elsewhere b {
		display: block;
	}
	.rb-elsewhere em {
		font-style: normal;
		font-weight: 700;
	}
	.rb-ask {
		display: grid;
		gap: 8px;
		margin: 0;
	}
	.rb-ask > div {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
	}
	.rb-ask input {
		width: 100%;
		padding: 9px 11px;
		border: 1px solid #5b4b85;
		border-radius: 9px;
		background: #05030a;
		color: #fff;
		/* 16px: a phone zooms in on smaller fields. */
		font-size: 16px;
	}
	.rb-ask input::placeholder {
		color: #aaa0c2;
	}
	.rb-send {
		min-height: 40px;
		padding: 8px 14px;
		border: 0;
		border-radius: 10px;
		background: #fff;
		color: #0b0716;
		font-size: 14px;
		font-weight: 700;
	}
	.rb-send:hover {
		background: #e6defb;
	}

	/* ---- wide places: the stage beside the buttons */
	@container (min-width: 620px) {
		.rb-stage {
			width: 52%;
			height: 270px;
		}
		.rb-sign {
			top: 16px;
		}
		.rb-sign img {
			height: 76px;
		}
		.rb-top {
			right: calc(48% + 12px);
		}
		.rb-dj img {
			transform: translateY(26px);
		}
		.rb-panel {
			position: absolute;
			inset: 0 0 0 52%;
			justify-content: center;
			padding: 18px;
			overflow: auto;
		}
	}
	@media (pointer: coarse) {
		.rb-round,
		.rb-small {
			min-height: 42px;
			min-width: 42px;
		}
	}

	@keyframes rb-drift {
		to {
			transform: rotate(360deg);
		}
	}
	@keyframes rb-sweep {
		from {
			transform: rotate(-24deg);
		}
		to {
			transform: rotate(24deg);
		}
	}
	@keyframes rb-bar {
		from {
			transform: scaleY(0.12);
		}
		to {
			transform: scaleY(1);
		}
	}
	@keyframes rb-spin {
		to {
			transform: rotate(360deg);
		}
	}
	@keyframes rb-fade {
		from {
			transform: translateY(26px);
		}
		to {
			transform: translateY(3px);
		}
	}
	@keyframes rb-bob {
		from {
			transform: translateY(5px) rotate(-1.5deg);
		}
		to {
			transform: translateY(-3px) rotate(1.5deg);
		}
	}
	@keyframes rb-swap {
		50%,
		100% {
			opacity: 0;
		}
	}
	@keyframes rb-swap-other {
		0% {
			opacity: 0;
		}
		50%,
		100% {
			opacity: 1;
		}
	}
	@keyframes rb-float {
		0% {
			opacity: 0;
			transform: translate(0, 0) rotate(-10deg);
		}
		25% {
			opacity: 1;
		}
		100% {
			opacity: 0;
			transform: translate(14px, -95px) rotate(18deg);
		}
	}
	@keyframes rb-pulse {
		from {
			box-shadow: 0 0 0 0 color-mix(in srgb, var(--rb-a) 65%, transparent);
		}
		to {
			box-shadow: 0 0 0 16px transparent;
		}
	}
	@keyframes rb-glow {
		to {
			box-shadow:
				0 0 0 2px var(--rb-b),
				0 0 32px var(--rb-b);
		}
	}
	@keyframes rb-blink {
		50% {
			opacity: 0.25;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.rb *,
		.rb *::after {
			animation: none !important;
		}
		.rb.is-playing .rb-bars i {
			transform: scaleY(0.6);
		}
	}
</style>
