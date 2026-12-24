<script lang="ts">
	import { untrack } from 'svelte';
	import { enhance } from '$app/forms';
	import { invalidate } from '$app/navigation';
	import { formatClock, formatDate } from '#lib/datetime.ts';
	import { useTranslator } from '#lib/i18n.ts';
	import { radio } from '#lib/radio.svelte.ts';
	import type { RadioDeskData } from '#lib/theme.ts';

	/** The DJ desk: go live, see what the listeners ask for, stop. The requests come in by themselves. */
	let { data, form }: { data: RadioDeskData; form: { error?: string; success?: string } | null } = $props();
	const translate = useTranslator();
	const t = $derived(translate());
	const live = $derived(data.live);
	/** The DJ's show on now or within the hour: already filled in. Once, so new requests never change what the DJ typed. */
	const show = untrack(() => data.shows.find((each: { startsAt: string }) => new Date(each.startsAt).getTime() < Date.now() + 3_600_000));
	const minutes = untrack(() => (show ? Math.min(data.maxMinutes, Math.max(5, Math.round((new Date(show.endsAt).getTime() - Date.now()) / 60_000))) : 60));
	/** The show's own stream, else the first DJ stream. */
	const stationId = untrack(() => show?.stationId ?? data.stations.find((each: { kind: string }) => each.kind === 'live')?.id ?? data.stations[0]?.id ?? '');
	const LENGTHS = [30, 60, 90, 120, 180, 240, 360];

	$effect(() => {
		const timer = setInterval(() => document.visibilityState === 'visible' && void invalidate('radio:desk'), 8000);
		return () => clearInterval(timer);
	});
	const send = () => async ({ update }: { update: (options?: { reset?: boolean; invalidateAll?: boolean }) => Promise<void> }) => {
		await update({ reset: false, invalidateAll: false });
		await invalidate('radio:desk');
		void radio.ask();
	};
</script>

<svelte:head><title>{t('DJ desk')} - {data.site.hotelName}</title></svelte:head>

<div class="desk col-span-12">
	<header>
		<h1>🎧 {t('DJ desk')}</h1>
		<a href="/community/radio">{t('Back to the radio')}</a>
	</header>
	{#if form?.error}<p class="desk-bad" role="alert">{form.error}</p>{/if}
	{#if form?.success}<p class="desk-good" role="status">{form.success}</p>{/if}

	<div class="desk-grid">
		<section>
			{#if live}
				<h2><span class="desk-live">{t('Live')}</span> {live.title}</h2>
				<p>{live.dj ? `DJ ${live.dj} · ` : ''}{t('until :time', { time: formatClock(live.endsAt, data.locale) })} · ♥ {data.likes}</p>
				{#if data.mine || data.staff}
					<form method="POST" action="?/stop" {@attach enhance(send)}><button class="desk-stop">{t('End the broadcast')}</button></form>
				{/if}
			{/if}
			{#if !live || data.mine || data.staff}
				<h2>{live ? t('Start a new broadcast') : t('Go live')}</h2>
				<form method="POST" action="?/live" {@attach enhance(send)} class="desk-form">
					<label>{t('Name of the show')}<input name="title" required maxlength="80" value={show?.title ?? ''} /></label>
					<label>{t('Station')}<select name="station" value={String(stationId)}>{#each data.stations as station (station.id)}<option value={String(station.id)}>{station.name}</option>{/each}</select></label>
					<label>{t('How long')}<select name="minutes" value={String(minutes)}>{#each [...new Set([minutes, ...LENGTHS])].sort((a, b) => a - b) as length (length)}<option value={String(length)}>{t(':n minutes', { n: length })}</option>{/each}</select></label>
					{#if live && !data.mine}<label class="desk-check"><input type="checkbox" name="takeover" /> {t('Take over from the DJ who is live')}</label>{/if}
					<button class="desk-go">🔴 {t('Go live')}</button>
				</form>
				<p class="desk-small">{t('Connect your DJ program (BUTT, Mixxx, VirtualDJ) to the stream first: this button only tells the hotel that you are live.')}</p>
				{#if data.info}<p class="desk-info">{data.info}</p>{/if}
			{/if}
		</section>

		<section>
			<h2>{t('Requests')} {#if data.requests.length}<span class="desk-count">{data.requests.length}</span>{/if}</h2>
			<ul>
				{#each data.requests as request (request.id)}
					<li>
						<img src={`${data.site.avatarImager}${encodeURI(request.look)}&direction=2&head_direction=3&headonly=1&size=s`} alt="" />
						<div><small>{request.kind === 'song' ? '🎵' : '📣'} {request.username} · {formatClock(request.at, data.locale)}</small><strong>{request.message}</strong></div>
						<form method="POST" action="?/answer" {@attach enhance(send)}>
							<input type="hidden" name="request" value={request.id} />
							<button name="status" value="played" title={t('Done')} aria-label={t('Done')}>✓</button>
							<button name="status" value="dropped" title={t('Remove')} aria-label={t('Remove')}>✕</button>
						</form>
					</li>
				{:else}
					<li class="desk-empty">{live ? t('No requests yet.') : t('Requests show up here while you are live.')}</li>
				{/each}
			</ul>
		</section>

		<section>
			<h2>{t('Your shows')}</h2>
			<ul>
				{#each data.shows as each (`${each.id}:${each.startsAt}`)}
					<li><div><strong>{each.title}</strong><small>{formatDate(each.startsAt, data.locale, { weekday: 'long', day: 'numeric', month: 'short' })} · {formatClock(each.startsAt, data.locale)} – {formatClock(each.endsAt, data.locale)}</small></div></li>
				{:else}
					<li class="desk-empty">{t('No shows planned this week.')}</li>
				{/each}
			</ul>
		</section>
	</div>
</div>

<style>
	.desk {
		padding: 16px;
		border-radius: 14px;
		background: #120c22;
		color: #fff;
		font-size: 14px;
		line-height: 1.4;
		text-align: left;
	}
	header {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
		margin-bottom: 14px;
	}
	h1,
	h2 {
		margin: 0;
		color: #fff;
		font-weight: 700;
	}
	h1 {
		font-size: 22px;
	}
	h2 {
		font-size: 17px;
	}
	header a {
		color: #fff !important;
		text-decoration: underline;
	}
	.desk-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 290px), 1fr));
		align-items: start;
		gap: 14px;
	}
	section {
		display: grid;
		gap: 10px;
		min-width: 0;
		padding: 14px;
		border-radius: 12px;
		background: #221a38;
	}
	p {
		margin: 0;
	}
	form {
		margin: 0;
	}
	.desk-form {
		display: grid;
		gap: 10px;
	}
	label {
		display: grid;
		gap: 4px;
		margin: 0;
		color: #fff;
		font-weight: 600;
	}
	.desk-check {
		display: flex;
		align-items: center;
		gap: 8px;
	}
	.desk-check input {
		width: 18px;
		height: 18px;
	}
	label > input:not([type='checkbox']),
	select {
		width: 100%;
		min-height: 42px;
		padding: 8px 10px;
		border: 1px solid #6b5a99;
		border-radius: 9px;
		background: #0b0716;
		color: #fff;
		font: inherit;
		font-size: 16px;
	}
	button {
		min-width: 42px;
		min-height: 42px;
		padding: 8px 14px;
		border: 0;
		border-radius: 10px;
		background: #3a2e58;
		color: #fff;
		font: inherit;
		font-weight: 700;
		cursor: pointer;
	}
	button:hover {
		filter: brightness(1.2);
	}
	:is(button, a, input, select):focus-visible {
		outline: 2px solid #fff;
		outline-offset: 2px;
	}
	.desk-go,
	.desk-stop {
		width: 100%;
		background: #d4144f;
	}
	.desk-stop {
		background: #0b0716;
	}
	.desk-live,
	.desk-count {
		padding: 2px 9px;
		border-radius: 999px;
		background: #d4144f;
		font-size: 13px;
	}
	.desk-small {
		color: #d9d2e8;
		font-size: 13px;
	}
	.desk-info {
		padding: 10px;
		border-radius: 9px;
		background: #0b0716;
		overflow-wrap: anywhere;
		white-space: pre-wrap;
	}
	ul {
		display: grid;
		gap: 8px;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 9px 10px;
		border-radius: 10px;
		background: #120c22;
	}
	li img {
		width: 27px;
		height: 30px;
		object-fit: contain;
		image-rendering: pixelated;
	}
	li > div {
		flex: 1;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	li strong,
	li small {
		display: block;
	}
	li small,
	.desk-empty {
		color: #d9d2e8;
	}
	li form {
		display: flex;
		gap: 6px;
	}
	.desk-bad,
	.desk-good {
		margin-bottom: 12px;
		padding: 10px 12px;
		border-radius: 10px;
		background: #8f1238;
		font-weight: 600;
	}
	.desk-good {
		background: #12683d;
	}
</style>
