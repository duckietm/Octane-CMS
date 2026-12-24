<script lang="ts">
	import { formatClock, intlOptions } from '#lib/datetime.ts';
	import ContentCard from '#theme/components/ContentCard.svelte';
	import EventCalendar from '../components/EventCalendar.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import { enhance } from '$app/forms';
	import type { SubmitFunction } from '$app/forms';
	import { eventCategory, ROOM_EVENT } from '#lib/events.ts';
	import type { EventsData } from '#lib/theme.ts';

	/**
	 * The event calendar (housekeeping: Community → Events): the events of a month with "Enter room" and "Remind me",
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

<div class="col-span-12 flex flex-col gap-4 lg:col-span-8">
	<ContentCard icon="chat-icon" title={t('Event calendar')} subtitle={monthTitle}>
		<EventCalendar year={data.month.year} month={data.month.month} events={all} locale={data.locale} previous={data.month.previous} next={data.month.next} {t} bind:selected />
		{#if selected}
			<p class="flex flex-wrap items-center justify-between gap-2 text-sm font-semibold dark:text-gray-200">
				<span>{date(`${selected}T12:00:00`, { weekday: 'long', day: 'numeric', month: 'long' })}</span>
				<button type="button" class="underline" onclick={() => (selected = null)}>{t('Show the whole month')}</button>
			</p>
		{/if}
		{#if remindError}<p class="rounded border border-red-400 bg-red-100 p-2 text-sm font-semibold text-red-800" role="alert">{remindError}</p>{/if}
		<ul class="flex flex-col gap-2 dark:text-gray-200">
			{#each shown as event (event.id)}
				{const kind = $derived(eventCategory(event.category, t))}
				<li id={`event-${event.id}`} class="flex flex-wrap items-center gap-3 rounded border border-current/20 p-3" style:border-left={`4px solid ${kind.color}`}>
					{#if event.image}<img src={event.image} alt="" class="h-16 w-24 rounded object-cover" />{/if}
					<span class="min-w-0 flex-1 basis-48">
						<span class="text-xs font-semibold uppercase opacity-70">{kind.icon} {event.gameCategory ?? kind.label}{#if event.category === ROOM_EVENT}{' · '}{t('Player event')}{/if}</span>
						<strong class="block">{event.title}</strong>
						<span class="block text-sm opacity-85">
							{date(event.startsAt, { weekday: 'long', day: 'numeric', month: 'long' })} · {time(event.startsAt)}{#if event.endsAt}{' – '}{time(event.endsAt)}{/if}{#if event.host}{' · '}{t('Hosted by :name', { name: event.host })}{/if}{#if event.users}{' · '}{t(':count in the room', { count: event.users })}{/if}
						</span>
						{#if event.description}<span class="mt-1 block text-sm opacity-85">{event.description}</span>{/if}
					</span>
					{#if data.user && future(event)}
						<form method="POST" action="?/remind" {@attach enhance(remind)}>
							<input type="hidden" name="event" value={event.id} />
							<button type="submit" class={['rounded border-2 px-3 py-2 text-sm font-semibold', reminded.has(event.id) ? 'border-[var(--atom-accent,#eeb425)] bg-[var(--atom-accent,#eeb425)] !text-gray-900' : 'border-current/40']} aria-pressed={reminded.has(event.id)}>
								{reminded.has(event.id) ? `🔔 ${t('Reminder on')}` : `🔔 ${t('Remind me')}`}
							</button>
						</form>
					{/if}
					{#if event.roomId}<a href={`/game/nitro?room=${event.roomId}`} target="hotel-client" class="rounded bg-[var(--atom-accent,#eeb425)] px-3 py-2 text-sm font-semibold !text-gray-900">{t('Enter room')}</a>{/if}
				</li>
			{:else}
				<li class="opacity-85 dark:text-gray-300">{t('No events planned this month')}</li>
			{/each}
		</ul>
	</ContentCard>
</div>

<div class="col-span-12 flex flex-col gap-4 lg:col-span-4">
	<ContentCard icon="chat-icon" title={t('Coming up')}>
		<ul class="flex flex-col gap-2 dark:text-gray-200">
			{#each data.upcoming as event (event.id)}
				<li>
					<a href={`/community/events?month=${event.startsAt.slice(0, 7)}#event-${event.id}`} class="block !text-inherit">
						<span class="text-xs opacity-70">{date(event.startsAt, { day: 'numeric', month: 'short' })} · {time(event.startsAt)}</span>
						<strong class="block">{event.title}</strong>
					</a>
				</li>
			{:else}
				<li class="opacity-85 dark:text-gray-300">{t('No events planned yet.')}</li>
			{/each}
		</ul>
	</ContentCard>

	{#if data.rooms.length}
		<ContentCard icon="chat-icon" title={t('Live in rooms')} subtitle={t('Events players run now')}>
			<ul class="flex flex-col gap-2 dark:text-gray-200">
				{#each data.rooms.slice(0, 6) as room (room.roomId)}
					<li>
						<a href={`/game/nitro?room=${room.roomId}`} target="hotel-client" class="flex items-center justify-between gap-2 !text-inherit">
							<span class="min-w-0">
								<span class="block text-xs opacity-70">{room.category ?? t('Player event')} · {t('until :time', { time: time(room.endsAt) })}</span>
								<strong class="block truncate">{room.title}</strong>
								<span class="block truncate text-xs opacity-70">{room.roomName}{#if room.owner}{' · '}{room.owner}{/if}</span>
							</span>
							<span class="shrink-0 rounded bg-[var(--atom-accent,#eeb425)] px-2 py-1 text-xs font-bold text-gray-900">{room.users} 👤</span>
						</a>
					</li>
				{/each}
			</ul>
		</ContentCard>
	{/if}

	{#if data.campaign}
		{const campaign = $derived(data.campaign)}
		<ContentCard icon="chat-icon" title={t('Calendar in the hotel')} subtitle={campaign.name}>
			{#if campaign.image}<img src={campaign.image} alt="" class="rounded" />{/if}
			<p class="text-sm opacity-85">{t('Open a door every day in the hotel for a gift. Day :day of :days.', { day: campaign.today, days: campaign.days })}</p>
			<div class="grid grid-cols-7 gap-1">
				{#each Array.from({ length: campaign.days }, (_, index) => index + 1) as day (day)}
					<span
						class={['grid h-8 place-items-center rounded border text-xs font-semibold', campaign.opened.includes(day) ? 'border-[var(--atom-accent,#eeb425)] bg-[var(--atom-accent,#eeb425)] text-gray-900' : 'border-current/25', day > campaign.today && 'opacity-40', day === campaign.today && 'ring-2 ring-[var(--atom-accent,#eeb425)]']}
						>{campaign.opened.includes(day) ? '✓' : day}</span
					>
				{/each}
			</div>
		</ContentCard>
	{/if}
</div>
