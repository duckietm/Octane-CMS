<script lang="ts">
	import '../css/hubbo-two-factor.css';
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import { tick } from 'svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { LayoutData, TwoFactorForm } from '#lib/theme.ts';

	/**
	 * The Prime two-factor challenge (auth/two-factor-challenge.blade.php): the login steps on the left, the card with
	 * the authenticator / recovery code tabs on the right. The route hands over no player (the old card showed the
	 * avatar and name of who is logging in), so that row is left out.
	 */
	let { form }: { form: TwoFactorForm } = $props();

	const translate = useTranslator();
	const t = $derived(translate());
	const hotel = $derived((page.data as LayoutData).site?.hotelName ?? '');

	let mode = $state<'code' | 'recovery'>('code');
	let code = $state('');
	let busy = $state(false);
	let codeInput = $state<HTMLInputElement>();
	let recoveryInput = $state<HTMLInputElement>();

	/** "123456" shows as "123 456", as the old page did; the spaces are taken out again before it is sent. */
	const formatCode = (value: string) => {
		const digits = value.replace(/\D/g, '').slice(0, 6);
		return digits.length > 3 ? `${digits.slice(0, 3)} ${digits.slice(3)}` : digits;
	};

	const switchMode = async (next: 'code' | 'recovery') => {
		mode = next;
		await tick();
		(next === 'recovery' ? recoveryInput : codeInput)?.focus();
	};
</script>

<svelte:head><title>{t('Security check')} – {hotel}</title></svelte:head>

<section class="hp-two-factor hp-prime-page" aria-labelledby="hp-two-factor-title">
	<div class="hp-two-factor__backdrop" aria-hidden="true">
		<span class="hp-two-factor__glow hp-two-factor__glow--left"></span>
		<span class="hp-two-factor__glow hp-two-factor__glow--right"></span>
		<span class="hp-two-factor__grid"></span>
	</div>

	<div class="hp-container hp-two-factor__layout">
		<aside class="hp-two-factor__intro">
			<span class="hp-two-factor__kicker"><i></i> {t('Protected login')}</span>
			<h1>{t('Almost done.')}<br /><strong>{t('One step to go.')}</strong></h1>
			<p>{t('Your password was confirmed. Now enter the current code from your authenticator app, so we know it really is you logging in.')}</p>

			<div class="hp-two-factor__steps" aria-label={t('Login status')}>
				<div class="is-complete">
					<span aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m5 12.5 4.2 4.2L19 7" /></svg></span>
					<div><strong>{t('Password confirmed')}</strong><small>{t('The first security step is done.')}</small></div>
				</div>
				<div class="is-current">
					<span aria-hidden="true">2</span>
					<div><strong>{t('Check the second factor')}</strong><small>{t('Enter an authenticator or recovery code.')}</small></div>
				</div>
				<div>
					<span aria-hidden="true">3</span>
					<div><strong>{t('Logged in securely')}</strong><small>{t('After that you are sent on automatically.')}</small></div>
				</div>
			</div>

			<div class="hp-two-factor__privacy">
				<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10V7a5 5 0 0 1 10 0v3h2v11H5V10h2Zm2 0h6V7a3 3 0 0 0-6 0v3Zm3 3a2 2 0 0 0-1 3.7V18h2v-1.3A2 2 0 0 0 12 13Z" /></svg>
				<span><strong>{t('Your code stays confidential')}</strong><small>{t(':hotel never asks for it by message, Discord or email.', { hotel })}</small></span>
			</div>
		</aside>

		<div class="hp-two-factor__card">
			<span class="hp-two-factor__card-glow" aria-hidden="true"></span>

			<header class="hp-two-factor__card-head">
				<span class="hp-two-factor__shield" aria-hidden="true">
					<svg viewBox="0 0 24 24"><path d="M12 2 20 5v6c0 5.2-3.2 9.2-8 11-4.8-1.8-8-5.8-8-11V5l8-3Zm0 5a3 3 0 0 0-3 3v1H8v6h8v-6h-1v-1a3 3 0 0 0-3-3Zm0 2a1 1 0 0 1 1 1v1h-2v-1a1 1 0 0 1 1-1Z" /></svg>
				</span>
				<div><small>{t('Security check')}</small><h2 id="hp-two-factor-title">{t('Confirm login')}</h2></div>
			</header>

			{#if form?.error}
				<div class="hp-two-factor__error" role="alert">
					<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 2 21h20L12 3Zm-1 6h2v6h-2V9Zm0 8h2v2h-2v-2Z" /></svg>
					<span><strong>{t('Confirmation failed')}</strong><small>{form.error}</small></span>
				</div>
			{/if}

			<form
				method="POST"
				class="hp-two-factor__form"
				use:enhance={({ formData }) => {
					// Only the field of the chosen tab is sent; the code without its space.
					if (mode === 'code') {
						formData.set('code', code.replace(/\D/g, ''));
						formData.delete('recovery_code');
					} else formData.delete('code');
					busy = true;
					return async ({ update }) => {
						busy = false;
						await update({ reset: false });
					};
				}}
			>
				<input class="hp-two-factor__mode-input" type="radio" name="challenge_mode" value="code" id="hp-two-factor-mode-code" checked={mode === 'code'} onchange={() => switchMode('code')} />
				<input class="hp-two-factor__mode-input" type="radio" name="challenge_mode" value="recovery" id="hp-two-factor-mode-recovery" checked={mode === 'recovery'} onchange={() => switchMode('recovery')} />

				<div class="hp-two-factor__mode-tabs" role="group" aria-label={t('Confirmation method')}>
					<label for="hp-two-factor-mode-code">
						<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm3 15h4v-2h-4v2Z" /></svg>
						{t('Authenticator')}
					</label>
					<label for="hp-two-factor-mode-recovery">
						<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4a6 6 0 1 0 5.7 8H22v-2h-7.2A6 6 0 0 0 14 4Zm0 2a4 4 0 1 1 0 8 4 4 0 0 1 0-8Zm-8 9-4 4 3 3 4-4-3-3Z" /></svg>
						{t('Recovery')}
					</label>
				</div>

				<div class="hp-two-factor__panels">
					<div class="hp-two-factor__panel hp-two-factor__panel--code">
						<label for="code">{t('Six-digit code')}</label>
						<div class="hp-two-factor__code-control">
							<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v14H4V5Zm3 4v2h2V9H7Zm4 0v2h2V9h-2Zm4 0v2h2V9h-2Zm-8 4v2h2v-2H7Zm4 0v2h2v-2h-2Zm4 0v2h2v-2h-2Z" /></svg>
							<!-- svelte-ignore a11y_autofocus -->
							<input
								bind:this={codeInput}
								id="code"
								name="code"
								type="text"
								inputmode="numeric"
								autocomplete="one-time-code"
								maxlength="7"
								placeholder="000 000"
								aria-describedby="hp-two-factor-code-help"
								value={code}
								oninput={(event) => {
									code = formatCode(event.currentTarget.value);
									event.currentTarget.value = code;
								}}
								autofocus
							/>
						</div>
						<p id="hp-two-factor-code-help">{t('The code has six digits and renews about every 30 seconds.')}</p>
					</div>

					<div class="hp-two-factor__panel hp-two-factor__panel--recovery">
						<label for="recovery_code">{t('Recovery code')}</label>
						<div class="hp-two-factor__recovery-control">
							<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 3a6 6 0 0 0-5.7 8H2v4h3v3h3v3h4l3.3-3.3A6 6 0 1 0 15 3Zm0 2a4 4 0 1 1 0 8 4 4 0 0 1 0-8Z" /></svg>
							<input bind:this={recoveryInput} id="recovery_code" name="recovery_code" type="text" autocomplete="one-time-code" spellcheck="false" placeholder={t('Enter your saved code')} />
						</div>
						<p>{t('Each recovery code can only be used once.')}</p>
					</div>
				</div>

				<button type="submit" class={['hp-two-factor__submit', busy && 'is-loading']} disabled={busy}>
					<span>{busy ? t('Checking securely …') : t('Log in securely')}</span>
					<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m13.5 5 7 7-7 7-1.4-1.4 4.6-4.6H4v-2h12.7l-4.6-4.6L13.5 5Z" /></svg>
				</button>

				<div class="hp-two-factor__form-footer">
					<a href="/">{t('Cancel login')}</a>
					<span><i></i> {t('Encrypted connection')}</span>
				</div>
			</form>
		</div>
	</div>
</section>
