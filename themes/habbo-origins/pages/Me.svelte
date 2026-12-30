<script lang="ts">
	import RadioBooth from '#lib/components/RadioBooth.svelte';
	import Panel from '../components/Panel.svelte';
	import BattlePassCard from '../../Atom-Theme/components/BattlePassCard.svelte';
	import DesignOffer from '../../Atom-Theme/components/DesignOffer.svelte';
	import DiscordWidget from '../../Atom-Theme/components/DiscordWidget.svelte';
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { formatClock, formatDate } from '#lib/datetime.ts';
	import { useTranslator } from '#lib/i18n.ts';
	import type { MeData, MeForm } from '#lib/theme.ts';

	/**
	 * habbo-origins' page for a signed-in player, built as the Origins front page: the framed banner with the player
	 * on it and the green PLAY button, then two columns. Left paper Origins boxes (friends online, next event,
	 * referrals), right the battle pass in a steel-blue box and the news on the torn paper.
	 */
	let { data, form }: { data: MeData; form: MeForm } = $props();
	const translate = useTranslator();
	const t = $derived(translate());
	const user = $derived(data.user!);
	const hotel = $derived(data.site.hotelName);
	const look = $derived(data.themeSettings['habbo-origins'] ?? {});
	const banner = $derived(data.backdrop || look.header_banner || '');
	const canClaim = $derived(data.referrals.needed > 0 && data.referrals.total >= data.referrals.needed);
	const articles = $derived(data.articles.slice(0, 7));
	const day = (iso: string | null | undefined) => (iso ? formatDate(iso, data.locale, { day: 'numeric', month: 'short', year: 'numeric' }) : '');
	/** "Remind me" posts to the event calendar's action; the player stays here and the block updates. */
	const stay = () => async () => {
		await invalidateAll();
	};
	let copied = $state(false);
	const copy = async () => {
		try {
			await navigator.clipboard.writeText(data.referrals.link);
			copied = true;
			setTimeout(() => (copied = false), 2500);
		} catch {}
	};
</script>

<svelte:head><title>{user.username} - {hotel}</title></svelte:head>

<div class="ho-me-banner" style:background-image={banner ? `url(${JSON.stringify(banner)})` : undefined}>
	<a class="ho-me-avatar" href={`/home/${encodeURIComponent(user.username)}`} aria-label={t('My home')}>
		<img src={`${data.site.avatarImager}${user.look}&direction=2&head_direction=3&gesture=sml&action=wav&size=l`} alt="" />
	</a>
	<div class="ho-me-hello">
		<h1 class="ho-title ho-title-big">{t('Welcome back, :username!', { username: user.username })}</h1>
		{#if user.motto}<p>{user.motto}</p>{/if}
	</div>
	<a href="/game/nitro" target="hotel-client" data-sveltekit-reload class="ho-play ho-me-play"><span>{t('Enter :hotel', { hotel })}</span></a>
</div>

<div class="ho-home">
	<div class="ho-sections">
		{#if data.designOffer}<DesignOffer offer={data.designOffer} />{/if}

		<Panel title={t(':count friends online', { count: data.friends.length })}>
			{#if data.friends.length}
				<ul class="ho-me-friends">
					{#each data.friends as friend (friend.username)}
						<li>
							<a href={`/home/${encodeURIComponent(friend.username)}`} title={friend.motto ? `${friend.username}: ${friend.motto}` : friend.username}>
								<img src={`${data.site.avatarImager}${friend.look}&direction=2&head_direction=3&gesture=sml&headonly=1&size=m`} alt="" />
								<span>{friend.username}</span>
							</a>
						</li>
					{/each}
				</ul>
			{:else}
				<p>{t('None of your friends are online right now.')}</p>
			{/if}
		</Panel>

		{#if data.nextEvent !== undefined}
			{const event = $derived(data.nextEvent)}
			<Panel title={event && new Date(event.startsAt).getTime() <= Date.now() ? t('Happening now') : t('Next event')}>
				{#if event}
					<div class="ho-me-event">
						<span class="ho-me-date">
							<b>{formatDate(event.startsAt, data.locale, { day: 'numeric' })}</b>
							<small>{formatDate(event.startsAt, data.locale, { month: 'short' })}</small>
						</span>
						<div>
							<a class="ho-me-event-title" href={`/community/events?month=${event.startsAt.slice(0, 7)}#event-${event.id}`}>{event.title}</a>
							<p class="ho-news-info"><time>{formatClock(event.startsAt, data.locale)}</time>{#if event.host}{' | '}{event.host}{/if}</p>
						</div>
					</div>
					<div class="ho-me-actions">
						{#if new Date(event.startsAt).getTime() > Date.now()}
							<form method="POST" action="/community/events?/remind" {@attach enhance(stay)}>
								<input type="hidden" name="event" value={event.id} />
								<button class="ho-button" aria-pressed={event.reminded}>🔔 {event.reminded ? t('Reminder on') : t('Remind me')}</button>
							</form>
						{/if}
						{#if event.roomId}<a class="ho-button ho-button-green" href={`/game/nitro?room=${event.roomId}`} target="hotel-client" data-sveltekit-reload>{t('Enter room')}</a>{/if}
					</div>
				{:else}
					<p>{t('No events planned yet.')}</p>
				{/if}
				<p><a class="ho-me-more" href="/community/events">{t('Event calendar')} »</a></p>
			</Panel>
		{/if}

		<Panel title={t('User Referrals (%s/%s)').replace('%s', String(data.referrals.total)).replace('%s', String(data.referrals.needed))}>
			<p>{t('Here at :hotel we have added a referral system, allowing you to obtain a bonus for every :needed users that registers through your referral link will allow you to claim a reward of :amount diamonds!', { hotel, needed: data.referrals.needed, amount: data.referrals.reward })}</p>
			<p class="ho-me-small">{t('Boosting referrals by making own accounts will lead to removal of all progress, currency, inventory and a potential ban')}</p>
			{#if data.referrals.link}
				<div class="ho-me-referral">
					<input class="ho-me-input" readonly value={data.referrals.link} aria-label={t('Referral link')} onfocus={(event) => event.currentTarget.select()} />
					<button type="button" class="ho-button ho-button-green" onclick={copy}>{copied ? '✔' : t('Copy code')}</button>
				</div>
			{/if}
			{#if form && 'error' in form}<p class="ho-notice ho-notice-error" role="alert">{form.error}</p>{/if}
			{#if form && 'success' in form}<p class="ho-notice ho-notice-ok" role="status">{form.success}</p>{/if}
			{#if canClaim}
				<form method="POST" action="?/claimReferral" {@attach enhance()}>
					<button class="ho-button ho-button-green ho-me-wide">{t('Claim your referrals reward!')}</button>
				</form>
			{:else}
				<p class="ho-me-small">{t('You need to refer :needed more users, before being able to claim your reward', { needed: Math.max(0, data.referrals.needed - data.referrals.total) })}</p>
			{/if}
			{#if data.referrals.pending > 0}<p class="ho-me-small">{t(':count invited players still have to play :minutes minutes in the hotel before they count.', { count: data.referrals.pending, minutes: data.referrals.minutes })}</p>{/if}
		</Panel>
	</div>

	<div class="ho-me-side">
		{#if data.battlePass !== undefined}<BattlePassCard pass={data.battlePass} locale={data.locale} />{/if}
		{#if data.siteRadio}<RadioBooth {data} />{/if}

		<section class="ho-today" aria-labelledby="ho-today-title" style:--ho-paper-image={`url(${JSON.stringify(look.today_paper || '/themes/habbo-origins/today-paper.png')})`}>
			<h2 id="ho-today-title" class="ho-today-title">{t(':hotel Today', { hotel })}</h2>
			<div class="ho-today-list">
				{#each articles as article (article.id)}
					<article class="ho-article">
						<div>
							{#if article.date}<span class="ho-article-date">{day(article.date)} -</span>{/if}
							<a class="ho-article-title" href={`/community/article/${encodeURIComponent(article.slug)}`}>{article.title}</a>
						</div>
						{#if article.summary}<p>{article.summary}</p>{/if}
					</article>
				{:else}
					<p>{t('There is no news yet.')}</p>
				{/each}
			</div>
		</section>

		{#if data.discordWidgetId}<DiscordWidget widgetId={data.discordWidgetId} />{/if}
	</div>
</div>
