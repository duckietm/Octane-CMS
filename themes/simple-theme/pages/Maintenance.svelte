<script lang="ts">
	import { imageError } from '#lib/imageError.ts';
	import { enhance } from '$app/forms';
	import Captcha from '#lib/components/Captcha.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { MaintenanceData, MaintenanceForm } from '#lib/theme.ts';
	import PasswordInput from '../components/reception/PasswordInput.svelte';
	import T from '../components/reception/T.svelte';

	/**
	 * The maintenance break as the client's login screen: the reception picture with a window for the message (and
	 * what the staff are working on), and the staff and beta tester login in the client's own login window. A player
	 * who is logged in but has no access can enter a beta code instead.
	 */
	let { data, form = null }: { data: MaintenanceData; form?: MaintenanceForm } = $props();
	const translate = useTranslator();
	const t = $derived(translate());
	const loginError = $derived(form && 'loginError' in form ? form.loginError : null);
	const betaError = $derived(form && 'betaError' in form ? form.betaError : null);
	const hasCaptcha = $derived(!!(data.captcha.turnstile || data.captcha.recaptcha));
	let busy = $state(false);

	// The reception pictures from the housekeeping's Theme settings, as on the login screen.
	const settings = $derived(data.themeSettings['simple-theme'] ?? {});
	const layers = $derived([
		['login-background', settings.background || `${data.site.receptionPath}background_gradient_apr25.png`],
		['login-drape', settings.drape || `${data.site.receptionPath}drape.png`],
		['login-left', settings.left || `${data.site.receptionPath}mute_reception_backdrop_left.png`],
		['login-right', settings.right || `${data.site.receptionPath}background_right.png`]
	]);
	let missing = $state<string[]>([]);
	const submit = () => {
		busy = true;
		return async ({ update }: { update: (options?: { reset?: boolean }) => Promise<void> }) => {
			busy = false;
			await update({ reset: false });
		};
	};
</script>

<svelte:head><title>{data.site.hotelName} - {t('Maintenance')}</title></svelte:head>

<div class="octane-login-view" style:background={settings.background_colour || '#6eadc8'}>
	{#each layers as [layer, src] (layer)}
		{#if !missing.includes(src)}
			<img class={`${layer} login-layer login-layer-img`} {src} alt="" draggable="false" {@attach imageError(() => (missing = [...missing, src]))} />
		{/if}
	{/each}

	<div class="login-stack simple-maintenance">
		<div class="octane-login-card octane-card-shell">
			<div class="card-title octane-card-header-shell">
				<span class="octane-card-title"><T text={t('Maintenance break!')} /></span>
			</div>
			<div class="card-body octane-card-content-shell simple-maintenance-body">
				<img src="/assets/images/maintenance/fireman.png" alt="" class="simple-maintenance-fireman" />
				<p class="simple-maintenance-message">{data.message}</p>
				{#if data.tasks.length}
					<ul class="simple-maintenance-tasks">
						{#each data.tasks as task (task.id)}
							<li class={[task.completed && 'is-done']}>
								<span aria-hidden="true">{task.completed ? '✔' : '…'}</span>
								<span>{task.task}{#if task.username}<small> · {t('By: :user', { user: task.username })}</small>{/if}</span>
							</li>
						{/each}
					</ul>
				{/if}
			</div>
		</div>

		{#if !data.user}
			<div class="octane-login-card octane-card-shell login-auth-card">
				<div class="card-title octane-card-header-shell">
					<span class="octane-card-title"><T text={data.betaAccess ? t('Staff and beta tester login') : t('Staff login')} /></span>
				</div>
				<form class="card-body octane-card-content-shell" method="POST" action="?/login" autocomplete="on" {@attach enhance(submit)}>
					<div class="field">
						<label for="maintenance-username"><T text={t('Name of your Habbo')} /></label>
						<input id="maintenance-username" name="username" autocomplete="username" type="text" maxlength="32" value={form && 'username' in form ? form.username : ''} required />
					</div>
					<div class="field">
						<label for="maintenance-password"><T text={t('Password')} /></label>
						<PasswordInput id="maintenance-password" name="password" autocomplete="current-password" />
					</div>
					{#if data.betaAccess}
						<div class="field">
							<label for="maintenance-beta"><T text={t('Beta code (only the first time)')} /></label>
							<input id="maintenance-beta" name="beta_code" autocomplete="off" type="text" />
						</div>
					{/if}
					{#if hasCaptcha}<div class="turnstile-slot"><Captcha config={data.captcha} locale={data.locale} /></div>{/if}
					{#if loginError}<div class="error-line">{loginError}</div>{/if}
					<div class="submit-row">
						<button type="submit" class="ok-button" disabled={busy}><T text={busy ? t('Checking…') : t('Log in')} /></button>
					</div>
				</form>
			</div>
		{:else}
			<div class="octane-login-card octane-card-shell login-auth-card">
				<div class="card-title octane-card-header-shell">
					<span class="octane-card-title"><T text={data.betaAccess ? t('Got a beta code?') : t('Maintenance')} /></span>
				</div>
				<div class="card-body octane-card-content-shell">
					{#if data.betaAccess}
						<form method="POST" action="?/redeem" {@attach enhance(submit)}>
							<p class="simple-maintenance-note"><T text={t('Your account has no access during maintenance yet. Enter your beta code to get in.')} /></p>
							<div class="field">
								<label for="maintenance-code"><T text={t('Beta code')} /></label>
								<input id="maintenance-code" name="beta_code" autocomplete="off" type="text" required />
							</div>
							{#if betaError}<div class="error-line">{betaError}</div>{/if}
							<div class="submit-row">
								<button type="submit" class="ok-button" disabled={busy}><T text={t('Use beta code')} /></button>
							</div>
						</form>
					{/if}
					<form method="POST" action="/logout" class="submit-row">
						<button type="submit" class="ok-button back-button"><T text={t('Log out')} /></button>
					</form>
				</div>
			</div>
		{/if}
	</div>
</div>
