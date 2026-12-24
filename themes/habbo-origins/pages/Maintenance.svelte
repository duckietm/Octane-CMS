<script lang="ts">
	import '@fontsource/ubuntu/400.css';
	import '@fontsource/ubuntu/700.css';
	import '@fontsource/ubuntu-condensed/400.css';
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import Panel from '../components/Panel.svelte';
	import Captcha from '#lib/components/Captcha.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { MaintenanceData, MaintenanceForm } from '#lib/theme.ts';

	/**
	 * habbo-origins' maintenance page. The route sits outside the themed layout, so it draws the Origins frame itself:
	 * the top bar (the player's name and logout when logged in), the logo with the steel login box for staff and beta
	 * testers (?/login, with an optional beta code) in the left column, one open "Maintenance" tab over the orange
	 * block with the hotel view, the message with the staff member at work and the tasks, and the banner on the right.
	 * A logged-in player without access gets the beta code box (?/redeem) instead of the login.
	 */
	let { data, form = null }: { data: MaintenanceData; form?: MaintenanceForm } = $props();
	const translate = useTranslator();
	const t = $derived(translate());
	const look = $derived(data.themeSettings?.['habbo-origins'] ?? {});
	const design = $derived(data.design);
	const logo = $derived(design?.logo || look.logo || data.site.logo);
	const loginError = $derived(form && 'loginError' in form ? form.loginError : null);
	const betaError = $derived(form && 'betaError' in form ? form.betaError : null);
	const username = $derived(form && 'username' in form ? form.username : '');
	const head = (figure?: string | null, size = 'm') => `${data.site.avatarImager}${figure ?? ''}&headonly=1&direction=3&head_direction=3&gesture=sml&size=${size}`;
	const languageHref = (code: string) => {
		const url = new URL(page.url.href);
		url.searchParams.set('lang', code);
		return `${url.pathname}${url.search}`;
	};
</script>

<svelte:head><title>{data.site.hotelName} - {t('Maintenance')}</title></svelte:head>

<div class={['ho ho-maint', design?.background && 'ho-has-design-bg']} style:--ho-design-bg={design?.background ? `url("${design.background}")` : undefined} style:--ho-page={design?.surfaceDeep ?? look.background_colour} style:--ho-orange={design?.secondary ?? look.container_colour} style:--ho-accent={design?.accent ?? look.accent_colour}>
	<header class="ho-topbar">
		<div class="ho-wrap ho-topbar-inner">
			{#if data.user}
				<div class="ho-user">
					<span class="ho-usermenu">
						<span class="ho-usermenu-avatar"><img src={head(data.user.look, 'l')} alt="" /></span>
						<span class="ho-usermenu-name">{data.user.username}</span>
					</span>
					<form method="POST" action="/logout">
						<button class="ho-round-button" title={t('Log out')} aria-label={t('Log out')}>
							<svg viewBox="0 0 20 20" aria-hidden="true"><path fill="currentColor" d="M10 1a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm1 4.5 4.5 4.5-4.5 4.5V12H5V8h6z" /></svg>
						</button>
					</form>
				</div>
			{/if}
		</div>
	</header>

	<div class={['ho-wrap ho-columns', !look.side_banner && 'ho-no-right']}>
		<aside class="ho-left">
			<span class="ho-logo">
				{#if logo}<img src={logo} alt={data.site.hotelName} />{:else}<span class="ho-logo-text">{data.site.hotelName}</span>{/if}
			</span>

			{#if !data.user}
				<Panel title={data.betaAccess ? t('Staff and beta tester login') : t('Staff login')} tone="steel">
					<form method="POST" action="?/login" {@attach enhance()} class="ho-maint-form">
						{#if loginError}<p class="ho-signin-error" role="alert">{loginError}</p>{/if}
						<label for="maint-username">{t('Name of your Habbo')}</label>
						<input id="maint-username" class="ho-input" name="username" autocomplete="username" value={username} required />
						<label for="maint-password">{t('Password')}</label>
						<input id="maint-password" class="ho-input" name="password" type="password" autocomplete="current-password" required />
						{#if data.betaAccess}
							<label for="maint-beta">{t('Beta code (only the first time)')}</label>
							<input id="maint-beta" class="ho-input" name="beta_code" autocomplete="off" />
						{/if}
						<Captcha config={data.captcha} locale={data.locale} />
						<button class="ho-button">{t("Let's go!")}</button>
					</form>
				</Panel>
			{:else if data.betaAccess}
				<Panel title={t('Got a beta code?')} tone="steel">
					<form method="POST" action="?/redeem" {@attach enhance()} class="ho-maint-form">
						<p>{t('Your account has no access during maintenance yet. Enter your beta code to get in.')}</p>
						{#if betaError}<p class="ho-signin-error" role="alert">{betaError}</p>{/if}
						<label for="maint-code">{t('Beta code')}</label>
						<input id="maint-code" class="ho-input" name="beta_code" autocomplete="off" required />
						<button class="ho-button">{t('Use beta code')}</button>
					</form>
				</Panel>
			{/if}

			{#if data.site.discord}
				<nav class="ho-side-links" aria-label={t('Links')}>
					<a href={data.site.discord} target="_blank" rel="noopener noreferrer">{t('Discord')}</a>
				</nav>
			{/if}
		</aside>

		<main class="ho-main">
			<nav class="ho-tabs" aria-label={t('Menu')}>
				<span class="ho-tab" aria-current="page">{t('Maintenance')}</span>
			</nav>
			<div class="ho-page ho-frame">
				<div class="ho-content">
					{#if look.header_banner}
						<div class="ho-banner"><img src={look.header_banner} alt="" /></div>
					{/if}

					<div class="ho-maint-body">
						<section class="ho-maint-message">
							<img src="/themes/habbo-origins/staff.png" alt="" class="ho-maint-guide" />
							<div>
								<h1 class="ho-title ho-title-big">{t('Maintenance break!')}</h1>
								<p>{data.message}</p>
							</div>
						</section>

						{#if data.tasks.length}
							<Panel title={t('What we are working on')}>
								<ul class="ho-maint-tasks">
									{#each data.tasks as task (task.id)}
										<li class={['ho-maint-task', task.completed && 'is-done']}>
											<img src={head(task.look)} alt="" class="ho-maint-head" />
											<div class="ho-maint-task-text">
												<p>{task.task}</p>
												{#if task.username}<small>{t('By: :user', { user: task.username })}</small>{/if}
											</div>
											<span class="ho-maint-state">{task.completed ? t('Done') : t('In progress')}</span>
										</li>
									{/each}
								</ul>
							</Panel>
						{/if}
					</div>
				</div>
			</div>
		</main>

		{#if look.side_banner}
			<aside class="ho-right-column ho-frame" aria-hidden="true"><div><img src={look.side_banner} alt="" /></div></aside>
		{/if}
	</div>

	<footer class="ho-footer">
		<div class="ho-wrap">
			<p>&copy; {new Date().getFullYear()} {data.site.hotelName} · {t(':hotel is a not for profit educational project', { hotel: data.site.hotelName })}</p>
			{#if data.locales?.length > 1}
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
