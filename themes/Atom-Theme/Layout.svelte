<script lang="ts">
	import { page } from '$app/state';
	import Dropdown from '#theme/components/Dropdown.svelte';
	import LoginForm from '#theme/components/LoginForm.svelte';
	import Modal from '#theme/components/Modal.svelte';
	import NavLink from '#theme/components/NavLink.svelte';
	import { showsAds } from '#lib/ads.ts';
	import { useTranslator } from '#lib/i18n.ts';
	import { achievementsOn, battlePassOn, gamesOn, changelogOn, eventsOn, livecamOn, radioOn, type LayoutData } from '#lib/theme.ts';
	import { untrack, type Snippet } from 'svelte';

	/** The frame around every page: top bar, header, navigation, footer. */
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
	const loginError = $derived((page.form as { loginError?: string } | null)?.loginError ?? null);
	const loginUsername = $derived((page.form as { username?: string } | null)?.username ?? '');
	let loginOpen = $state(false);
	let mobileOpen = $state(false);

	$effect(() => {
		if (loginError) loginOpen = true;
	});

	/** On a page with ads the login is a page of its own: no password is typed next to Google's scripts. */
	const loginElsewhere = $derived(showsAds({ ads: data.ads, consent: data.consent }, page));
	const login = () => {
		if (loginElsewhere) location.assign(`/login?next=${encodeURIComponent(path)}`);
		else loginOpen = true;
	};

	const number = (value: number) => new Intl.NumberFormat(data.locale).format(value);

	// Dark mode as AtomCMS keeps it: the "dark" class on <html>, remembered in localStorage.
	let dark = $state(false);
	$effect(() => {
		try {
			dark = localStorage.getItem('theme') === 'dark';
		} catch {}
	});
	$effect(() => {
		document.documentElement.classList.toggle('dark', dark);
	});
	const toggleTheme = () => {
		dark = !dark;
		try {
			localStorage.setItem('theme', dark ? 'dark' : 'light');
		} catch {}
	};

	/** This theme's settings (housekeeping: Theme settings); the header image falls back to the cms_header setting. */
	const look = $derived(data.themeSettings['Atom-Theme'] ?? {});
	/** The theme in use (simple-theme draws this menu too) has the changelog on. */
	const changelog = $derived(changelogOn(data.themeSettings));
	const events = $derived(eventsOn(data.themeSettings));
	const battlePass = $derived(battlePassOn(data.themeSettings));
	const games = $derived(gamesOn(data.themeSettings));
	const achievements = $derived(achievementsOn(data.themeSettings));
	const livecam = $derived(livecamOn(data.themeSettings));
	const radio = $derived(radioOn(data.themeSettings));
	/** Today's site design for this visitor (housekeeping: Themes → Designs): its picture is the header, its logo the logo. */
	const design = $derived(data.design);
	const header = $derived(design?.background || look.header_image || data.site.header);
	const logo = $derived(design?.logo || data.site.logo);

	const languageHref = (code: string) => {
		const url = new URL(page.url.href);
		url.searchParams.set('lang', code);
		return `${url.pathname}${url.search}`;
	};
</script>

<svelte:head>
	<title>{fallbackTitle}</title>
</svelte:head>

<div
	id="app"
	class={['bg-gray-100 dark:bg-gray-900', design && 'atom-design', design?.background && 'atom-design-bg']}
	style:--atom-accent={design?.accent}
	style:--atom-accent-dark={design ? `color-mix(in srgb, ${design.accent} 82%, black)` : undefined}
	style:--atom-design-bg={design?.background ? `url(${JSON.stringify(design.background)})` : undefined}
	data-design={design?.slug}
>
	{#if data.user && data.wallet}
		<div class="min-h-[60px] max-w-7xl px-4 md:mx-auto md:flex md:items-center md:justify-between">
			<div class="flex gap-x-6">
				{#each [['nav-credit-icon', data.wallet.credits, 'Credits'], ['nav-ducket-icon', data.wallet.duckets, 'Duckets'], ['nav-diamond-icon', data.wallet.diamonds, 'Diamonds']] as const as [icon, amount, label] (label)}
					<div class="hidden gap-x-3 md:flex">
						<div class="h-[25px] w-[25px] rounded-full outline-offset-[3px] {icon}"></div>
						<div class="dark:text-gray-400"><span class="font-semibold dark:text-white">{number(amount)}</span> {t(label)}</div>
					</div>
				{/each}
			</div>

			<div class="flex gap-x-3 py-2 md:py-0">
				{#if data.housekeeping}
					<a href="/housekeeping" data-sveltekit-reload class="text-sm font-semibold text-red-700 hover:underline dark:text-red-400">{t('Housekeeping')}</a>
				{/if}
				<a href="/user/notifications" class="text-sm font-semibold text-gray-700 hover:underline dark:text-gray-300"
					>{t('Notifications')}{#if data.unread > 0}
						<span class="ml-1 rounded-full bg-red-600 px-1.5 py-0.5 text-xs text-white">{data.unread}</span>{/if}</a
				>
				<a href="/user/settings/account" class="text-sm font-semibold text-gray-700 hover:underline dark:text-gray-300">{t('Settings')}</a>
				<form method="POST" action="/logout">
					<button class="text-sm font-semibold text-red-700 hover:underline dark:text-red-400">{t('Logout')}</button>
				</form>
			</div>
		</div>
	{/if}

	<div class="header-bg relative flex h-52 w-full items-center justify-center" style:background={design?.background ? `url(${JSON.stringify(design.background)}) center / cover no-repeat` : header ? `url(${JSON.stringify(header)})` : undefined}>
		<div class="absolute h-full w-full bg-black/50"></div>

		{#if data.user}
			<div class="relative flex h-full w-full max-w-7xl items-center justify-center pr-10 md:justify-between">
				<div class="flex items-center gap-x-4">
					<a href="/user/me" class="ml-7">
						{#if logo}<img class="drop-shadow transition duration-300 ease-in-out hover:scale-105" src={logo} alt={t('Hotel logo')} />{/if}
					</a>
					<div class="relative hidden h-[50px] items-center rounded-md bg-white px-4 md:flex dark:bg-gray-900 dark:text-white">
						<div class="absolute -left-1 h-6 w-6 rotate-45 bg-white dark:bg-gray-900"></div>
						<span class="relative">{t(':online :hotel online', { online: data.online, hotel: data.site.hotelName })}</span>
					</div>
				</div>
				<a href="/game/nitro" target="hotel-client" data-sveltekit-reload class="relative hidden rounded-full bg-white/90 px-6 py-2 text-lg font-semibold text-black transition duration-300 ease-in-out hover:bg-white md:block dark:bg-gray-900 dark:text-white">
					{t('Nitro client')}
				</a>
			</div>
		{:else}
			<div class="relative flex justify-center">
				<div class="flex-col font-semibold text-white md:w-[600px]">
					<p class="hidden text-center text-xl md:block">{t('An online virtual world where you can create your own avatar, make friends, chat, create rooms and much more!')}</p>
					<div class="flex flex-col items-center justify-center gap-x-6 gap-y-4 md:mt-6 md:flex-row md:gap-y-0">
						<button type="button" class="rounded-full border-2 border-white px-8! py-2! uppercase transition! duration-200! ease-in-out! hover:bg-white hover:text-black!" onclick={login}>
							{t('Login')}
						</button>
						<p class="text-sm uppercase text-white/80">{t('Or')}</p>
						<a href="/register" class="rounded-full bg-green-600/80! px-8! py-2.5! uppercase text-white transition! duration-200! ease-in-out! hover:bg-green-600!">{t('Create an account')}</a>
					</div>
				</div>
			</div>

			{#if !loginElsewhere}
				<Modal open={loginOpen} onclose={() => (loginOpen = false)}>
					{#snippet title()}
						<h2 class="text-2xl font-semibold">{t('Hello!')}</h2>
						<p class="dark:text-gray-400">{t('There is currently :online users online', { online: data.online })}</p>
					{/snippet}
					<LoginForm error={loginError} username={loginUsername} />
				</Modal>
			{/if}
		{/if}
	</div>

	<nav class="relative bg-white shadow-sm dark:bg-gray-900">
		<div class="min-h-[60px] max-w-7xl px-4 md:mx-auto md:flex md:items-center md:justify-between">
			<button type="button" class="flex w-full items-center justify-between py-4 font-semibold md:hidden dark:text-gray-200" aria-expanded={mobileOpen} aria-controls="mobile-menu" onclick={() => (mobileOpen = !mobileOpen)}>
				{t('Menu')}
				<span aria-hidden="true">☰</span>
			</button>

			<div id="mobile-menu" class={['relative h-full w-full flex-col items-center gap-y-2 py-3! md:flex! md:flex-row! md:gap-x-4 xl:gap-x-8 md:gap-y-0 md:py-0!', mobileOpen ? 'flex' : 'hidden']}>
				{#if data.user}
					<Dropdown icon="home" active={path.startsWith('/user')}>
						{#snippet label()}{data.user?.username}{/snippet}
						<NavLink href="/user/me">{t('Home')}</NavLink>
						<NavLink href="/draw-badge">{t('Badge Drawer')}</NavLink>
						<NavLink href={`/home/${encodeURIComponent(data.user.username)}`}>{t('My Home')}</NavLink>
						{#if data.logoGenerator}<NavLink href="/housekeeping/logo">{t('Logo generator')}</NavLink>{/if}
					</Dropdown>
				{:else}
					<a href="/" class={['nav-item dark:text-gray-200', path === '/' && 'md:border-b-4! md:border-b-[var(--atom-accent,#eeb425)]!']}>
						<i class="navigation-icon home mr-1 hidden lg:inline-flex"></i>{t('Home')}
					</a>
				{/if}

				{#if data.user}
					<Dropdown icon="community" active={path.startsWith('/community')} uppercase>
						{#snippet label()}{t('Community')}{/snippet}
						<NavLink href="/community">{t('Community')}</NavLink>
						<NavLink href="/community/articles">{t('Articles')}</NavLink>
						<NavLink href="/community/tags">{t('Tags')}</NavLink>
						<NavLink href="/community/vacancies">{t('Vacancies')}</NavLink>
						<NavLink href="/community/staff">{t('Staff')}</NavLink>
						<NavLink href="/community/teams">{t('Teams')}</NavLink>
						<NavLink href="/community/team-applications">{t('Team applications')}</NavLink>
						<NavLink href="/community/staff-applications">{t('Staff applications')}</NavLink>
						<NavLink href="/community/photos">{t('Photos')}</NavLink>
						{#if radio}<NavLink href="/community/radio">{t('Radio')}</NavLink>{/if}
						{#if livecam}<NavLink href="/community/livecam">{t('Livecam')}</NavLink>{/if}
						<NavLink href="/community/polls">{t('Polls')}</NavLink>
						<NavLink href="/community/groups">{t('Groups')}</NavLink>
						{#if events}<NavLink href="/community/events">{t('Event calendar')}</NavLink>{/if}
						{#if achievements}<NavLink href="/community/achievements">{t('Achievements')}</NavLink>{/if}
						{#if changelog}<NavLink href="/changelog">{t('Changelog')}</NavLink>{/if}
					</Dropdown>
					{#if games}
						<!-- Play: the games, their highscores and the battle pass. The battle pass stands on its own while the games are off. -->
						<Dropdown active={path.startsWith('/games') || (battlePass && path.startsWith('/battle-pass'))} uppercase>
							{#snippet label()}<span class="mr-1 hidden lg:inline-flex" aria-hidden="true">🎮</span>{t('Play')}{/snippet}
							<NavLink href="/games">{t('Games')}</NavLink>
							<NavLink href="/games/highscores">{t('Highscores')}</NavLink>
							{#if battlePass}<NavLink href="/battle-pass">{t('Battle pass')}</NavLink>{/if}
						</Dropdown>
					{:else if battlePass}
						<a href="/battle-pass" class={['nav-item dark:text-gray-200', path.startsWith('/battle-pass') && 'md:border-b-4! md:border-b-[var(--atom-accent,#eeb425)]!']}>
							<span class="mr-1 hidden lg:inline-flex" aria-hidden="true">🎟️</span>{t('Battle pass')}
						</a>
					{/if}
					<a href="/leaderboard" class={['nav-item dark:text-gray-200', path.startsWith('/leaderboard') && 'md:border-b-4! md:border-b-[var(--atom-accent,#eeb425)]!']}>
						<i class="navigation-icon leaderboards mr-1 hidden lg:inline-flex"></i>{t('Leaderboards')}
					</a>
					<a href="/values" class={['nav-item dark:text-gray-200', path.startsWith('/values') && 'md:border-b-4! md:border-b-[var(--atom-accent,#eeb425)]!']}>
						<i class="navigation-icon leaderboards mr-1 hidden lg:inline-flex"></i>{t('Rare values')}
					</a>
					<a href="/shop" class={['nav-item dark:text-gray-200', path.startsWith('/shop') && 'md:border-b-4! md:border-b-[var(--atom-accent,#eeb425)]!']}>
						<i class="navigation-icon shop mr-1 hidden lg:inline-flex"></i>{t('Shop')}
					</a>
				{/if}

				<Dropdown icon="rules" active={path.startsWith('/help-center')} uppercase end>
					{#snippet label()}{t('Assistance')}{/snippet}
					{#if data.user}
						<NavLink href="/help-center">{t('Help center')}</NavLink>
						<NavLink href="/help-center/rules">{t('Rules')}</NavLink>
					{:else}
						<NavLink href="/help-center/rules">{t('Rules')}</NavLink>
					{/if}
				</Dropdown>

				{#if data.site.discord}
					<a href={data.site.discord} target="_blank" rel="noopener" class="nav-item dark:text-gray-200">{t('Discord')}</a>
				{/if}
			</div>

			<div class="hidden items-center gap-x-3 lg:flex">
				<button type="button" class="rounded p-2 text-gray-500 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-800" aria-label={t('Toggle dark mode')} aria-pressed={dark} onclick={toggleTheme}>
					{dark ? '☀' : '☾'}
				</button>
				<Dropdown classes="md:border-none!" end>
					{#snippet label()}<img src={`/assets/images/icons/flags/${data.locale}.png`} alt={data.locale} class="h-4" />{/snippet}
					{#each data.locales as code (code)}
						<a href={languageHref(code)} data-sveltekit-reload class="dropdown-item flex items-center gap-2 dark:text-gray-200 dark:hover:bg-gray-700">
							<img src={`/assets/images/icons/flags/${code}.png`} alt="" class="h-4" />{code.toUpperCase()}
						</a>
					{/each}
				</Dropdown>
			</div>
		</div>
	</nav>

	<main
		class="site-bg overflow-hidden"
		style:--atom-site-bg={look.background_light ? `url(${JSON.stringify(look.background_light)})` : undefined}
		style:--atom-site-bg-dark={look.background_dark ? `url(${JSON.stringify(look.background_dark)})` : undefined}
	>
		<div class="mx-auto mt-10 grid max-w-7xl grid-cols-12 gap-x-3 gap-y-8 p-6 md:mt-0">
			{#if page.url.searchParams.has('reset')}
				<p class="col-span-12 rounded bg-green-600 p-3 text-white">{t('Your password has been successfully reset!')}</p>
			{/if}
			{@render children()}
		</div>
	</main>
</div>

<footer class="mt-auto flex min-h-14 w-full px-4 text-center flex-col items-center justify-center bg-gray-100 text-sm text-gray-400 md:flex-row md:justify-center md:px-8 dark:bg-gray-900">
	<div class="text-[12px] md:text-[14px] md:font-semibold">
		&copy; {new Date().getFullYear()} - {t(':hotel is a not for profit educational project', { hotel: data.site.hotelName })}
		· <button type="button" class="hover:underline" onclick={() => window.dispatchEvent(new Event('octane:cookie-settings'))}>{t('Cookie settings')}</button>
	</div>
</footer>
