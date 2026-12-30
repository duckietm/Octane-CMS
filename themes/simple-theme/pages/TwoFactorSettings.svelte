<script lang="ts">
	import { enhance } from '$app/forms';
	import Input from '#theme/components/form/Input.svelte';
	import Label from '#theme/components/form/Label.svelte';
	import PrimaryButton from '#theme/components/form/PrimaryButton.svelte';
	import Notice from '#theme/components/Notice.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { TwoFactorSettingsData, TwoFactorSettingsForm } from '#lib/theme.ts';
	import SettingsFrame from '../components/classic/SettingsFrame.svelte';

	let { data, form }: { data: TwoFactorSettingsData; form: TwoFactorSettingsForm } = $props();
	const t = useTranslator();
	const state = $derived(data.twoFactor);
	const codes = $derived(form && 'recoveryCodes' in form ? form.recoveryCodes : []);
	const error = (action: string) => (form && 'error' in form && form.action === action ? form.error : null);
</script>

<svelte:head><title>{t()('Two factor authentication')} - {data.site.hotelName}</title></svelte:head>

<SettingsFrame>
	<section class="classic-box">
		<h1 class="classic-box-title">{t()('Two factor authentication')}</h1>
		<div class="classic-box-body classic-settings-form">
			<p class="classic-settings-lead">{t()('Add an extra layer of security to your account by enabling two-factor authentication')}</p>
			<Notice success={form && 'success' in form ? form.success : null} />
			<p>{t()('Here at :hotel we take security very serious and therefore we offer you as a user a way to secure your beloved account even further, by allowing you to enable Googles 2-factor authentication!', { hotel: data.site.hotelName })}</p>

			{#if state.pending}
				<div class="classic-settings-qr">
					<div class="classic-settings-qr-code">{@html state.qrSvg}</div>
					<div class="classic-settings-form">
						<p>{t()('Validate your two-factor enabling by scanning the following QR-code and enter your auto-generated 2-factor code from your phone.')}</p>
						<p class="classic-settings-secret">{state.secret}</p>
						<form method="POST" action="?/confirm" {@attach enhance()} class="classic-settings-form">
							<div>
								<Label for="code">{t()('Code')}</Label>
								<Input name="code" autocomplete="one-time-code" autofocus error={error('confirm')} />
							</div>
							<PrimaryButton>{t()('Verify 2FA')}</PrimaryButton>
						</form>
					</div>
				</div>
			{:else}
				{#if state.enabled}
					<div>
						<p><b>{t()('Recovery codes:')}</b></p>
						<p class="classic-settings-lead">{t()('Please save your recovery codes somewhere safe! If you lose access to your 2FA codes, those recovery codes will be needed to regain access your account.')}</p>
						{#if codes.length > 0}
							<ul class="classic-settings-codes">
								{#each codes as code (code)}<li>{code}</li>{/each}
							</ul>
						{/if}
					</div>
				{/if}
				<form method="POST" action={state.enabled ? '?/disable' : '?/enable'} {@attach enhance()} class="classic-settings-form classic-settings-narrow">
					<div>
						<Label for="current_password">{t()('Current password')}</Label>
						<Input name="current_password" type="password" autocomplete="current-password" error={(state.enabled ? (error('disable') ?? error('codes')) : error('enable'))} />
					</div>
					{#if state.enabled}
						<!-- First in the form, so Enter in the password field shows the codes and never switches two-factor off. -->
						{#if codes.length === 0}<button formaction="?/codes" class="classic-button">{t()('Show recovery codes')}</button>{/if}
						<button class="classic-settings-danger">{t()('Disable 2FA')}</button>
					{:else}
						<PrimaryButton>{t()('Activate 2FA')}</PrimaryButton>
					{/if}
				</form>
			{/if}
		</div>
	</section>
</SettingsFrame>
