<script lang="ts">
	import '../css/hubbo-two-factor.css';
	import { enhance } from '$app/forms';
	import Captcha from '#lib/components/Captcha.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { ForgotPasswordData, ForgotPasswordForm } from '#lib/theme.ts';

	/**
	 * Forgot password in the Prime look. The old theme kept the plain AtomCMS card here (auth/passwords/forget.blade.php);
	 * this page uses the Prime login-security layout of the two-factor page instead: the steps on the left, the card
	 * with the email field on the right.
	 */
	let { data, form }: { data: ForgotPasswordData; form: ForgotPasswordForm } = $props();

	const translate = useTranslator();
	const t = $derived(translate());
	const hotel = $derived(data.site.hotelName);
	const sent = $derived(form && 'sent' in form && form.sent ? form.message : null);
	const error = $derived(form && 'error' in form ? form.error : null);
	const mail = $derived(form && 'mail' in form ? form.mail : '');
	let busy = $state(false);
	let captcha = $state<{ reset: () => void }>();
</script>

<svelte:head><title>{t('Forgot password')} - {hotel}</title></svelte:head>

<section class="hp-two-factor hp-prime-page" aria-labelledby="hp-forgot-title">
	<div class="hp-two-factor__backdrop" aria-hidden="true">
		<span class="hp-two-factor__glow hp-two-factor__glow--left"></span>
		<span class="hp-two-factor__glow hp-two-factor__glow--right"></span>
		<span class="hp-two-factor__grid"></span>
	</div>

	<div class="hp-container hp-two-factor__layout">
		<aside class="hp-two-factor__intro">
			<span class="hp-two-factor__kicker"><i></i> {t('Account recovery')}</span>
			<h1>{t('Password forgotten?')}<br /><strong>{t('No problem.')}</strong></h1>
			<p>{t('Forgot your password? No problem. Just let us know your email address and we will email you a password reset link that will allow you to choose a new one.')}</p>

			<div class="hp-two-factor__steps" aria-label={t('How it works')}>
				<div class={sent ? 'is-complete' : 'is-current'}>
					<span aria-hidden="true">
						{#if sent}<svg viewBox="0 0 24 24"><path d="m5 12.5 4.2 4.2L19 7" /></svg>{:else}1{/if}
					</span>
					<div><strong>{t('Enter your email')}</strong><small>{t('The address your account is registered with.')}</small></div>
				</div>
				<div class={sent ? 'is-current' : ''}>
					<span aria-hidden="true">2</span>
					<div><strong>{t('Open the link')}</strong><small>{t('We send you an email with a reset link.')}</small></div>
				</div>
				<div>
					<span aria-hidden="true">3</span>
					<div><strong>{t('Choose a new password')}</strong><small>{t('After that you log in with your new password.')}</small></div>
				</div>
			</div>

			<div class="hp-two-factor__privacy">
				<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10V7a5 5 0 0 1 10 0v3h2v11H5V10h2Zm2 0h6V7a3 3 0 0 0-6 0v3Zm3 3a2 2 0 0 0-1 3.7V18h2v-1.3A2 2 0 0 0 12 13Z" /></svg>
				<span><strong>{t('Your account stays protected')}</strong><small>{t(':hotel never asks for your password by message, Discord or email.', { hotel })}</small></span>
			</div>
		</aside>

		<div class="hp-two-factor__card">
			<span class="hp-two-factor__card-glow" aria-hidden="true"></span>

			<header class="hp-two-factor__card-head">
				<span class="hp-two-factor__shield" aria-hidden="true">
					<svg viewBox="0 0 24 24"><path d="M15 3a6 6 0 0 0-5.7 8H2v4h3v3h3v3h4l3.3-3.3A6 6 0 1 0 15 3Zm0 2a4 4 0 1 1 0 8 4 4 0 0 1 0-8Z" /></svg>
				</span>
				<div><small>{t('Account recovery')}</small><h2 id="hp-forgot-title">{t('Did you forget your password?')}</h2></div>
			</header>

			{#if data.expired}
				<div class="hp-two-factor__error" role="alert">
					<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 2 21h20L12 3Zm-1 6h2v6h-2V9Zm0 8h2v2h-2v-2Z" /></svg>
					<span><strong>{t('This token has expired!')}</strong><small>{t('Ask for a new link below.')}</small></span>
				</div>
			{/if}
			{#if !data.mailConfigured}
				<div class="hp-two-factor__error hp-auth-notice--warning" role="status">
					<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 2 21h20L12 3Zm-1 6h2v6h-2V9Zm0 8h2v2h-2v-2Z" /></svg>
					<span><strong>{t('Please note')}</strong><small>{t('Password reset mails are not set up on this hotel yet.')}</small></span>
				</div>
			{/if}

			{#if sent}
				<div class="hp-two-factor__error hp-auth-notice--success" role="status">
					<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9.2 16.2-4-4L3.8 13.6 9.2 19 20.7 7.5 19.3 6.1 9.2 16.2Z" /></svg>
					<span><strong>{t('Check your inbox')}</strong><small>{sent}</small></span>
				</div>
				<div class="hp-two-factor__form-footer hp-auth-footer">
					<a href="/">{t('Back to login')}</a>
					<span><i></i> {t('Encrypted connection')}</span>
				</div>
			{:else}
				{#if error}
					<div class="hp-two-factor__error" role="alert">
						<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 2 21h20L12 3Zm-1 6h2v6h-2V9Zm0 8h2v2h-2v-2Z" /></svg>
						<span><strong>{t('That did not work')}</strong><small>{error}</small></span>
					</div>
				{/if}

				<form
					method="POST"
					class="hp-two-factor__form"
					use:enhance={() => {
						busy = true;
						return async ({ result, update }) => {
							busy = false;
							await update({ reset: false });
							if (result.type === 'failure') captcha?.reset();
						};
					}}
				>
					<div class="hp-two-factor__panel">
						<label for="mail">{t('Email')}</label>
						<div class="hp-two-factor__recovery-control">
							<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5h18v14H3V5Zm2 2v.5l7 4.6 7-4.6V7H5Zm14 2.9-7 4.6-7-4.6V17h14V9.9Z" /></svg>
							<!-- svelte-ignore a11y_autofocus -->
							<input id="mail" name="mail" type="email" value={mail} placeholder={t('Enter your email')} autocomplete="email" required autofocus />
						</div>
						<p>{t('If an account uses this address, the link is on its way within a few minutes.')}</p>
					</div>

					<div class="hp-auth-captcha"><Captcha bind:this={captcha} config={data.captcha} locale={data.locale} /></div>

					<button type="submit" class={['hp-two-factor__submit', busy && 'is-loading']} disabled={busy}>
						<span>{t('Email Password Reset Link')}</span>
						<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m13.5 5 7 7-7 7-1.4-1.4 4.6-4.6H4v-2h12.7l-4.6-4.6L13.5 5Z" /></svg>
					</button>

					<div class="hp-two-factor__form-footer">
						<a href="/">{t('Back to login')}</a>
						<span><i></i> {t('Encrypted connection')}</span>
					</div>
				</form>
			{/if}
		</div>
	</div>
</section>

<style>
	.hp-auth-notice--success {
		color: #e2f7d9;
		border-color: rgba(var(--prime-accent-rgb, 142, 219, 50), 0.3);
		background: rgba(var(--prime-accent-rgb, 142, 219, 50), 0.09);
	}

	.hp-auth-notice--success > svg {
		fill: var(--prime-accent-hover, #a5e85a);
	}

	.hp-auth-notice--success small {
		color: #b9cdb4;
	}

	.hp-auth-notice--warning {
		color: #fff0cf;
		border-color: rgba(245, 189, 56, 0.28);
		background: rgba(245, 189, 56, 0.08);
	}

	.hp-auth-notice--warning > svg {
		fill: #f5bd38;
	}

	.hp-auth-notice--warning small {
		color: #d9c79f;
	}

	.hp-auth-captcha:not(:empty) {
		margin-top: 16px;
	}

	.hp-auth-footer {
		margin-top: 18px;
	}
</style>
