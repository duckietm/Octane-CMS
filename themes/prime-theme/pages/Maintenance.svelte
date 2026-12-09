<script lang="ts">
	import '@fontsource/inter/400.css';
	import '@fontsource/inter/500.css';
	import '@fontsource/inter/600.css';
	import '@fontsource/inter/700.css';
	import '@fontsource/inter/800.css';
	import '@fontsource/inter/900.css';
	import '../css/hubbo-prime-maintenance.css';
	import { applyAction, enhance } from '$app/forms';
	import Captcha from '#lib/components/Captcha.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { MaintenanceData, MaintenanceForm } from '#lib/theme.ts';
	import { accentVariables, designClasses, designVariables } from '../components/accent';
	import { formatNumber } from '../components/prime';

	/**
	 * The Prime maintenance page (maintenance.blade.php). The route sits outside the themed layout, so the page brings
	 * the Prime base itself: the .hp-body wrapper with the accent colour, the background and its own top bar. The
	 * staff login opens in a window and posts to /login (open during maintenance).
	 *
	 * The CMS loads the first five tasks with their state, player and look; the progress and counts are worked out
	 * from those (the old page counted all tasks and showed the time of the latest update).
	 */
	let { data, form = null }: { data: MaintenanceData; form?: MaintenanceForm } = $props();

	const translate = useTranslator();
	const t = $derived(translate());
	const hotel = $derived(data.site.hotelName);
	const look = $derived(data.themeSettings['prime-theme'] ?? {});
	const design = $derived(data.design);
	const logo = $derived(design?.logo || look.logo || data.site.logo);
	const style = $derived([accentVariables(design?.accent ?? look.accent_colour, design?.background || look.background_image), designVariables(design)].filter(Boolean).join(';'));
	const number = (value: number) => formatNumber(data.locale, value);

	const total = $derived(data.tasks.length);
	const completed = $derived(data.tasks.filter((task: { completed: boolean }) => task.completed).length);
	const open = $derived(total - completed);
	const progress = $derived(total ? Math.round((completed / total) * 100) : 0);
	const message = $derived(data.message.trim());

	let loginOpen = $state(false);
	let busy = $state(false);
	let failure = $state<{ loginError?: string; username?: string } | null>(null);
	let captcha = $state<{ reset: () => void }>();
	const hasCaptcha = $derived(!!(data.captcha.turnstile || data.captcha.recaptcha));
	/** A beta code that was refused (after logging in, or entered by a logged-in player). */
	const betaError = $derived(form && 'betaError' in form ? form.betaError : null);
	const loginTitle = $derived(data.betaAccess ? t('Staff and beta tester login') : t('Staff login'));
</script>

<svelte:head>
	<title>{hotel} – {t('Maintenance mode')}</title>
	<meta name="theme-color" content="#020504" />
</svelte:head>

<svelte:window
	onkeydown={(event) => {
		if (event.key === 'Escape') loginOpen = false;
	}}
/>

<div class={['hp-body hp-maintenance-body hp-prime-page', ...designClasses(design)]} {style} data-sveltekit-reload>
	<div class="hp-maintenance-bg" aria-hidden="true">
		<span class="hp-maintenance-bg__glow hp-maintenance-bg__glow--left"></span>
		<span class="hp-maintenance-bg__glow hp-maintenance-bg__glow--right"></span>
	</div>

	<div class="hp-maintenance-shell">
		<header class="hp-maintenance-topbar">
			<a href="/" class="hp-maintenance-brand" aria-label={hotel}>
				{#if logo}<img src={logo} alt={hotel} />{/if}
				<span>
					<strong>{hotel}</strong>
					<small>{t('Maintenance mode')}</small>
				</span>
			</a>

			<div class="hp-maintenance-topbar__status">
				<span class="hp-maintenance-live-dot"></span>
				<span>{t('Work in progress')}</span>
			</div>

			{#if data.user}
				{#if data.housekeeping}
					<a class="hp-maintenance-button hp-maintenance-button--secondary" href="/housekeeping">
						<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h7v7H4V4Zm9 0h7v7h-7V4ZM4 13h7v7H4v-7Zm9 0h7v7h-7v-7Z" /></svg>
						{t('Open housekeeping')}
					</a>
				{:else}
					<form action="/logout" method="POST">
						<button type="submit" class="hp-maintenance-button hp-maintenance-button--secondary">{t('Log out')}</button>
					</form>
				{/if}
			{:else}
				<button type="button" class="hp-maintenance-button hp-maintenance-button--secondary" onclick={() => (loginOpen = true)}>
					<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a5 5 0 0 0-5 5v3H5a2 2 0 0 0-2 2v8h18v-8a2 2 0 0 0-2-2h-2V7a5 5 0 0 0-5-5Zm-3 8V7a3 3 0 0 1 6 0v3H9Z" /></svg>
					{loginTitle}
				</button>
			{/if}
		</header>

		<main class="hp-maintenance-main">
			<section class="hp-maintenance-hero">
				<div class="hp-maintenance-hero__content">
					<span class="hp-maintenance-eyebrow">
						<span></span>
						{t(':hotel is being improved', { hotel })}
					</span>

					<h1>{t('We are making :hotel', { hotel })}<br /><em>{t('even better.')}</em></h1>

					<div class="hp-maintenance-copy">
						<p class="hp-maintenance-message">{message || t('We are doing important work on :hotel right now. As soon as everything is reliably available again, we will open the doors again.', { hotel })}</p>
					</div>

					{#if data.user && data.betaAccess && !data.housekeeping}
						<form method="POST" action="?/redeem" class="hp-maintenance-beta" use:enhance>
							<strong>{t('Got a beta code?')}</strong>
							<p>{t('Your account has no access during maintenance yet. Enter your beta code to get in.')}</p>
							<div>
								<span class="hp-maintenance-input">
									<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 7a4 4 0 0 0-7.7-1.5L3 15.8V21h5.2v-2.6h2.6v-2.6h2.6l2.8-2.8A4 4 0 0 0 21 7Zm-4 1.5A1.5 1.5 0 1 1 17 5.5a1.5 1.5 0 0 1 0 3Z" /></svg>
									<input name="beta_code" autocomplete="off" placeholder={t('Beta code')} aria-label={t('Beta code')} required />
								</span>
								<button type="submit" class="hp-maintenance-button hp-maintenance-button--primary">{t('Use beta code')}</button>
							</div>
							{#if betaError}<small class="hp-maintenance-field-error" role="alert">{betaError}</small>{/if}
						</form>
					{/if}

					<div class="hp-maintenance-actions">
						{#if data.site.discord}
							<a href={data.site.discord} target="_blank" rel="noopener noreferrer" class="hp-maintenance-button hp-maintenance-button--primary">
								<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19.5 5.3A17.3 17.3 0 0 0 15.4 4l-.5 1a15.6 15.6 0 0 0-5.8 0l-.5-1a17.1 17.1 0 0 0-4.1 1.3C1.9 9.1 1.2 12.8 1.6 16.5a16.8 16.8 0 0 0 5 2.5l1.2-1.6a11 11 0 0 1-1.9-.9l.5-.4a12.2 12.2 0 0 0 11.2 0l.5.4c-.6.4-1.2.7-1.9.9l1.2 1.6a16.8 16.8 0 0 0 5-2.5c.5-4.3-.9-8-2.9-11.2ZM8.4 14.4c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2Zm7.2 0c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2Z" /></svg>
								{t('Join discord')}
							</a>
						{/if}

						<a href="#projektstatus" class="hp-maintenance-button hp-maintenance-button--ghost" data-sveltekit-reload="off" aria-controls="projektstatus">
							{t('View status')}
							<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 10 5 5 5-5H7Z" /></svg>
						</a>
					</div>

					<div class="hp-maintenance-trust">
						<div>
							<span class="hp-maintenance-trust__icon hp-maintenance-trust__icon--green">
								<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9.2 16.2-4-4L3.8 13.6 9.2 19 20.7 7.5 19.3 6.1 9.2 16.2Z" /></svg>
							</span>
							<span><strong>{t('Your account stays safe')}</strong><small>{t('All data is kept.')}</small></span>
						</div>
						<div>
							<span class="hp-maintenance-trust__icon hp-maintenance-trust__icon--yellow">
								<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 3h2v10h-2V3Zm0 14h2v2h-2v-2Z" /></svg>
							</span>
							<span><strong>{t('No false dates')}</strong><small>{t('We only open once everything is stable.')}</small></span>
						</div>
					</div>
				</div>

				<aside class="hp-maintenance-summary" id="wartungsstatus">
					<div class="hp-maintenance-summary__head">
						<span class="hp-maintenance-summary__icon">
							<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21.7 18.3 15.4 12a7 7 0 0 0-8.8-8.8l4.1 4.1-3.4 3.4-4.1-4.1A7 7 0 0 0 12 15.4l6.3 6.3 3.4-3.4Z" /></svg>
						</span>
						<span>
							<small>{t('Current state')}</small>
							<strong>{t('Development work')}</strong>
						</span>
						<span class="hp-maintenance-summary__badge">{t('Live')}</span>
					</div>

					<div class="hp-maintenance-progress">
						<div class="hp-maintenance-progress__labels">
							<span>{t('Progress according to the task list')}</span>
							<strong>{progress}%</strong>
						</div>
						<div class="hp-maintenance-progress__track" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow={progress}>
							<span style:width="{progress}%"></span>
						</div>
						<small>{t(':completed of :total tasks completed', { completed: number(completed), total: number(total) })}</small>
					</div>

					<div class="hp-maintenance-metrics">
						<div>
							<span class="hp-maintenance-metric-icon">
								<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h14a2 2 0 0 1 2 2v14H3V6a2 2 0 0 1 2-2Zm1 4v2h8V8H6Zm0 5v2h12v-2H6Z" /></svg>
							</span>
							<span><small>{t('Open tasks')}</small><strong>{number(open)}</strong></span>
						</div>
						<div>
							<span class="hp-maintenance-metric-icon hp-maintenance-metric-icon--green">
								<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9.2 16.2-4-4L3.8 13.6 9.2 19 20.7 7.5 19.3 6.1 9.2 16.2Z" /></svg>
							</span>
							<span><small>{t('Completed tasks')}</small><strong>{number(completed)}</strong></span>
						</div>
					</div>

					<div class="hp-maintenance-summary__note">
						<span></span>
						<p>{data.site.discord ? t('We will let you know on Discord as soon as :hotel is fully available again.', { hotel }) : t('We will let you know as soon as :hotel is fully available again.', { hotel })}</p>
					</div>
				</aside>
			</section>

			<section class="hp-maintenance-tasks" id="projektstatus" aria-labelledby="maintenance-task-title" tabindex="-1">
				<div class="hp-maintenance-section-head">
					<div>
						<span>{t('Project status')}</span>
						<h2 id="maintenance-task-title">{t('What we are working on')}</h2>
						<p>{t('The latest publicly visible progress from development.')}</p>
					</div>
					<span class="hp-maintenance-section-count">{t(':count tasks', { count: number(total) })}</span>
				</div>

				{#if data.tasks.length > 0}
					<div class="hp-maintenance-task-grid">
						{#each data.tasks as task (task.id)}
							<article class={['hp-maintenance-task', task.completed ? 'is-complete' : 'is-active']}>
								<div class="hp-maintenance-task__top">
									<span class="hp-maintenance-task__status">
										<i></i>
										{task.completed ? t('Completed') : t('In progress')}
									</span>
								</div>

								<p>{task.task}</p>

								<div class="hp-maintenance-task__person">
									<img src={`${data.site.avatarImager}${task.look?.trim() || 'hd-180-1.ch-255-66.lg-280-110'}&direction=2&head_direction=2&gesture=sml&size=s&headonly=1`} alt="" loading="lazy" />
									<span>
										<small>{t('Responsible')}</small>
										<strong>{task.username ?? t(':hotel team', { hotel })}</strong>
									</span>
								</div>
							</article>
						{/each}
					</div>
				{:else}
					<div class="hp-maintenance-empty">
						<span>
							<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v14H4V5Zm3 4h10V7H7v2Zm0 4h10v-2H7v2Zm0 4h6v-2H7v2Z" /></svg>
						</span>
						<div>
							<strong>{t('No public tasks yet')}</strong>
							<p>{t('New progress is published here as soon as it is available.')}</p>
						</div>
					</div>
				{/if}
			</section>
		</main>

		<footer class="hp-maintenance-footer">
			<div class="hp-maintenance-footer__brand">
				{#if logo}<img src={logo} alt={hotel} />{/if}
				<span><strong>{hotel}</strong><small>{look.slogan || 'Dreaming is so easy!'}</small></span>
			</div>
			<p>&copy; {new Date().getFullYear()} {hotel} — {t('All rights reserved.')}</p>
			<div class="hp-maintenance-footer__links"></div>
		</footer>

		{#if !data.user && loginOpen}
			<div class="hp-maintenance-modal" role="dialog" aria-modal="true" aria-labelledby="maintenance-login-title">
				<button class="hp-maintenance-modal__backdrop" type="button" aria-label={t('Close login')} onclick={() => (loginOpen = false)}></button>
				<div class="hp-maintenance-modal__panel">
					<button class="hp-maintenance-modal__close" type="button" aria-label={t('Close login')} onclick={() => (loginOpen = false)}>×</button>
					<div class="hp-maintenance-modal__icon">
						<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a5 5 0 0 0-5 5v3H5a2 2 0 0 0-2 2v8h18v-8a2 2 0 0 0-2-2h-2V7a5 5 0 0 0-5-5Zm-3 8V7a3 3 0 0 1 6 0v3H9Z" /></svg>
					</div>
					<span class="hp-maintenance-modal__eyebrow">{t('Internal access')}</span>
					<h2 id="maintenance-login-title">{loginTitle}</h2>
					<p>{data.betaAccess ? t('For team members and beta testers during the maintenance work. First time as a beta tester? Enter your beta code too.') : t('For authorised team members during the maintenance work.')}</p>

					<form
						action="?/login"
						method="POST"
						class="hp-maintenance-login-form"
						use:enhance={() => {
							busy = true;
							failure = null;
							return async ({ result, update }) => {
								busy = false;
								if (result.type === 'failure' && result.data && 'betaError' in result.data) {
									// Logged in, but the beta code was refused: the page reloads its data and offers the code field.
									loginOpen = false;
									await update();
								} else if (result.type === 'failure') {
									failure = (result.data as typeof failure) ?? { loginError: t('These credentials do not match our records.') };
									captcha?.reset();
								} else if (result.type === 'redirect') {
									// A whole page load: the next page has the site frame and its own styles.
									window.location.href = result.location;
								} else await applyAction(result);
							};
						}}
					>
						<label>
							<span>{t('Username')}</span>
							<span class="hp-maintenance-input">
								<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 12a5 5 0 1 0 0-10 5 5 0 0 0 0 10Zm-8 9a8 8 0 0 1 16 0H4Z" /></svg>
								<!-- svelte-ignore a11y_autofocus -->
								<input name="username" value={failure?.username ?? ''} autocomplete="username" required autofocus />
							</span>
						</label>

						<label>
							<span>{t('Password')}</span>
							<span class="hp-maintenance-input">
								<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a5 5 0 0 0-5 5v3H5a2 2 0 0 0-2 2v8h18v-8a2 2 0 0 0-2-2h-2V7a5 5 0 0 0-5-5Zm-3 8V7a3 3 0 0 1 6 0v3H9Z" /></svg>
								<input type="password" name="password" autocomplete="current-password" required />
							</span>
							{#if failure?.loginError}<small class="hp-maintenance-field-error" role="alert">{failure.loginError}</small>{/if}
						</label>

						{#if data.betaAccess}
							<label>
								<span>{t('Beta code (only the first time)')}</span>
								<span class="hp-maintenance-input">
									<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 7a4 4 0 0 0-7.7-1.5L3 15.8V21h5.2v-2.6h2.6v-2.6h2.6l2.8-2.8A4 4 0 0 0 21 7Zm-4 1.5A1.5 1.5 0 1 1 17 5.5a1.5 1.5 0 0 1 0 3Z" /></svg>
									<input name="beta_code" autocomplete="off" />
								</span>
							</label>
						{/if}

						{#if hasCaptcha}<Captcha bind:this={captcha} config={data.captcha} locale={data.locale} />{/if}

						<button type="submit" class="hp-maintenance-button hp-maintenance-button--primary hp-maintenance-button--wide" disabled={busy}>
							{t('Log in securely')}
						</button>
					</form>
				</div>
			</div>
		{/if}
	</div>
</div>

<style>
	.hp-maintenance-message {
		white-space: pre-line;
	}

	.hp-maintenance-beta {
		display: grid;
		gap: 8px;
		max-width: 560px;
		margin: 0 0 22px;
		padding: 18px;
		border-radius: 18px;
		border: 1px solid rgba(var(--prime-accent-rgb), 0.28);
		background: rgba(var(--prime-accent-rgb), 0.08);
	}

	.hp-maintenance-beta p {
		margin: 0;
		color: #c3cfc3;
		font-size: 14px;
	}

	.hp-maintenance-beta div {
		display: flex;
		flex-wrap: wrap;
		gap: 10px;
	}

	.hp-maintenance-beta .hp-maintenance-input {
		flex: 1 1 220px;
	}
</style>
