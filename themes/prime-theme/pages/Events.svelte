<script lang="ts">
	import { formatClock, intlOptions } from '#lib/datetime.ts';
	import { useTranslator } from '#lib/i18n.ts';
	import { eventCategory } from '#lib/events.ts';
	import type { EventsData } from '#lib/theme.ts';
	import { backgroundImage } from '../components/prime';

	/**
	 * The event calendar in the Prime look: the month with its events, the events of that month as cards, and beside
	 * them what is next and the campaign calendar running in the game (with the days this player opened). The events
	 * are kept in the housekeeping (Community → Events); the campaign in Emulator → Campaign calendar.
	 */
	let { data }: { data: EventsData } = $props();

	const translate = useTranslator();
	const t = $derived(translate());
	const hotel = $derived(data.site.hotelName);

	// Written-out dates in the visitor's language; times in the hotel's time format (Website settings).
	const date = (iso: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(data.locale, intlOptions(options)).format(new Date(iso));
	const time = (iso: string) => formatClock(iso, data.locale);
	const dayKey = (value: Date) => `${value.getFullYear()}-${value.getMonth()}-${value.getDate()}`;
	const monthTitle = $derived(new Intl.DateTimeFormat(data.locale, { month: 'long', year: 'numeric' }).format(new Date(data.month.year, data.month.month - 1, 1)));

	/** The month as weeks of seven days (Monday first), with the events of each day. */
	const weeks = $derived.by(() => {
		const first = new Date(data.month.year, data.month.month - 1, 1);
		const offset = (first.getDay() + 6) % 7;
		const start = new Date(first.getFullYear(), first.getMonth(), 1 - offset);
		const byDay = new Map<string, typeof data.events>();
		for (const event of data.events) {
			const day = new Date(event.startsAt);
			const key = dayKey(day);
			byDay.set(key, [...(byDay.get(key) ?? []), event]);
		}
		const today = dayKey(new Date());
		const days = Array.from({ length: Math.ceil((offset + new Date(data.month.year, data.month.month, 0).getDate()) / 7) * 7 }, (_, index) => {
			const day = new Date(start.getFullYear(), start.getMonth(), start.getDate() + index);
			return { day, inMonth: day.getMonth() === first.getMonth(), today: dayKey(day) === today, events: byDay.get(dayKey(day)) ?? [] };
		});
		return Array.from({ length: days.length / 7 }, (_, week) => days.slice(week * 7, week * 7 + 7));
	});
	const weekdays = $derived(Array.from({ length: 7 }, (_, index) => new Intl.DateTimeFormat(data.locale, { weekday: 'short' }).format(new Date(2024, 0, 1 + index))));
	const roomHref = (roomId: number) => `/game/nitro?room=${roomId}`;
	const running = (event: (typeof data.events)[number]) => {
		const now = Date.now();
		const start = new Date(event.startsAt).getTime();
		const end = event.endsAt ? new Date(event.endsAt).getTime() : start + 3 * 3_600_000;
		return start <= now && now < end;
	};
</script>

<svelte:head><title>{t('Event calendar')} - {hotel}</title></svelte:head>

<section class="hp-events hp-prime-page">
	<header class="hp-events__hero">
		<div>
			<span class="hp-events__kicker"><i></i> {t(':hotel Event calendar', { hotel })}</span>
			<h1>{t('Events in the hotel')}</h1>
			<p>{t('Parties, competitions and official events: see what is coming and jump straight into the room.')}</p>
		</div>
		{#if data.upcoming[0]}
			{@const next = data.upcoming[0]}
			{@const kind = eventCategory(next.category, t)}
			<aside class="hp-events__next" style:--event-color={kind.color}>
				<span>{running(next) ? t('Happening now') : t('Next event')}</span>
				<strong>{next.title}</strong>
				<em>{date(next.startsAt, { weekday: 'long', day: 'numeric', month: 'long' })} · {time(next.startsAt)}</em>
				{#if next.roomId}<a class="hp-events__enter" href={roomHref(next.roomId)} target="hotel-client">{t('Enter room')} →</a>{/if}
			</aside>
		{/if}
	</header>

	<div class="hp-events__layout">
		<div class="hp-events__main">
			<section class="hp-events__card">
				<div class="hp-events__month">
					<a href={`/community/events?month=${data.month.previous}`} aria-label={t('Previous month')}>←</a>
					<h2>{monthTitle}</h2>
					<a href={`/community/events?month=${data.month.next}`} aria-label={t('Next month')}>→</a>
				</div>
				<div class="hp-events__grid" role="grid" aria-label={monthTitle}>
					{#each weekdays as weekday (weekday)}<span class="hp-events__weekday">{weekday}</span>{/each}
					{#each weeks as week, index (index)}
						{#each week as cell (cell.day.getTime())}
							<div class={['hp-events__day', !cell.inMonth && 'is-outside', cell.today && 'is-today', cell.events.length && 'has-events']}>
								<b>{cell.day.getDate()}</b>
								{#each cell.events.slice(0, 2) as event (event.id)}
									<a href={`#event-${event.id}`} style:--event-color={eventCategory(event.category, t).color} title={event.title}>{time(event.startsAt)} {event.title}</a>
								{/each}
								{#if cell.events.length > 2}<small>+{cell.events.length - 2}</small>{/if}
							</div>
						{/each}
					{/each}
				</div>
			</section>

			<section class="hp-events__list" aria-label={t('Events this month')}>
				{#each data.events as event (event.id)}
					{@const kind = eventCategory(event.category, t)}
					<article id={`event-${event.id}`} class="hp-events__event" style:--event-color={kind.color}>
						<div class="hp-events__picture" style:background-image={event.image ? backgroundImage(event.image) : undefined}>
							<span>{kind.icon}</span>
						</div>
						<div class="hp-events__body">
							<div class="hp-events__meta">
								<b>{kind.label}</b>
								{#if running(event)}<b class="is-live">{t('Happening now')}</b>{/if}
							</div>
							<h3>{event.title}</h3>
							<p class="hp-events__when">
								{date(event.startsAt, { weekday: 'long', day: 'numeric', month: 'long' })} · {time(event.startsAt)}{#if event.endsAt}{' – '}{time(event.endsAt)}{/if}
								{#if event.host} · {t('Hosted by :name', { name: event.host })}{/if}
							</p>
							{#if event.description}<p>{event.description}</p>{/if}
						</div>
						{#if event.roomId}<a class="hp-events__enter" href={roomHref(event.roomId)} target="hotel-client">{t('Enter room')} →</a>{/if}
					</article>
				{:else}
					<div class="hp-events__empty">
						<strong>{t('No events planned this month')}</strong>
						<p>{t('New events appear here as soon as the team plans them.')}</p>
					</div>
				{/each}
			</section>
		</div>

		<aside class="hp-events__side">
			<section class="hp-events__card">
				<h2 class="hp-events__side-title">{t('Coming up')}</h2>
				{#each data.upcoming as event (event.id)}
					{@const kind = eventCategory(event.category, t)}
					<a class="hp-events__upcoming" href={`/community/events?month=${event.startsAt.slice(0, 7)}#event-${event.id}`} style:--event-color={kind.color}>
						<span class="hp-events__date"><strong>{date(event.startsAt, { day: 'numeric' })}</strong><small>{date(event.startsAt, { month: 'short' })}</small></span>
						<span><small>{kind.label} · {time(event.startsAt)}</small><strong>{event.title}</strong></span>
					</a>
				{:else}
					<p class="hp-events__muted">{t('No events planned yet.')}</p>
				{/each}
			</section>

			{#if data.campaign}
				{@const campaign = data.campaign}
				<section class="hp-events__card hp-events__campaign">
					<h2 class="hp-events__side-title">{t('Calendar in the hotel')}</h2>
					{#if campaign.image}<img src={campaign.image} alt="" />{/if}
					<strong>{campaign.name}</strong>
					<p class="hp-events__muted">{t('Open a door every day in the hotel for a gift. Day :day of :days.', { day: campaign.today, days: campaign.days })}</p>
					<div class="hp-events__doors">
						{#each Array.from({ length: campaign.days }, (_, index) => index + 1) as day (day)}
							<span
								class={[campaign.opened.includes(day) && 'is-opened', day === campaign.today && 'is-today', day > campaign.today && 'is-locked']}
								title={campaign.opened.includes(day) ? t('Opened') : day > campaign.today ? t('Not yet') : t('Still to open')}>{campaign.opened.includes(day) ? '✓' : day}</span
							>
						{/each}
					</div>
					{#if data.user}
						<a class="hp-events__enter" href="/game/nitro" target="hotel-client">{campaign.opened.includes(campaign.today) ? t('Enter hotel') : t("Open today's door")} →</a>
					{/if}
				</section>
			{/if}
		</aside>
	</div>
</section>

<style>
	.hp-events {
		width: min(1320px, calc(100% - 48px));
		margin: 0 auto;
		padding: 118px 0 72px;
		color: #eef6ef;
	}

	.hp-events__hero {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 360px;
		gap: 24px;
		align-items: stretch;
		margin-bottom: 24px;
	}

	.hp-events__hero > div,
	.hp-events__card,
	.hp-events__next,
	.hp-events__event,
	.hp-events__empty {
		border: 1px solid rgba(var(--prime-accent-rgb), 0.14);
		border-radius: 26px;
		background: linear-gradient(180deg, rgba(17, 27, 20, 0.92), rgba(7, 12, 9, 0.9));
		box-shadow: 0 30px 80px rgba(0, 0, 0, 0.3);
	}

	.hp-events__hero > div {
		padding: 38px 42px;
	}

	.hp-events__kicker {
		display: inline-flex;
		align-items: center;
		gap: 9px;
		color: var(--prime-accent-hover);
		font-size: 11px;
		font-weight: 950;
		letter-spacing: 0.1em;
		text-transform: uppercase;
	}

	.hp-events__kicker i {
		width: 8px;
		height: 8px;
		border-radius: 50%;
		background: var(--prime-accent);
		box-shadow: 0 0 18px rgba(var(--prime-accent-rgb), 0.7);
	}

	.hp-events h1 {
		margin: 12px 0 10px;
		color: #fff;
		font-size: clamp(40px, 5vw, 66px);
		font-weight: 950;
		line-height: 0.95;
		letter-spacing: -0.05em;
	}

	.hp-events__hero p {
		max-width: 640px;
		margin: 0;
		color: #bac7bc;
		font-size: 16px;
		line-height: 1.6;
	}

	.hp-events__next {
		display: grid;
		align-content: center;
		gap: 6px;
		padding: 26px;
		border-color: color-mix(in srgb, var(--event-color) 45%, transparent);
	}

	.hp-events__next > span,
	.hp-events__side-title {
		margin: 0;
		color: var(--prime-accent-hover);
		font-size: 11px;
		font-weight: 950;
		letter-spacing: 0.08em;
		text-transform: uppercase;
	}

	.hp-events__next strong {
		color: #fff;
		font-size: 24px;
		font-weight: 950;
		line-height: 1.1;
	}

	.hp-events__next em {
		color: #bac7bc;
		font-style: normal;
		font-weight: 750;
	}

	.hp-events__enter {
		justify-self: start;
		margin-top: 8px;
		padding: 10px 16px;
		border-radius: 13px;
		background: linear-gradient(135deg, var(--prime-accent-hover), var(--prime-accent));
		color: #071007;
		font-size: 12px;
		font-weight: 950;
		text-decoration: none;
		text-transform: uppercase;
		white-space: nowrap;
	}

	.hp-events__layout {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 360px;
		gap: 24px;
		align-items: start;
	}

	.hp-events__main,
	.hp-events__side {
		display: grid;
		gap: 24px;
		min-width: 0;
	}

	.hp-events__card {
		padding: 24px;
	}

	.hp-events__month {
		display: flex;
		align-items: center;
		justify-content: space-between;
		margin-bottom: 16px;
	}

	.hp-events__month h2 {
		margin: 0;
		color: #fff;
		font-size: 24px;
		font-weight: 950;
		text-transform: capitalize;
	}

	.hp-events__month a {
		display: grid;
		place-items: center;
		width: 40px;
		height: 40px;
		border: 1px solid rgba(255, 255, 255, 0.1);
		border-radius: 12px;
		background: rgba(255, 255, 255, 0.05);
		color: #fff;
		font-weight: 950;
		text-decoration: none;
	}

	.hp-events__grid {
		display: grid;
		grid-template-columns: repeat(7, minmax(0, 1fr));
		gap: 6px;
	}

	.hp-events__weekday {
		padding: 4px 6px;
		color: #849187;
		font-size: 11px;
		font-weight: 900;
		text-transform: uppercase;
	}

	.hp-events__day {
		display: grid;
		align-content: start;
		gap: 3px;
		min-height: 92px;
		padding: 7px;
		overflow: hidden;
		border: 1px solid rgba(255, 255, 255, 0.06);
		border-radius: 12px;
		background: rgba(255, 255, 255, 0.025);
	}

	.hp-events__day b {
		color: #cfd9d0;
		font-size: 12px;
	}

	.hp-events__day.is-outside {
		opacity: 0.35;
	}

	.hp-events__day.is-today {
		border-color: rgba(var(--prime-accent-rgb), 0.55);
		box-shadow: inset 0 0 0 1px rgba(var(--prime-accent-rgb), 0.3);
	}

	.hp-events__day.is-today b {
		color: var(--prime-accent-hover);
	}

	.hp-events__day a {
		overflow: hidden;
		padding: 3px 6px;
		border-left: 3px solid var(--event-color);
		border-radius: 6px;
		background: color-mix(in srgb, var(--event-color) 16%, transparent);
		color: #fff;
		font-size: 11px;
		font-weight: 800;
		text-decoration: none;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.hp-events__day small {
		color: #9fb0a1;
		font-size: 10px;
		font-weight: 900;
	}

	.hp-events__list {
		display: grid;
		gap: 14px;
	}

	.hp-events__event {
		display: grid;
		grid-template-columns: 150px minmax(0, 1fr) auto;
		gap: 18px;
		align-items: center;
		padding: 14px;
		scroll-margin-top: 120px;
		border-color: color-mix(in srgb, var(--event-color) 30%, transparent);
	}

	.hp-events__picture {
		display: grid;
		place-items: center;
		height: 110px;
		border-radius: 16px;
		background: color-mix(in srgb, var(--event-color) 18%, #0b120d) center / cover no-repeat;
	}

	.hp-events__picture span {
		color: var(--event-color);
		font-size: 34px;
	}

	.hp-events__picture[style] span {
		display: none;
	}

	.hp-events__meta {
		display: flex;
		gap: 8px;
	}

	.hp-events__meta b {
		padding: 4px 9px;
		border-radius: 999px;
		background: var(--event-color);
		color: #071007;
		font-size: 10px;
		font-weight: 950;
		text-transform: uppercase;
	}

	.hp-events__meta b.is-live {
		background: #ff5c5c;
		color: #fff;
	}

	.hp-events__body h3 {
		margin: 8px 0 4px;
		color: #fff;
		font-size: 21px;
		font-weight: 950;
	}

	.hp-events__body p {
		margin: 4px 0 0;
		color: #bac7bc;
		font-size: 14px;
		line-height: 1.5;
	}

	.hp-events__body .hp-events__when {
		color: #dfe8dd;
		font-weight: 800;
	}

	.hp-events__empty {
		display: grid;
		gap: 6px;
		padding: 26px;
		border-style: dashed;
	}

	.hp-events__empty p,
	.hp-events__muted {
		margin: 0;
		color: #9fb0a1;
		font-size: 13px;
		line-height: 1.5;
	}

	.hp-events__side .hp-events__card {
		display: grid;
		gap: 12px;
	}

	.hp-events__upcoming {
		display: grid;
		grid-template-columns: 52px minmax(0, 1fr);
		gap: 12px;
		align-items: center;
		padding: 10px;
		border-radius: 14px;
		background: rgba(255, 255, 255, 0.035);
		color: #fff;
		text-decoration: none;
	}

	.hp-events__date {
		display: grid;
		place-items: center;
		height: 52px;
		border-radius: 12px;
		background: color-mix(in srgb, var(--event-color) 18%, transparent);
		line-height: 1;
	}

	.hp-events__date strong {
		font-size: 19px;
	}

	.hp-events__date small {
		color: var(--event-color);
		font-size: 10px;
		font-weight: 950;
		text-transform: uppercase;
	}

	.hp-events__upcoming small,
	.hp-events__upcoming strong {
		display: block;
	}

	.hp-events__upcoming > span:last-child small {
		color: #9fb0a1;
		font-size: 11px;
		font-weight: 800;
	}

	.hp-events__campaign img {
		max-width: 100%;
		border-radius: 14px;
	}

	.hp-events__campaign > strong {
		color: #fff;
		font-size: 19px;
	}

	.hp-events__doors {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(36px, 1fr));
		gap: 6px;
	}

	.hp-events__doors span {
		display: grid;
		place-items: center;
		height: 36px;
		border: 1px solid rgba(255, 255, 255, 0.08);
		border-radius: 10px;
		background: rgba(255, 255, 255, 0.045);
		color: #dfe8dd;
		font-size: 12px;
		font-weight: 900;
	}

	.hp-events__doors .is-opened {
		border-color: rgba(var(--prime-accent-rgb), 0.4);
		background: rgba(var(--prime-accent-rgb), 0.16);
		color: var(--prime-accent-hover);
	}

	.hp-events__doors .is-today {
		border-color: var(--prime-accent);
		box-shadow: 0 0 0 2px rgba(var(--prime-accent-rgb), 0.25);
	}

	.hp-events__doors .is-locked {
		opacity: 0.4;
	}

	@media (max-width: 1060px) {
		.hp-events__hero,
		.hp-events__layout {
			grid-template-columns: 1fr;
		}
	}

	@media (max-width: 640px) {
		.hp-events {
			width: min(100% - 24px, 640px);
			padding-top: 98px;
		}

		.hp-events__hero > div {
			padding: 26px;
		}

		.hp-events__day {
			min-height: 54px;
			padding: 4px;
		}

		.hp-events__day a {
			font-size: 0;
			height: 6px;
			padding: 0;
		}

		.hp-events__event {
			grid-template-columns: 1fr;
		}
	}
</style>
