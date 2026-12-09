<script lang="ts">
	import '@fontsource/ubuntu/400.css';
	import '@fontsource/ubuntu/700.css';
	import '@fontsource/ubuntu-condensed/400.css';
	import { enhance } from '$app/forms';
	import Panel from '../components/Panel.svelte';
	import Captcha from '#lib/components/Captcha.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { MaintenanceData, MaintenanceForm } from '#lib/theme.ts';

	/**
	 * habbo-origins' maintenance page, without the site frame (the route sits outside the themed layout): the hotel logo
	 * on the striped page colour, a paper box with the message and the staff member at work, the tasks with the head of
	 * whoever does them, and the steel login box for staff and beta testers (?/login, with an optional beta code). A
	 * logged-in player without access gets the beta code box (?/redeem) instead.
	 */
	let { data, form = null }: { data: MaintenanceData; form?: MaintenanceForm } = $props();
	const translate = useTranslator();
	const t = $derived(translate());
	const look = $derived(data.themeSettings?.['habbo-origins'] ?? {});
	const logo = $derived(data.design?.logo || look.logo || data.site.logo);
	const loginError = $derived(form && 'loginError' in form ? form.loginError : null);
	const betaError = $derived(form && 'betaError' in form ? form.betaError : null);
	const username = $derived(form && 'username' in form ? form.username : '');
	const head = (look?: string | null) => `${data.site.avatarImager}${look ?? ''}&headonly=1&direction=3&head_direction=3&gesture=sml&size=m`;
</script>

<svelte:head><title>{data.site.hotelName} - {t('Maintenance')}</title></svelte:head>

<div class="ho ho-maint">
	<div class="ho-maint-inner">
		<div class="ho-maint-logo">
			{#if logo}<img src={logo} alt={data.site.hotelName} />{:else}<span class="ho-logo-text">{data.site.hotelName}</span>{/if}
		</div>

		<div class="ho-maint-grid">
			<div class="ho-maint-main">
				<Panel title={t('Maintenance break!')} heading="h1">
					<div class="ho-maint-message">
						<img src="/themes/habbo-origins/staff.png" alt="" class="ho-maint-guide" />
						<p>{data.message}</p>
					</div>
				</Panel>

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

			<div class="ho-maint-side">
				{#if !data.user}
					<Panel title={data.betaAccess ? t('Staff and beta tester login') : t('Staff login')} tone="steel">
						<form method="POST" action="?/login" use:enhance class="ho-maint-form">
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
							<button class="ho-button">{t('Log in')}</button>
						</form>
					</Panel>
				{:else}
					{#if data.betaAccess}
						<Panel title={t('Got a beta code?')} tone="steel">
							<form method="POST" action="?/redeem" use:enhance class="ho-maint-form">
								<p>{t('Your account has no access during maintenance yet. Enter your beta code to get in.')}</p>
								{#if betaError}<p class="ho-signin-error" role="alert">{betaError}</p>{/if}
								<label for="maint-code">{t('Beta code')}</label>
								<input id="maint-code" class="ho-input" name="beta_code" autocomplete="off" required />
								<button class="ho-button">{t('Use beta code')}</button>
							</form>
						</Panel>
					{/if}
					<form method="POST" action="/logout" class="ho-maint-logout"><button>{t('Log out')}</button></form>
				{/if}
			</div>
		</div>
	</div>
</div>
