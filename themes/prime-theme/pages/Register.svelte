<script lang="ts">
	import '../css/hubbo-prime-register.css';
	import '../css/hubbo-prime-entry-experience.css';
	import { enhance } from '$app/forms';
	import { tick, untrack } from 'svelte';
	import Captcha from '#lib/components/Captcha.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { RegisterData, RegisterForm, SocialProvider } from '#lib/theme.ts';

	/**
	 * The Prime resident onboarding (auth/register.blade.php) with the fields Octane CMS registers: the account
	 * (name, email, password), the start look (gender and one of the three looks) and the finish (beta code when the
	 * hotel asks for one, the rules, the bot check). The old page also asked for a motto, interests, a dashboard focus,
	 * privacy and notification choices: the CMS stores none of them, so those steps are left out.
	 */
	let { data, form }: { data: RegisterData; form: RegisterForm } = $props();

	const translate = useTranslator();
	const t = $derived(translate());
	const hotel = $derived(data.site.hotelName);
	const sent = $derived(form && 'sent' in form && form.sent ? form.message : null);
	const errors = $derived(form?.errors ?? {});
	const TOTAL = 3;

	let username = $state('');
	let gender = $state<'M' | 'F'>('M');
	let look = $state('');
	let step = $state(1);
	let highest = $state(1);
	let busy = $state(false);
	let reveal = $state({ password: false, confirmation: false });
	let captcha = $state<{ reset: () => void }>();
	let steps = $state<HTMLFieldSetElement[]>([]);

	/** The step that holds the first field the server complained about. */
	const errorStep = (list: Record<string, string | undefined>) => {
		if (list.username || list.mail || list.password) return 1;
		if (list.look) return 2;
		if (list.beta_code || list.terms || list.captcha) return 3;
		return 1;
	};

	$effect(() => {
		const answer = form;
		untrack(() => {
			if (answer?.values) {
				username = answer.values.username ?? '';
				gender = answer.values.gender === 'F' ? 'F' : 'M';
				look = answer.values.look ?? '';
			}
			if (answer?.errors) {
				step = errorStep(answer.errors);
				highest = Math.max(highest, step);
			}
		});
	});
	$effect(() => {
		if (!(data.looks[gender] as readonly string[]).includes(look)) look = data.looks[gender][0];
	});

	const firstError = $derived(errors.registration ?? Object.values(errors).find(Boolean) ?? null);
	const lookIndex = $derived(Math.max(0, (data.looks[gender] as readonly string[]).indexOf(look)));
	/** The Prime ghost when the avatar imager cannot be reached (as the old page did without an imager). */
	const GHOST = '/themes/prime-theme/images/dusk/ghost.png';
	const ghost = (event: Event) => {
		const image = event.currentTarget as HTMLImageElement;
		if (!image.src.endsWith(GHOST)) image.src = GHOST;
	};
	const avatar = (figure: string) => `${data.site.avatarImager}${figure}&direction=2&head_direction=2&action=wav&size=l`;
	const shownName = $derived(username.trim() || t('New resident'));

	const progress = $derived([
		{ step: 1, label: t('Account'), text: t('Login details') },
		{ step: 2, label: t('Avatar'), text: t('Your start look') },
		{ step: 3, label: t('Finish'), text: t('Rules & confirmation') }
	]);

	const PROVIDERS: { id: SocialProvider; label: string }[] = [
		{ id: 'facebook', label: 'Facebook' },
		{ id: 'google', label: 'Google' },
		{ id: 'apple', label: 'Sign in with Apple' }
	];
	const providers = $derived(PROVIDERS.filter((provider) => data.socialProviders.includes(provider.id)));

	/** Shows a step; `focus` scrolls to the progress bar and puts the cursor in the step's first field. */
	const show = async (target: number, focus = true) => {
		step = Math.min(TOTAL, Math.max(1, target));
		highest = Math.max(highest, step);
		if (!focus) return;
		await tick();
		document.querySelector('.hp-onboard-progress')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
		steps[step - 1]?.querySelector<HTMLElement>('input:not([type="hidden"]), button')?.focus({ preventScroll: true });
	};

	/** The browser's own checks on the step's fields (required, email); the first problem is pointed out. */
	const valid = (index: number) => {
		const fieldset = steps[index - 1];
		if (!fieldset) return true;
		for (const field of fieldset.querySelectorAll<HTMLInputElement>('input:not([type="hidden"])')) {
			if (!field.checkValidity()) {
				field.reportValidity();
				field.focus();
				return false;
			}
		}
		return true;
	};

	const next = () => {
		if (valid(step)) show(step + 1);
	};
</script>

<svelte:head><title>{t('Create account')} - {hotel}</title></svelte:head>

<section class="hp-onboard-page hp-prime-page">
	<div class="hp-onboard-wash" aria-hidden="true"></div>

	<div class="hp-onboard-shell">
		<header class="hp-onboard-intro">
			<div>
				<span class="hp-onboard-kicker"><i></i>{t('Your start at :hotel', { hotel })}</span>
				<h1>{t("Don't just create an account.")}<br /><strong>{t('Create your avatar.')}</strong></h1>
				<p>{t('In three short steps you create your resident account and your first avatar.')}</p>
			</div>
			<div class="hp-onboard-intro__meta">
				<span>{t('Free')}</span>
				<span>{t('About 2 minutes')}</span>
				<span>{t('Ready to play right away')}</span>
			</div>
		</header>

		{#if data.registrationDisabled}
			<div class="hp-onboard-alert" role="alert">
				<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 8v5m0 3h.01M10.3 3.9 2.6 17.2A2 2 0 0 0 4.3 20h15.4a2 2 0 0 0 1.7-2.8L13.7 3.9a2 2 0 0 0-3.4 0Z" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" /></svg>
				<div><strong>{t('Registration is disabled.')}</strong><span><a href="/">{t('Home')}</a></span></div>
			</div>
		{:else if sent}
			<div class="hp-onboard-alert hp-onboard-alert--ok" role="status">
				<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 6h16v12H4zM4 7l8 6 8-6" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" /></svg>
				<div><strong>{t('Check your mail')}</strong><span>{sent}</span></div>
			</div>
		{:else}
			{#if data.notice}
				<div class="hp-onboard-alert" role="alert">
					<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 8v5m0 3h.01M10.3 3.9 2.6 17.2A2 2 0 0 0 4.3 20h15.4a2 2 0 0 0 1.7-2.8L13.7 3.9a2 2 0 0 0-3.4 0Z" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" /></svg>
					<div><strong>{t('Your account was not created.')}</strong><span>{data.notice}</span></div>
				</div>
			{/if}
			{#if firstError}
				<div class="hp-onboard-alert" role="alert">
					<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 8v5m0 3h.01M10.3 3.9 2.6 17.2A2 2 0 0 0 4.3 20h15.4a2 2 0 0 0 1.7-2.8L13.7 3.9a2 2 0 0 0-3.4 0Z" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" /></svg>
					<div><strong>{t('Some details still need your attention.')}</strong><span>{firstError}</span></div>
				</div>
			{/if}

			<div class="hp-onboard-progress" aria-label={t('Registration progress')} style:grid-template-columns="repeat({TOTAL},minmax(0,1fr))">
				{#each progress as item (item.step)}
					<button
						type="button"
						class={['hp-onboard-progress__item', item.step === step && 'is-active', item.step < step && 'is-complete']}
						disabled={item.step > highest}
						aria-label={t('Step :step: :label', { step: item.step, label: item.label })}
						onclick={() => {
							if (item.step <= highest && (item.step < step || valid(step))) show(item.step);
						}}
					>
						<span>{String(item.step).padStart(2, '0')}</span>
						<div><strong>{item.label}</strong><small>{item.text}</small></div>
					</button>
				{/each}
				<span class="hp-onboard-progress__line" aria-hidden="true"><i style:width="{((step - 1) / (TOTAL - 1)) * 100}%"></i></span>
			</div>

			<form
				method="POST"
				class="hp-onboard-form"
				id="prime-resident-onboarding"
				autocomplete="on"
				novalidate
				use:enhance={({ cancel }) => {
					// Enter in an earlier step moves on, as the "Next" button does.
					if (step < TOTAL) {
						cancel();
						next();
						return;
					}
					for (let index = 1; index <= TOTAL; index++) {
						// (A fieldset's own checkValidity() always passes: its fields are asked one by one.)
						const fields = steps[index - 1]?.querySelectorAll<HTMLInputElement>('input:not([type="hidden"])') ?? [];
						if ([...fields].some((field) => !field.checkValidity())) {
							cancel();
							show(index, false).then(() => valid(index));
							return;
						}
					}
					busy = true;
					return async ({ result, update }) => {
						busy = false;
						await update({ reset: false });
						if (result.type === 'failure') {
							captcha?.reset();
							document.querySelector('.hp-onboard-alert')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
						}
					};
				}}
			>
				<input type="hidden" name="referral_code" value={data.referralCode} />

				<div class="hp-onboard-workspace">
					<div class="hp-onboard-stage">
						<fieldset class={['hp-onboard-step', step === 1 && 'is-active']} bind:this={steps[0]}>
							<legend class="sr-only">{t('Login details')}</legend>
							<div class="hp-onboard-step__head">
								<span>{t('Step :step of :total', { step: 1, total: TOTAL })}</span>
								<h2>{t('Your resident account')}</h2>
								<p>{t('Secure your name and choose the login details you will use to log in to :hotel from now on.', { hotel })}</p>
							</div>

							<div class="hp-onboard-account-grid">
								<div class="hp-onboard-control hp-onboard-control--wide">
									<label for="register-username">{t('Username')}</label>
									<div class={['hp-onboard-field', errors.username && 'is-invalid']}>
										<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 8a7 7 0 0 1 14 0" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" /></svg>
										<input id="register-username" type="text" name="username" bind:value={username} placeholder={t('Your name in the hotel')} autocomplete="username" maxlength="25" required />
									</div>
									<small class="hp-onboard-help">{t('This is the name other residents know you by. You also log in with it.')}</small>
									{#if errors.username}<small class="hp-onboard-error">{errors.username}</small>{/if}
								</div>

								<div class="hp-onboard-control hp-onboard-control--wide">
									<label for="register-mail">{t('Email address')}</label>
									<div class={['hp-onboard-field', errors.mail && 'is-invalid']}>
										<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m4 6 8 6 8-6M5 19h14a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2Z" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" /></svg>
										<input id="register-mail" type="email" name="mail" value={form?.values?.mail ?? ''} placeholder={t('your@email.com')} autocomplete="email" required />
									</div>
									<small class="hp-onboard-help">{t('Used for security, recovery and important account notices.')}</small>
									{#if errors.mail}<small class="hp-onboard-error">{errors.mail}</small>{/if}
								</div>

								<div class="hp-onboard-control">
									<label for="register-password">{t('Password')}</label>
									<div class={['hp-onboard-field', errors.password && 'is-invalid']}>
										<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M7 10V8a5 5 0 0 1 10 0v2m-11 0h12a2 2 0 0 1 2 2v7H4v-7a2 2 0 0 1 2-2Z" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" /></svg>
										<input id="register-password" type={reveal.password ? 'text' : 'password'} name="password" placeholder={t('Secure password')} autocomplete="new-password" required />
										<button type="button" class={['hp-onboard-reveal', reveal.password && 'is-active']} aria-label={reveal.password ? t('Hide password') : t('Show password')} onclick={() => (reveal.password = !reveal.password)}>
											<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M2.5 12s3.2-6 9.5-6 9.5 6 9.5 6-3.2 6-9.5 6-9.5-6-9.5-6Z" stroke="currentColor" stroke-width="1.7" /><circle cx="12" cy="12" r="2.5" stroke="currentColor" stroke-width="1.7" /></svg>
										</button>
									</div>
									<small class="hp-onboard-help">{t('At least 12 characters, with upper and lower case letters, a number and a symbol.')}</small>
									{#if errors.password}<small class="hp-onboard-error">{errors.password}</small>{/if}
								</div>

								<div class="hp-onboard-control">
									<label for="register-password-confirmation">{t('Confirm password')}</label>
									<div class="hp-onboard-field">
										<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M7 10V8a5 5 0 0 1 10 0v2m-11 0h12a2 2 0 0 1 2 2v7H4v-7a2 2 0 0 1 2-2Z" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" /></svg>
										<input id="register-password-confirmation" type={reveal.confirmation ? 'text' : 'password'} name="password_confirmation" placeholder={t('Enter it once more')} autocomplete="new-password" required />
										<button type="button" class={['hp-onboard-reveal', reveal.confirmation && 'is-active']} aria-label={reveal.confirmation ? t('Hide password') : t('Show password')} onclick={() => (reveal.confirmation = !reveal.confirmation)}>
											<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M2.5 12s3.2-6 9.5-6 9.5 6 9.5 6-3.2 6-9.5 6-9.5-6-9.5-6Z" stroke="currentColor" stroke-width="1.7" /><circle cx="12" cy="12" r="2.5" stroke="currentColor" stroke-width="1.7" /></svg>
										</button>
									</div>
								</div>
							</div>

							<div class="hp-onboard-info-strip">
								<span><i>✓</i>{t('No hidden costs')}</span>
								<span><i>✓</i>{t('Your password is stored securely hashed')}</span>
								<span><i>✓</i>{t('Your name is checked when the account is created')}</span>
							</div>

							{#if providers.length > 0}
								<div class="hp-register-social">
									<span class="hp-register-social__label">{t('Login with one of these')}</span>
									<div class="hp-register-social__buttons">
										{#each providers as provider (provider.id)}
											<a href={`/auth/${provider.id}`} class="hp-onboard-button hp-onboard-button--secondary" data-sveltekit-reload>{t(provider.label)}</a>
										{/each}
									</div>
								</div>
							{/if}
						</fieldset>

						<fieldset class={['hp-onboard-step', step === 2 && 'is-active']} bind:this={steps[1]}>
							<legend class="sr-only">{t('Look')}</legend>
							<div class="hp-onboard-step__head">
								<span>{t('Step :step of :total', { step: 2, total: TOTAL })}</span>
								<h2>{t('This is how your avatar begins')}</h2>
								<p>{t('Choose a start look. You can keep changing clothes and style in the hotel at any time.')}</p>
							</div>

							<div class="hp-onboard-privacy-grid hp-register-gender">
								{#each [['M', 'Boy'], ['F', 'Girl']] as const as [value, label] (value)}
									<label class="hp-onboard-privacy-option">
										<input type="radio" name="gender" {value} bind:group={gender} />
										<span><strong>{t(label)}</strong></span><i>✓</i>
									</label>
								{/each}
							</div>

							<div class="hp-onboard-avatar-grid">
								{#each data.looks[gender] as figure, index (figure)}
									<label class="hp-onboard-avatar-option">
										<input type="radio" name="look" value={figure} bind:group={look} required />
										<span class="hp-onboard-avatar-option__figure"><img src={avatar(figure)} alt={t('Look')} onerror={ghost} /></span>
										<span class="hp-onboard-avatar-option__copy"><strong>{t('Start look :number', { number: index + 1 })}</strong><small>{t(gender === 'F' ? 'Girl' : 'Boy')}</small></span>
										<span class="hp-onboard-avatar-option__check">✓</span>
									</label>
								{/each}
							</div>
							{#if errors.look}<small class="hp-onboard-error hp-onboard-error--block">{errors.look}</small>{/if}
						</fieldset>

						<fieldset class={['hp-onboard-step', step === 3 && 'is-active']} bind:this={steps[2]}>
							<legend class="sr-only">{t('Rules & confirmation')}</legend>
							<div class="hp-onboard-step__head">
								<span>{t('Step :step of :total', { step: 3, total: TOTAL })}</span>
								<h2>{t('Your account, your rules')}</h2>
								<p>{t('Accept the rules of :hotel and confirm that you are not a bot.', { hotel })}</p>
							</div>

							{#if data.requiresBetaCode}
								<div class="hp-onboard-control hp-register-beta">
									<label for="register-beta-code">{t('Beta code')}</label>
									<div class={['hp-onboard-field', errors.beta_code && 'is-invalid']}>
										<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M15 3a6 6 0 0 0-5.7 8H2v4h3v3h3v3h4l3.3-3.3A6 6 0 1 0 15 3Z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" /></svg>
										<input id="register-beta-code" type="text" name="beta_code" value={form?.values?.beta_code ?? ''} placeholder={t('Enter your beta code')} autocomplete="off" required />
									</div>
									{#if errors.beta_code}<small class="hp-onboard-error">{errors.beta_code}</small>{/if}
								</div>
							{/if}

							<label class={['hp-onboard-terms', errors.terms && 'is-invalid']}>
								<input type="checkbox" name="terms" value="1" required />
								<span class="hp-onboard-terms__box">✓</span>
								<span><a href="/help-center/rules" target="_blank" rel="noopener">{t('I accept the :hotel terms & rules.', { hotel })}</a></span>
							</label>
							{#if errors.terms}<small class="hp-onboard-error hp-onboard-error--block">{errors.terms}</small>{/if}

							<div class="hp-onboard-captcha"><Captcha bind:this={captcha} config={data.captcha} locale={data.locale} /></div>
							{#if errors.captcha}<small class="hp-onboard-error hp-onboard-error--block">{errors.captcha}</small>{/if}

							<div class="hp-onboard-ready">
								<div><span>{t('Ready for your start')}</span><strong>{shownName}</strong></div>
								<p>{t('When you finish, your account and your avatar are created and you are logged in straight away.')}</p>
							</div>
						</fieldset>

						<footer class="hp-onboard-actions">
							<!-- Kept in its grid cell on the first step (only hidden from view), so the status stays in the middle. -->
							<button type="button" class="hp-onboard-button hp-onboard-button--secondary" style:visibility={step === 1 ? 'hidden' : null} aria-hidden={step === 1} tabindex={step === 1 ? -1 : null} onclick={() => show(step - 1)}>{t('Back')}</button>
							<div class="hp-onboard-actions__status">
								<span>{t('Step :step of :total', { step, total: TOTAL })}</span><i><b style:width="{(step / TOTAL) * 100}%"></b></i>
							</div>
							<button type="button" class="hp-onboard-button hp-onboard-button--primary" hidden={step === TOTAL} onclick={next}>{t('Next')}</button>
							<button type="submit" class={['hp-onboard-button hp-onboard-button--submit', busy && 'is-loading']} hidden={step !== TOTAL} disabled={busy} aria-busy={busy}>
								<span>{busy ? t('Your avatar is being created …') : t('Create my avatar')}</span><b>→</b>
							</button>
						</footer>
					</div>

					<aside class="hp-onboard-preview" aria-label={t('Your current selection')}>
						<div class="hp-onboard-preview__glow" aria-hidden="true"></div>
						<header><span>{t('Live preview')}</span><strong>{t('Your new resident')}</strong></header>
						<div class="hp-onboard-preview__avatar">
							{#key look}<img src={avatar(look)} alt={t('Your chosen avatar')} onerror={ghost} />{/key}<i></i>
						</div>
						<div class="hp-onboard-preview__identity">
							<strong>{shownName}</strong>
							<span>{t('New resident of :hotel', { hotel })}</span>
						</div>
						<dl class="hp-onboard-preview__facts">
							<div><dt>{t('Start look')}</dt><dd>{t('Start look :number', { number: lookIndex + 1 })}</dd></div>
							<div><dt>{t('Gender')}</dt><dd>{t(gender === 'F' ? 'Girl' : 'Boy')}</dd></div>
						</dl>
						<div class="hp-onboard-preview__database">
							<span>{t('Saved when you finish')}</span>
							<ul><li>{t('Hotel account & avatar')}</li><li>{t('Your start look')}</li></ul>
						</div>
						<a href="/">{t('Already a resident? Log in now')}</a>
					</aside>
				</div>
			</form>
		{/if}
	</div>
</section>

<style>
	/* Below the floating navigation bar (the entry stylesheet sets 28px for the register context). */
	:global(.hp-body.hp-register-context) .hp-onboard-page {
		padding-top: 132px;
	}

	@media (max-width: 680px) {
		:global(.hp-body.hp-register-context) .hp-onboard-page {
			padding-top: 104px;
		}
	}

	/* The gender choice: two Prime option cards side by side above the looks. */
	.hp-register-gender {
		grid-template-columns: repeat(2, minmax(0, 1fr));
		margin-bottom: 14px;
	}

	.hp-register-gender :global(.hp-onboard-privacy-option) {
		min-height: 52px;
	}

	/* Scrolled to on a step change: it stays clear of the floating navigation bar. */
	.hp-onboard-progress {
		scroll-margin-top: 120px;
	}

	.hp-register-beta {
		margin-bottom: 4px;
	}

	/* "Login with one of these": the hotel's social sign-ins, in the Prime secondary button look. */
	.hp-register-social {
		margin-top: 18px;
		padding-top: 16px;
		border-top: 1px solid var(--hpo-line);
	}

	.hp-register-social__label {
		display: block;
		margin-bottom: 10px;
		color: #9eaa9f;
		font-size: 10px;
		font-weight: 850;
		letter-spacing: 0.08em;
		text-transform: uppercase;
	}

	.hp-register-social__buttons {
		display: flex;
		flex-wrap: wrap;
		gap: 9px;
	}

	.hp-register-social__buttons a {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		flex: 1 1 140px;
	}
</style>
