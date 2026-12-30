<script lang="ts">
	// The theme's fonts come from this site (open font licence), so no visitor data goes to Google Fonts.
	import '@fontsource/ubuntu/400.css';
	import '@fontsource/ubuntu/400-italic.css';
	import '@fontsource/ubuntu/500.css';
	import '@fontsource/ubuntu/700.css';
	import '@fontsource/ubuntu-condensed/400.css';
	import { page } from '$app/state';
	import CommunityTabs from '#theme/components/CommunityTabs.svelte';
	import HeroLogin from '#theme/components/HeroLogin.svelte';
	import NavIcon from '#theme/components/NavIcon.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import { achievementsOn, battlePassOn, gamesOn, changelogOn, eventsOn, livecamOn, radioOn, type LayoutData } from '#lib/theme.ts';
	import { untrack, type Snippet } from 'svelte';

	/**
	 * habbo-template's frame: a sticky top bar (logo, tagline, join or enter-hotel button), on the guest front page
	 * a hero with the hotel picture and the login panel, else a band with the player; the navigation strip; the
	 * page; the footer. Pages from Atom-Theme render inside `.hb-content` on a light background.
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
	const front = $derived(path === '/' && !data.user);
	/** The Community section's pages carry its tabs (the community front page too, drawn by Atom-Theme). */
	const changelog = $derived(changelogOn(data.themeSettings));
	const events = $derived(eventsOn(data.themeSettings));
	const achievements = $derived(achievementsOn(data.themeSettings));
	const livecam = $derived(!!data.user && livecamOn(data.themeSettings));
	const radio = $derived(!!data.user && radioOn(data.themeSettings));
	/** Today's site design for this visitor (housekeeping: Themes → Designs), or null. */
	const design = $derived(data.design);
	const logo = $derived(design?.logo || data.site.logo);
	const communityTabs = $derived(['/community', '/community/photos', '/community/polls', '/community/rooms', '/community/groups', '/community/fansites', '/community/articles', ...(events ? ['/community/events'] : []), ...(achievements ? ['/community/achievements'] : []), ...(livecam ? ['/community/livecam'] : []), ...(radio ? ['/community/radio'] : []), ...(changelog ? ['/changelog'] : [])].includes(path) || path.startsWith('/community/groups'));
	let navOpen = $state(false);
	/** This theme's settings (housekeeping: Theme settings). */
	const look = $derived(data.themeSettings['habbo-template'] ?? {});

	type Item = { href: string; label: string; icon: 'home' | 'community' | 'news' | 'shop' | 'trophy' | 'gem' | 'help' | 'chat' | 'cards' | 'ticket' | 'game'; match: string };
	const items = $derived<Item[]>(
		data.user
			? [
					{ href: '/user/me', label: 'Home', icon: 'home', match: '/user' },
					{ href: '/community', label: 'Community', icon: 'community', match: '/community' },
					...(gamesOn(data.themeSettings)
						? [{ href: '/games', label: 'Games', icon: 'game', match: '/games' } as Item, { href: '/games/highscores', label: 'Highscores', icon: 'trophy', match: '/games/highscores' } as Item]
						: []),
					// Only while the battle pass is switched on (housekeeping: Theme settings).
					...(battlePassOn(data.themeSettings) ? [{ href: '/battle-pass', label: 'Battle pass', icon: 'ticket', match: '/battle-pass' } as Item] : []),
					{ href: '/shop', label: 'Shop', icon: 'shop', match: '/shop' },
					{ href: '/leaderboard', label: 'Leaderboards', icon: 'trophy', match: '/leaderboard' },
					{ href: '/values', label: 'Rare values', icon: 'gem', match: '/values' },
					{ href: '/collectibles', label: 'Collectibles', icon: 'cards', match: '/collectibles' },
					{ href: '/playing/about', label: 'Playing :hotel', icon: 'help', match: '/playing' }
				]
			: [
					{ href: '/', label: 'Home', icon: 'home', match: '/' },
					{ href: '/community', label: 'Community', icon: 'community', match: '/community' },
					{ href: '/community/articles', label: 'News', icon: 'news', match: '/community/article' },
					{ href: '/shop', label: 'Shop', icon: 'shop', match: '/shop' },
					{ href: '/collectibles', label: 'Collectibles', icon: 'cards', match: '/collectibles' },
					{ href: '/playing/about', label: 'Playing :hotel', icon: 'help', match: '/playing' }
				]
	);
	const matches = (item: Item) => (item.match === '/' ? path === '/' : (item.match === '/playing' && path === '/safety') || path === item.match || path.startsWith(item.match === '/community/article' ? item.match : `${item.match}/`));
	/** The most specific item that matches is the active one (News over Community on /community/articles). */
	const active = $derived(items.filter(matches).sort((a, b) => b.match.length - a.match.length)[0]?.href ?? null);
	const current = (item: Item) => item.href === active;

	const number = (value: number) => new Intl.NumberFormat(data.locale).format(value);
	const languageHref = (code: string) => {
		const url = new URL(page.url.href);
		url.searchParams.set('lang', code);
		return `${url.pathname}${url.search}`;
	};

	$effect(() => {
		void path;
		navOpen = false;
	});
</script>

<svelte:head>
	<title>{fallbackTitle}</title>
</svelte:head>

<!-- Colours from the housekeeping's Theme settings (each falls back to theme.css when not set). -->
<!-- A live site design (housekeeping: Themes → Designs) wins: its colours, page picture and logo. -->
<div
	class={['hb', design && 'hb-has-design', design?.background && 'hb-has-design-bg']}
	style:--hb-top={design?.surfaceDeep ?? look.top_bar}
	style:--hb-hero-from={design?.secondary ?? look.hero_from}
	style:--hb-hero-to={design?.surfaceDeep ?? look.hero_to}
	style:--hb-page-from={design?.surface}
	style:--hb-page-to={design?.surfaceDeep}
	style:--hb-box={design?.surfaceRaised}
	style:--hb-box-head={design?.surface}
	style:--hb-link={design?.accent}
	style:--hb-design-accent={design?.accent}
	style:--hb-design-bg={design?.background ? `url(${JSON.stringify(design.background)})` : undefined}
	data-design={design?.slug}
>
	<header class={['hb-top', front && 'hb-over']}>
		<div class="hb-wrap hb-top-inner">
			<a href={data.user ? '/user/me' : '/'} class="hb-logo" aria-label={data.site.hotelName}>
				{#if logo}<img src={logo} alt={t('Hotel logo')} />{:else}<span class="hb-logo-text hb-condensed">{data.site.hotelName}</span>{/if}
			</a>

			<p class={['hb-tagline hb-condensed', data.user && 'hb-tagline-online']}>
				{data.user ? (data.online > 0 ? t(':online Online', { online: number(data.online) }) : t('Only the furni is online right now...')) : t('Make friends & chat in a virtual world')}
			</p>

			<div class="hb-top-end">
				{#if data.user}
					<a href="/game/nitro" target="hotel-client" data-sveltekit-reload class="hb-play" aria-label={t('Enter :hotel', { hotel: data.site.hotelName })}>
						<span class="hb-play-text">{t('Play in browser')}</span>
						<svg class="hb-play-icon" viewBox="0 0 20 24" aria-hidden="true">
							<!-- a small hotel: roof, lit windows, door (own drawing) -->
							<path fill="#7a4a16" d="M3 6h14v17H3z" />
							<path fill="#f2a33a" d="M4 7h12v15H4z" />
							<path fill="#c0392b" d="M2 3h16l-1 4H3z" />
							<path fill="#ffe27a" d="M6 9h3v3H6zm5 0h3v3h-3zM6 14h3v3H6zm5 0h3v3h-3z" />
							<path fill="#7a4a16" d="M8.5 18h3v4h-3zM9 0h2v3H9z" />
						</svg>
					</a>
					<details class="hb-user">
						<summary aria-label={t('Menu')}>
							<span class="hb-user-name">{data.user.username}</span>
							<span class="hb-user-face"><img class="hb-user-head" src={`${data.site.avatarImager}${data.user.look}&headonly=1&direction=2&head_direction=3&gesture=sml`} alt="" /></span>
						</summary>
						<div class="hb-menu">
							<a href="/user/me">{t('Home')}</a>
							<a href={`/home/${encodeURIComponent(data.user.username)}`}>{t('My Home')}</a>
							<a href="/draw-badge">{t('Badge Drawer')}</a>
							<a href="/user/notifications">{t('Notifications')}{data.unread > 0 ? ` (${data.unread})` : ''}</a>
							<a href="/user/settings/account">{t('Settings')}</a>
							<a href="/help-center">{t('Help center')}</a>
							{#if data.housekeeping}<a href="/housekeeping" data-sveltekit-reload>{t('Housekeeping')}</a>{/if}
							{#if data.logoGenerator && !data.housekeeping}<a href="/housekeeping/logo" data-sveltekit-reload>{t('Logo generator')}</a>{/if}
							<hr />
							<form method="POST" action="/logout"><button>{t('Logout')}</button></form>
						</div>
					</details>
				{:else}
					<a href="/register" class="hb-btn hb-btn-green hb-btn-big">{t('Join for free!')}</a>
				{/if}
			</div>
		</div>
	</header>

	{#if front}
		<section class="hb-hero">
			<div class="hb-wrap hb-hero-inner">
				<div class="hb-hero-art" aria-hidden="true"><img src={look.hero_image || '/themes/habbo-template/hotel-hero.png'} alt="" /></div>
				<HeroLogin providers={data.socialProviders} />
			</div>
		</section>
	{:else}
		<section class="hb-band">
			<div class="hb-wrap hb-band-inner">
				{#if data.user}
					<img class="hb-band-avatar" src={`${data.site.avatarImager}${data.user.look}&direction=2&head_direction=3&gesture=sml`} alt="" />
					<div class="min-w-0">
						<p class="hb-band-name hb-condensed">{t('Hey :name!', { name: data.user.username })}</p>
						{#if data.user.motto}<p class="hb-band-motto truncate">{data.user.motto}</p>{/if}
					</div>
					{#if data.wallet}
						<div class="hb-wallet">
							<span><img src="/themes/habbo-template/icons/credits.png" alt="" />{number(data.wallet.credits)} {t('Credits')}</span>
							<span><img src="/themes/habbo-template/icons/duckets.png" alt="" />{number(data.wallet.duckets)} {t('Duckets')}</span>
							<span><img src="/themes/habbo-template/icons/diamonds.png" alt="" />{number(data.wallet.diamonds)} {t('Diamonds')}</span>
						</div>
					{/if}
				{:else}
					<p class="hb-band-name hb-condensed">{data.site.hotelName}</p>
					<a href="/" class="hb-btn hb-btn-blue ml-auto">{t('Login')}</a>
				{/if}
			</div>
		</section>
	{/if}

	<nav class={['hb-nav hb-condensed', items.length > 6 && 'hb-nav-many']} data-open={navOpen} aria-label={t('Menu')}>
		<div class="hb-wrap">
			<button type="button" class="hb-nav-toggle" aria-expanded={navOpen} onclick={() => (navOpen = !navOpen)}>{t('Menu')}<span aria-hidden="true">☰</span></button>
			<ul>
				{#each items as item (item.href)}
					<li><a href={item.href} aria-current={current(item) ? 'page' : undefined}><NavIcon name={item.icon} />{t(item.label, { hotel: data.site.hotelName })}</a></li>
				{/each}
				{#if data.site.discord}
					<li><a href={data.site.discord} target="_blank" rel="noopener noreferrer"><NavIcon name="chat" />{t('Discord')}</a></li>
				{/if}
			</ul>
		</div>
	</nav>

	<main class="hb-main">
		<div class="hb-wrap hb-content">
			{#if page.url.searchParams.has('reset')}
				<p class="col-span-12 rounded bg-green-600 p-3 text-white">{t('Your password has been successfully reset!')}</p>
			{/if}
			{#if communityTabs}<CommunityTabs {changelog} {events} {achievements} {livecam} {radio} />{/if}
			{@render children()}
		</div>
	</main>

	<footer class="hb-footer">
		<div class="hb-wrap hb-footer-inner">
			<div class="min-w-0">
				<ul class="hb-footer-links">
					<li><a href="/playing/about">{t('What is :hotel?', { hotel: data.site.hotelName })}</a></li>
					<li><a href="/playing/hotel-way">{t(':hotel Way', { hotel: data.site.hotelName })}</a></li>
					<li><a href="/safety">{t('Safety')}</a></li>
					<li><a href="/help-center/rules">{t('Rules')}</a></li>
					<li><a href={data.user ? '/help-center' : '/help-center/rules'}>{t('Help center')}</a></li>
					<li><a href="/community/articles">{t('News')}</a></li>
					{#if !data.user}<li><a href="/register">{t('Create an account')}</a></li>{/if}
					{#if data.site.discord}<li><a href={data.site.discord} target="_blank" rel="noopener noreferrer">{t('Discord')}</a></li>{/if}
					<li><button type="button" class="hb-footer-button" onclick={() => window.dispatchEvent(new Event('octane:cookie-settings'))}>{t('Cookie settings')}</button></li>
				</ul>
				<p class="hb-copy">&copy; {new Date().getFullYear()} {data.site.hotelName} · {t(':hotel is a not for profit educational project', { hotel: data.site.hotelName })}</p>
			</div>
			{#if data.locales.length > 1}
				<nav class="hb-lang" aria-label={t('Language')}>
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
