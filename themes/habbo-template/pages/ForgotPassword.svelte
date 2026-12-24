<script lang="ts">
	import { enhance } from '$app/forms';
	import AuthPanel from '#theme/components/AuthPanel.svelte';
	import Input from '#theme/components/form/Input.svelte';
	import Label from '#theme/components/form/Label.svelte';
	import PrimaryButton from '#theme/components/form/PrimaryButton.svelte';
	import Captcha from '#lib/components/Captcha.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { ForgotPasswordData, ForgotPasswordForm } from '#lib/theme.ts';

	/** Ask for a reset link by email, in a hotel box. */
	let { data, form }: { data: ForgotPasswordData; form: ForgotPasswordForm } = $props();
	const t = useTranslator();
	let captcha = $state<{ reset: () => void }>();
</script>

<svelte:head><title>{t()('Forgot password')} - {data.site.hotelName}</title></svelte:head>

<AuthPanel
	title={t()('Did you forget your password?')}
	lead={t()('Forgot your password? No problem. Just let us know your email address and we will email you a password reset link that will allow you to choose a new one.')}
>
	{#if data.expired}<p class="hb-notice hb-notice-bad" role="alert">{t()('This token has expired!')}</p>{/if}
	{#if !data.mailConfigured}<p class="hb-notice hb-forgot-warn" role="status">{t()('Password reset mails are not set up on this hotel yet.')}</p>{/if}

	{#if form && 'sent' in form && form.sent}
		<p class="hb-notice hb-notice-ok" role="status">{form.message}</p>
	{:else}
		<form
			method="POST"
			class="hb-reg-form"
			{@attach enhance(() => async ({ result, update }) => {
				await update({ reset: false });
				if (result.type === 'failure') captcha?.reset();
			})}
		>
			<div>
				<Label for="mail">{t()('Email')}</Label>
				<Input name="mail" type="email" value={form && 'mail' in form ? form.mail : ''} placeholder={t()('Enter your email')} autofocus error={form && 'error' in form ? form.error : null} autocomplete="email" />
			</div>
			<Captcha bind:this={captcha} config={data.captcha} locale={data.locale} />
			<PrimaryButton>{t()('Email Password Reset Link')}</PrimaryButton>
		</form>
	{/if}
</AuthPanel>

<style>
	.hb-forgot-warn {
		background: #b86e12;
	}
</style>
