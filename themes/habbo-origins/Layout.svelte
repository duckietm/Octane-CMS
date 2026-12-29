<script lang="ts">
	import '@fontsource/ubuntu/400.css';
	import '@fontsource/ubuntu/700.css';
	import '@fontsource/ubuntu-condensed/400.css';
	import { applyAction, enhance } from '$app/forms';
	import { page } from '$app/state';
	import Captcha from '#lib/components/Captcha.svelte';
	import { showsAds } from '#lib/ads.ts';
	import { useTranslator } from '#lib/i18n.ts';
	import { achievementsOn, battlePassOn, gamesOn, changelogOn, eventsOn, helpArticlesOn, livecamOn, radioOn, type LayoutData } from '#lib/theme.ts';
	import { untrack, type Snippet } from 'svelte';

	/**
	 * habbo-origins: every page in one classic hotel frame. On top the logo and the login (or the player's buttons);
	 * on the left the check-in column (Check-in! / enter the hotel, and a box for new visitors or the player); in the
	 * middle the tabs and the page; on the right a banner. Pictures and colours: housekeeping, Theme settings.
	 */
	let { data, children }: { data: LayoutData; children: Snippet } = $props();
	/**
	 * The page's own <svelte:head> title wins; this one is only a fallback. Read once: Svelte writes document.title
	 * again whenever a title's value is re-read, and the layout's data is re-read after every form action, so a
	 * reactive fallback here replaced the page's title with the bare hotel name (a voucher redeemed, a purchase).
	 */
	const fallbackTitle = untrack(() => data.site.hotelName);

	// This theme has no dark look: drop the dark class a dark housekeeping leaves on <html> (housekeeping puts it back).
	$effect(() => {
		document.documentElement.classList.remove('dark');
	});

	const translate = useTranslator();
	const t = $derived(translate());
	const path = $derived(page.url.pathname);
	const look = $derived(data.themeSettings['habbo-origins'] ?? {});
	/** Today's site design for this visitor (housekeeping: Themes → Designs): its colours and logo win. */
	const design = $derived(data.design);
	const logo = $derived(design?.logo || look.logo || data.site.logo);
	/** The banner on the right; left out on a player's home so its wide canvas fits without scrolling sideways. */
	const showBanner = $derived(!!look.side_banner && !page.url.pathname.startsWith('/home/'));

	/**
	 * The four Origins tabs, each with its own line of pages in the top strip of the orange block (as Origins shows
	 * the news categories there). Pages switched off in Theme settings are left out.
	 */
	type Link = { href: string; label: string; also?: string[] };
	type Section = { href: string; label: string; match: string[]; links: Link[] };
	const helpHref = $derived(data.user || helpArticlesOn(data.themeSettings) ? '/help-center' : '/help-center/rules');
	const sections = $derived<Section[]>([
		{
			href: data.user ? '/user/me' : '/',
			label: 'Home',
			match: ['/user', '/home', '/battle-pass', '/games', '/collectibles', '/draw-badge', '/logo-generator', '/register', '/forgot-password', '/reset-password', '/two-factor-challenge', '/login'],
			links: data.user
				? [
						{ href: '/user/me', label: 'My page' },
						{ href: `/home/${encodeURIComponent(data.user.username)}`, label: 'My home' },
						...(gamesOn(data.themeSettings)
							? [
									{ href: '/games', label: 'Games' },
									{ href: '/games/highscores', label: 'Highscores' }
								]
							: []),
						...(battlePassOn(data.themeSettings) ? [{ href: '/battle-pass', label: 'Battle pass' }] : []),
						{ href: '/user/settings/account', label: 'Settings', also: ['/user/settings', '/user/design'] }
					]
				: [
						{ href: '/', label: 'Home' },
						{ href: '/login', label: 'Log in', also: ['/two-factor-challenge'] },
						{ href: '/register', label: 'Check-in!' },
						{ href: '/forgot-password', label: 'Forgot your password?', also: ['/reset-password'] }
					]
		},
		{
			href: helpHref,
			label: 'Help',
			match: ['/help-center', '/safety', '/playing'],
			links: [
				{ href: helpHref, label: 'Help center', also: ['/help-center/tickets', '/help-center/requests'] },
				{ href: '/help-center/rules', label: 'Rules' },
				{ href: '/safety', label: 'Safety' },
				{ href: '/playing/about', label: 'What is :hotel?', also: ['/playing'] }
			]
		},
		{
			href: '/shop',
			label: 'Shop',
			match: ['/shop', '/values'],
			links: [
				{ href: '/shop', label: 'Shop' },
				{ href: '/shop/prepaid', label: 'Vouchers' },
				...(data.user && data.exchange ? [{ href: '/shop/exchange', label: 'Exchange' }] : []),
				...(data.user ? [{ href: '/shop/history', label: 'Purchase history' }] : []),
				{ href: '/values', label: 'Rare values' }
			]
		},
		{
			href: '/community/articles',
			label: 'Community',
			match: ['/community', '/leaderboard', '/changelog'],
			links: [
				{ href: '/community/articles', label: 'News', also: ['/community/article'] },
				...(eventsOn(data.themeSettings) ? [{ href: '/community/events', label: 'Events' }] : []),
				{ href: '/community/photos', label: 'Photos' },
				...(data.user && radioOn(data.themeSettings) ? [{ href: '/community/radio', label: 'Radio' }] : []),
				...(data.user && livecamOn(data.themeSettings) ? [{ href: '/community/livecam', label: 'Livecam' }] : []),
				{ href: '/community/polls', label: 'Polls' },
				{ href: '/community/rooms', label: 'Rooms' },
				{ href: '/community/groups', label: 'Groups' },
				{ href: '/community/staff', label: 'Staff', also: ['/community/staff-applications', '/community/vacancies'] },
				{ href: '/community/teams', label: 'Teams', also: ['/community/team-applications'] },
				{ href: '/community/fansites', label: 'Fansites' },
				{ href: '/leaderboard', label: 'Leaderboards' },
				...(achievementsOn(data.themeSettings) ? [{ href: '/community/achievements', label: 'Achievements' }] : []),
				...(changelogOn(data.themeSettings) ? [{ href: '/changelog', label: 'Changelog' }] : [])
			]
		}
	]);
	const under = (prefix: string) => prefix !== '/' && (path === prefix || path.startsWith(`${prefix}/`));
	/** The tab of this page: the one with the longest matching path (the front page belongs to Home). */
	const section = $derived(
		path === '/'
			? sections[0]
			: (sections
					.map((each) => ({ each, length: Math.max(-1, ...each.match.filter(under).map((prefix) => prefix.length)) }))
					.filter((item) => item.length >= 0)
					.sort((a, b) => b.length - a.length)[0]?.each ?? null)
	);
	const linkScore = (link: Link) => {
		const own = link.href.split('?')[0];
		if (path === own) return 1000;
		return Math.max(-1, ...[own, ...(link.also ?? [])].filter((prefix) => prefix !== '/' && under(prefix)).map((prefix) => prefix.length));
	};
	/** The page of this tab that is open (the most specific match). */
	const activeLink = $derived(section ? (section.links.map((link) => ({ link, score: linkScore(link) })).filter((item) => item.score >= 0).sort((a, b) => b.score - a.score)[0]?.link ?? null) : null);

	const number = (value: number) => new Intl.NumberFormat(data.locale).format(value);
	const languageHref = (code: string) => {
		const url = new URL(page.url.href);
		url.searchParams.set('lang', code);
		return `${url.pathname}${url.search}`;
	};

	// The login posts to /login, another route: its answer is kept here (as Atom-Theme's LoginForm).
	let busy = $state(false);
	let failure = $state<{ loginError?: string; username?: string } | null>(null);
	let captcha = $state<{ reset: () => void }>();
	const hasCaptcha = $derived(!!(data.captcha.turnstile || data.captcha.recaptcha));
</script>

<svelte:head>
	<title>{fallbackTitle}</title>
</svelte:head>

<div class={['ho', design?.background && 'ho-has-design-bg']} style:--ho-design-bg={design?.background ? `url("${design.background}")` : undefined} style:--ho-page={design?.surfaceDeep ?? look.background_colour} style:--ho-orange={design?.secondary ?? look.container_colour} style:--ho-accent={design?.accent ?? look.accent_colour} data-design={design?.slug}>
	<!-- The Origins top bar: the login (or the player's buttons) and Play, over the whole width. -->
	<header class="ho-topbar">
		<div class="ho-wrap ho-topbar-inner">
			{#if data.user}
				<!-- The Origins player menu: the head in a ring, the name, then settings (and housekeeping) and logout. -->
				<div class="ho-user">
					<a href="/user/me" class="ho-usermenu" title={t('My page')}>
						<span class="ho-usermenu-avatar"><img src={`${data.site.avatarImager}${data.user.look}&headonly=1&direction=3&head_direction=3&size=l`} alt="" /></span>
						<span class="ho-usermenu-name">{data.user.username}</span>
					</a>
					<a href="/user/notifications" class="ho-round-button ho-bell" title={t('Notifications')} aria-label={data.unread > 0 ? `${t('Notifications')} (${data.unread})` : t('Notifications')}>
						<svg viewBox="0 0 20 20" aria-hidden="true"><path fill="currentColor" d="M10 1.5a1.3 1.3 0 0 0-1.3 1.3v.6A5.5 5.5 0 0 0 4.5 8.8v4l-1.8 2.4v.8h14.6v-.8l-1.8-2.4v-4a5.5 5.5 0 0 0-4.2-5.4v-.6A1.3 1.3 0 0 0 10 1.5zM7.8 17a2.2 2.2 0 0 0 4.4 0z" /></svg>
						{#if data.unread > 0}<span class="ho-bell-count" aria-hidden="true">{data.unread > 99 ? '99+' : data.unread}</span>{/if}
					</a>
					<a href="/user/settings/account" class="ho-round-button" title={t('Settings')} aria-label={t('Settings')}>
						<svg viewBox="0 0 20 20" aria-hidden="true"><path fill="currentColor" d="M8.6 1h2.8l.5 2.3 1.6.7 2-1.3 2 2-1.3 2 .7 1.6 2.3.5v2.8l-2.3.5-.7 1.6 1.3 2-2 2-2-1.3-1.6.7-.5 2.3H8.6l-.5-2.3-1.6-.7-2 1.3-2-2 1.3-2-.7-1.6L.8 11.4V8.6l2.3-.5.7-1.6-1.3-2 2-2 2 1.3 1.6-.7zM10 7a3 3 0 1 0 0 6 3 3 0 0 0 0-6z" /></svg>
					</a>
					{#if data.housekeeping}
						<a href="/housekeeping" data-sveltekit-reload class="ho-round-button" title={t('Housekeeping')} aria-label={t('Housekeeping')}>
							<svg viewBox="0 0 20 20" aria-hidden="true"><path fill="currentColor" d="M13 1a6 6 0 0 0-5.7 7.9L1 15.2V19h3.8v-2.2H7v-2.2h2.2l1.9-1.9A6 6 0 1 0 13 1zm1.6 3a1.4 1.4 0 1 1 0 2.8 1.4 1.4 0 0 1 0-2.8z" /></svg>
						</a>
					{/if}
					<form method="POST" action="/logout">
						<button class="ho-round-button" title={t('Logout')} aria-label={t('Logout')}>
							<svg viewBox="0 0 20 20" aria-hidden="true"><path fill="currentColor" d="M10 1a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm1 4.5 4.5 4.5-4.5 4.5V12H5V8h6z" /></svg>
						</button>
					</form>
				</div>
			{:else if showsAds({ ads: data.ads, consent: data.consent }, page)}
				<!-- On a page with ads the login is a page of its own: no password is typed next to Google's scripts. -->
				<div class="ho-login"><a href={`/login?next=${encodeURIComponent(page.url.pathname)}`} class="ho-button">{t('Login')}</a></div>
			{:else}
				<div class="ho-login">
					<form
						method="POST"
						action="/login"
						{@attach enhance(() => {
							busy = true;
							failure = null;
							return async ({ result }) => {
								busy = false;
								if (result.type === 'failure') {
									failure = (result.data as typeof failure) ?? { loginError: t('These credentials do not match our records.') };
									captcha?.reset();
								} else await applyAction(result);
							};
						})}
					>
						<div class="ho-login-fields">
							<input class="ho-input" name="username" autocomplete="username" placeholder={t('Name of your Habbo')} aria-label={t('Name of your Habbo')} value={failure?.username ?? ''} required />
							<input class="ho-input" name="password" type="password" autocomplete="current-password" placeholder={t('Password')} aria-label={t('Password')} required />
							<a href="/forgot-password" class="ho-forgot">{t("I've forgotten my password")}</a>
						</div>
						<button class="ho-button" disabled={busy}>{t("Let's go!")}</button>
						{#if hasCaptcha}<div class="ho-captcha"><Captcha bind:this={captcha} config={data.captcha} locale={data.locale} /></div>{/if}
					</form>
					{#if failure?.loginError}<p class="ho-login-error" role="alert">{failure.loginError}</p>{/if}
				</div>
			{/if}
			<!-- Play: only for a logged-in player (a visitor logs in or checks in first). -->
			{#if data.user}
				<a href="/game/nitro" target="hotel-client" data-sveltekit-reload class="ho-play">
					<span>{t('Play')}</span>
					<svg viewBox="0 0 20 24" aria-hidden="true">
						<path fill="#7a4a16" d="M3 6h14v17H3z" />
						<path fill="#f2a33a" d="M4 7h12v15H4z" />
						<path fill="#c0392b" d="M2 3h16l-1 4H3z" />
						<path fill="#ffe27a" d="M6 9h3v3H6zm5 0h3v3h-3zM6 14h3v3H6zm5 0h3v3h-3z" />
						<path fill="#7a4a16" d="M8.5 18h3v4h-3zM9 0h2v3H9z" />
					</svg>
				</a>
			{/if}
		</div>
	</header>

	<div class={['ho-wrap ho-columns', !showBanner && 'ho-no-right']}>
		<aside class="ho-left">
			<a href={data.user ? '/user/me' : '/'} class="ho-logo" aria-label={data.site.hotelName}>
				{#if logo}<img src={logo} alt={data.site.hotelName} />{:else}<span class="ho-logo-text">{data.site.hotelName}</span>{/if}
			</a>

			<div class="ho-checkin ho-frame">
				{#if look.checkin_image}
					<!-- The picture is the same link as the text under it, as on the Origins pages. -->
					{#if data.user}
						<a href="/game/nitro" target="hotel-client" data-sveltekit-reload tabindex="-1" aria-hidden="true"><img src={look.checkin_image} alt="" /></a>
					{:else}
						<a href="/register" tabindex="-1" aria-hidden="true"><img src={look.checkin_image} alt="" /></a>
					{/if}
				{/if}
				{#if data.user}
					<a href="/game/nitro" target="hotel-client" data-sveltekit-reload class="ho-checkin-link">{t('Enter :hotel', { hotel: data.site.hotelName })}</a>
				{:else}
					<a href="/register" class="ho-checkin-link">{t('Check-in!')}</a>
				{/if}
			</div>

			{#if data.user}
				<div class="ho-box ho-frame">
					<div class="ho-box-head">{data.user.username}</div>
					<div class="ho-box-body ho-player">
						<img src={`${data.site.avatarImager}${data.user.look}&direction=2&head_direction=3&gesture=sml&size=n`} alt="" />
						{#if data.user.motto}<p>{data.user.motto}</p>{/if}
						{#if data.wallet}
							<div class="ho-wallet">
								<span><img src="/themes/habbo-template/icons/credits.png" alt="" />{number(data.wallet.credits)} {t('Credits')}</span>
								<span><img src="/themes/habbo-template/icons/duckets.png" alt="" />{number(data.wallet.duckets)} {t('Duckets')}</span>
								<span><img src="/themes/habbo-template/icons/diamonds.png" alt="" />{number(data.wallet.diamonds)} {t('Diamonds')}</span>
							</div>
						{/if}
					</div>
				</div>
			{:else}
				<div class="ho-box ho-frame">
					<div class="ho-box-head">{t('New to :hotel?', { hotel: data.site.hotelName })}</div>
					<div class="ho-box-body">
						<p>{t('Join :hotel and become part of a friendly online community.', { hotel: data.site.hotelName })}</p>
						<p><b>{t('How to get started:')}</b></p>
						<ol class="ho-steps">
							<li><a href="/register">{t('Check-in!')}</a></li>
							<li>{t('Choose your clothes and a name for your Habbo, enter your email address and accept the rules: then you are a Habbo!')}</li>
						</ol>
					</div>
				</div>
			{/if}

			<nav class="ho-side-links" aria-label={t('Links')}>
				<a href="/playing/about">{t('What is :hotel?', { hotel: data.site.hotelName })}</a>
				<a href="/safety">{t('Safety')}</a>
				<a href="/help-center/rules">{t('Rules')}</a>
				{#if data.site.discord}<a href={data.site.discord} target="_blank" rel="noopener noreferrer">{t('Discord')}</a>{/if}
			</nav>
		</aside>

		<main class="ho-main">
			<nav class="ho-tabs" aria-label={t('Menu')}>
				{#each sections as tab (tab.label)}
					<a href={tab.href} class="ho-tab" aria-current={tab === section ? 'page' : undefined}>{t(tab.label)}</a>
				{/each}
			</nav>
			<div class="ho-page ho-frame">
				{#if section && section.links.length > 1}
					<nav class="ho-subnav" aria-label={t(section.label)}>
						<ul>
							{#each section.links as link (link.href)}
								<li><a href={link.href} aria-current={link === activeLink ? 'page' : undefined}>{t(link.label, { hotel: data.site.hotelName })}</a></li>
							{/each}
						</ul>
					</nav>
				{/if}
				<div class="ho-content">
					{#if page.url.searchParams.has('reset')}
						<p class="col-span-12 rounded bg-green-600 p-3 text-white">{t('Your password has been successfully reset!')}</p>
					{/if}
					{@render children()}
				</div>
			</div>
		</main>

		{#if showBanner}
			<aside class="ho-right-column ho-frame" aria-hidden="true"><div><img src={look.side_banner} alt="" /></div></aside>
		{/if}
	</div>

	<footer class="ho-footer">
		<div class="ho-wrap">
			<div class="ho-footer-links">
				<a href="/playing/about">{t('What is :hotel?', { hotel: data.site.hotelName })}</a>
				<a href="/playing/hotel-way">{t(':hotel Way', { hotel: data.site.hotelName })}</a>
				<a href="/safety">{t('Safety')}</a>
				<a href="/help-center/rules">{t('Rules')}</a>
				<a href="/community/articles">{t('News')}</a>
				<button type="button" onclick={() => window.dispatchEvent(new Event('octane:cookie-settings'))}>{t('Cookie settings')}</button>
			</div>
			<p>&copy; {new Date().getFullYear()} {data.site.hotelName} · {t(':hotel is a not for profit educational project', { hotel: data.site.hotelName })}</p>
			{#if data.locales.length > 1}
				<nav class="ho-lang" aria-label={t('Language')}>
					{#each data.locales as code (code)}
						<a href={languageHref(code)} data-sveltekit-reload aria-current={code === data.locale ? 'true' : undefined} title={code.toUpperCase()}>
							<img src={`/assets/images/icons/flags/${code}.png`} alt={code.toUpperCase()} class="h-4" />
						</a>
					{/each}
				</nav>
			{/if}
		</div>
	</footer>
</div>
