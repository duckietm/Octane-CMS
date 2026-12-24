<script lang="ts">
	import '../css/hubbo-prime-me-reset.css';
	import RadioBooth from '#lib/components/RadioBooth.svelte';
	import { enhance } from '$app/forms';
	import { useTranslator } from '#lib/i18n.ts';
	import type { MeData, MeForm } from '#lib/theme.ts';
	import Alert from '../components/account1-Alert.svelte';
	import { articleImage, backgroundImage, formatDate, formatNumber, timeAgo } from '../components/prime';

	/**
	 * The Prime player dashboard (user/me.blade.php, "Mein Habbo"): the hero with the avatar and "today for you", the
	 * wallet, the quick links, friends in the hotel, the latest news and the referral card with the CMS' claim form.
	 * Same blocks and order as the original. Events and notifications have no backend in Octane CMS: the event card
	 * shows the Discord server, the notices card the staff answers on the player's help tickets.
	 */
	let { data, form }: { data: MeData; form: MeForm } = $props();

	const translate = useTranslator();
	const t = $derived(translate());
	const hotel = $derived(data.site.hotelName);
	const user = $derived(data.user!);
	const number = (value: number) => formatNumber(data.locale, value);
	const avatar = (look: string, extra = '') => `${data.site.avatarImager}${look}&direction=2&head_direction=2&gesture=sml${extra}`;
	const homeHref = $derived(`/home/${encodeURIComponent(user.username)}`);

	const overview = $derived(data.overview);
	const topRoom = $derived(overview.featuredRooms[0] ?? null);
	const look = $derived(data.themeSettings?.['prime-theme'] ?? {});
	const slogan = $derived(look.slogan || t('Dreaming is so easy!'));
	const friendsOnline = $derived(data.friends.length);
	const latest = $derived(data.articles[0] ?? null);
	const news = $derived(data.articles.slice(0, 2));

	// Referrals: a reward for every `needed` players who sign up through the link (claimed below).
	const referrals = $derived(data.referrals);
	const canClaim = $derived(referrals.needed > 0 && referrals.total >= referrals.needed);
	const remaining = $derived(Math.max(0, referrals.needed - referrals.total));
	const progress = $derived(referrals.needed > 0 ? Math.min(100, (referrals.total / referrals.needed) * 100) : 0);

	const wallet = $derived(data.wallet);
	const currencies = $derived(
		[
			{ value: wallet?.credits ?? user.credits, label: t('Credits'), icon: '/themes/prime-theme/images/icons/currency/credits.png', always: true },
			{ value: wallet?.diamonds ?? 0, label: t('Diamonds'), icon: '/themes/prime-theme/images/icons/currency/diamonds.png', always: true },
			{ value: wallet?.duckets ?? 0, label: t('Duckets'), icon: '/themes/prime-theme/images/icons/currency/duckets.png', always: true },
			{ value: wallet?.points ?? 0, label: t('Points'), icon: '/themes/prime-theme/images/hubbo-prime/flames.png', always: false }
		].filter((currency) => currency.always || currency.value > 0)
	);

	const excerpt = (text: string | null | undefined, length: number) => {
		const value = (text ?? '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
		return value.length > length ? `${value.slice(0, length - 1)}…` : value;
	};

	// The live design (housekeeping: Themes → Designs) the player is asked about: use it or keep the normal look.
	const offer = $derived(data.designOffer);

	let copied = $state(false);
	const copy = async () => {
		try {
			await navigator.clipboard.writeText(referrals.link);
			copied = true;
			setTimeout(() => (copied = false), 1600);
		} catch {}
	};

	// The Discord server's public widget (as Atom-Theme), loaded in the browser.
	interface Member {
		username: string;
		nick?: string;
		status: string;
		avatar_url: string;
	}
	let guild = $state<{ name: string; members: Member[]; instant_invite: string | null } | null>(null);
	$effect(() => {
		const id = data.discordWidgetId;
		if (!/^\d+$/.test(id)) return;
		fetch(`https://discord.com/api/guilds/${id}/widget.json`)
			.then((response) => (response.ok ? response.json() : null))
			.then((json) => (guild = json))
			.catch(() => (guild = null));
	});
</script>

<svelte:head><title>{t('My :hotel', { hotel })} - {hotel}</title></svelte:head>

<div class="hp-me2-page hp-prime-page">
	<div class="hp-me2-shell">
		<section class="prime-card prime-card--hero hp-me2-hero" style:background-image={data.backdrop ? `linear-gradient(135deg, rgba(18,22,20,.92), rgba(6,8,7,.9)), ${backgroundImage(data.backdrop)}` : undefined}>
			<div class="hp-me2-hero__identity">
				<a class="hp-me2-avatar" href={homeHref} aria-label={t('My home')}>
					<span></span>
					<img src={avatar(user.look, '&action=wav&size=l')} alt={user.username} />
				</a>
				<div class="hp-me2-hero__copy">
					<span class="prime-kicker"><i class=""></i>{overview.lastOnline > 0 ? t('Last online :time', { time: timeAgo(data.locale, overview.lastOnline) }) : t('On :hotel right now', { hotel })}</span>
					<h1>{t('Great to see you,')}<br /><strong>{user.username}</strong></h1>
					<p>{hotel} - {slogan}</p>
					<div class="hp-me2-actions">
						<a class="prime-button prime-button--primary" href="/game/nitro" target="hotel-client">{t('Enter hotel')}</a>
						<a class="prime-button prime-button--secondary" href="/user/settings/account">{t('Edit profile')}</a>
					</div>
				</div>
			</div>

			<aside class="hp-me2-today">
				<div class="hp-me2-today__head">
					<div><span>{t('Today for you')}</span><strong>{t('Your next step')}</strong></div>
					<a href="/user/settings/account" aria-label={t('Open settings')}>⚙</a>
				</div>
				<a class="hp-me2-today__item is-featured" href={latest ? `/community/article/${latest.slug}` : '/community/articles'}>
					<i>◇</i>
					<span><small>{t('Latest news')}</small><strong>{latest ? excerpt(latest.title, 40) : t('Discover the news')}</strong><em>{latest ? formatDate(data.locale, latest.date, { day: '2-digit', month: 'short', year: 'numeric' }) : t('See what is new')}</em></span>
				</a>
				<a class="hp-me2-today__item" href="#hp-me2-friends">
					<i>●</i><span><small>{t('Friends online')}</small><strong>{number(friendsOnline)}</strong><em>{friendsOnline === 0 ? t('Nobody online right now') : friendsOnline === 1 ? t('1 friend is here right now') : t(':count friends are here right now', { count: number(friendsOnline) })}</em></span>
				</a>
				<a class="hp-me2-today__item" href="/help-center/tickets">
					<i>!</i><span><small>{t('New answers')}</small><strong>{number(overview.answers.length)}</strong><em>{overview.answers.length > 0 ? t('Take a quick look') : t('No new answers')}</em></span>
				</a>
			</aside>
		</section>

		{#if offer}
			<section class="prime-card hp-me2-offer" aria-label={offer.title || offer.name} style:background-image={offer.background ? backgroundImage(offer.background) : undefined}>
				{#if offer.logo}<img src={offer.logo} alt="" />{/if}
				<div>
					<span>{t('New design')} · {offer.name}</span>
					{#if offer.title}<strong>{offer.title}</strong>{/if}
					{#if offer.text}<p>{offer.text}</p>{/if}
				</div>
				<form method="POST" action="/user/design?/answer" class="hp-me2-offer__actions">
					<input type="hidden" name="offer" value={offer.offerKey} />
					<input type="hidden" name="back" value="/user/me" />
					<button name="answer" value="accept" class="prime-button prime-button--primary">{t('Use this design')}</button>
					<button name="answer" value="decline" class="prime-button prime-button--secondary">{t('No thanks')}</button>
				</form>
			</section>
		{/if}

		<section class="prime-card prime-card--secondary hp-me2-wallet" aria-label={t('Your balance')}>
			<div class="hp-me2-wallet__profile">
				<span>{t('Your rank')}</span>
				<strong>{overview.rank || user.username}</strong>
				<small>{t(':count friends', { count: number(overview.friends) })} · {t(':count rooms', { count: number(overview.rooms) })} · {t(':count badges', { count: number(overview.badges) })}</small>
			</div>
			<div class="hp-me2-wallet__currencies">
				{#each currencies as currency (currency.icon)}
					<div><img src={currency.icon} alt="" /><span><strong>{number(currency.value)}</strong><small>{currency.label}</small></span></div>
				{/each}
			</div>
		</section>

		{#if data.siteRadio}<RadioBooth {data} />{/if}

		<section class="prime-card prime-card--content hp-me2-focus">
			<div class="hp-me2-section-head">
				<div><span>{t('Picked for you')}</span><h2>{t('Friends, events and life in the hotel')}</h2><p>{t('See who is online, what happens next and where the community meets.')}</p></div>
				<a class="prime-button prime-button--secondary prime-button--small" href="#hp-me2-friends">{t('View friends')}</a>
			</div>
			<div class="hp-me2-quick-grid">
				<a href="/game/nitro" target="hotel-client"><i>⌂</i><span><strong>{t('Enter hotel')}</strong><small>{t('Straight into the Nitro client')}</small></span><b>→</b></a>
				{#if topRoom}
					<a href={`/game/nitro?room=${topRoom.id}`} target="hotel-client"><i>▦</i><span><strong>{topRoom.name}</strong><small>{t('Open the room directly')}</small></span><b>→</b></a>
				{:else}
					<a href="/community/rooms"><i>▦</i><span><strong>{t('Explore rooms')}</strong><small>{t('The community is waiting')}</small></span><b>→</b></a>
				{/if}
				<a href="#hp-me2-friends"><i>●</i><span><strong>{t('View friends')}</strong><small>{t('Who is in the hotel')}</small></span><b>→</b></a>
				<a href={homeHref}><i>★</i><span><strong>{t('My page')}</strong><small>{t('Your public home')}</small></span><b>→</b></a>
			</div>
		</section>

		<div class="hp-me2-grid hp-me2-grid--community">
			<section id="hp-me2-friends" class="prime-card prime-card--content hp-me2-friends">
				<div class="hp-me2-section-head hp-me2-section-head--compact">
					<div><span>{t('Your community')}</span><h2>{t('Friends in the hotel')}</h2></div>
					<a href="/community">{t('View all')} →</a>
				</div>
				{#if data.friends.length > 0}
					<div class="hp-me2-friend-list">
						{#each data.friends.slice(0, 4) as friend (friend.username)}
							<a href={`/home/${encodeURIComponent(friend.username)}`} title={friend.motto}><span><img src={avatar(friend.look, '&size=m')} alt="" /></span><strong>{friend.username}</strong><small>{t('Online')}</small></a>
						{/each}
					</div>
				{:else}
					<div class="hp-me2-empty"><i>☾</i><div><strong>{t('Nobody online right now')}</strong><p>{t('Your friends show up here as soon as they enter the hotel.')}</p></div><a href="/community">{t('Find friends')}</a></div>
				{/if}
			</section>

			<section class="prime-card prime-card--content hp-me2-event">
				<div class="hp-me2-section-head hp-me2-section-head--compact">
					<div><span>{t('Discord')}</span><h2>{guild?.name ?? t('Our Discord server')}</h2></div>
					{#if guild?.instant_invite}<a href={guild.instant_invite} target="_blank" rel="noopener">{t('Join server')} →</a>{:else if data.site.discord}<a href={data.site.discord} target="_blank" rel="noopener">{t('Join server')} →</a>{/if}
				</div>
				{#if guild && guild.members.length > 0}
					<div class="hp-me2-friend-list">
						{#each guild.members.slice(0, 4) as member (member.username + member.avatar_url)}
							<a href={guild.instant_invite ?? undefined} target="_blank" rel="noopener"><span><img src={member.avatar_url} alt="" /></span><strong>{member.nick ?? member.username}</strong><small>{t(member.status === 'online' ? 'Online' : member.status === 'idle' ? 'Idle' : 'Do not disturb')}</small></a>
						{/each}
					</div>
				{:else}
					<div class="hp-me2-empty"><i>◇</i><div><strong>{t('Meet the community')}</strong><p>{t('Chat with other players on our Discord server.')}</p></div>{#if data.site.discord}<a href={data.site.discord} target="_blank" rel="noopener">{t('Join server')}</a>{/if}</div>
				{/if}
			</section>
		</div>

		<div class="hp-me2-grid hp-me2-grid--discover">
			<section class="prime-card prime-card--media hp-me2-rooms">
				<div class="hp-me2-section-head hp-me2-section-head--compact">
					<div><span>{t('Your world')}</span><h2>{t('Rooms that stand out right now')}</h2></div>
					<a href="/community/rooms">{t('More rooms')} →</a>
				</div>
				{#if overview.featuredRooms.length > 0}
					<div class="hp-me2-room-grid">
						{#each overview.featuredRooms as room (room.id)}
							<a href={`/game/nitro?room=${room.id}`} target="hotel-client">
								<div class="hp-me2-room-visual"><span class="hp-me2-room-house">⌂</span>{#if room.ownerLook}<img src={avatar(room.ownerLook, '&size=m')} alt="" />{/if}</div>
								<div><small>{room.users === 1 ? t('1 visitor') : t(':count visitors', { count: number(room.users) })}</small><strong>{room.name}</strong><span>{t('by :name', { name: room.owner })}</span></div><i>{t('Enter')} →</i>
							</a>
						{/each}
					</div>
				{:else}
					<div class="hp-me2-empty"><i>▦</i><div><strong>{t('No rooms yet')}</strong><p>{t('Rooms show up here as soon as players build them.')}</p></div></div>
				{/if}
			</section>

			<section class="prime-card prime-card--media hp-me2-news">
				<div class="hp-me2-section-head hp-me2-section-head--compact">
					<div><span>{t('Latest')}</span><h2>{t('News from :hotel', { hotel })}</h2></div>
					<a href="/community/articles">{t('All news')} →</a>
				</div>
				<div class="hp-me2-news-list">
					{#each news as article (article.id)}
						<a href={`/community/article/${article.slug}`}>
							<span style:background-image={backgroundImage(articleImage(article.image) || '/themes/prime-theme/images/dusk/background_image.png')}></span>
							<div><small>{formatDate(data.locale, article.date, { day: '2-digit', month: 'short', year: 'numeric' })}</small><strong>{excerpt(article.title, 54)}</strong><p>{excerpt(article.summary, 92)}</p></div><i>→</i>
						</a>
					{:else}
						<div class="hp-me2-empty"><i>▤</i><div><strong>{t('No news yet')}</strong><p>{t('New hotel announcements show up here.')}</p></div></div>
					{/each}
				</div>
			</section>
		</div>

		<div class="hp-me2-grid hp-me2-grid--utility">
			<section class="prime-card prime-card--notice hp-me2-alerts">
				<div class="hp-me2-section-head hp-me2-section-head--compact">
					<div><span>{t('Important for you')}</span><h2>{t('Notices and answers')}</h2></div>
					<a href="/help-center/tickets">{t('My tickets')} →</a>
				</div>
				<div class="hp-me2-alert-list">
					{#each overview.answers as answer (answer.ticketId + ':' + answer.at)}
						<a href={`/help-center/tickets/${answer.ticketId}`} class="is-unread"><i>▰</i><span><strong>{answer.title}</strong><small>{answer.text}</small></span><em>{timeAgo(data.locale, answer.at)}</em></a>
					{:else}
						<div class="hp-me2-empty"><i>✓</i><div><strong>{t('All caught up')}</strong><p>{t('Answers to your help tickets show up here.')}</p></div></div>
					{/each}
				</div>
			</section>

			<aside id="hp-me2-referral" class="prime-card prime-card--secondary hp-me2-referral">
				<div class="hp-me2-section-head hp-me2-section-head--compact"><div><span>{t('Start together')}</span><h2>{t('Invite friends')}</h2></div><i title={t('Here at :hotel we have added a referral system, allowing you to obtain a bonus for every :needed users that registers through your referral link will allow you to claim a reward of :amount diamonds!', { hotel, needed: referrals.needed, amount: referrals.reward })}>🎁</i></div>
				<div class="hp-me2-referral__progress">
					<span><strong>{number(referrals.total)}</strong> {t('referrals')}</span>
					<b>{canClaim ? t('Your reward is ready') : t(':count more until the next reward', { count: remaining })}</b>
					<div><i style:width={`${progress}%`}></i></div>
				</div>
				{#if referrals.pending > 0}<p class="hp-me2-referral__note"><small>{t(':count invited players still have to play :minutes minutes in the hotel before they count.', { count: referrals.pending, minutes: referrals.minutes })}</small></p>{/if}
				<div class="hp-me2-referral__link">
					<input id="hp-me2-referral-link" value={referrals.link} readonly aria-label={t('Referral link')} />
					<button type="button" onclick={copy}>{copied ? t('Copied') : t('Copy link')}</button>
				</div>

				{#if form && 'error' in form}<Alert variant="danger" icon="!">{form.error}</Alert>{/if}
				{#if form && 'success' in form}<Alert icon="✓">{form.success}</Alert>{/if}

				{#if canClaim}
					<form method="POST" action="?/claimReferral" use:enhance>
						<button class="prime-button prime-button--primary hp-me2-referral__claim">{t('Claim your referrals reward!')}</button>
					</form>
				{/if}
			</aside>
		</div>
	</div>
</div>

<style>
	/* The live design's message: its picture behind a dark veil, the logo, the text and a close button. */
	.hp-me2-offer {
		position: relative;
		display: flex;
		align-items: center;
		gap: 20px;
		padding: 22px 24px;
		overflow: hidden;
		border: 1px solid rgba(var(--prime-accent-rgb), 0.35);
		background-color: var(--prime-seasonal-surface, #0c140d);
		background-size: cover;
		background-position: center;
	}

	.hp-me2-offer::before {
		content: '';
		position: absolute;
		inset: 0;
		background: linear-gradient(90deg, rgba(4, 7, 5, 0.94), rgba(4, 7, 5, 0.72) 60%, rgba(4, 7, 5, 0.45));
	}

	.hp-me2-offer > * {
		position: relative;
	}

	.hp-me2-offer img {
		max-width: 140px;
		max-height: 70px;
		object-fit: contain;
	}

	.hp-me2-offer span {
		display: block;
		color: var(--prime-accent-hover, #9be15d);
		font-size: 11px;
		font-weight: 900;
		letter-spacing: 0.06em;
		text-transform: uppercase;
	}

	.hp-me2-offer strong {
		display: block;
		margin-top: 4px;
		color: #fff;
		font-size: 22px;
		font-weight: 950;
		letter-spacing: -0.02em;
	}

	.hp-me2-offer p {
		margin: 6px 0 0;
		color: rgba(255, 255, 255, 0.78);
		font-size: 14px;
		font-weight: 650;
		line-height: 1.5;
	}

	.hp-me2-offer > div {
		flex: 1;
		min-width: 0;
	}

	.hp-me2-offer__actions {
		display: flex;
		flex-wrap: wrap;
		gap: 10px;
		margin: 0;
	}

	.hp-me2-offer__actions button {
		border: 0;
		cursor: pointer;
	}

	/* "No thanks" stays readable on the design's picture. */
	.hp-me2-offer__actions .prime-button--secondary {
		border: 1px solid rgba(255, 255, 255, 0.22);
		background: rgba(4, 7, 5, 0.72);
		color: #fff;
	}

	@media (max-width: 640px) {
		.hp-me2-offer {
			flex-direction: column;
			align-items: flex-start;
		}
	}

	/* The claim button appears under the link once the reward is ready (not in the Prime card). */
	.hp-me2-referral__claim {
		width: 100%;
		margin-top: 12px;
		border: 0;
		cursor: pointer;
		text-align: center;
		line-height: 1.35;
		padding-top: 8px;
		padding-bottom: 8px;
	}

	.hp-me2-referral__claim:disabled {
		cursor: default;
		opacity: 0.7;
		transform: none;
	}

	.hp-me2-referral :global(.hp-ui-alert) {
		margin-top: 12px;
	}
</style>
