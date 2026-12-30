<script lang="ts">
	import { enhance } from '$app/forms';
	import Panel from '../components/Panel.svelte';
	import Captcha from '#lib/components/Captcha.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { ForgotPasswordData, ForgotPasswordForm } from '#lib/theme.ts';

	/**
	 * habbo-origins' "forgot your password" page: the steel-blue sign-in box asking for the email address on the left,
	 * and a paper Origins box with the guide and some help (the spam folder, the help center, back to log in) on the
	 * right, laid out as the login page.
	 */
	let { data, form }: { data: ForgotPasswordData; form: ForgotPasswordForm } = $props();
	const translate = useTranslator();
	const t = $derived(translate());
	let captcha = $state<{ reset: () => void }>();
</script>

<svelte:head><title>{t('Forgot password')} - {data.site.hotelName}</title></svelte:head>

<div class="ho-signin-page">
	<section class="ho-signin ho-frame" aria-labelledby="ho-signin-title">
		<h1 id="ho-signin-title" class="ho-signin-head">{t('Did you forget your password?')}</h1>
		<div class="ho-signin-body">
			<p class="ho-signin-text">{t('Forgot your password? No problem. Just let us know your email address and we will email you a password reset link that will allow you to choose a new one.')}</p>
			{#if data.expired}<p class="ho-signin-error" role="alert">{t('This token has expired!')}</p>{/if}
			{#if !data.mailConfigured}<p class="ho-signin-note">{t('Password reset mails are not set up on this hotel yet.')}</p>{/if}

			{#if form && 'sent' in form && form.sent}
				<p class="ho-signin-ok" role="status">{form.message}</p>
			{:else}
				<form
					method="POST"
					{@attach enhance(() => async ({ result, update }) => {
						await update({ reset: false });
						if (result.type === 'failure') captcha?.reset();
					})}
				>
					{#if form && 'error' in form && form.error}<p class="ho-signin-error" role="alert">{form.error}</p>{/if}
					<label class="ho-signin-label" for="mail">{t('Email')}</label>
					<!-- svelte-ignore a11y_autofocus -->
					<input id="mail" class="ho-input" name="mail" type="email" value={form && 'mail' in form ? form.mail : ''} placeholder={t('Enter your email')} autocomplete="email" required autofocus />
					<Captcha bind:this={captcha} config={data.captcha} locale={data.locale} />
					<div class="ho-signin-actions">
						<a href="/login" class="ho-signin-link">{t('Log in')}</a>
						<button class="ho-button">{t('Email Password Reset Link')}</button>
					</div>
				</form>
			{/if}
		</div>
	</section>

	<Panel title={t('Need help?')}>
		<div class="ho-signin-new">
			<img src="/themes/habbo-origins/guide-hello.png" alt="" class="ho-signin-new-guide" />
			<div>
				<p>{t('No email after a few minutes? Look in your spam folder, and check that you typed the email address of your account.')}</p>
				<p>{t('Still stuck? The help center has answers to the most asked questions.')}</p>
			</div>
		</div>
		<div class="ho-signin-help-links">
			<a href="/login" class="ho-button ho-button-green">{t('Back to log in')}</a>
			<a href="/help-center" class="ho-button">{t('Help center')}</a>
		</div>
	</Panel>
</div>
