<script lang="ts">
	import '../css/hubbo-two-factor.css';
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import { useTranslator } from '#lib/i18n.ts';
	import type { LayoutData, ResetPasswordForm } from '#lib/theme.ts';

	/**
	 * Choose a new password (auth/passwords/reset.blade.php), in the Prime login-security layout of the two-factor
	 * page. The route hands over only the form answer; the hotel name comes from the layout data.
	 */
	let { form }: { form: ResetPasswordForm } = $props();

	const translate = useTranslator();
	const t = $derived(translate());
	const hotel = $derived((page.data as LayoutData).site?.hotelName ?? '');
	let busy = $state(false);
	let reveal = $state(false);
</script>

<svelte:head><title>{t('Reset Password')} - {hotel}</title></svelte:head>

<section class="hp-two-factor hp-prime-page" aria-labelledby="hp-reset-title">
	<div class="hp-two-factor__backdrop" aria-hidden="true">
		<span class="hp-two-factor__glow hp-two-factor__glow--left"></span>
		<span class="hp-two-factor__glow hp-two-factor__glow--right"></span>
		<span class="hp-two-factor__grid"></span>
	</div>

	<div class="hp-container hp-two-factor__layout">
		<aside class="hp-two-factor__intro">
			<span class="hp-two-factor__kicker"><i></i> {t('Account recovery')}</span>
			<h1>{t('A fresh start.')}<br /><strong>{t('Your new password.')}</strong></h1>
			<p>{t('Choose a new password for your Account.')}</p>

			<div class="hp-two-factor__steps" aria-label={t('How it works')}>
				<div class="is-complete">
					<span aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m5 12.5 4.2 4.2L19 7" /></svg></span>
					<div><strong>{t('Enter your email')}</strong><small>{t('The address your account is registered with.')}</small></div>
				</div>
				<div class="is-complete">
					<span aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m5 12.5 4.2 4.2L19 7" /></svg></span>
					<div><strong>{t('Open the link')}</strong><small>{t('We send you an email with a reset link.')}</small></div>
				</div>
				<div class="is-current">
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
					<svg viewBox="0 0 24 24"><path d="M12 2 20 5v6c0 5.2-3.2 9.2-8 11-4.8-1.8-8-5.8-8-11V5l8-3Zm0 5a3 3 0 0 0-3 3v1H8v6h8v-6h-1v-1a3 3 0 0 0-3-3Zm0 2a1 1 0 0 1 1 1v1h-2v-1a1 1 0 0 1 1-1Z" /></svg>
				</span>
				<div><small>{t('Account recovery')}</small><h2 id="hp-reset-title">{t('Reset Password')}</h2></div>
			</header>

			{#if form?.error}
				<div class="hp-two-factor__error" role="alert">
					<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 2 21h20L12 3Zm-1 6h2v6h-2V9Zm0 8h2v2h-2v-2Z" /></svg>
					<span><strong>{t('That did not work')}</strong><small>{form.error}</small></span>
				</div>
			{/if}

			<form
				method="POST"
				class="hp-two-factor__form"
				use:enhance={() => {
					busy = true;
					return async ({ update }) => {
						busy = false;
						await update();
					};
				}}
			>
				<div class="hp-two-factor__panel">
					<label for="password">{t('Password')}</label>
					<div class="hp-two-factor__recovery-control">
						<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10V7a5 5 0 0 1 10 0v3h2v11H5V10h2Zm2 0h6V7a3 3 0 0 0-6 0v3Z" /></svg>
						<!-- svelte-ignore a11y_autofocus -->
						<input id="password" name="password" type={reveal ? 'text' : 'password'} placeholder={t('Choose a secure password')} autocomplete="new-password" required autofocus />
					</div>
					<p>{t('At least 12 characters, with upper and lower case letters, a number and a symbol.')}</p>
				</div>

				<div class="hp-two-factor__panel hp-auth-field">
					<label for="password_confirmation">{t('Repeat Password')}</label>
					<div class="hp-two-factor__recovery-control">
						<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10V7a5 5 0 0 1 10 0v3h2v11H5V10h2Zm2 0h6V7a3 3 0 0 0-6 0v3Z" /></svg>
						<input id="password_confirmation" name="password_confirmation" type={reveal ? 'text' : 'password'} placeholder={t('Repeat your chosen password')} autocomplete="new-password" required />
					</div>
				</div>

				<label class="hp-auth-reveal">
					<input type="checkbox" bind:checked={reveal} />
					{t('Show password')}
				</label>

				<button type="submit" class={['hp-two-factor__submit', busy && 'is-loading']} disabled={busy}>
					<span>{t('Reset Password')}</span>
					<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m13.5 5 7 7-7 7-1.4-1.4 4.6-4.6H4v-2h12.7l-4.6-4.6L13.5 5Z" /></svg>
				</button>

				<div class="hp-two-factor__form-footer">
					<a href="/">{t('Back to login')}</a>
					<span><i></i> {t('Encrypted connection')}</span>
				</div>
			</form>
		</div>
	</div>
</section>

<style>
	.hp-auth-field {
		margin-top: 16px;
	}

	.hp-auth-reveal {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		margin-top: 14px;
		color: #a7b2a6;
		font-size: 11px;
		font-weight: 700;
		cursor: pointer;
	}

	.hp-auth-reveal input {
		accent-color: var(--prime-accent, #8edb32);
	}
</style>
