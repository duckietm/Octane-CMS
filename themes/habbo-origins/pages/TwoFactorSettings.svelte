<script lang="ts">
	import { enhance } from '$app/forms';
	import SettingsMenu from '../components/SettingsMenu.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { TwoFactorSettingsData, TwoFactorSettingsForm } from '#lib/theme.ts';

	/** habbo-origins' two-factor page: turning it on (QR code and first code), the recovery codes, turning it off. */
	let { data, form }: { data: TwoFactorSettingsData; form: TwoFactorSettingsForm } = $props();
	const translate = useTranslator();
	const t = $derived(translate());
	const state = $derived(data.twoFactor);
	const error = (action: string) => (form && 'error' in form && form.action === action ? form.error : null);
	const codes = $derived(form && 'recoveryCodes' in form ? form.recoveryCodes : []);
	const passwordError = $derived(state.enabled ? (error('disable') ?? error('codes')) : error('enable'));
</script>

<svelte:head><title>{t('Two factor authentication')} - {data.site.hotelName}</title></svelte:head>

<div class="ho-settings">
	<SettingsMenu />
	<div class="ho-settings-main">
		<h1 class="ho-title ho-title-big">{t('Two factor authentication')}</h1>
		{#if form && 'success' in form}<p class="ho-notice ho-notice-ok" role="status">{form.success}</p>{/if}

		<section class="ho-section">
			<p class="ho-settings-lead">{t('Add an extra layer of security to your account by enabling two-factor authentication')}</p>
			<p>{t('Here at :hotel we take security very serious and therefore we offer you as a user a way to secure your beloved account even further, by allowing you to enable Googles 2-factor authentication!', { hotel: data.site.hotelName })}</p>
		</section>

		{#if state.pending}
			<section class="ho-section ho-settings-qr">
				<div class="ho-settings-qr-code">{@html state.qrSvg}</div>
				<div>
					<p>{t('Validate your two-factor enabling by scanning the following QR-code and enter your auto-generated 2-factor code from your phone.')}</p>
					<p class="ho-settings-secret">{state.secret}</p>
					<form method="POST" action="?/confirm" {@attach enhance()} class="ho-settings-form">
						<label for="code">{t('Code')}</label>
						<!-- svelte-ignore a11y_autofocus -->
						<input id="code" name="code" class="ho-field ho-settings-code" inputmode="numeric" autocomplete="one-time-code" autofocus required aria-invalid={error('confirm') ? 'true' : undefined} />
						{#if error('confirm')}<p class="ho-field-error" role="alert">{error('confirm')}</p>{/if}
						<button class="ho-button ho-button-green">{t('Verify 2FA')}</button>
					</form>
				</div>
			</section>
		{:else if state.enabled}
			<section class="ho-section">
				<h2 class="ho-title">{t('Recovery codes:')}</h2>
				<p>{t('Please save your recovery codes somewhere safe! If you lose access to your 2FA codes, those recovery codes will be needed to regain access your account.')}</p>
				{#if codes.length > 0}
					<ul class="ho-settings-codes">
						{#each codes as code (code)}<li>{code}</li>{/each}
					</ul>
				{/if}
			</section>
		{/if}

		{#if !state.pending}
			<form method="POST" action={state.enabled ? '?/disable' : '?/enable'} {@attach enhance()} class="ho-settings-form">
				<label for="current_password">{t('Current password')}</label>
				<input id="current_password" name="current_password" type="password" class="ho-field" autocomplete="current-password" required aria-invalid={passwordError ? 'true' : undefined} />
				{#if passwordError}<p class="ho-field-error" role="alert">{passwordError}</p>{/if}
				<!-- First in the form, so Enter in the password field shows the codes and never switches two-factor off. -->
				{#if state.enabled && codes.length === 0}<button formaction="?/codes" class="ho-button ho-button-green">{t('Show recovery codes')}</button>{/if}
				<button class={['ho-button', state.enabled ? 'ho-button-red' : 'ho-button-green']}>{state.enabled ? t('Disable 2FA') : t('Activate 2FA')}</button>
			</form>
		{/if}
	</div>
</div>
