<script lang="ts">
	import RadioBooth from '#lib/components/RadioBooth.svelte';
	import BattlePassCard from '#theme/components/BattlePassCard.svelte';
	import DesignOffer from '#theme/components/DesignOffer.svelte';
	import { formatClock, formatDate } from '#lib/datetime.ts';
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import PlayingBox from '#theme/components/PlayingBox.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { MeData, MeForm } from '#lib/theme.ts';

	/**
	 * The player's start page after logging in, as the official one: the latest news in columns (picture, title, date
	 * and categories, summary) and "More news"; beside it the online friends, the referral reward and the safety and
	 * parents' boxes.
	 */
	let { data, form }: { data: MeData; form: MeForm } = $props();
	/** "Remind me" posts to the event calendar's action; the player stays here and the card updates. */
	const stay = () => async () => {
		await invalidateAll();
	};
	const t = useTranslator();
	const hotel = $derived(data.site.hotelName);
	const user = $derived(data.user!);
	type Article = { id: number; slug: string; title: string; image: string; summary: string; date: string | null; tags: { id: number; name: string }[] };
	const articles = $derived(data.articles as Article[]);
	const canClaim = $derived(data.referrals.needed > 0 && data.referrals.total >= data.referrals.needed);
	let copied = $state(false);

	const href = (slug: string) => `/community/article/${encodeURIComponent(slug)}`;
	const image = (file: string) => (file ? `url(${JSON.stringify(`/storage/${file}`)})` : undefined);
	const day = (iso: string | null) => (iso ? formatDate(new Date(iso), data.locale, { year: 'numeric', month: 'short', day: 'numeric' }) : '');
	const head = (look: string) => `${data.site.avatarImager}${look}&headonly=1&direction=2&head_direction=2&gesture=sml`;
	const copy = async () => {
		try {
			await navigator.clipboard.writeText(data.referrals.link);
			copied = true;
			setTimeout(() => (copied = false), 2500);
		} catch {
			// No clipboard (http, old browser): the link stays selectable in its field.
		}
	};
</script>

<svelte:head><title>{user.username} - {hotel}</title></svelte:head>

<nav class="hb-tabs hb-condensed col-span-12" aria-label={t()('Home')}>
	<a href="/user/me" aria-current="page">{t()("What's new")}</a>
	<a href={`/home/${encodeURIComponent(user.username)}`}>{t()('My Home')}</a>
	<a href="/user/settings/account">{t()('Settings')}</a>
</nav>

<div class="hb-home hb-home-flat">
	<section class="min-w-0">
		<h1 class="hb-title hb-condensed mb-5">{t()('Latest news')}</h1>
		<ul class="hb-me-news">
			{#each articles as article (article.id)}
				<li>
					<a href={href(article.slug)} class="hb-me-banner" style:background-image={image(article.image)} aria-label={article.title}></a>
					<h2 class="hb-condensed"><a href={href(article.slug)}>{article.title}</a></h2>
					<p class="hb-meta">
						{day(article.date)}{#if article.tags.length}<span>&nbsp;|&nbsp;</span>{#each article.tags as tag, index (tag.id)}<a href={`/community/articles?tag=${tag.id}`}><b>{tag.name}</b></a>{index < article.tags.length - 1 ? ', ' : ''}{/each}{/if}
					</p>
					{#if article.summary}<p class="hb-summary line-clamp-3">{article.summary}</p>{/if}
				</li>
			{:else}
				<li class="hb-empty">{t()('There is currently no articles')}</li>
			{/each}
		</ul>
		<div class="hb-more hb-condensed"><a href="/community/articles">{t()('More news')}</a></div>
	</section>

	<aside class="flex flex-col gap-6">
		{#if data.designOffer}<DesignOffer offer={data.designOffer} />{/if}
		{#if data.battlePass !== undefined}<BattlePassCard pass={data.battlePass} locale={data.locale} />{/if}
		{#if data.siteRadio}<RadioBooth {data} />{/if}
		{#if data.nextEvent !== undefined}
			{const event = $derived(data.nextEvent)}
			<section class="hb-box">
				<h3 class="hb-condensed">{event && new Date(event.startsAt).getTime() <= Date.now() ? t()('Happening now') : t()('Next event')}</h3>
				<div class="hb-box-body hb-me-event">
					{#if event}
						{#if event.image}<img class="hb-me-event-image" src={event.image} alt="" />{/if}
						<a class="hb-me-event-row" href={`/community/events?month=${event.startsAt.slice(0, 7)}#event-${event.id}`}>
							<span class="hb-me-event-date"><b>{formatDate(event.startsAt, data.locale, { day: 'numeric' })}</b><small>{formatDate(event.startsAt, data.locale, { month: 'short' })}</small></span>
							<span><strong>{event.title}</strong><small>{formatClock(event.startsAt, data.locale)}{#if event.host}{' · '}{event.host}{/if}</small></span>
						</a>
						<div class="hb-me-event-actions">
							{#if new Date(event.startsAt).getTime() > Date.now()}
								<form method="POST" action="/community/events?/remind" {@attach enhance(stay)}>
									<input type="hidden" name="event" value={event.id} />
									<button class="hb-btn hb-me-event-remind" aria-pressed={event.reminded}>🔔 {event.reminded ? t()('Reminder on') : t()('Remind me')}</button>
								</form>
							{/if}
							{#if event.roomId}<a class="hb-btn hb-btn-green" href={`/game/nitro?room=${event.roomId}`} target="hotel-client">{t()('Enter room')}</a>{/if}
						</div>
					{:else}
						<p>{t()('No events planned yet.')}</p>
					{/if}
					<p class="hb-me-event-link"><a href="/community/events">{t()('Event calendar')} &rsaquo;</a></p>
				</div>
			</section>
		{/if}

		<section class="hb-box">
			<h3 class="hb-condensed">{t()('Online Friends')}</h3>
			<div class="hb-box-body hb-com-friends">
				{#each data.friends as friend (friend.username)}
					<a href={`/home/${encodeURIComponent(friend.username)}`} title={friend.motto ? `${friend.username}: ${friend.motto}` : friend.username}>
						<img src={head(friend.look)} alt="" loading="lazy" />
						<span>{friend.username}</span>
					</a>
				{:else}
					<p>{t()('None of your friends are online right now.')}</p>
				{/each}
			</div>
		</section>

		{#if data.referrals.needed > 0}
			<section class="hb-box">
				<h3 class="hb-condensed">{t()('Invite friends')}</h3>
				<div class="hb-box-body hb-me-referral">
					<p>{t()('Every :needed friends who join with your link earn you :amount diamonds.', { needed: data.referrals.needed, amount: data.referrals.reward })}</p>
					<div class="hb-me-progress" role="progressbar" aria-valuemin="0" aria-valuemax={data.referrals.needed} aria-valuenow={Math.min(data.referrals.total, data.referrals.needed)}>
						<span style:width={`${Math.min(100, (data.referrals.total / data.referrals.needed) * 100)}%`}></span>
						<b>{Math.min(data.referrals.total, data.referrals.needed)} / {data.referrals.needed}</b>
					</div>
					{#if data.referrals.pending > 0}<p><small>{t()(':count invited players still have to play :minutes minutes in the hotel before they count.', { count: data.referrals.pending, minutes: data.referrals.minutes })}</small></p>{/if}
					{#if data.referrals.link}
						<div class="hb-me-link">
							<input readonly value={data.referrals.link} aria-label={t()('Referral link')} onfocus={(event) => event.currentTarget.select()} />
							<button type="button" class="hb-btn hb-btn-blue" onclick={copy}>{copied ? '✔' : t()('Copy code')}</button>
						</div>
					{/if}
					{#if form && 'error' in form}<p class="hb-notice hb-notice-bad">{form.error}</p>{/if}
					{#if form && 'success' in form}<p class="hb-notice hb-notice-ok">{form.success}</p>{/if}
					{#if canClaim}
						<form method="POST" action="?/claimReferral" {@attach enhance()}>
							<button class="hb-btn hb-btn-green w-full">{t()('Claim your referrals reward!')}</button>
						</form>
					{/if}
					<small>{t()('Boosting referrals by making own accounts will lead to removal of all progress, currency, inventory and a potential ban')}</small>
				</div>
			</section>
		{/if}

		<PlayingBox box="safety" {hotel} />
		<PlayingBox box="parents" {hotel} />
	</aside>
</div>
