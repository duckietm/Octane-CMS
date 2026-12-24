<script lang="ts">
	import RadioBooth from '#lib/components/RadioBooth.svelte';
	import BattlePassCard from '#theme/components/BattlePassCard.svelte';
	import DesignOffer from '#theme/components/DesignOffer.svelte';
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import ArticleCard from '#theme/components/ArticleCard.svelte';
	import DiscordWidget from '#theme/components/DiscordWidget.svelte';
	import { formatClock, formatDate } from '#lib/datetime.ts';
	import { useTranslator } from '#lib/i18n.ts';
	import type { MeData, MeForm } from '#lib/theme.ts';

	let { data, form }: { data: MeData; form: MeForm } = $props();
	/** "Remind me" posts to the event calendar's action; the player stays here and the card updates. */
	const stay = () => async () => {
		await invalidateAll();
	};
	const t = useTranslator();
	const user = $derived(data.user!);
	const canClaim = $derived(data.referrals.needed > 0 && data.referrals.total >= data.referrals.needed);
	let copied = $state(false);
	let slide = $state(0);

	const copy = async () => {
		try {
			await navigator.clipboard.writeText(data.referrals.link);
			copied = true;
			setTimeout(() => (copied = false), 2500);
		} catch {}
	};

	$effect(() => {
		if (data.articles.length < 2) return;
		const timer = setInterval(() => (slide = (slide + 1) % data.articles.length), 6000);
		return () => clearInterval(timer);
	});
</script>

<svelte:head><title>{user.username} - {data.site.hotelName}</title></svelte:head>

<div class="col-span-12 space-y-3 md:col-span-8 lg:col-span-9">
	<div class="me-backdrop relative flex items-center justify-between overflow-hidden rounded px-10" style:background={data.backdrop ? `rgba(0, 0, 0, 0.3) url(${JSON.stringify(data.backdrop)})` : undefined}>
		<a href={`/home/${encodeURIComponent(user.username)}`} class="drop-shadow absolute -bottom-12 left-0 transition duration-300 ease-in-out hover:scale-105">
			<img style="image-rendering: pixelated" src={`${data.site.avatarImager}${user.look}&direction=2&head_direction=3&gesture=sml&action=wav&size=l`} alt="" />
		</a>
		<div></div>
		<div class="flex flex-col items-end gap-y-2">
			<a href="/game/nitro" target="hotel-client" data-sveltekit-reload class="relative rounded-full bg-white/90 px-6 py-2 text-lg font-semibold text-black transition duration-300 ease-in-out hover:bg-white dark:bg-gray-900 dark:text-white">
				{t()('Go to :hotel', { hotel: data.site.hotelName })}
			</a>
		</div>
	</div>

	<div class="flex flex-col gap-3 rounded border bg-white p-1 shadow-sm lg:flex-row lg:items-center lg:justify-between dark:border-gray-900 dark:bg-gray-800">
		<div class="relative flex items-center justify-center rounded bg-[var(--atom-accent-dark,#e9b124)] px-2 py-2 text-sm font-semibold lg:self-stretch">
			<img src="/assets/images/icons/online-friends.png" alt="" class="mr-2 mb-1 inline-flex max-h-6 max-w-6" />
			<span class="relative text-white">{t()('Online Friends')}</span>
		</div>
		<div class="relative flex flex-1 flex-wrap items-center justify-center gap-2 pl-2 sm:justify-start">
			{#each data.friends as friend (friend.username)}
				<div class="group relative">
					<div
						class="inline-block h-10 w-10 rounded-full border-2 border-gray-300 bg-center bg-no-repeat dark:border-gray-900"
						style="image-rendering: pixelated"
						style:background-image={`url(${JSON.stringify(`${data.site.avatarImager}${friend.look}&direction=2&head_direction=3&gesture=sml&action=wav&headonly=1&size=s`)})`}
						title={friend.username}
					></div>
					<div class="invisible absolute z-10 w-64 rounded-lg border border-gray-200 bg-white text-sm text-gray-500 opacity-0 shadow-xs transition-opacity group-hover:visible group-hover:opacity-100 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-400">
						<div class="rounded-t-lg border-b border-gray-200 bg-gray-100 px-3 py-2 text-center font-semibold text-gray-900 dark:border-gray-600 dark:bg-gray-700 dark:text-white">{friend.username}</div>
						<div class="px-3 py-2"><b class="mr-1">{t()('Motto')}:</b>{friend.motto}</div>
					</div>
				</div>
			{/each}
		</div>
	</div>

	<div class="flex w-full flex-col gap-y-4 rounded-lg border bg-white p-3 dark:border-gray-900 dark:bg-gray-800">
		<div class="flex gap-x-2">
			<div class="friends-icon relative max-h-[50px] min-h-[50px] max-w-[50px] min-w-[50px] rounded-full"></div>
			<div>
				<p class="font-semibold dark:text-gray-200">{t()('User Referrals (%s/%s)').replace('%s', String(data.referrals.total)).replace('%s', String(data.referrals.needed))}</p>
				<p class="dark:text-gray-500">{t()('Referral new users and be rewarded by in-game goods')}</p>
			</div>
		</div>

		<div class="px-2 text-sm dark:text-gray-200">
			{t()('Here at :hotel we have added a referral system, allowing you to obtain a bonus for every :needed users that registers through your referral link will allow you to claim a reward of :amount diamonds!', { hotel: data.site.hotelName, needed: data.referrals.needed, amount: data.referrals.reward })}
			<br /><small class="text-gray-400">{t()('Boosting referrals by making own accounts will lead to removal of all progress, currency, inventory and a potential ban')}</small>

			<div class="mt-2 grid grid-cols-12 gap-2">
				<input readonly value={data.referrals.link} aria-label={t()('Referral link')} class="col-span-12 w-full rounded border-4 border-gray-200 text-sm md:col-span-10 dark:border-gray-700 dark:bg-gray-800" />
				<button type="button" onclick={copy} class="col-span-12 rounded bg-green-600 px-4 py-2 font-semibold text-white hover:bg-green-700 md:col-span-2">{copied ? '✔' : t()('Copy code')}</button>
			</div>

			{#if form && 'error' in form}<p class="mt-2 rounded bg-red-500 p-2 text-white">{form.error}</p>{/if}
			{#if form && 'success' in form}<p class="mt-2 rounded bg-green-600 p-2 text-white">{form.success}</p>{/if}

			{#if canClaim}
				<form method="POST" action="?/claimReferral" {@attach enhance()}>
					<button class="mt-2 w-full rounded bg-green-600 p-2 font-semibold text-white hover:bg-green-700">{t()('Claim your referrals reward!')}</button>
				</form>
			{:else}
				<button disabled class="mt-2 w-full rounded bg-gray-400 p-2 text-white dark:bg-gray-900">
					{t()('You need to refer :needed more users, before being able to claim your reward', { needed: Math.max(0, data.referrals.needed - data.referrals.total) })}
				</button>
			{/if}
			{#if data.referrals.pending > 0}<p class="mt-2 text-xs text-gray-500 dark:text-gray-400">{t()(':count invited players still have to play :minutes minutes in the hotel before they count.', { count: data.referrals.pending, minutes: data.referrals.minutes })}</p>{/if}
		</div>
	</div>
</div>

<div class="col-span-12 space-y-4 md:col-span-4 lg:col-span-3">
	{#if data.designOffer}<DesignOffer offer={data.designOffer} />{/if}
	{#if data.battlePass !== undefined}<BattlePassCard pass={data.battlePass} locale={data.locale} />{/if}
	{#if data.siteRadio}<RadioBooth {data} />{/if}
	{#if data.nextEvent !== undefined}
		{const event = $derived(data.nextEvent)}
		<section class="rounded-lg bg-white p-3 shadow dark:bg-gray-900 dark:text-gray-200">
			<p class="mb-2 text-xs font-bold tracking-wide text-[var(--atom-accent-dark,#c8920b)] uppercase">{event && new Date(event.startsAt).getTime() <= Date.now() ? t()('Happening now') : t()('Next event')}</p>
			{#if event}
				{#if event.image}<img src={event.image} alt="" class="mb-2 h-24 w-full rounded object-cover" />{/if}
				<a href={`/community/events?month=${event.startsAt.slice(0, 7)}#event-${event.id}`} class="flex items-center gap-3 !text-inherit">
					<span class="grid h-12 w-12 shrink-0 place-items-center rounded bg-[var(--atom-accent,#eeb425)] leading-none font-bold text-gray-900">
						<span class="text-lg">{formatDate(event.startsAt, data.locale, { day: 'numeric' })}</span>
						<span class="text-[10px] uppercase">{formatDate(event.startsAt, data.locale, { month: 'short' })}</span>
					</span>
					<span class="min-w-0">
						<strong class="block truncate">{event.title}</strong>
						<span class="block text-xs text-gray-500 dark:text-gray-400">{formatClock(event.startsAt, data.locale)}{#if event.host}{' · '}{event.host}{/if}</span>
					</span>
				</a>
				<div class="mt-3 grid gap-2">
					{#if new Date(event.startsAt).getTime() > Date.now()}
						<form method="POST" action="/community/events?/remind" {@attach enhance(stay)}>
							<input type="hidden" name="event" value={event.id} />
							<button class={['w-full rounded px-2 py-1.5 text-sm font-semibold', event.reminded ? 'bg-[var(--atom-accent,#eeb425)] text-gray-900' : 'bg-gray-200 text-gray-800 dark:bg-gray-700 dark:text-gray-100']} aria-pressed={event.reminded}>🔔 {event.reminded ? t()('Reminder on') : t()('Remind me')}</button>
						</form>
					{/if}
					{#if event.roomId}<a href={`/game/nitro?room=${event.roomId}`} target="hotel-client" class="rounded bg-green-600 px-2 py-1.5 text-center text-sm font-semibold !text-white hover:bg-green-700">{t()('Enter room')}</a>{/if}
				</div>
			{:else}
				<p class="text-sm text-gray-500 dark:text-gray-400">{t()('No events planned yet.')}</p>
			{/if}
			<a href="/community/events" class="mt-2 block text-right text-sm font-semibold !text-[var(--atom-accent-dark,#c8920b)]">{t()('Event calendar')} →</a>
		</section>
	{/if}

	{#if data.articles.length > 0}
		<div class="relative">
			<ArticleCard article={data.articles[slide] ?? data.articles[0]} imager={data.site.avatarImager} hotelName={data.site.hotelName} />
			{#if data.articles.length > 1}
				<div class="mt-2 flex justify-center gap-1">
					{#each data.articles as article, index (article.id)}
						<button type="button" class={['h-2 w-2 rounded-full', index === slide ? 'bg-[var(--atom-accent,#eeb425)]' : 'bg-gray-300']} aria-label={article.title} onclick={() => (slide = index)}></button>
					{/each}
				</div>
			{/if}
		</div>
	{/if}

	{#if data.discordWidgetId}<DiscordWidget widgetId={data.discordWidgetId} />{/if}
</div>
