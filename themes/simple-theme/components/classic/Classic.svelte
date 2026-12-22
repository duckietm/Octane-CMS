<script lang="ts">
	import { page } from '$app/state';
	import { useTranslator } from '#lib/i18n.ts';
	import { achievementsOn, battlePassOn, gamesOn, changelogOn, eventsOn, helpArticlesOn, livecamOn, type LayoutData } from '#lib/theme.ts';
	import type { Snippet } from 'svelte';
	import '../../classic.css';

	/**
	 * simple-theme's frame for every page but the login screen, in the style of a hotel website from around 2010: a sky
	 * blue header with the logo, the players online and the wallet, a row of tabs with a strip of sub-pages under it,
	 * white boxes with coloured title bars, and a small grey footer with the languages. Pages written for this frame
	 * (the news) bring their own columns; every other page gets the twelve-column grid the shared pages are laid out on
	 * (`grid`).
	 */
	let { data, children, grid = false }: { data: LayoutData; children: Snippet; grid?: boolean } = $props();
	const translate = useTranslator();
	const t = $derived(translate());
	const path = $derived(page.url.pathname);
	const design = $derived(data.design);
	const logo = $derived(design?.logo || data.site.logo);

	type Link = { href: string; label: string; also?: string[] };
	type Section = { href: string; label: string; match: string[]; links: Link[] };
	const helpHref = $derived(data.user || helpArticlesOn(data.themeSettings) ? '/help-center' : '/help-center/rules');
	const sections = $derived<Section[]>([
		{
			href: data.user ? '/user/me' : '/',
			label: 'Home',
			match: ['/user', '/home', '/battle-pass', '/games', '/collectibles', '/draw-badge', '/logo-generator', '/two-factor-challenge', '/login'],
			links: data.user
				? [
						{ href: '/user/me', label: 'My page' },
						{ href: `/home/${encodeURIComponent(data.user.username)}`, label: 'My home' },
						{ href: '/draw-badge', label: 'Badge Drawer' },
						...(gamesOn(data.themeSettings)
							? [
									{ href: '/games', label: 'Games' },
									{ href: '/games/highscores', label: 'Highscores' }
								]
							: []),
						...(battlePassOn(data.themeSettings) ? [{ href: '/battle-pass', label: 'Battle pass' }] : []),
						{ href: '/user/settings/account', label: 'Settings', also: ['/user/settings', '/user/design'] }
					]
				: []
		},
		{
			href: '/community/articles',
			label: 'Community',
			match: ['/community', '/leaderboard', '/changelog'],
			links: [
				{ href: '/community/articles', label: 'News', also: ['/community/article'] },
				...(data.user ? [{ href: '/community', label: 'Community' }] : []),
				...(eventsOn(data.themeSettings) ? [{ href: '/community/events', label: 'Events' }] : []),
				{ href: '/community/photos', label: 'Photos' },
				...(data.user && livecamOn(data.themeSettings) ? [{ href: '/community/livecam', label: 'Livecam' }] : []),
				{ href: '/community/polls', label: 'Polls' },
				{ href: '/community/rooms', label: 'Rooms' },
				{ href: '/community/groups', label: 'Groups' },
				{ href: '/community/staff', label: 'Staff', also: ['/community/staff-applications', '/community/vacancies'] },
				{ href: '/community/teams', label: 'Teams', also: ['/community/team-applications'] },
				{ href: '/community/tags', label: 'Tags' },
				{ href: '/community/fansites', label: 'Fansites' },
				{ href: '/leaderboard', label: 'Leaderboards' },
				...(achievementsOn(data.themeSettings) ? [{ href: '/community/achievements', label: 'Achievements' }] : []),
				...(changelogOn(data.themeSettings) ? [{ href: '/changelog', label: 'Changelog' }] : [])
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
			href: helpHref,
			label: 'Help',
			match: ['/help-center', '/safety', '/playing'],
			links: [
				// Without the help articles a guest's help center is the rules page: one link for both.
				...(helpHref === '/help-center/rules' ? [] : [{ href: helpHref, label: 'Help center', also: ['/help-center/tickets', '/help-center/requests'] }]),
				{ href: '/help-center/rules', label: 'Rules' },
				{ href: '/safety', label: 'Safety' }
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
		if (path === link.href) return 1000;
		return Math.max(-1, ...[link.href, ...(link.also ?? [])].filter(under).map((prefix) => prefix.length));
	};
	/** The page of this tab that is open (the most specific match). */
	const activeLink = $derived(section ? (section.links.map((link) => ({ link, score: linkScore(link) })).filter((item) => item.score >= 0).sort((a, b) => b.score - a.score)[0]?.link ?? null) : null);

	const number = (value: number) => new Intl.NumberFormat(data.locale).format(value);
	const languageHref = (code: string) => {
		const url = new URL(page.url.href);
		url.searchParams.set('lang', code);
		return `${url.pathname}${url.search}`;
	};

	// The old sites had no dark mode: a "dark" left on <html> by another theme would turn the shared pages dark.
	$effect(() => {
		document.documentElement.classList.remove('dark');
	});
</script>

<svelte:head>
	<title>{data.site.hotelName}</title>
</svelte:head>

<div class="classic-site" data-design={design?.slug}>
	<header class="classic-header" style:--classic-header-image={design?.background ? `url(${JSON.stringify(design.background)})` : undefined}>
		{#if data.user}
			<div class="classic-topbar">
				<div class="classic-wrap classic-topbar-inner">
					{#if data.wallet}
						<ul class="classic-wallet">
							{#each [['nav-credit-icon', data.wallet.credits, 'Credits'], ['nav-ducket-icon', data.wallet.duckets, 'Duckets'], ['nav-diamond-icon', data.wallet.diamonds, 'Diamonds']] as const as [icon, amount, label] (label)}
								<li><span class="classic-wallet-icon {icon}" aria-hidden="true"></span><b>{number(amount)}</b> {t(label)}</li>
							{/each}
						</ul>
					{/if}
					<div class="classic-topbar-links">
						<span>{data.user.username}</span>
						{#if data.housekeeping}<a href="/housekeeping" data-sveltekit-reload class="classic-topbar-staff">{t('Housekeeping')}</a>{/if}
						<a href="/user/notifications">{t('Notifications')}{data.unread > 0 ? ` (${data.unread})` : ''}</a>
						<a href="/user/settings/account">{t('Settings')}</a>
						<form method="POST" action="/logout" class="classic-inline"><button class="classic-topbar-button">{t('Logout')}</button></form>
					</div>
				</div>
			</div>
		{/if}
		<div class="classic-wrap classic-header-inner">
			<a href={data.user ? '/user/me' : '/'} class="classic-logo" aria-label={data.site.hotelName}>
				{#if logo}<img src={logo} alt={data.site.hotelName} />{:else}<span>{data.site.hotelName}</span>{/if}
			</a>
			<div class="classic-header-side">
				<p class="classic-online">{t(':count online', { count: data.online })}</p>
				{#if data.user}
					<!-- A full page load: the game page is plain HTML with its own scripts. -->
					<a href="/game/nitro" data-sveltekit-reload class="classic-enter">{t('Enter the hotel')} &raquo;</a>
				{:else}
					<div class="classic-guest">
						<a href="/" class="classic-button classic-button-blue">{t('Log in')}</a>
						<a href="/register" class="classic-button classic-button-green">{t('Join now')}</a>
					</div>
				{/if}
			</div>
		</div>
		<nav class="classic-wrap classic-tabs" aria-label={t('Menu')}>
			{#each sections as tab (tab.label)}
				<a href={tab.href} class={['classic-tab', section === tab && 'is-active']} aria-current={section === tab ? 'page' : undefined}>{t(tab.label)}</a>
			{/each}
			{#if data.site.discord}
				<a href={data.site.discord} target="_blank" rel="noopener" class="classic-tab classic-tab-plain">{t('Discord')}</a>
			{/if}
		</nav>
	</header>
	{#if section && section.links.length > 0}
		<nav class="classic-subtabs" aria-label={t(section.label)}>
			<div class="classic-wrap classic-subtabs-inner">
				{#each section.links as link (link.label)}
					<a href={link.href} class={[activeLink === link && 'is-active']} aria-current={activeLink === link ? 'page' : undefined}>{t(link.label, { hotel: data.site.hotelName })}</a>
				{/each}
				{#if section === sections[0] && data.logoGenerator}<a href="/housekeeping/logo" data-sveltekit-reload>{t('Logo generator')}</a>{/if}
			</div>
		</nav>
	{/if}

	<main class={['classic-wrap classic-main', grid && 'classic-main-grid']}>
		{#if page.url.searchParams.has('reset')}
			<p class="classic-notice col-span-12">{t('Your password has been successfully reset!')}</p>
		{/if}
		{#if grid}
			<div class="classic-grid grid grid-cols-12 gap-x-3 gap-y-6">{@render children()}</div>
		{:else}
			{@render children()}
		{/if}
	</main>

	<footer class="classic-wrap classic-footer">
		<nav class="classic-languages" aria-label={t('Language')}>
			{#each data.locales as code (code)}
				<a href={languageHref(code)} data-sveltekit-reload aria-current={code === data.locale ? 'true' : undefined} title={code.toUpperCase()}>
					<img src={`/assets/images/icons/flags/${code}.png`} alt={code.toUpperCase()} />
				</a>
			{/each}
		</nav>
		<p>
			&copy; {new Date().getFullYear()} {t(':hotel is a not for profit educational project', { hotel: data.site.hotelName })}
			· <button type="button" class="classic-footer-button" onclick={() => window.dispatchEvent(new Event('octane:cookie-settings'))}>{t('Cookie settings')}</button>
		</p>
	</footer>
</div>
