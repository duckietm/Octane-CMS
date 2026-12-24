<script lang="ts">
	import { formatClock, intlOptions } from '#lib/datetime.ts';
	import EventCalendar from '../../Atom-Theme/components/EventCalendar.svelte';
	import Panel from '../components/Panel.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import { enhance } from '$app/forms';
	import type { SubmitFunction } from '$app/forms';
	import { eventCategory, ROOM_EVENT } from '#lib/events.ts';
	import type { EventsData } from '#lib/theme.ts';

	/**
	 * habbo-origins' event calendar, in Origins boxes. As Atom-Theme's: the event calendar (housekeeping: Community → Events): the events of a month with "Enter room" and "Remind me",
	 * the room events players run in the game now, what is next, and the campaign calendar running in the game with the
	 * days this player opened. Text takes the card's colour.
	 */
	let { data }: { data: EventsData } = $props();
	const translate = useTranslator();
	const t = $derived(translate());

	// Written-out dates in the visitor's language; times in the hotel's time format (Website settings).
	const date = (iso: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(data.locale, intlOptions(options)).format(new Date(iso));
	const time = (iso: string) => formatClock(iso, data.locale);
	/** The day chosen in the calendar ("YYYY-MM-DD"): the list then shows only the events running on it. */
	let selected = $state<string | null>(null);
	const dayOf = (iso: string) => {
		const d = new Date(iso);
		return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
	};
	type Room = (typeof data.rooms)[number];
	type Listed = (typeof data.events)[number] & { gameCategory?: string | null; users?: number };
	/** The month's events with the room events players run now (as their own kind; ids below 0 so they never clash). */
	const all = $derived<Listed[]>(
		[
			...data.events,
			...data.rooms
				.filter((room: Room) => room.startsAt.slice(0, 7) <= data.month.key && data.month.key <= room.endsAt.slice(0, 7))
				.map((room: Room) => ({ id: -room.roomId, title: room.title, description: room.description, category: ROOM_EVENT, image: null, roomId: room.roomId, host: room.owner, startsAt: room.startsAt, endsAt: room.endsAt, gameCategory: room.category, users: room.users }))
		].sort((a, b) => a.startsAt.localeCompare(b.startsAt))
	);
	const onDay = (event: Listed, key: string) => dayOf(event.startsAt) <= key && key <= dayOf(event.endsAt ?? event.startsAt);
	const shown = $derived(selected ? all.filter((event) => onDay(event, selected!)) : all);
	const reminded = $derived(new Set(data.reminders));
	/** A reminder that could not be set (the event started meanwhile, too many): shown above the list. */
	let remindError = $state('');
	const remind: SubmitFunction = () => async ({ result, update }) => {
		remindError = result.type === 'failure' ? String(result.data?.error ?? '') : '';
		await update({ reset: false, invalidateAll: true });
	};
	const future = (event: Listed) => event.id > 0 && new Date(event.startsAt).getTime() > Date.now();
	// A new month starts with the whole month again.
	$effect(() => {
		void data.month.key;
		selected = null;
	});
	const monthTitle = $derived(new Intl.DateTimeFormat(data.locale, { month: 'long', year: 'numeric' }).format(new Date(data.month.year, data.month.month - 1, 1)));
</script>

<svelte:head><title>{t('Event calendar')} - {data.site.hotelName}</title></svelte:head>

<div class="ho-community ho-split">
	<div class="ho-split-main">
		<h1 class="ho-title ho-title-big">{t('Event calendar')}</h1>
		<p class="ho-lead">{monthTitle}</p>
		<div class="ho-calendar">
			<EventCalendar year={data.month.year} month={data.month.month} events={all} locale={data.locale} previous={data.month.previous} next={data.month.next} {t} bind:selected />
		</div>
		{#if selected}
			<p class="ho-events-day">
				<b>{date(`${selected}T12:00:00`, { weekday: 'long', day: 'numeric', month: 'long' })}</b>
				<button type="button" class="ho-shop-gift" onclick={() => (selected = null)}>{t('Show the whole month')}</button>
			</p>
		{/if}
		{#if remindError}<p class="ho-notice ho-notice-error" role="alert">{remindError}</p>{/if}
		{#if shown.length === 0}
			<p class="ho-shop-empty">{t('No events planned this month')}</p>
		{:else}
			<ul class="ho-events">
				{#each shown as event (event.id)}
					{const kind = $derived(eventCategory(event.category, t))}
					<li id={`event-${event.id}`} class="ho-event" style:--ho-event-colour={kind.color}>
						<span class="ho-me-date">
							<b>{date(event.startsAt, { day: 'numeric' })}</b>
							<small>{date(event.startsAt, { month: 'short' })}</small>
						</span>
						{#if event.image}<img src={event.image} alt="" class="ho-event-image" />{/if}
						<span class="ho-event-text">
							<small class="ho-event-kind">{kind.icon} {event.gameCategory ?? kind.label}{#if event.category === ROOM_EVENT}{' · '}{t('Player event')}{/if}</small>
							<b>{event.title}</b>
							<small>
								{date(event.startsAt, { weekday: 'long' })} · {time(event.startsAt)}{#if event.endsAt}{' – '}{time(event.endsAt)}{/if}{#if event.host}{' · '}{t('Hosted by :name', { name: event.host })}{/if}{#if event.users}{' · '}{t(':count in the room', { count: event.users })}{/if}
							</small>
							{#if event.description}<span>{event.description}</span>{/if}
						</span>
						<span class="ho-me-actions">
							{#if data.user && future(event)}
								<form method="POST" action="?/remind" {@attach enhance(remind)}>
									<input type="hidden" name="event" value={event.id} />
									<button type="submit" class="ho-button" aria-pressed={reminded.has(event.id)}>🔔 {reminded.has(event.id) ? t('Reminder on') : t('Remind me')}</button>
								</form>
							{/if}
							{#if event.roomId}<a href={`/game/nitro?room=${event.roomId}`} target="hotel-client" data-sveltekit-reload class="ho-button ho-button-green">{t('Enter room')}</a>{/if}
						</span>
					</li>
				{/each}
			</ul>
		{/if}
	</div>

	<aside class="ho-split-side">
		<Panel title={t('Coming up')} tone="steel">
			<ul class="ho-list">
				{#each data.upcoming as event (event.id)}
					<li>
						<a href={`/community/events?month=${event.startsAt.slice(0, 7)}#event-${event.id}`}>
							<small>{date(event.startsAt, { day: 'numeric', month: 'short' })} · {time(event.startsAt)}</small>
							<b>{event.title}</b>
						</a>
					</li>
				{:else}
					<li>{t('No events planned yet.')}</li>
				{/each}
			</ul>
		</Panel>

		{#if data.rooms.length}
			<Panel title={t('Live in rooms')} subtitle={t('Events players run now')}>
				<ul class="ho-list">
					{#each data.rooms.slice(0, 6) as room (room.roomId)}
						<li>
							<a href={`/game/nitro?room=${room.roomId}`} target="hotel-client" data-sveltekit-reload class="ho-list-row">
								<span>
									<small>{room.category ?? t('Player event')} · {t('until :time', { time: time(room.endsAt) })}</small>
									<b>{room.title}</b>
									<small>{room.roomName}{#if room.owner}{' · '}{room.owner}{/if}</small>
								</span>
								<span class="ho-room-count ho-room-busy">{room.users} 👤</span>
							</a>
						</li>
					{/each}
				</ul>
			</Panel>
		{/if}

		{#if data.campaign}
			{const campaign = $derived(data.campaign)}
			<Panel title={t('Calendar in the hotel')} subtitle={campaign.name}>
				{#if campaign.image}<img src={campaign.image} alt="" class="ho-campaign-image" />{/if}
				<p class="ho-muted">{t('Open a door every day in the hotel for a gift. Day :day of :days.', { day: campaign.today, days: campaign.days })}</p>
				<div class="ho-doors">
					{#each Array.from({ length: campaign.days }, (_, index) => index + 1) as day (day)}
						<span class={[campaign.opened.includes(day) && 'ho-door-open', day > campaign.today && 'ho-door-later', day === campaign.today && 'ho-door-today']}>{campaign.opened.includes(day) ? '✓' : day}</span>
					{/each}
				</div>
			</Panel>
		{/if}
	</aside>
</div>
