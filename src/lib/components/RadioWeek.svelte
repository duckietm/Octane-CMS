<script lang="ts">
	import { formatClock } from '#lib/datetime.ts';
	import { useTranslator } from '#lib/i18n.ts';
	import type { LiveBroadcast, ScheduledShow } from '#lib/server/radio.ts';

	/** The radio's shows of the coming week, a column per day (a list on a phone), in the booth's colours. */
	let { shows, live, locale, imager, dj }: { shows: ScheduledShow[]; live: LiveBroadcast | null; locale: string; imager: string; dj: boolean } = $props();
	const translate = useTranslator();
	const t = $derived(translate());
	const dayOf = (iso: string) => new Date(iso).toDateString();
	const days = $derived([...new Set(shows.map((show) => dayOf(show.startsAt)))].map((key) => ({ key, shows: shows.filter((show) => dayOf(show.startsAt) === key) })));
	const title = (key: string) => (key === new Date().toDateString() ? t('Today') : new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'short' }).format(new Date(key)));
	const onNow = (show: ScheduledShow) => live !== null && live.title === show.title && new Date(show.startsAt) <= new Date();
</script>

<section class="rw" aria-labelledby="rw-title">
	<header><h2 id="rw-title">{t('Shows this week')}</h2>{#if dj}<a href="/community/radio/desk">🎧 {t('DJ desk')}</a>{/if}</header>
	{#if days.length}
		<div class="rw-days">
			{#each days as day (day.key)}
				<div>
					<h3>{title(day.key)}</h3>
					<ul>
						{#each day.shows as show (`${show.id}:${show.startsAt}`)}
							<li class={onNow(show) ? 'is-on' : ''} style:background-image={show.image ? `linear-gradient(90deg, rgba(18, 12, 34, 0.94) 35%, rgba(18, 12, 34, 0.55)), url(${JSON.stringify(show.image)})` : undefined}>
								<time datetime={show.startsAt}>{formatClock(show.startsAt, locale)} – {formatClock(show.endsAt, locale)}{#if onNow(show)}<b>{t('Live')}</b>{/if}</time>
								<strong>{show.title}</strong>
								{#if show.description}<p>{show.description}</p>{/if}
								{#if show.dj}<span class="rw-dj">{#if show.look}<img src={`${imager}${encodeURI(show.look)}&direction=2&head_direction=3&headonly=1&size=s`} alt="" loading="lazy" />{/if}DJ {show.dj}</span>{/if}
							</li>
						{/each}
					</ul>
				</div>
			{/each}
		</div>
	{:else}
		<p>{t('No shows planned this week.')}</p>
	{/if}
</section>

<style>
	.rw {
		padding: 16px;
		border-radius: 14px;
		background: #120c22;
		color: #fff;
		font-size: 14px;
		line-height: 1.35;
		text-align: left;
	}
	header {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
		margin-bottom: 12px;
	}
	h2,
	h3 {
		margin: 0;
		color: #fff;
		font-weight: 700;
	}
	h2 {
		font-size: 20px;
	}
	h3 {
		margin-bottom: 8px;
		font-size: 14px;
	}
	h3::first-letter {
		text-transform: uppercase;
	}
	header a {
		padding: 8px 14px;
		border-radius: 10px;
		background: #fff;
		color: #0b0716 !important;
		font-weight: 700;
		text-decoration: none;
	}
	.rw-days {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 230px), 1fr));
		gap: 16px;
	}
	ul {
		display: grid;
		gap: 8px;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		padding: 11px 12px;
		border-radius: 10px;
		background: #221a38 center / cover;
		overflow-wrap: anywhere;
	}
	li.is-on {
		box-shadow: inset 0 0 0 2px #ff4d85;
	}
	time {
		display: flex;
		align-items: center;
		justify-content: space-between;
		color: #d9d2e8;
		font-size: 12px;
	}
	time b {
		padding: 0 8px;
		border-radius: 999px;
		background: #d4144f;
		color: #fff;
	}
	strong {
		display: block;
		font-size: 15px;
	}
	p {
		margin: 2px 0 0;
		color: #d9d2e8;
	}
	.rw-dj {
		display: flex;
		align-items: center;
		gap: 6px;
		margin-top: 4px;
		font-weight: 600;
	}
	.rw-dj img {
		width: 27px;
		height: 30px;
		object-fit: contain;
		image-rendering: pixelated;
	}
</style>
