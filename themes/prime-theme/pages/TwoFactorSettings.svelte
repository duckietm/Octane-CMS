<script lang="ts">
	import { enhance } from '$app/forms';
	import { useTranslator } from '#lib/i18n.ts';
	import type { TwoFactorSettingsData, TwoFactorSettingsForm } from '#lib/theme.ts';
	import Alert from '../components/account1-Alert.svelte';
	import PasswordInput from '../components/account1-PasswordInput.svelte';
	import SettingsShell from '../components/account1-SettingsShell.svelte';

	/**
	 * Prime settings, "Zwei-Faktor-Schutz" (the two-factor section of user/settings/identity.blade.php): start the
	 * setup with the password (?/enable), scan the QR code and confirm a code (?/confirm), see the recovery codes and
	 * turn it off again with the password (?/disable).
	 */
	let { data, form }: { data: TwoFactorSettingsData; form: TwoFactorSettingsForm } = $props();

	const translate = useTranslator();
	const t = $derived(translate());
	const hotel = $derived(data.site.hotelName);
	const state = $derived(data.twoFactor);
	const error = (action: string) => (form && 'error' in form && form.action === action ? form.error : null);
</script>

<svelte:head><title>{t('Two factor authentication')} - {hotel}</title></svelte:head>

<SettingsShell {data} title={t('Two-factor protection')} text={t('Secure your account with a second factor.')}>
	<section class="hp-identity-card">
		<div class="hp-identity-card__head"><div><span>{t('Second factor')}</span><h2>{t('Authenticator protection')}</h2><p>{t('Your account stays protected even if someone knows your password.')}</p></div></div>

		{#if form && 'success' in form}<Alert icon="✓">{form.success}</Alert>{/if}

		{#if state.enabled}
			<div class="hp-security-success"><i>✓</i><div><strong>{t('2FA is active')}</strong><p>{t('Your account asks for an extra code on every new sign-in.')}</p></div></div>
			<div class="hp-2fa-setup">
				<div>
					<strong>{t('Recovery codes:')}</strong>
					<p>{t('Please save your recovery codes somewhere safe! If you lose access to your 2FA codes, those recovery codes will be needed to regain access your account.')}</p>
					<code class="hp-sensitive-block">{#each state.recoveryCodes as code (code)}{code}<br />{/each}</code>
				</div>
			</div>
			<form method="POST" action="?/disable" class="hp-identity-form" use:enhance>
				<label>
					<span>{t('Current password')}</span>
					<PasswordInput name="current_password" autocomplete="current-password" />
					<small>{t('2FA is only turned off after you confirm your password again.')}</small>
				</label>
				{#if error('disable')}<Alert variant="danger" icon="!">{error('disable')}</Alert>{/if}
				<button class="hp-identity-button hp-identity-button--danger">{t('Disable 2FA')}</button>
			</form>
		{:else if state.pending}
			<div class="hp-2fa-setup">
				<!-- The QR code is an SVG the server drew from the player's own secret (as Atom-Theme shows it). -->
				<div class="hp-2fa-qr">{@html state.qrSvg}</div>
				<div>
					<strong>{t('Scan the QR code')}</strong>
					<p>{t('Validate your two-factor enabling by scanning the following QR-code and enter your auto-generated 2-factor code from your phone.')}</p>
					<code class="hp-sensitive-block">{state.secret}</code>
				</div>
			</div>
			<form method="POST" action="?/confirm" class="hp-identity-form" use:enhance>
				<label>
					<span>{t('6-digit code')}</span>
					<input name="code" required inputmode="numeric" autocomplete="one-time-code" maxlength="6" />
				</label>
				{#if error('confirm')}<Alert variant="danger" icon="!">{error('confirm')}</Alert>{/if}
				<button class="hp-identity-button hp-identity-button--primary">{t('Verify 2FA')}</button>
			</form>
		{:else}
			<div class="hp-identity-feature"><i>▰</i><div><strong>{t('More protection in a few seconds')}</strong><p>{t('First confirm your current password. Then scan the QR code with your authenticator app.')}</p></div></div>
			<form method="POST" action="?/enable" class="hp-identity-form" use:enhance>
				<label><span>{t('Current password')}</span><PasswordInput name="current_password" autocomplete="current-password" /></label>
				{#if error('enable')}<Alert variant="danger" icon="!">{error('enable')}</Alert>{/if}
				<button class="hp-identity-button hp-identity-button--primary">{t('Start 2FA setup')}</button>
			</form>
		{/if}
	</section>
</SettingsShell>

<style>
	.hp-identity-card :global(.hp-ui-alert) {
		margin-bottom: 14px;
	}

	.hp-2fa-qr :global(svg) {
		display: block;
		width: 100%;
		height: auto;
	}
</style>
