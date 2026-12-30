<script lang="ts">
	import { enhance } from '$app/forms';
	import Captcha from '#lib/components/Captcha.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import { NameCheck } from '#lib/nameCheck.svelte.ts';
	import { newPasswordError } from '#lib/passwordStrength.ts';
	import type { RegisterData, RegisterForm } from '#lib/theme.ts';
	import PasswordInput from '../components/reception/PasswordInput.svelte';
	import Modal from '../components/reception/Modal.svelte';
	import PasswordMatch from '../components/reception/PasswordMatch.svelte';
	import PasswordRules from '../components/reception/PasswordRules.svelte';
	import Reception from '../components/reception/Reception.svelte';
	import T from '../components/reception/T.svelte';

	/**
	 * The client's "Habbo Details" dialog over the login screen: first the email and password, then the Habbo name,
	 * girl or boy and a look. The site offers a few looks per gender (Hot Looks goes through them, Random Look picks
	 * one) and has no starter rooms, so there are two steps; the terms (and a beta code, when the hotel asks for one)
	 * are on the second.
	 */
	let { data, form }: { data: RegisterData; form: RegisterForm } = $props();
	const translate = useTranslator();
	const t = $derived(translate());

	const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

	let step = $state<'credentials' | 'avatar'>('credentials');
	let mail = $state('');
	let password = $state('');
	let confirm = $state('');
	let username = $state('');
	let gender = $state<'M' | 'F'>('M');
	let lookIndex = $state(0);
	let terms = $state(false);
	let betaCode = $state('');
	let busy = $state(false);
	let localError = $state<string | null>(null);
	let captcha = $state<{ reset: () => void }>();
	// Whether the Habbo name is free, asked while it is typed.
	const nameCheck = new NameCheck();

	const looks = $derived(data.looks[gender] as readonly string[]);
	const look = $derived(looks[Math.min(lookIndex, looks.length - 1)] ?? '');
	const credentialsValid = $derived(EMAIL.test(mail.trim()) && password.length > 0 && confirm.length > 0);

	// A failed registration comes back with what was typed: the step with the first wrong field is shown again.
	$effect(() => {
		const values = form?.values;
		if (!values) return;
		mail = values.mail ?? mail;
		username = values.username ?? username;
		gender = values.gender === 'F' ? 'F' : 'M';
		const index = (data.looks[gender] as readonly string[]).indexOf(values.look ?? '');
		lookIndex = index >= 0 ? index : 0;
		betaCode = values.beta_code ?? betaCode;
		const errors = form?.errors ?? {};
		if (errors.mail || errors.password) step = 'credentials';
	});

	const sent = $derived(form && 'sent' in form && form.sent ? form.message : null);
	const errors = $derived((form?.errors ?? {}) as Record<string, string | undefined>);
	const credentialsError = $derived(localError ?? errors.mail ?? errors.password ?? errors.registration ?? data.notice ?? null);
	const avatarError = $derived(
		localError ?? errors.username ?? errors.look ?? errors.gender ?? errors.beta_code ?? errors.terms ?? errors.captcha ?? errors.registration ?? null
	);

	const next = (event: SubmitEvent) => {
		event.preventDefault();
		localError = null;
		if (!credentialsValid) return;
		// The server's password rules are checked here already, so the player does not fill in the second step for nothing.
		const problem = newPasswordError(password, confirm);
		if (problem) {
			localError = t(problem);
			document.getElementById(problem === 'The two passwords do not match.' ? 'register-confirm' : 'register-password')?.focus();
			return;
		}
		step = 'avatar';
	};

	const chooseGender = (value: 'M' | 'F') => {
		gender = value;
		lookIndex = 0;
	};
	const hotLook = () => (lookIndex = (lookIndex + 1) % looks.length);
	const randomLook = () => {
		if (looks.length < 2) return;
		let index = lookIndex;
		while (index === lookIndex) index = Math.floor(Math.random() * looks.length);
		lookIndex = index;
	};
</script>

<svelte:head><title>{t('Habbo Details')} - {data.site.hotelName}</title></svelte:head>

<Reception {data}>
	<Modal title={t('Habbo Details')} titleId="register-dialog-title" closeLabel={t('Close')} dialogClass={step === 'avatar' ? 'dialog-avatar' : ''}>
		{#if sent}
			<div class="card-body octane-card-content-shell">
				<div class="info-line" role="status">{sent}</div>
			</div>
		{:else if step === 'credentials'}
			<form class="card-body octane-card-content-shell" autocomplete="on" onsubmit={next} oninput={() => (localError = null)}>
				<div class="register-intro octane-card-panel">
					<T text={t("Let's create your account. Enter your email and pick a password.")} />
				</div>
				{#if data.registrationDisabled}<div class="error-line">{t('Registration is disabled.')}</div>{/if}
				<div class="field">
					<label for="register-email"><T text={t('Email')} /></label>
					<input id="register-email" name="email" type="email" maxlength="120" autocomplete="email" bind:value={mail} />
				</div>
				<div class="field">
					<label for="register-password"><T text={t('Password')} /></label>
					<PasswordInput id="register-password" name="password" autocomplete="new-password" bind:value={password} describedby="register-password-rules" />
					<PasswordRules id="register-password-rules" {password} />
				</div>
				<div class="field">
					<label for="register-confirm"><T text={t('Confirm password')} /></label>
					<PasswordInput id="register-confirm" name="confirm" autocomplete="new-password" bind:value={confirm} />
					<PasswordMatch {password} repeat={confirm} />
				</div>
				{#if credentialsError}<div class="error-line">{credentialsError}</div>{/if}
				<div class="step-footer">
					<span class="step-indicator"><T text="1/2" /></span>
					<button type="submit" class="ok-button" disabled={!credentialsValid || data.registrationDisabled}><T text={t('Next')} /></button>
				</div>
			</form>
		{:else}
			<form
				class="card-body octane-card-content-shell"
				method="POST"
				autocomplete="on"
				{@attach enhance(({ cancel }) => {
					localError = null;
					if (nameCheck.state === 'taken') {
						localError = nameCheck.message;
						cancel();
						document.getElementById('register-username')?.focus();
						return;
					}
					busy = true;
					return async ({ result, update }) => {
						busy = false;
						await update({ reset: false });
						if (result.type === 'failure') captcha?.reset();
					};
				})}
			>
				<input type="hidden" name="mail" value={mail} />
				<input type="hidden" name="password" value={password} />
				<input type="hidden" name="password_confirmation" value={confirm} />
				<input type="hidden" name="gender" value={gender} />
				<input type="hidden" name="look" value={look} />
				<input type="hidden" name="referral_code" value={data.referralCode} />

				<div class="register-intro octane-card-panel">
					<T text={t("Now it's time to make your own Habbo character! To make your own Habbo, please start by choosing your Habbo Name.")} />
				</div>
				<div class="field">
					<input id="register-username" name="username" type="text" maxlength="16" autocomplete="username" placeholder={t('HabboName')} bind:value={username} oninput={() => nameCheck.check(username)} aria-describedby="register-username-check" />
					<p id="register-username-check" class={['name-check', nameCheck.state === 'free' && 'is-met', (nameCheck.state !== 'free' && nameCheck.state !== 'taken') && 'is-empty']} aria-live="polite">
						{#if nameCheck.state === 'taken'}<span class="password-rule-mark">✗</span> <T text={nameCheck.message ?? ''} />{:else if nameCheck.state === 'free'}<span class="password-rule-mark">✓</span> <T text={t('This name is free.')} />{/if}
					</p>
				</div>

				<div class="gender-row">
					{#each [['F', t('Girl')], ['M', t('Boy')]] as [value, label] (value)}
						<label>
							<i class="octane-radio-group" role="presentation"
								><i
									class="octane-radio"
									role="radio"
									aria-checked={gender === value}
									data-checked={gender === value ? '' : undefined}
									data-unchecked={gender === value ? undefined : ''}
								></i
							></i>
							<input
								type="radio"
								name="register-gender"
								checked={gender === value}
								onchange={() => chooseGender(value as 'M' | 'F')}
								style="position: absolute; opacity: 0; width: 1px; height: 1px; pointer-events: none;"
							/>
							<span><T text={label} /></span>
						</label>
					{/each}
				</div>

				<div class="avatar-preview-panel">
					<div class="avatar-preview">
						<img src={`${data.site.avatarImager}${look}&size=l&direction=2&head_direction=3&gesture=sml`} alt="" />
					</div>
				</div>

				<div class="hot-looks-row">
					<button type="button" class="ok-button hot-looks-button" onclick={hotLook} disabled={looks.length < 2 || busy}
						><T text={`${t('Hot Looks')} (${lookIndex + 1}/${looks.length})`} /></button
					>
					<button type="button" class="ok-button back-button hot-looks-button random-look-button" onclick={randomLook} disabled={looks.length < 2 || busy}
						><T text={t('Random Look')} /></button
					>
				</div>

				{#if data.requiresBetaCode}
					<div class="field">
						<label for="register-beta"><T text={t('Beta code')} /></label>
						<input id="register-beta" name="beta_code" type="text" maxlength="64" autocomplete="off" bind:value={betaCode} />
					</div>
				{/if}

				<label class="remember-row">
					<i class="octane-checkbox" role="presentation" data-checked={terms ? '' : undefined} data-unchecked={terms ? undefined : ''}></i>
					<input type="checkbox" name="terms" bind:checked={terms} style="position: absolute; opacity: 0; width: 1px; height: 1px; pointer-events: none;" />
					<span><T text={t('I accept the :hotel terms & rules.', { hotel: data.site.hotelName })} /></span>
				</label>

				{#if data.captcha.turnstile || data.captcha.recaptcha}
					<div class="turnstile-slot"><Captcha bind:this={captcha} config={data.captcha} locale={data.locale} /></div>
				{/if}
				{#if avatarError}<div class="error-line">{avatarError}</div>{/if}

				<div class="step-footer step-footer-split">
					<button type="button" class="ok-button back-button" onclick={() => (step = 'credentials')} disabled={busy}><T text={t('Back')} /></button>
					<span class="step-indicator"><T text="2/2" /></span>
					<button type="submit" class="ok-button" disabled={!username.trim() || busy}><T text={busy ? t('Creating…') : t('Finish')} /></button>
				</div>
			</form>
		{/if}
	</Modal>
</Reception>
