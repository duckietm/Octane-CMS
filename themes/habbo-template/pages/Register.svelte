<script lang="ts">
	import { enhance } from '$app/forms';
	import InlineText from '#lib/components/InlineText.svelte';
	import PasswordFields from '#theme/components/PasswordFields.svelte';
	import SocialLinks from '#theme/components/SocialLinks.svelte';
	import Captcha from '#lib/components/Captcha.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import { NameCheck } from '#lib/nameCheck.svelte.ts';
	import { newPasswordError } from '#lib/passwordStrength.ts';
	import type { RegisterData, RegisterForm } from '#lib/theme.ts';

	/** Join for free: one-click sign-up, then name, email, password, look and the rules, with the hotel art beside it. */
	let { data, form }: { data: RegisterData; form: RegisterForm } = $props();
	const t = useTranslator();
	const hotel = $derived(data.site.hotelName);
	const sent = $derived(form && 'sent' in form && form.sent ? form.message : null);
	const errors = $derived<Record<string, string | undefined>>(form?.errors ?? {});
	let gender = $state<'M' | 'F'>('M');
	let look = $state('');
	let busy = $state(false);
	let captcha = $state<{ reset: () => void }>();
	// A password the server would refuse is not sent: the first rule it misses shows under the field.
	let passwordError = $state<string | null>(null);
	// Whether the name is free, asked while it is typed.
	const nameCheck = new NameCheck();
	let username = $state('');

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
	<title>{t()('Join for free!')} - {hotel}</title>
</svelte:head>

<div class="hb-register">
	<section class="min-w-0">
		<h1 class="hb-title hb-condensed mb-6">{t()('Join for free!')}</h1>

		{#if data.registrationDisabled}
			<p class="hb-notice hb-notice-bad">{t()('Registration is disabled.')}</p>
		{:else if sent}
			<p class="hb-notice hb-notice-ok" role="status">{sent}</p>
		{:else}
			<form
				method="POST"
				class="hb-reg-form"
				novalidate
				oninput={() => (passwordError = null)}
				{@attach enhance(({ formData, cancel }) => {
					if (nameCheck.state === 'taken') {
						cancel();
						document.getElementById('username')?.focus();
						return;
					}
					const problem = newPasswordError(String(formData.get('password') ?? ''), String(formData.get('password_confirmation') ?? ''));
					passwordError = problem ? t()(problem) : null;
					if (problem) {
						cancel();
						document.getElementById(problem === 'The two passwords do not match.' ? 'password_confirmation' : 'password')?.focus();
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
				{#if data.notice}<p class="hb-notice hb-notice-bad" role="alert">{data.notice}</p>{/if}
				{#if errors.registration}<p class="hb-notice hb-notice-bad" role="alert">{errors.registration}</p>{/if}

				{#if data.socialProviders.length > 0}
					<div class="hb-reg-social">
						<h3 class="hb-condensed">{t()('Or use one-click signup:')}</h3>
						<SocialLinks providers={data.socialProviders} />
					</div>
				{/if}

				<fieldset class="hb-reg-field">
					<label for="username">{t()('Username')}</label>
					<p>{t()('Your username is what you will have to use, when logging into :hotel. It is also what other users will know you as, so make sure you select a username that you like!', { hotel })}</p>
					<input id="username" name="username" class="hb-input" bind:value={username} oninput={() => nameCheck.check(username)} autocomplete="username" autocapitalize="none" spellcheck="false" aria-invalid={errors.username || nameCheck.state === 'taken' ? 'true' : undefined} />
					{#if nameCheck.state === 'taken'}<p class="hb-reg-error" aria-live="polite">{nameCheck.message}</p>
					{:else if nameCheck.state === 'free'}<p class="hb-pw-match" aria-live="polite">✓ {t()('This name is free.')}</p>
					{:else if errors.username}<p class="hb-reg-error">{errors.username}</p>{/if}
				</fieldset>

				<fieldset class="hb-reg-field">
					<label for="mail">{t()('Email')}</label>
					<p>{t()('You need this email address if you ever forget your password. Please use a real address.')}</p>
					<input id="mail" name="mail" type="email" class="hb-input" value={form?.values?.mail ?? ''} autocomplete="email" autocapitalize="none" spellcheck="false" aria-invalid={errors.mail ? 'true' : undefined} />
					{#if errors.mail}<p class="hb-reg-error">{errors.mail}</p>{/if}
				</fieldset>

				<div class="hb-reg-box">
					<PasswordFields error={passwordError ?? errors.password ?? null} />
				</div>

				<div class="hb-reg-box hb-reg-field" role="radiogroup" aria-labelledby="look-title">
					<p id="look-title" class="hb-reg-label">{t()('Choose your look')}</p>
					<div class="hb-reg-gender">
						{#each [['M', 'Boy'], ['F', 'Girl']] as const as [value, label] (value)}
							<label><input type="radio" name="gender" {value} bind:group={gender} /> {t()(label)}</label>
						{/each}
					</div>
					<div class="hb-reg-looks">
						{#each data.looks[gender] as figure (figure)}
							<label class={look === figure ? 'hb-reg-look-on' : ''}>
								<input type="radio" name="look" value={figure} bind:group={look} class="sr-only" />
								<img src={`${data.site.avatarImager}${figure}&direction=2&head_direction=3&gesture=sml`} alt={t()('Look')} />
							</label>
						{/each}
					</div>
					{#if errors.look}<p class="hb-reg-error">{errors.look}</p>{/if}
				</div>

				{#if data.requiresBetaCode}
					<fieldset class="hb-reg-field">
						<label for="beta_code">{t()('Beta code')}</label>
						<input id="beta_code" name="beta_code" class="hb-input" value={form?.values?.beta_code ?? ''} autocomplete="off" aria-invalid={errors.beta_code ? 'true' : undefined} />
						{#if errors.beta_code}<p class="hb-reg-error">{errors.beta_code}</p>{/if}
					</fieldset>
				{/if}

				<fieldset class="hb-reg-field">
					<label class="hb-reg-check">
						<input type="checkbox" name="terms" />
						<span><InlineText text={t()('I accept the [:hotel terms & rules](/help-center/rules).', { hotel })} /></span>
					</label>
					{#if errors.terms}<p class="hb-reg-error">{errors.terms}</p>{/if}
				</fieldset>

				<input type="hidden" name="referral_code" value={data.referralCode} />

				<p class="hb-reg-safety"><InlineText text={t()('Welcome to :hotel! Have fun and [stay safe](/safety)!', { hotel })} /></p>

				<Captcha bind:this={captcha} config={data.captcha} locale={data.locale} />
				{#if errors.captcha}<p class="hb-reg-error">{errors.captcha}</p>{/if}

				<button class="hb-btn hb-btn-green hb-btn-big" disabled={busy}>{t()('Done! Let\'s go!')}</button>
				<p class="hb-reg-small">{t()('Already have an account?')} <a href="/">{t()('Login')}</a></p>
			</form>
		{/if}
	</section>

	<aside class="hb-register-art" aria-hidden="true">
		<img src="/themes/habbo-template/register-art.png" alt="" />
	</aside>
</div>
