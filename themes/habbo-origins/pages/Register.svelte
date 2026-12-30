<script lang="ts">
	import { enhance } from '$app/forms';
	import Panel from '../components/Panel.svelte';
	import PasswordMatch from '../../Atom-Theme/components/form/PasswordMatch.svelte';
	import PasswordRules from '../../Atom-Theme/components/form/PasswordRules.svelte';
	import SocialButtons from '../../Atom-Theme/components/SocialButtons.svelte';
	import Captcha from '#lib/components/Captcha.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import { NameCheck } from '#lib/nameCheck.svelte.ts';
	import { newPasswordError } from '#lib/passwordStrength.ts';
	import type { RegisterData, RegisterForm } from '#lib/theme.ts';

	/**
	 * habbo-origins' check-in (register) page. Left a paper Origins box with the steps as numbered sections (name,
	 * email, password, then the rules, the captcha and the green check-in button); right a steel-blue box with the
	 * dressing booth: the chosen look large on a pedestal, Boy/Girl as small tabs and the looks to pick from under it.
	 * Same form and checks as Atom's page.
	 */
	let { data, form }: { data: RegisterData; form: RegisterForm } = $props();
	const translate = useTranslator();
	const t = $derived(translate());
	const hotel = $derived(data.site.hotelName);
	const sent = $derived(form && 'sent' in form && form.sent ? form.message : null);
	const errors = $derived(form?.errors ?? {});
	let gender = $state<'M' | 'F'>('M');
	let look = $state('');
	let busy = $state(false);
	let captcha = $state<{ reset: () => void }>();
	let username = $state('');
	// Whether the name is free, asked while it is typed.
	const nameCheck = new NameCheck();
	let password = $state('');
	let repeat = $state('');
	// A password the server would refuse is not sent: the first rule it misses shows under the field.
	let passwordError = $state<string | null>(null);
	const checkPassword = (cancel: () => void) => {
		const problem = newPasswordError(password, repeat);
		passwordError = problem ? t(problem) : null;
		if (problem) cancel();
		return !problem;
	};
	const nameError = $derived((nameCheck.state === 'taken' ? nameCheck.message : null) ?? errors.username ?? null);
	const figure = (value: string, size = '') => `${data.site.avatarImager}${value}&direction=2&head_direction=3&gesture=sml${size}`;

	$effect(() => {
		if (form?.values) {
			username = form.values.username ?? username;
			gender = form.values.gender === 'F' ? 'F' : 'M';
			look = form.values.look ?? '';
		}
	});
	$effect(() => {
		if (!(data.looks[gender] as readonly string[]).includes(look)) look = data.looks[gender][0];
	});
</script>

<svelte:head>
	<title>{t('Create account')} - {hotel}</title>
</svelte:head>

<div class="ho-register">
	{#if data.registrationDisabled}
		<Panel title={t('Create your account!')} heading="h1">
			<p class="ho-notice ho-notice-error" role="alert">{t('Registration is disabled.')}</p>
		</Panel>
	{:else if sent}
		<Panel title={t('Create your account!')} heading="h1">
			<p class="ho-notice ho-notice-ok" role="status">{sent}</p>
		</Panel>
	{:else}
		<form
			method="POST"
			class="ho-register-grid"
			oninput={() => (passwordError = null)}
			{@attach enhance(({ cancel }) => {
				if (nameCheck.state === 'taken') {
					cancel();
					document.getElementById('username')?.focus();
					return;
				}
				if (!checkPassword(cancel)) return;
				busy = true;
				return async ({ result, update }) => {
					busy = false;
					await update({ reset: false });
					if (result.type === 'failure') captcha?.reset();
				};
			})}
		>
			<Panel title={t('Create your account!')} heading="h1">
				<p class="ho-register-intro">{t('Create a free account, and be a part of a fun online world!')} {t('Already have an account?')} <a href="/login">{t('Log in')}</a></p>
				{#if data.notice}<p class="ho-notice ho-notice-error" role="alert">{data.notice}</p>{/if}
				{#if errors.registration}<p class="ho-notice ho-notice-error" role="alert">{errors.registration}</p>{/if}

				{#if data.socialProviders.length > 0}
					<div class="ho-register-social"><SocialButtons divider={false} /></div>
				{/if}

				<section class="ho-section ho-step">
					<h2 class="ho-title"><span class="ho-step-number">1</span>{t('Choose your name')}</h2>
					<!-- svelte-ignore a11y_autofocus -->
					<input id="username" name="username" class="ho-field" bind:value={username} oninput={() => nameCheck.check(username)} placeholder={t('Name of your Habbo')} autocomplete="username" required autofocus aria-label={t('Username')} aria-invalid={nameError ? 'true' : undefined} aria-describedby="username-help" />
					{#if nameError}<p class="ho-field-error" role="alert">{nameError}</p>{:else if nameCheck.state === 'free'}<p class="ho-field-ok" aria-live="polite">✓ {t('This name is free.')}</p>{/if}
					<p id="username-help" class="ho-field-help">{t('Your username is what you will have to use, when logging into :hotel. It is also what other users will know you as, so make sure you select a username that you like!', { hotel })}</p>
				</section>

				<section class="ho-section ho-step">
					<h2 class="ho-title"><span class="ho-step-number">2</span>{t('Your email')}</h2>
					<input id="mail" name="mail" type="email" class="ho-field" value={form?.values?.mail ?? ''} placeholder={t('Enter your email')} autocomplete="email" required aria-label={t('Email')} aria-invalid={errors.mail ? 'true' : undefined} />
					{#if errors.mail}<p class="ho-field-error" role="alert">{errors.mail}</p>{/if}
				</section>

				<section class="ho-section ho-step">
					<h2 class="ho-title"><span class="ho-step-number">3</span>{t('Choose a password')}</h2>
					<input id="password" name="password" type="password" class="ho-field" bind:value={password} placeholder={t('Choose a secure password')} autocomplete="new-password" required aria-label={t('Password')} aria-invalid={passwordError || errors.password ? 'true' : undefined} aria-describedby="password-rules" />
					{#if passwordError ?? errors.password}<p class="ho-field-error" role="alert">{passwordError ?? errors.password}</p>{/if}
					<PasswordRules id="password-rules" {password} />
					<input id="password_confirmation" name="password_confirmation" type="password" class="ho-field ho-field-gap" bind:value={repeat} placeholder={t('Repeat your chosen password')} autocomplete="new-password" required aria-label={t('Repeat Password')} />
					<PasswordMatch {password} {repeat} />
				</section>

				{#if data.requiresBetaCode}
					<section class="ho-section ho-step">
						<h2 class="ho-title">{t('Beta code')}</h2>
						<input id="beta_code" name="beta_code" class="ho-field" value={form?.values?.beta_code ?? ''} placeholder={t('Enter your beta code')} autocomplete="off" required aria-label={t('Beta code')} />
						{#if errors.beta_code}<p class="ho-field-error" role="alert">{errors.beta_code}</p>{/if}
					</section>
				{/if}

				<div class="ho-register-finish">
					<label class="ho-terms">
						<input id="terms" type="checkbox" name="terms" />
						<span>{t('I accept the :hotel terms & rules.', { hotel })} <a href="/help-center/rules" target="_blank">{t('Rules')}</a></span>
					</label>
					{#if errors.terms}<p class="ho-field-error" role="alert">{errors.terms}</p>{/if}

					<input type="hidden" name="referral_code" value={data.referralCode} />
					<Captcha bind:this={captcha} config={data.captcha} locale={data.locale} />
					{#if errors.captcha}<p class="ho-field-error" role="alert">{errors.captcha}</p>{/if}

					<button class="ho-play ho-register-go" disabled={busy}><span>{busy ? t('Loading...') : t('Check-in!')}</span></button>
				</div>
			</Panel>

			<div class="ho-booth-box">
				<Panel title={t('Choose your look')} tone="steel">
			<fieldset class="ho-booth">
				<legend class="sr-only">{t('Choose your look')}</legend>
				<div class="ho-booth-gender" role="radiogroup" aria-label={t('Look')}>
					{#each [['M', 'Boy'], ['F', 'Girl']] as const as [value, label] (value)}
						<label class={['ho-tab', gender === value && 'ho-tab-on']}>
							<input type="radio" name="gender" {value} bind:group={gender} class="sr-only" />
							{t(label)}
						</label>
					{/each}
				</div>
				<div class="ho-booth-stage">
					{#if look}<img src={figure(look, '&size=l')} alt={t('Look')} />{/if}
				</div>
				<div class="ho-booth-looks">
					{#each data.looks[gender] as option (option)}
						<label class={['ho-booth-look', look === option && 'ho-booth-look-on']}>
							<input type="radio" name="look" value={option} bind:group={look} class="sr-only" />
							<img src={figure(option, '&headonly=1')} alt={t('Look')} />
						</label>
					{/each}
				</div>
				{#if errors.look}<p class="ho-field-error" role="alert">{errors.look}</p>{/if}
			</fieldset>
				</Panel>
			</div>
		</form>
	{/if}
</div>
