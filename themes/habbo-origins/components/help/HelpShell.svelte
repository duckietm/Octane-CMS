<script lang="ts">
	import './help.css';
	import { page } from '$app/state';
	import { useTranslator } from '#lib/i18n.ts';
	import type { LayoutData } from '#lib/theme.ts';
	import type { Snippet } from 'svelte';

	/**
	 * habbo-origins: the help center in the look of the Origins help site (a Zendesk Copenhagen help center): a white
	 * header with the logo, the language menu, Submit a request and Sign in; the page; a plain footer. Used on every
	 * /help-center page while the help articles are switched on (Theme settings).
	 */
	let { data, children }: { data: LayoutData; children: Snippet } = $props();

	const translate = useTranslator();
	const t = $derived(translate());
	const look = $derived(data.themeSettings['habbo-origins'] ?? {});
	const logo = $derived(data.design?.logo || look.logo || data.site.logo);

	/** Every language by its own name, as on the Origins help site. */
	const LANGUAGES: Record<string, string> = {
		br: 'Português do Brasil',
		da: 'Dansk',
		de: 'Deutsch',
		en: 'English',
		es: 'Español',
		fi: 'Suomi',
		fr: 'Français',
		it: 'Italiano',
		nl: 'Nederlands',
		no: 'Norsk',
		se: 'Svenska',
		tr: 'Türkçe'
	};
	const languageName = (code: string) => LANGUAGES[code] ?? code.toUpperCase();
	const languageHref = (code: string) => {
		const url = new URL(page.url.href);
		url.searchParams.set('lang', code);
		return `${url.pathname}${url.search}`;
	};

	let languagesOpen = $state(false);
	let userOpen = $state(false);
	const closeMenus = (event: MouseEvent) => {
		if (!(event.target as Element).closest?.('.zd-dropdown')) languagesOpen = userOpen = false;
	};
</script>

<svelte:window onclick={closeMenus} onkeydown={(event) => event.key === 'Escape' && (languagesOpen = userOpen = false)} />

<div class="zd" style:--zd-brand={look.help_brand_colour || '#64cafc'}>
	<header class="zd-header">
		<div class="zd-header-inner">
			<a class="zd-logo" href="/help-center" title={t('Home')}>
				{#if logo}<img src={logo} alt={data.site.hotelName} />{:else}<span>{data.site.hotelName}</span>{/if}
			</a>
			<nav class="zd-user-nav" aria-label={t('Menu')}>
				{#if data.locales.length > 1}
					<div class="zd-dropdown">
						<button type="button" class="zd-dropdown-toggle" aria-haspopup="true" aria-expanded={languagesOpen} onclick={() => ((languagesOpen = !languagesOpen), (userOpen = false))}>
							{languageName(data.locale)}
						</button>
						{#if languagesOpen}
							<span class="zd-dropdown-menu" role="menu">
								{#each data.locales.filter((code: string) => code !== data.locale) as code (code)}
									<a href={languageHref(code)} data-sveltekit-reload rel="nofollow" role="menuitem">{languageName(code)}</a>
								{/each}
							</span>
						{/if}
					</div>
				{/if}
				<a class="zd-submit-a-request" href="/help-center/tickets/create">{t('Submit a request')}</a>
				{#if data.user}
					<div class="zd-dropdown">
						<button type="button" class="zd-dropdown-toggle zd-user" aria-haspopup="true" aria-expanded={userOpen} onclick={() => ((userOpen = !userOpen), (languagesOpen = false))}>
							<img src={`${data.site.avatarImager}${data.user.look}&headonly=1&direction=2&head_direction=2&size=s`} alt="" />
							{data.user.username}
						</button>
						{#if userOpen}
							<span class="zd-dropdown-menu" role="menu">
								<a href="/help-center/requests" role="menuitem">{t('My requests')}</a>
								<a href="/user/me" role="menuitem">{t('Back to :hotel', { hotel: data.site.hotelName })}</a>
								<form method="POST" action="/logout"><button role="menuitem">{t('Sign out')}</button></form>
							</span>
						{/if}
					</div>
				{:else}
					<a class="zd-login" href="/">{t('Sign in')}</a>
				{/if}
			</nav>
		</div>
	</header>

	<main class="zd-main">
		{@render children()}
	</main>

	<footer class="zd-footer">
		<div class="zd-footer-inner">
			<p>&copy; {new Date().getFullYear()} {data.site.hotelName}. {t(':hotel is a not for profit educational project', { hotel: data.site.hotelName })}</p>
			<nav class="zd-footer-links" aria-label={t('Links')}>
				<a href={data.user ? '/user/me' : '/'}>{data.site.hotelName}</a>
				<a href="/help-center/rules">{t('Rules')}</a>
				<a href="/safety">{t('Safety')}</a>
				<button type="button" onclick={() => window.dispatchEvent(new Event('octane:cookie-settings'))}>{t('Cookie settings')}</button>
			</nav>
		</div>
	</footer>
</div>
