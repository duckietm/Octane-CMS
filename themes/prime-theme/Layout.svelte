<script lang="ts">
	import '@fontsource/inter/400.css';
	import '@fontsource/inter/500.css';
	import '@fontsource/inter/600.css';
	import '@fontsource/inter/700.css';
	import '@fontsource/inter/800.css';
	import '@fontsource/inter/900.css';
	import { page } from '$app/state';
	import { useTranslator } from '#lib/i18n.ts';
	import type { LayoutData } from '#lib/theme.ts';
	import { untrack, type Snippet } from 'svelte';
	import { accentVariables, designClasses, designVariables } from './components/accent';

	/**
	 * prime-theme: the Hubbo Prime frame (layouts/app.blade.php of the AtomCMS dusk theme). A fixed background, the
	 * floating glass navigation bar (Community and Extras dropdowns, Discord, players online, the account menu), the
	 * mobile menu and the Prime footer. The wrapper .hp-body stands in for the old <body>: it carries the accent
	 * colour variables and the page context classes the Prime stylesheets look for.
	 *
	 * Links load whole pages, as on the old site: every page brings its own Prime stylesheet, and none stays behind
	 * for the next page.
	 */
	let { data, children }: { data: LayoutData; children: Snippet } = $props();
	/**
	 * The page's own <svelte:head> title wins; this one is only a fallback. Read once: Svelte writes document.title
	 * again whenever a title's value is re-read, and the layout's data is re-read after every form action, so a
	 * reactive fallback here replaced the page's title with the bare hotel name (a voucher redeemed, a purchase).
	 */
	const fallbackTitle = untrack(() => data.site.hotelName);

	const translate = useTranslator();
	const t = $derived(translate());
	const path = $derived(page.url.pathname);
	const look = $derived(data.themeSettings['prime-theme'] ?? {});
	/** Today's site design (a season or event, housekeeping: Theme settings → Site designs): its colours, picture and logo win. */
	const design = $derived(data.design);
	const logo = $derived(design?.logo || look.logo || data.site.logo);
	const hotel = $derived(data.site.hotelName);
	const style = $derived([accentVariables(design?.accent ?? look.accent_colour, design?.background || look.background_image), designVariables(design)].filter(Boolean).join(';'));

	const is = (prefix: string) => path === prefix || path.startsWith(`${prefix}/`);

	/** The classes the old layout gave <body> on these pages (the Prime stylesheets of those pages need them). */
	const context = $derived(
		[
			path === '/' && 'hp-index-context',
			(is('/register') || path === '/auth/complete') && 'hp-register-context',
			path === '/two-factor-challenge' && 'hp-two-factor-context',
			path === '/user/me' && 'hp-home-context',
			is('/user/settings') && 'hp-settings-context',
			is('/help-center') && 'hp-help-context',
			is('/community/rooms') && 'hp-frontier-rooms-context'
		].filter(Boolean)
	);

	const communityLinks = $derived([
		{ href: '/community', title: t('Community overview'), text: t('Everything in one place'), icon: '⌂' },
		{ href: '/community/rooms', title: t('Explore rooms'), text: t('The public hotel navigator'), icon: '▦' },
		{ href: '/community/groups', title: t('Groups'), text: t('Players who team up'), icon: '◈' },
		{ href: '/community/photos', title: t('Photos'), text: t('Moments from the hotel'), icon: '▧' },
		// Only while the livecam is switched on (housekeeping: Theme settings).
		...(data.user && look.livecam === '1' ? [{ href: '/community/livecam', title: t('Livecam'), text: t('Watch the hotel live'), icon: '◉' }] : []),
		// Only while the radio is switched on (housekeeping: Theme settings).
		...(data.user && look.radio === '1' ? [{ href: '/community/radio', title: t('Radio'), text: t('DJs, shows and requests'), icon: '♫' }] : []),
		{ href: '/community/polls', title: t('Polls'), text: t('Share your opinion'), icon: '☑' },
		// Only while the event calendar is switched on (housekeeping: Theme settings).
		...(look.events === '1' ? [{ href: '/community/events', title: t('Event calendar'), text: t('Parties, competitions and more'), icon: '◷' }] : []),
		{ href: '/community/staff', title: t('Our team'), text: t('The people behind :hotel', { hotel }), icon: '♟' },
		{ href: '/community/teams', title: t('Teams'), text: t('Builders, event makers and more'), icon: '✦' },
		{ href: '/community/vacancies', title: t('Applications'), text: t('Open positions in the team'), icon: '✎' }
	]);
	const extrasLinks = $derived([
		{ href: '/values', title: t('Rare values'), text: t('What your rares are worth'), icon: '◆' },
		{ href: '/collectibles', title: t('Collectibles'), text: t('Badges, furni and more to collect'), icon: '✦' },
		{ href: '/draw-badge', title: t('Badge drawer'), text: t('Draw your own badge'), icon: '✎' },
		{ href: '/community/tags', title: t('Tags'), text: t('Find players who like what you like'), icon: '#' },
		// Only while the changelog is switched on (housekeeping: Theme settings).
		...(look.changelog === '1' ? [{ href: '/changelog', title: t('Changelog'), text: t("What's new on the website"), icon: '↻' }] : [])
	]);
	const communityActive = $derived(['/community', '/community/rooms', '/community/groups', '/community/photos', '/community/polls', '/community/staff', '/community/teams', '/community/vacancies', '/community/staff-applications', '/community/team-applications', '/community/fansites', '/community/events', '/community/livecam', '/community/radio'].some((prefix) => prefix === '/community' ? path === prefix : is(prefix)));
	const extrasActive = $derived(['/values', '/collectibles', '/draw-badge', '/community/tags', '/changelog'].some(is));
	const helpHref = $derived(data.user ? '/help-center' : '/help-center/rules');

	// Menus: one open at a time, closed by a click elsewhere or Escape (hubbo-unity.js).
	let open = $state<'community' | 'extras' | 'account' | null>(null);
	let mobileOpen = $state(false);
	let scrolled = $state(false);
	const toggle = (menu: 'community' | 'extras' | 'account', event: MouseEvent) => {
		event.stopPropagation();
		open = open === menu ? null : menu;
	};

	const number = (value: number) => new Intl.NumberFormat(data.locale).format(value);
	const languageHref = (code: string) => {
		const url = new URL(page.url.href);
		url.searchParams.set('lang', code);
		return `${url.pathname}${url.search}`;
	};
</script>

<svelte:window
	onscroll={() => (scrolled = window.scrollY > 12)}
	onclick={() => (open = null)}
	onkeydown={(event) => {
		if (event.key === 'Escape') open = null;
	}}
/>

<svelte:head>
	<title>{fallbackTitle}</title>
	<meta name="theme-color" content="#010403" />
</svelte:head>

<div class={['hp-body hubbo-prime-body', ...designClasses(design), ...context]} {style} data-seasonal-theme={design?.slug} data-sveltekit-reload>
	<div class="hp-prime-global-bg" aria-hidden="true">
		<span class="hp-prime-global-bg__glow hp-prime-global-bg__glow--left"></span>
		<span class="hp-prime-global-bg__glow hp-prime-global-bg__glow--right"></span>
	</div>

	<!-- The effects of the Prime events (layouts/app.blade.php), by the design's key. -->
	{#if design?.slug === 'prime_opening'}
		<div class="hp-prime-opening-fx" aria-hidden="true">
			<span class="hp-prime-opening-fx__beam hp-prime-opening-fx__beam--left"></span>
			<span class="hp-prime-opening-fx__beam hp-prime-opening-fx__beam--center"></span>
			<span class="hp-prime-opening-fx__beam hp-prime-opening-fx__beam--right"></span>
			<span class="hp-prime-opening-fx__sparkles"></span>
			<span class="hp-prime-opening-fx__flare"></span>
		</div>
	{:else if design?.slug === 'pride'}
		<div class="hp-pride-fx" aria-hidden="true">
			<span class="hp-pride-fx__beam hp-pride-fx__beam--left"></span>
			<span class="hp-pride-fx__beam hp-pride-fx__beam--center"></span>
			<span class="hp-pride-fx__beam hp-pride-fx__beam--right"></span>
			<span class="hp-pride-fx__confetti"></span>
			<span class="hp-pride-fx__aurora"></span>
		</div>
	{:else if design?.slug === 'hubbo_festival'}
		<div class="hp-festival-fx" aria-hidden="true">
			<span class="hp-festival-fx__beam hp-festival-fx__beam--left"></span>
			<span class="hp-festival-fx__beam hp-festival-fx__beam--center"></span>
			<span class="hp-festival-fx__beam hp-festival-fx__beam--right"></span>
			<span class="hp-festival-fx__shimmer"></span>
		</div>
	{:else if design?.slug === 'neon_nights'}
		<div class="hp-neon-fx" aria-hidden="true">
			<span class="hp-neon-fx__glow hp-neon-fx__glow--left"></span>
			<span class="hp-neon-fx__glow hp-neon-fx__glow--right"></span>
			<span class="hp-neon-fx__rain"></span>
		</div>
	{/if}

	<div id="app" class="hubbo-site-shell">
		<header class={['hp-navbar', scrolled && 'is-scrolled']} data-hp-navbar>
			<div class="hp-container hp-navbar__inner">
				<a href="/" class="hp-navbar__brand" aria-label={t(':hotel home page', { hotel })}>
					{#if logo}<img src={logo} alt={hotel} />{:else}<strong>{hotel}</strong>{/if}
				</a>

				<nav class="hp-navbar__links" aria-label={t('Main navigation')}>
					<a class={['hp-nav-link', (path === '/' || path === '/user/me') && 'is-active']} href="/">
						<span class="hp-nav-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 3 2.5 11h2.7v9h5.1v-5.6h3.4V20h5.1v-9h2.7L12 3Z" /></svg></span>
						<span>{t('Home')}</span>
					</a>

					<a class={['hp-nav-link', is('/community/article') || is('/community/articles') ? 'is-active' : '']} href="/community/articles">
						<span class="hp-nav-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 3h16a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm2 4v3h5V7H6Zm0 6v2h12v-2H6Zm0 4v2h9v-2H6Zm8-10v3h4V7h-4Z" /></svg></span>
						<span>{t('News')}</span>
					</a>

					<div class={['hp-nav-dropdown', communityActive && 'is-active', open === 'community' && 'is-open']} data-hp-dropdown>
						<button class={['hp-nav-link', communityActive && 'is-active']} type="button" aria-haspopup="true" aria-expanded={open === 'community'} onclick={(event) => toggle('community', event)}>
							<span class="hp-nav-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4 21a8 8 0 0 1 16 0H4Zm14-9a3 3 0 1 0 0-6v6Zm2.2 2.2A5.8 5.8 0 0 1 24 20h-3.1a9.8 9.8 0 0 0-2.2-4.9c.5-.4 1-.7 1.5-.9Z" /></svg></span>
							<span>{t('Community')}</span>
							<svg class="hp-nav-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m7 9 5 5 5-5H7Z" /></svg>
						</button>
						<div class="hp-nav-dropdown__panel" role="menu">
							{#each communityLinks as link (link.href)}
								<a href={link.href} role="menuitem"><i>{link.icon}</i><span><strong>{link.title}</strong><small>{link.text}</small></span></a>
							{/each}
						</div>
					</div>

					<a class={['hp-nav-link', is('/leaderboard') && 'is-active']} href="/leaderboard">
						<span class="hp-nav-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M8 3h8v3h4v3a5 5 0 0 1-5 5h-.2A5 5 0 0 1 13 15.8V19h4v2H7v-2h4v-3.2A5 5 0 0 1 9.2 14H9a5 5 0 0 1-5-5V6h4V3Zm0 5H6v1a3 3 0 0 0 2.5 3V8Zm8 0v4A3 3 0 0 0 18 9V8h-2Z" /></svg></span>
						<span>{t('Leaderboards')}</span>
					</a>

					<a class={['hp-nav-link', is('/shop') && 'is-active']} href="/shop">
						<span class="hp-nav-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 4h2l1.1 3H21l-2 8H9l-.7-2H18l.5-2H7.8L5.5 6H4V4Zm5 13a2 2 0 1 1 0 4 2 2 0 0 1 0-4Zm8 0a2 2 0 1 1 0 4 2 2 0 0 1 0-4Z" /></svg></span>
						<span>{t('Shop')}</span>
					</a>

					<div class={['hp-nav-dropdown', extrasActive && 'is-active', open === 'extras' && 'is-open']} data-hp-dropdown>
						<button class={['hp-nav-link', extrasActive && 'is-active']} type="button" aria-haspopup="true" aria-expanded={open === 'extras'} onclick={(event) => toggle('extras', event)}>
							<span class="hp-nav-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m12 2 2.3 4.8 5.2.7-3.8 3.7.9 5.3-4.6-2.5-4.6 2.5.9-5.3-3.8-3.7 5.2-.7L12 2Zm0 5.3-1.1 2.2-2.4.3 1.7 1.7-.4 2.4 2.2-1.2 2.2 1.2-.4-2.4 1.7-1.7-2.4-.3L12 7.3ZM5 18h14v3H5v-3Z" /></svg></span>
							<span>{t('Extras')}</span>
							<svg class="hp-nav-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m7 9 5 5 5-5H7Z" /></svg>
						</button>
						<div class="hp-nav-dropdown__panel" role="menu">
							{#each extrasLinks as link (link.href)}
								<a class={is(link.href) ? 'is-active' : ''} href={link.href} role="menuitem"><i>{link.icon}</i><span><strong>{link.title}</strong><small>{link.text}</small></span></a>
							{/each}
						</div>
					</div>

					<a class={['hp-nav-link hp-nav-link--help', is('/help-center') && 'is-active']} href={helpHref}>
						<span class="hp-nav-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 16.2a1.2 1.2 0 1 1 0 2.4 1.2 1.2 0 0 1 0-2.4Zm1.3-3.1v.7h-2.5v-1.2c0-1.5.8-2.3 2-3.2.9-.7 1.4-1.1 1.4-2 0-1-.8-1.7-2-1.7-1.2 0-2 .7-2.5 1.8L7.5 8.3A5 5 0 0 1 12.3 5c2.8 0 4.6 1.7 4.6 4.2 0 2-1.1 3.1-2.4 4.1-.8.6-1.2 1-1.2 1.8Z" /></svg></span>
						<span>{t('Help')}</span>
					</a>
				</nav>

				<div class="hp-navbar__actions">
					{#if data.site.discord}
						<a class="hp-action hp-action--discord" href={data.site.discord} target="_blank" rel="noopener noreferrer" title="Discord" aria-label={t('Open Discord')}>
							<span class="hp-action__icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M19.5 5.3A16 16 0 0 0 15.7 4l-.5 1.1a14 14 0 0 0-6.4 0L8.3 4a16 16 0 0 0-3.8 1.3C2.1 8.9 1.5 12.4 1.8 15.9a15 15 0 0 0 4.7 2.4l1.1-1.6-1.7-.8.4-.3c3.6 1.7 7.5 1.7 11.1 0l.5.3-1.8.8 1.2 1.6a15 15 0 0 0 4.7-2.4c.4-4.1-.7-7.6-2.5-10.6ZM8.7 14.1c-1.1 0-2-1-2-2.2s.9-2.2 2-2.2 2 1 2 2.2-.9 2.2-2 2.2Zm6.6 0c-1.1 0-2-1-2-2.2s.9-2.2 2-2.2 2 1 2 2.2-.9 2.2-2 2.2Z" /></svg></span>
							<span>Discord</span>
						</a>
					{/if}

					<span class="hp-action hp-action--live" title={t(':count players online', { count: data.online })}>
						<i></i><span class="hp-live-text"><strong>{number(data.online)}</strong> {t('online')}</span>
					</span>

					{#if !data.user}
						{#if path === '/two-factor-challenge'}
							<span class="hp-action hp-action--challenge">
								<span class="hp-action__icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 2 20 5v6c0 5.2-3.2 9.2-8 11-4.8-1.8-8-5.8-8-11V5l8-3Zm-1 6v5h2V8h-2Zm0 7v2h2v-2h-2Z" /></svg></span>
								{t('Security check')}
							</span>
						{:else}
							<a class="hp-action hp-action--login" href="/#login">{t('Login')}</a>
							<a class="hp-action hp-action--register" href="/register">{t('Register')}</a>
						{/if}
					{:else}
						<a class="hp-action hp-action--staff" href="/game/nitro">{t('Enter hotel')}</a>

						<div class={['hp-account-menu', open === 'account' && 'is-open']} data-hp-account-menu>
							<button class="hp-action hp-account-trigger" type="button" aria-haspopup="true" aria-expanded={open === 'account'} onclick={(event) => toggle('account', event)}>
								<span class="hp-account-avatar hp-account-avatar--nav" aria-hidden="true">
									<img src={`${data.site.avatarImager}${data.user.look}&direction=2&head_direction=2&gesture=sml`} alt="" />
								</span>
								<span class="hp-account-name">{data.user.username}</span>
								<svg class="hp-nav-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m7 9 5 5 5-5H7Z" /></svg>
							</button>

							<div class="hp-account-panel" role="menu">
								<div class="hp-account-panel__profile">
									<span class="hp-account-avatar hp-account-avatar--panel" aria-hidden="true">
										<img src={`${data.site.avatarImager}${data.user.look}&direction=2&head_direction=2&gesture=sml`} alt="" />
									</span>
									<span class="hp-account-panel__identity">
										<small>{t('Signed in as')}</small>
										<strong>{data.user.username}</strong>
										<em>{data.user.motto || t('Resident')}</em>
									</span>
									<span class="hp-account-panel__status" title={t('Online')}></span>
								</div>

								<div class="hp-account-panel__links">
									<a class="hp-account-item" href="/user/me" role="menuitem">
										<span class="hp-account-item__icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 3 2.5 11h2.7v9h5.1v-5.6h3.4V20h5.1v-9h2.7L12 3Z" /></svg></span>
										<span><strong>{t('My overview')}</strong><small>{t('Your dashboard in the hotel')}</small></span>
										<i>›</i>
									</a>
									<a class="hp-account-item" href={`/home/${encodeURIComponent(data.user.username)}`} role="menuitem">
										<span class="hp-account-item__icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 3h16v18H4V3Zm3 3v5h5V6H7Zm7 1v2h3V7h-3Zm0 4v2h3v-2h-3Zm-7 3v4h10v-4H7Z" /></svg></span>
										<span><strong>{t('My profile')}</strong><small>{t('See your public page')}</small></span>
										<i>›</i>
									</a>
									<a class="hp-account-item" href="/user/notifications" role="menuitem">
										<span class="hp-account-item__icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 2a1.5 1.5 0 0 0-1.5 1.5v.7A6.5 6.5 0 0 0 5.5 10.5v4.8L3.3 18v1h17.4v-1l-2.2-2.7v-4.8a6.5 6.5 0 0 0-5-6.3v-.7A1.5 1.5 0 0 0 12 2Zm-2.6 18.5a2.6 2.6 0 0 0 5.2 0Z" /></svg></span>
										<span><strong>{t('Notifications')}{data.unread > 0 ? ` (${data.unread})` : ''}</strong><small>{t('Answers, messages and friend requests')}</small></span>
										<i>›</i>
									</a>
									<a class="hp-account-item" href="/user/settings/account" role="menuitem">
										<span class="hp-account-item__icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M19.4 13a7.7 7.7 0 0 0 0-2l2.1-1.6-2-3.4-2.5 1a8 8 0 0 0-1.7-1L15 3h-4l-.4 3a8 8 0 0 0-1.7 1L6.5 6l-2 3.4L6.6 11a7.7 7.7 0 0 0 0 2l-2.1 1.6 2 3.4 2.5-1a8 8 0 0 0 1.7 1l.4 3h4l.4-3a8 8 0 0 0 1.7-1l2.5 1 2-3.4L19.4 13ZM13 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7Z" /></svg></span>
										<span><strong>{t('Settings')}</strong><small>{t('Account and security')}</small></span>
										<i>›</i>
									</a>
									{#if data.housekeeping}
										<a class="hp-account-item hp-account-item--housekeeping" href="/housekeeping" role="menuitem">
											<span class="hp-account-item__icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m14.7 6.3 3-3a5 5 0 0 0-6 6L3.4 17.6a2.1 2.1 0 0 0 3 3l8.3-8.3a5 5 0 0 0 6-6l-3 3-3-3Z" /></svg></span>
											<span><strong>{t('Housekeeping')}</strong><small>{t('Open the staff tools')}</small></span>
											<b>{t('Staff')}</b>
										</a>
									{/if}
								</div>

								<form class="hp-account-panel__logout" action="/logout" method="POST">
									<button type="submit">
										<span class="hp-account-item__icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M10 4H4v16h6v-2H6V6h4V4Zm5.6 3.6L14.2 9l2 2H9v2h7.2l-2 2 1.4 1.4L20 12l-4.4-4.4Z" /></svg></span>
										<span><strong>{t('Log out')}</strong><small>{t('End your session safely')}</small></span>
									</button>
								</form>
							</div>
						</div>
					{/if}
				</div>

				<button class="hp-mobile-toggle" type="button" aria-label={mobileOpen ? t('Close menu') : t('Open menu')} aria-expanded={mobileOpen} onclick={() => (mobileOpen = !mobileOpen)}>☰</button>
			</div>

			<div class={['hp-mobile-menu', mobileOpen && 'is-open']} data-hp-mobile-menu>
				<div class="hp-mobile-menu__group">
					<span class="hp-mobile-menu__label">{t('Navigation')}</span>
					<a href="/">{t('Home')}</a>
					<a href="/community/articles">{t('News')}</a>
					{#each communityLinks as link (link.href)}<a href={link.href}>{link.title}</a>{/each}
					<a href="/leaderboard">{t('Leaderboards')}</a>
					<a href="/shop">{t('Shop')}</a>
					<a class="hp-mobile-help-link" href={helpHref}>{t('Help center')}</a>
				</div>
				<div class="hp-mobile-menu__group">
					<span class="hp-mobile-menu__label">{t('Extras')}</span>
					{#each extrasLinks as link (link.href)}<a href={link.href}>{link.title}</a>{/each}
				</div>
				<div class="hp-mobile-menu__group">
					<span class="hp-mobile-menu__label">{t('Account & hotel')}</span>
					{#if data.site.discord}<a href={data.site.discord} target="_blank" rel="noopener noreferrer">Discord</a>{/if}
					{#if !data.user}
						{#if path === '/two-factor-challenge'}
							<a href="/">{t('Cancel login')}</a>
						{:else}
							<a href="/#login">{t('Login')}</a>
							<a href="/register">{t('Register')}</a>
						{/if}
					{:else}
						{#if data.housekeeping}<a href="/housekeeping">{t('Housekeeping')}</a>{/if}
						<a href="/user/me">{t('My overview')}</a>
						<a href={`/home/${encodeURIComponent(data.user.username)}`}>{t('My profile')}</a>
						<a href="/user/settings/account">{t('Settings')}</a>
						<a href="/game/nitro">{t('Enter hotel')}</a>
						<form action="/logout" method="POST"><button type="submit">{t('Log out')}</button></form>
					{/if}
				</div>
			</div>
		</header>

		<main class="hp-page">
			{#if page.url.searchParams.has('reset')}
				<p class="hp-fallback-notice" role="status">{t('Your password has been successfully reset!')}</p>
			{/if}
			{@render children()}
		</main>
	</div>

	<footer class="hp-footer-prime">
		<div class="hp-footer-prime__inner is-public">
			<div class="hp-footer-prime__brand">
				{#if logo}<img src={logo} alt={hotel} />{/if}
				<div>
					<strong>{hotel}</strong>
					<span>{look.slogan || 'Dreaming is so easy!'}</span>
				</div>
			</div>
		</div>

		<div class="hp-footer-prime__bottom">
			<span>&copy; {new Date().getFullYear()} {hotel} — {t('All rights reserved.')}</span>
			<nav aria-label={t('Legal and project information')}>
				<a href="/playing/about">{t('What is :hotel?', { hotel })}</a>
				<a href="/safety">{t('Safety')}</a>
				<a href="/help-center/rules">{t('Rules')}</a>
				<button type="button" class="hp-footer-prime__cookies" onclick={() => window.dispatchEvent(new Event('octane:cookie-settings'))}>{t('Cookie settings')}</button>
				{#if data.locales.length > 1}
					<span class="hp-footer-prime__languages">
						{#each data.locales as code (code)}
							<a href={languageHref(code)} aria-current={code === data.locale ? 'true' : undefined} title={code.toUpperCase()}>{code.toUpperCase()}</a>
						{/each}
					</span>
				{/if}
			</nav>
		</div>
	</footer>
</div>
