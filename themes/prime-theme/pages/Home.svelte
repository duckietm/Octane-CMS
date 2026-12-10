<script lang="ts">
	import '../css/hubbo-prime-index.css';
	import '../css/hubbo-prime-entry-experience.css';
	import { applyAction, enhance } from '$app/forms';
	import Captcha from '#lib/components/Captcha.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { HomeData } from '#lib/theme.ts';
	import { articleImage, backgroundImage, countUp, formatDate, formatNumber, timeAgo } from '../components/prime';

	/**
	 * The Prime welcome page (index.blade.php): the hero with the login card, the hotel in numbers, the latest news,
	 * what is happening (the newest players), the hotel status, the gallery and "your next stop". Visitors only: a
	 * signed-in player goes to /user/me.
	 */
	let { data }: { data: HomeData } = $props();

	const translate = useTranslator();
	const t = $derived(translate());
	const hotel = $derived(data.site.hotelName);
	const number = (value: number) => formatNumber(data.locale, value);
	const overview = $derived(data.overview);
	const featured = $derived(data.articles[0] ?? null);
	const secondary = $derived(data.articles.slice(1, 3));
	const room = $derived(data.rooms[0] ?? null);
	const avatar = (look: string, extra = '') => `${data.site.avatarImager}${look}&direction=2&head_direction=2${extra}`;

	// The login posts to /login, another route: its answer is shown here.
	let busy = $state(false);
	let failure = $state<{ loginError?: string; username?: string } | null>(null);
	let captcha = $state<{ reset: () => void }>();
	const hasCaptcha = $derived(!!(data.captcha.turnstile || data.captcha.recaptcha));
</script>

<svelte:head><title>{t(':hotel – Your hotel. Your community.', { hotel })}</title></svelte:head>

<section class="hp-index hp-prime-page">
	<div class="hp-index__background" aria-hidden="true"></div>
	<div class="hp-index__shade" aria-hidden="true"></div>

	<div class="hp-container hp-index-hero">
		<div class="hp-index-hero__copy hp-reveal">
			<span class="hp-index-kicker">
				<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 2.5 11h2.7v9h5.1v-5.6h3.4V20h5.1v-9h2.7L12 3Z" /></svg>
				{t('Premium community hotel')}
			</span>

			<h1>{t('Your hotel.')}<br />{t('Your community.')}<br /><strong>{t('Your home.')}</strong></h1>
			<p>{t('Discover :hotel – classic hotel DNA, modern technology and a community where rooms, events and shared moments come first.', { hotel })}</p>

			<div class="hp-index-hero__proof" aria-label={t(':hotel highlights', { hotel })}>
				<span><i></i> {t('Active community')}</span>
				<span><i></i> {t('Events & rooms')}</span>
				<span><i></i> {t('Modern client')}</span>
			</div>

			<div class="hp-index-hero__actions">
				<a href="/register" class="hp-index-button hp-index-button--primary">
					<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4 21a8 8 0 0 1 16 0H4Zm14-12V6h2v3h3v2h-3v3h-2v-3h-3V9h3Z" /></svg>
					{t('Register for free')}
				</a>
				<a href="#hp-index-discover" class="hp-index-button hp-index-button--secondary">{t('Discover :hotel', { hotel })}</a>
			</div>
		</div>

		<aside id="login" class="hp-index-login hp-reveal hp-reveal--delay">
			<div class="hp-index-login__glow" aria-hidden="true"></div>
			<div class="hp-index-login__head">
				<span>{t('Welcome back')}</span>
				<h2>{t('Log in to :hotel', { hotel })}</h2>
				<p>{t('Straight into your community with your account.')}</p>
			</div>

			<form
				action="/login"
				method="POST"
				class="hp-index-login__form"
				use:enhance={() => {
					busy = true;
					failure = null;
					return async ({ result }) => {
						busy = false;
						if (result.type === 'failure') {
							failure = (result.data as typeof failure) ?? { loginError: t('These credentials do not match our records.') };
							captcha?.reset();
						} else await applyAction(result);
					};
				}}
			>
				<label class="hp-index-field">
					<span>{t('Username')}</span>
					<span class="hp-index-field__control">
						<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4 21a8 8 0 0 1 16 0H4Z" /></svg>
						<input type="text" name="username" value={failure?.username ?? ''} placeholder={t('Your username')} autocomplete="username" required />
					</span>
				</label>

				<label class="hp-index-field">
					<span>{t('Password')}</span>
					<span class="hp-index-field__control">
						<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10V7a5 5 0 0 1 10 0v3h2v11H5V10h2Zm2 0h6V7a3 3 0 0 0-6 0v3Z" /></svg>
						<input type="password" name="password" placeholder={t('Your password')} autocomplete="current-password" required />
					</span>
				</label>
				{#if failure?.loginError}<p class="hp-index-form-error" role="alert">{failure.loginError}</p>{/if}

				<div class="hp-index-login__meta">
					<span></span>
					<a href="/forgot-password">{t('Forgot your password?')}</a>
				</div>

				{#if hasCaptcha}<Captcha bind:this={captcha} config={data.captcha} locale={data.locale} />{/if}

				<button type="submit" class="hp-index-button hp-index-button--primary hp-index-button--full" disabled={busy}>
					{t('Log in')}
					<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m13.5 5 7 7-7 7-1.4-1.4 4.6-4.6H4v-2h12.7l-4.6-4.6L13.5 5Z" /></svg>
				</button>

				<p class="hp-index-login__register">{t('No account yet?')} <a href="/register">{t('Register now')}</a></p>
			</form>
		</aside>
	</div>

	<div class="hp-container hp-index-stats hp-reveal" aria-label={t(':hotel in numbers', { hotel })}>
		<div class="hp-index-stat">
			<span class="hp-index-stat__icon hp-index-stat__icon--live"><i></i></span>
			<div><strong use:countUp={data.online}>{number(data.online)}</strong><small>{t('Players online')}</small></div>
		</div>
		<div class="hp-index-stat">
			<span class="hp-index-stat__icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4 21a8 8 0 0 1 16 0H4Z" /></svg></span>
			<div><strong use:countUp={overview.players}>{number(overview.players)}</strong><small>{t('Registered players')}</small></div>
		</div>
		<div class="hp-index-stat">
			<span class="hp-index-stat__icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4h18v16H3V4Zm3 3v10h12V7H6Zm2 2h3v3H8V9Zm5 0h3v2h-3V9Zm0 4h3v2h-3v-2Z" /></svg></span>
			<div><strong use:countUp={overview.rooms}>{number(overview.rooms)}</strong><small>{t('Rooms built')}</small></div>
		</div>
		<div class="hp-index-stat">
			<span class="hp-index-stat__icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h4l2-2h4l2 2h4v15H4V5Zm8 3a5 5 0 1 0 0 10 5 5 0 0 0 0-10Zm0 2a3 3 0 1 1 0 6 3 3 0 0 1 0-6Z" /></svg></span>
			<div><strong use:countUp={overview.photos}>{number(overview.photos)}</strong><small>{t('Photos taken')}</small></div>
		</div>
	</div>

	<div id="hp-index-discover" class="hp-container hp-index-content">
		<div class="hp-index-content__main">
			<section class="hp-index-panel hp-index-news hp-reveal">
				<header class="hp-index-section-head">
					<div>
						<span>{t('New at :hotel', { hotel })}</span>
						<h2>{t('Latest news')}</h2>
					</div>
					<a href="/community/articles">{t('All news')} <b>→</b></a>
				</header>

				{#if featured}
					{@const image = articleImage(featured.image)}
					<a href={`/community/article/${encodeURIComponent(featured.slug)}`} class={['hp-index-news-feature', !image && 'hp-index-news-feature--text-only']}>
						{#if image}
							<span class="hp-index-news-feature__image" style:background-image={backgroundImage(image)}></span>
							<span class="hp-index-news-feature__overlay"></span>
						{/if}
						<span class="hp-index-news-feature__body">
							<small>{t('News')}</small>
							<strong>{featured.title}</strong>
							<em>{featured.summary.length > 150 ? `${featured.summary.slice(0, 150)}…` : featured.summary}</em>
							<span>{t('by :name', { name: featured.author.username })} · {formatDate(data.locale, featured.date)}</span>
						</span>
						<b>{t('Read article')} →</b>
					</a>
				{:else}
					<div class="hp-index-news-feature hp-index-news-feature--empty">
						<span class="hp-index-news-empty__label">{t('News')}</span>
						<strong>{t('No news published yet')}</strong>
						<span>{t('New posts from the hotel appear here.')}</span>
					</div>
				{/if}

				{#if secondary.length}
					<div class="hp-index-news-list">
						{#each secondary as article (article.id)}
							{@const image = articleImage(article.image)}
							<a href={`/community/article/${encodeURIComponent(article.slug)}`} class={['hp-index-news-row', !image && 'hp-index-news-row--text-only']}>
								{#if image}<span class="hp-index-news-row__image" style:background-image={backgroundImage(image)}></span>{/if}
								<span class="hp-index-news-row__body">
									<small>{t('Update')} · {formatDate(data.locale, article.date)}</small>
									<strong>{article.title}</strong>
									<em>{article.summary.length > 90 ? `${article.summary.slice(0, 90)}…` : article.summary}</em>
								</span>
								<b>→</b>
							</a>
						{/each}
					</div>
				{/if}
			</section>

			<section class="hp-index-panel hp-index-activity hp-reveal">
				<header class="hp-index-section-head">
					<div>
						<span>{t('Community live')}</span>
						<h2>{t('What is happening')}</h2>
					</div>
					<a href="/community">{t('Open the community')} <b>→</b></a>
				</header>

				<div class="hp-index-activity__list">
					{#each overview.newestPlayers as player (player.username)}
						<article class="hp-index-activity__item">
							<span class="hp-index-activity__avatar"><img src={avatar(player.look, '&headonly=1')} alt="" /></span>
							<span class="hp-index-activity__copy">
								<strong>{player.username}</strong>
								<span>{t('checked in to :hotel.', { hotel })}</span>
							</span>
							{#if player.joinedAt > 0}<time>{timeAgo(data.locale, player.joinedAt)}</time>{/if}
						</article>
					{:else}
						<div class="hp-index-empty">
							<strong>{t('It is quiet for now.')}</strong>
							<span>{t('The next community activity appears here automatically.')}</span>
						</div>
					{/each}
				</div>
			</section>
		</div>

		<aside class="hp-index-content__side">
			<section class="hp-index-panel hp-index-status hp-reveal hp-reveal--delay">
				<header class="hp-index-status__head">
					<span><i></i> {t('From the hotel')}</span>
					<strong>{t('The community at a glance')}</strong>
					<small>{t('Live numbers straight from the hotel.')}</small>
				</header>

				<div class="hp-index-status__server">
					<span><i></i></span>
					<div><small>{t('Players online right now')}</small><strong>{number(data.online)}</strong></div>
					<b>{t('Players')}</b>
				</div>

				<div class="hp-index-status__metrics">
					<div><strong>{number(data.online)}</strong><span>{t('Players online')}</span></div>
					<div><strong>{number(overview.activeRooms)}</strong><span>{t('Active rooms')}</span></div>
					<div><strong>{number(overview.photos)}</strong><span>{t('Photos taken')}</span></div>
				</div>

				<a href="#login" class="hp-index-button hp-index-button--primary hp-index-button--full">
					{t('Log in now')}
					<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m13.5 5 7 7-7 7-1.4-1.4 4.6-4.6H4v-2h12.7l-4.6-4.6L13.5 5Z" /></svg>
				</a>
			</section>

			<section class="hp-index-panel hp-index-gallery hp-reveal hp-reveal--delay">
				<header class="hp-index-section-head hp-index-section-head--compact">
					<div>
						<span>{t('From the hotel')}</span>
						<h2>{t('Gallery')}</h2>
					</div>
					<a href="/community/photos">{t('Open')} <b>→</b></a>
				</header>

				<div class={`hp-index-gallery__grid hp-index-gallery__grid--${data.photos.length}`}>
					{#each data.photos as photo, index (photo.id)}
						<a href={photo.url} target="_blank" rel="noopener noreferrer" class={['hp-index-gallery__shot', index === 0 && 'hp-index-gallery__shot--main']}>
							<img src={photo.url} alt={t('Photo by :name', { name: photo.author?.username ?? hotel })} loading="lazy" />
						</a>
					{:else}
						<div class="hp-index-gallery__empty">
							<strong>{t('No hotel photos yet')}</strong>
							<span>{t('As soon as players share pictures, the newest three appear here.')}</span>
						</div>
					{/each}
				</div>

				{#if data.photos.length}
					<p>{t(':count community moments have been captured.', { count: number(overview.photos) })}</p>
				{/if}
			</section>

			<section class="hp-index-panel hp-index-today hp-reveal hp-reveal--delay">
				<header class="hp-index-section-head hp-index-section-head--compact">
					<div>
						<span>{t('Today at :hotel', { hotel })}</span>
						<h2>{t('Your next stop')}</h2>
					</div>
				</header>

				<div class="hp-index-today__list">
					{#if room}
						<a href="/community/rooms" class="hp-index-today__item">
							<span class="hp-index-today__icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4h18v16H3V4Zm3 3v10h12V7H6Zm2 2h3v3H8V9Zm5 0h3v2h-3V9Z" /></svg></span>
							<span><small>{t('Popular room')}</small><strong>{room.name}</strong><em>{t('by :name', { name: room.owner })} · {t(':count players', { count: room.users })}</em></span>
							<b>→</b>
						</a>
					{:else}
						<a href="/community/rooms" class="hp-index-today__item">
							<span class="hp-index-today__icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4h18v16H3V4Zm3 3v10h12V7H6Z" /></svg></span>
							<span><small>{t('Hotel navigator')}</small><strong>{t('Explore rooms')}</strong><em>{t('Find your next favourite room.')}</em></span>
							<b>→</b>
						</a>
					{/if}

					<a href="/leaderboard" class="hp-index-today__item">
						<span class="hp-index-today__icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 3h8v3h4v3a5 5 0 0 1-5 5h-.2A5 5 0 0 1 13 15.8V19h4v2H7v-2h4v-3.2A5 5 0 0 1 9.2 14H9a5 5 0 0 1-5-5V6h4V3Z" /></svg></span>
						<span><small>{t('Leaderboards')}</small><strong>{t('Who is on top?')}</strong><em>{t('Credits, achievements and time online.')}</em></span>
						<b>→</b>
					</a>

					{#if data.site.discord}
						<a href={data.site.discord} target="_blank" rel="noopener noreferrer" class="hp-index-today__item">
							<span class="hp-index-today__icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19.5 5.3A16 16 0 0 0 15.7 4l-.5 1.1a14 14 0 0 0-6.4 0L8.3 4a16 16 0 0 0-3.8 1.3C2.1 8.9 1.5 12.4 1.8 15.9a15 15 0 0 0 4.7 2.4l1.1-1.6-1.7-.8.4-.3c3.6 1.7 7.5 1.7 11.1 0l.5.3-1.8.8 1.2 1.6a15 15 0 0 0 4.7-2.4c.4-4.1-.7-7.6-2.5-10.6ZM8.7 14.1c-1.1 0-2-1-2-2.2s.9-2.2 2-2.2 2 1 2 2.2-.9 2.2-2 2.2Zm6.6 0c-1.1 0-2-1-2-2.2s.9-2.2 2-2.2 2 1 2 2.2-.9 2.2-2 2.2Z" /></svg></span>
							<span><small>{t('Discord community')}</small><strong>{t('Join in and chat')}</strong><em>{t('Updates, conversations and planning together.')}</em></span>
							<b>↗</b>
						</a>
					{/if}
				</div>
			</section>
		</aside>
	</div>
</section>
