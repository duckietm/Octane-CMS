<script lang="ts">
	import { enhance } from '$app/forms';
	import Panel from '../components/Panel.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import { NameCheck } from '#lib/nameCheck.svelte.ts';
	import type { SocialProvider, SocialSignupData, SocialSignupForm } from '#lib/theme.ts';

	/**
	 * habbo-origins' sign-up after Google / Facebook / Apple, laid out as its check-in page: left a paper box with the
	 * steps (name, email, the rules and the green check-in button), right the steel-blue dressing booth. No password:
	 * the provider is the way in. A sign-in that went wrong shows its notice in the paper box instead.
	 */
	let { data, form }: { data: SocialSignupData; form: SocialSignupForm } = $props();
	const translate = useTranslator();
	const t = $derived(translate());
	const hotel = $derived(data.site.hotelName);
	const errors = $derived(form?.errors ?? {});
	const PROVIDER_NAMES: Record<SocialProvider, string> = { google: 'Google', facebook: 'Facebook', apple: 'Apple' };
	const providerName = $derived(data.signup ? PROVIDER_NAMES[data.signup.provider as SocialProvider] : '');
	let gender = $state<'M' | 'F'>('M');
	let look = $state('');
	let busy = $state(false);
	let username = $state('');
	const nameCheck = new NameCheck();
	const nameError = $derived((nameCheck.state === 'taken' ? nameCheck.message : null) ?? errors.username ?? null);
	const figure = (value: string, size = '') => `${data.site.avatarImager}${value}&direction=2&head_direction=3&gesture=sml${size}`;

	$effect.pre(() => {
		if (!username && data.signup) username = data.signup.username;
	});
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
	{#if data.notice || !data.signup}
		<Panel title={t('Login with one of these')} heading="h1">
			<p class="ho-notice ho-notice-error" role="alert">{t(data.notice ?? 'The sign-in did not work. Please try again.')}</p>
			<p class="ho-register-links"><a href="/">{t('Home')}</a> | <a href="/register">{t('Create an account')}</a></p>
		</Panel>
	{:else}
		<form
			method="POST"
			class="ho-register-grid"
			{@attach enhance(({ cancel }) => {
				if (nameCheck.state === 'taken') {
					cancel();
					document.getElementById('username')?.focus();
					return;
				}
				busy = true;
				return async ({ update }) => {
					busy = false;
					await update({ reset: false });
				};
			})}
		>
			<Panel title={t('Almost there!')} heading="h1">
				<p class="ho-register-intro">{t('You signed in with :provider. Choose the name and look you will have in :hotel.', { provider: providerName, hotel })}</p>
				{#if errors.registration}<p class="ho-notice ho-notice-error" role="alert">{errors.registration}</p>{/if}

				<section class="ho-section ho-step">
					<h2 class="ho-title"><span class="ho-step-number">1</span>{t('Choose your name')}</h2>
					<!-- svelte-ignore a11y_autofocus -->
					<input id="username" name="username" class="ho-field" bind:value={username} oninput={() => nameCheck.check(username)} placeholder={t('Name of your Habbo')} autocomplete="username" required autofocus aria-label={t('Username')} aria-invalid={nameError ? 'true' : undefined} aria-describedby="username-help" />
					{#if nameError}<p class="ho-field-error" role="alert">{nameError}</p>{:else if nameCheck.state === 'free'}<p class="ho-field-ok" aria-live="polite">✓ {t('This name is free.')}</p>{/if}
					<p id="username-help" class="ho-field-help">{t('Your username is what you will have to use, when logging into :hotel. It is also what other users will know you as, so make sure you select a username that you like!', { hotel })}</p>
				</section>

				<section class="ho-section ho-step">
					<h2 class="ho-title"><span class="ho-step-number">2</span>{t('Your email')}</h2>
					<input id="mail" name="mail" type="email" class="ho-field" value={form?.values?.mail ?? data.signup.mail} placeholder={t('Enter your email')} autocomplete="email" required aria-label={t('Email')} aria-invalid={errors.mail ? 'true' : undefined} />
					{#if errors.mail}<p class="ho-field-error" role="alert">{errors.mail}</p>{/if}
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
