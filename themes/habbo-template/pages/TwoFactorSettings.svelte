<script lang="ts">
	import { enhance } from '$app/forms';
	import Input from '#theme/components/form/Input.svelte';
	import Label from '#theme/components/form/Label.svelte';
	import PrimaryButton from '#theme/components/form/PrimaryButton.svelte';
	import SettingsBox from '#theme/components/SettingsBox.svelte';
	import SettingsMenu from '#theme/components/SettingsMenu.svelte';
	import SettingsTabs from '#theme/components/SettingsTabs.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { TwoFactorSettingsData, TwoFactorSettingsForm } from '#lib/theme.ts';

	/** Turn 2FA on (password, then the QR code and a code from the app), see the recovery codes, or turn it off. */
	let { data, form }: { data: TwoFactorSettingsData; form: TwoFactorSettingsForm } = $props();
	const t = useTranslator();
	const twoFactor = $derived(data.twoFactor);
	const codes = $derived(form && 'recoveryCodes' in form ? form.recoveryCodes : []);
	const error = (action: string) => (form && 'error' in form && form.action === action ? form.error : null);
</script>

<svelte:head><title>{t()('Two factor authentication')} - {data.site.hotelName}</title></svelte:head>

<SettingsTabs />
<SettingsMenu />

<div class="col-span-12 min-w-0 md:col-span-9">
	<SettingsBox title={t()('Two factor authentication')} lead={t()('Add an extra layer of security to your account by enabling two-factor authentication')} level="h1">
		{#if form && 'success' in form}<p class="hb-notice hb-notice-ok" role="status">{form.success}</p>{/if}

		<p>{t()('Here at :hotel we take security very serious and therefore we offer you as a user a way to secure your beloved account even further, by allowing you to enable Googles 2-factor authentication!', { hotel: data.site.hotelName })}</p>

		{#if twoFactor.pending}
			<div class="hb-2fa-setup">
				<!-- The QR code stays on white so every phone camera reads it. -->
				<div class="hb-2fa-qr">{@html twoFactor.qrSvg}</div>
				<div class="hb-2fa-form">
					<p>{t()('Validate your two-factor enabling by scanning the following QR-code and enter your auto-generated 2-factor code from your phone.')}</p>
					<p class="hb-2fa-secret">{twoFactor.secret}</p>
					<form method="POST" action="?/confirm" {@attach enhance()} class="hb-2fa-fields">
						<div>
							<Label for="code">{t()('Code')}</Label>
							<Input name="code" autocomplete="one-time-code" autofocus error={error('confirm')} />
						</div>
						<PrimaryButton>{t()('Verify 2FA')}</PrimaryButton>
					</form>
				</div>
			</div>
		{:else if twoFactor.enabled}
			<div>
				<p class="hb-2fa-title">{t()('Recovery codes:')}</p>
				<p class="hb-2fa-note">{t()('Please save your recovery codes somewhere safe! If you lose access to your 2FA codes, those recovery codes will be needed to regain access your account.')}</p>
				{#if codes.length > 0}
					<ul class="hb-2fa-codes">
						{#each codes as code (code)}<li>{code}</li>{/each}
					</ul>
				{/if}
			</div>
		{/if}

		{#if !twoFactor.pending}
			<form method="POST" action={twoFactor.enabled ? '?/disable' : '?/enable'} {@attach enhance()} class="hb-2fa-fields">
				<div>
					<Label for="current_password">{t()('Current password')}</Label>
					<Input name="current_password" type="password" autocomplete="current-password" error={(twoFactor.enabled ? (error('disable') ?? error('codes')) : error('enable'))} />
				</div>
				<!-- First in the form, so Enter in the password field shows the codes and never switches two-factor off. -->
				{#if twoFactor.enabled && codes.length === 0}<button formaction="?/codes" class="hb-btn">{t()('Show recovery codes')}</button>{/if}
				<PrimaryButton>{twoFactor.enabled ? t()('Disable 2FA') : t()('Activate 2FA')}</PrimaryButton>
			</form>
		{/if}
	</SettingsBox>
</div>

<style>
	.hb-2fa-setup {
		display: flex;
		flex-direction: column;
		gap: 18px;
	}

	.hb-2fa-qr {
		flex: none;
		width: 192px;
		height: 192px;
		padding: 4px;
		background: #fff;
	}

	.hb-2fa-qr :global(svg) {
		width: 100%;
		height: 100%;
	}

	.hb-2fa-form {
		display: flex;
		flex-direction: column;
		gap: 12px;
		min-width: 0;
	}

	.hb-2fa-secret {
		font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
		font-size: 13px;
		color: #9fc8ea;
		word-break: break-all;
	}

	.hb-2fa-fields {
		display: flex;
		flex-direction: column;
		gap: 12px;
		max-width: 28rem;
	}

	.hb-2fa-title {
		font-weight: 700;
		color: #fff;
	}

	.hb-2fa-note {
		font-size: 14px;
		color: #9fc8ea;
	}

	.hb-2fa-codes {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 4px 16px;
		margin-top: 10px;
		padding: 12px 14px;
		background: rgb(0 0 0 / 0.18);
		font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
		font-size: 14px;
		color: #fff;
	}

	.hb-2fa-codes li {
		font-family: inherit;
	}

	@media (min-width: 640px) {
		.hb-2fa-codes {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	@media (min-width: 768px) {
		.hb-2fa-setup {
			flex-direction: row;
		}
	}
</style>
