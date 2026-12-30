<script lang="ts">
	import BattlePassCard from '#theme/components/BattlePassCard.svelte';
	import DesignOffer from '#theme/components/DesignOffer.svelte';
	import DiscordWidget from '#theme/components/DiscordWidget.svelte';
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { formatClock, formatDate } from '#lib/datetime.ts';
	import { useTranslator } from '#lib/i18n.ts';
	import type { MeData, MeForm } from '#lib/theme.ts';

	/**
	 * simple-theme's page for a signed-in player, the "Me" page of a 2010 hotel: the player in a box with the big green
	 * button to the hotel, then the friends online, the next event and the referrals; beside them the battle pass and
	 * the headlines.
	 */
	let { data, form }: { data: MeData; form: MeForm } = $props();
	const translate = useTranslator();
	const t = $derived(translate());
	const user = $derived(data.user!);
	const hotel = $derived(data.site.hotelName);
	const canClaim = $derived(data.referrals.needed > 0 && data.referrals.total >= data.referrals.needed);
	const articles = $derived(data.articles.slice(0, 7));
	const day = (iso: string | null | undefined) => (iso ? formatDate(iso, data.locale, { day: 'numeric', month: 'short', year: 'numeric' }) : '');
	/** "Remind me" posts to the event calendar's action; the player stays here and the box updates. */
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

<div class="classic-columns classic-me">
	<div class="classic-column-main">
		{#if data.designOffer}<DesignOffer offer={data.designOffer} />{/if}

		<section class="classic-box classic-box-green">
			<h1 class="classic-box-title">{user.username}</h1>
			<div class="classic-box-body classic-me-player">
				<a class="classic-me-avatar" href={`/home/${encodeURIComponent(user.username)}`} aria-label={t('My home')}>
					<img src={`${data.site.avatarImager}${user.look}&direction=2&head_direction=3&gesture=sml&action=wav&size=l`} alt="" />
				</a>
				<div class="classic-me-text">
					<p class="classic-me-hello">{t('Welcome back, :username!', { username: user.username })}</p>
					{#if user.motto}<p class="classic-me-motto">“{user.motto}”</p>{/if}
					<p class="classic-me-links">
						<a href={`/home/${encodeURIComponent(user.username)}`}>{t('My home')}</a>
						<span aria-hidden="true">|</span>
						<a href="/user/settings/account">{t('Settings')}</a>
					</p>
				</div>
				<a href="/game/nitro" target="hotel-client" data-sveltekit-reload class="classic-button classic-button-green classic-me-enter">{t('Enter :hotel', { hotel })} »</a>
			</div>
		</section>

		<section class="classic-box">
			<h2 class="classic-box-title">{t(':count friends online', { count: data.friends.length })}</h2>
			<div class="classic-box-body">
				{#if data.friends.length}
					<ul class="classic-me-friends">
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
					<p class="classic-empty">{t('None of your friends are online right now.')}</p>
				{/if}
			</div>
		</section>

		{#if data.nextEvent !== undefined}
			{const event = $derived(data.nextEvent)}
			<section class="classic-box classic-box-orange">
				<h2 class="classic-box-title">{event && new Date(event.startsAt).getTime() <= Date.now() ? t('Happening now') : t('Next event')}</h2>
				<div class="classic-box-body">
					{#if event}
						<div class="classic-me-event">
							<span class="classic-me-date">
								<b>{formatDate(event.startsAt, data.locale, { day: 'numeric' })}</b>
								<small>{formatDate(event.startsAt, data.locale, { month: 'short' })}</small>
							</span>
							<div>
								<a class="classic-me-event-title" href={`/community/events?month=${event.startsAt.slice(0, 7)}#event-${event.id}`}>{event.title}</a>
								<p class="classic-date"><time>{formatClock(event.startsAt, data.locale)}</time>{#if event.host}{' | '}{event.host}{/if}</p>
							</div>
						</div>
						<div class="classic-me-actions">
							{#if new Date(event.startsAt).getTime() > Date.now()}
								<form method="POST" action="/community/events?/remind" {@attach enhance(stay)}>
									<input type="hidden" name="event" value={event.id} />
									<button class="classic-button" aria-pressed={event.reminded}>🔔 {event.reminded ? t('Reminder on') : t('Remind me')}</button>
								</form>
							{/if}
							{#if event.roomId}<a class="classic-button classic-button-green" href={`/game/nitro?room=${event.roomId}`} target="hotel-client" data-sveltekit-reload>{t('Enter room')}</a>{/if}
						</div>
					{:else}
						<p class="classic-empty">{t('No events planned yet.')}</p>
					{/if}
					<p class="classic-me-more"><a href="/community/events">{t('Event calendar')} »</a></p>
				</div>
			</section>
		{/if}

		<section class="classic-box">
			<h2 class="classic-box-title">{t('User Referrals (%s/%s)').replace('%s', String(data.referrals.total)).replace('%s', String(data.referrals.needed))}</h2>
			<div class="classic-box-body classic-me-referrals">
				<p>{t('Here at :hotel we have added a referral system, allowing you to obtain a bonus for every :needed users that registers through your referral link will allow you to claim a reward of :amount diamonds!', { hotel, needed: data.referrals.needed, amount: data.referrals.reward })}</p>
				<p class="classic-me-small">{t('Boosting referrals by making own accounts will lead to removal of all progress, currency, inventory and a potential ban')}</p>
				{#if data.referrals.link}
					<div class="classic-me-referral">
						<input readonly value={data.referrals.link} aria-label={t('Referral link')} onfocus={(event) => event.currentTarget.select()} />
						<button type="button" class="classic-button classic-button-green" onclick={copy}>{copied ? '✔' : t('Copy code')}</button>
					</div>
				{/if}
				{#if form && 'error' in form}<p class="classic-notice classic-notice-error" role="alert">{form.error}</p>{/if}
				{#if form && 'success' in form}<p class="classic-notice" role="status">{form.success}</p>{/if}
				{#if canClaim}
					<form method="POST" action="?/claimReferral" {@attach enhance()}>
						<button class="classic-button classic-button-orange">{t('Claim your referrals reward!')}</button>
					</form>
				{:else}
					<p class="classic-me-small">{t('You need to refer :needed more users, before being able to claim your reward', { needed: Math.max(0, data.referrals.needed - data.referrals.total) })}</p>
				{/if}
				{#if data.referrals.pending > 0}<p class="classic-me-small">{t(':count invited players still have to play :minutes minutes in the hotel before they count.', { count: data.referrals.pending, minutes: data.referrals.minutes })}</p>{/if}
			</div>
		</section>
	</div>

	<div class="classic-column-side">
		{#if data.battlePass !== undefined}<BattlePassCard pass={data.battlePass} locale={data.locale} />{/if}

		<section class="classic-box classic-box-orange">
			<h2 class="classic-box-title">{t(':hotel Today', { hotel })}</h2>
			<div class="classic-box-body">
				<ul class="classic-me-news">
					{#each articles as article (article.id)}
						<li>
							<a href={`/community/article/${encodeURIComponent(article.slug)}`}>{article.title}</a>
							{#if article.date}<span class="classic-date">{day(article.date)}</span>{/if}
						</li>
					{:else}
						<li class="classic-empty">{t('There is no news yet.')}</li>
					{/each}
				</ul>
				<p class="classic-me-more"><a href="/community/articles">{t('More news')} »</a></p>
			</div>
		</section>

		{#if data.discordWidgetId}<DiscordWidget widgetId={data.discordWidgetId} />{/if}
	</div>
</div>
