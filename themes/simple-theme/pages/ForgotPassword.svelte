<script lang="ts">
	import { enhance } from '$app/forms';
	import Captcha from '#lib/components/Captcha.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { ForgotPasswordData, ForgotPasswordForm } from '#lib/theme.ts';
	import Modal from '../components/reception/Modal.svelte';
	import Reception from '../components/reception/Reception.svelte';
	import T from '../components/reception/T.svelte';

	/** The client's "Reset password" dialog over the login screen. */
	let { data, form }: { data: ForgotPasswordData; form: ForgotPasswordForm } = $props();
	const translate = useTranslator();
	const t = $derived(translate());
	let captcha = $state<{ reset: () => void }>();
	let busy = $state(false);

	const sent = $derived(form && 'sent' in form && form.sent ? form.message : null);
	const error = $derived(
		form && 'error' in form && form.error
			? form.error
			: data.expired
				? t('This token has expired!')
				: !data.mailConfigured
					? t('Password reset mails are not set up on this hotel yet.')
					: null
	);
</script>

<svelte:head><title>{t('Reset password')} - {data.site.hotelName}</title></svelte:head>

<Reception {data}>
	<Modal title={t('Reset password')} titleId="forgot-dialog-title" closeLabel={t('Close')}>
		<form
			class="card-body octane-card-content-shell"
			method="POST"
			autocomplete="on"
			{@attach enhance(() => {
				busy = true;
				return async ({ result, update }) => {
					busy = false;
					await update({ reset: false });
					if (result.type === 'failure') captcha?.reset();
				};
			})}
		>
			<div class="field">
				<label for="forgot-email"><T text={t('Email address')} /></label>
				<input id="forgot-email" name="mail" type="email" maxlength="120" autocomplete="email" value={form && 'mail' in form ? form.mail : ''} />
			</div>
			{#if data.captcha.turnstile || data.captcha.recaptcha}
				<div class="turnstile-slot"><Captcha bind:this={captcha} config={data.captcha} locale={data.locale} /></div>
			{/if}
			{#if error}<div class="error-line">{error}</div>{/if}
			{#if sent}<div class="info-line">{sent}</div>{/if}
			<div class="submit-row">
				<button type="submit" class="ok-button" disabled={busy}><T text={t('Send email')} /></button>
			</div>
		</form>
	</Modal>
</Reception>
