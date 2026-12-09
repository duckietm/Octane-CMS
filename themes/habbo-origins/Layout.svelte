<script lang="ts">
	import '@fontsource/ubuntu/400.css';
	import '@fontsource/ubuntu/700.css';
	import '@fontsource/ubuntu-condensed/400.css';
	import { applyAction, enhance } from '$app/forms';
	import { page } from '$app/state';
	import Captcha from '#lib/components/Captcha.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import { achievementsOn, battlePassOn, changelogOn, eventsOn, helpArticlesOn, type LayoutData } from '#lib/theme.ts';
	import HelpShell from './components/help/HelpShell.svelte';
	import type { Snippet } from 'svelte';

	/**
	 * habbo-origins: every page in one classic hotel frame. On top the logo and the login (or the player's buttons);
	 * on the left the check-in column (Check-in! / enter the hotel, and a box for new visitors or the player); in the
	 * middle the tabs and the page; on the right a banner. Pictures and colours: housekeeping, Theme settings.
	 */
	let { data, children }: { data: LayoutData; children: Snippet } = $props();

	const translate = useTranslator();
	const t = $derived(translate());
	const path = $derived(page.url.pathname);
	const look = $derived(data.themeSettings['habbo-origins'] ?? {});
	/** Today's site design for this visitor (housekeeping: Themes → Designs): its colours and logo win. */
	const design = $derived(data.design);
	const logo = $derived(design?.logo || look.logo || data.site.logo);

	type Tab = { href: string; label: string; match: string };
	const tabs = $derived<Tab[]>([
		{ href: data.user ? '/user/me' : '/', label: 'Home', match: data.user ? '/user' : '/' },
		{ href: '/community', label: 'Community', match: '/community' },
		{ href: '/community/articles', label: 'News', match: '/community/article' },
		// Only while the changelog is switched on (housekeeping: Theme settings).
		...(eventsOn(data.themeSettings) ? [{ href: '/community/events', label: 'Events', match: '/community/events' }] : []),
		...(changelogOn(data.themeSettings) ? [{ href: '/changelog', label: 'Changelog', match: '/changelog' }] : []),
		...(achievementsOn(data.themeSettings) ? [{ href: '/community/achievements', label: 'Achievements', match: '/community/achievements' }] : []),
		...(battlePassOn(data.themeSettings) && data.user ? [{ href: '/battle-pass', label: 'Battle pass', match: '/battle-pass' }] : []),
		{ href: '/shop', label: 'Shop', match: '/shop' },
		{ href: '/leaderboard', label: 'Leaderboards', match: '/leaderboard' },
		{ href: data.user || helpArticlesOn(data.themeSettings) ? '/help-center' : '/help-center/rules', label: 'Help center', match: '/help-center' }
	]);
	const matches = (tab: Tab) => (tab.match === '/' ? path === '/' : path === tab.match || path.startsWith(tab.match === '/community/article' ? tab.match : `${tab.match}/`));
	/** The most specific tab that matches is the active one (News over Community on /community/articles). */
	const active = $derived(tabs.filter(matches).sort((a, b) => b.match.length - a.match.length)[0]?.href ?? null);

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
	/** With the help articles on, the help center has its own look (as the Origins help site), without the hotel frame. */
	const helpSite = $derived(helpArticlesOn(data.themeSettings) && (path === '/help-center' || path.startsWith('/help-center/')));
</script>

<svelte:head>
	<title>{data.site.hotelName}</title>
</svelte:head>

{#if helpSite}
	<HelpShell {data}>{@render children()}</HelpShell>
{:else}
<div class={['ho', design?.background && 'ho-has-design-bg']} style:--ho-design-bg={design?.background ? `url("${design.background}")` : undefined} style:--ho-page={design?.surfaceDeep ?? look.background_colour} style:--ho-orange={design?.secondary ?? look.container_colour} style:--ho-accent={design?.accent ?? look.accent_colour} data-design={design?.slug}>
	<!-- The Origins top bar: the login (or the player's buttons) and Play, over the whole width. -->
	<header class="ho-topbar">
		<div class="ho-wrap ho-topbar-inner">
			{#if data.user}
				<div class="ho-user">
					<span class="ho-user-name">{t('Hello, :name!', { name: data.user.username })}</span>
					<a href="/user/settings/account" class="ho-button">{t('Settings')}</a>
					{#if data.housekeeping}<a href="/housekeeping" data-sveltekit-reload class="ho-button">{t('Housekeeping')}</a>{/if}
					<form method="POST" action="/logout"><button class="ho-button">{t('Logout')}</button></form>
				</div>
			{:else}
				<div class="ho-login">
					<form
						method="POST"
						action="/login"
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

	<div class={['ho-wrap ho-columns', !look.side_banner && 'ho-no-right']}>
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
				{#each tabs as tab (tab.href)}
					<a href={tab.href} class="ho-tab" aria-current={tab.href === active ? 'page' : undefined}>{t(tab.label)}</a>
				{/each}
			</nav>
			<div class="ho-page ho-frame">
				<div class="ho-content">
					{#if page.url.searchParams.has('reset')}
						<p class="col-span-12 rounded bg-green-600 p-3 text-white">{t('Your password has been successfully reset!')}</p>
					{/if}
					{@render children()}
				</div>
			</div>
		</main>

		{#if look.side_banner}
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
{/if}
