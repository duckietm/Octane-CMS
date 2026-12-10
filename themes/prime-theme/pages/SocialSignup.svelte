<script lang="ts">
	import '../css/hubbo-prime-register.css';
	import { enhance } from '$app/forms';
	import { untrack } from 'svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { SocialProvider, SocialSignupData, SocialSignupForm } from '#lib/theme.ts';

	/**
	 * A new player who signed in with Google / Facebook / Apple picks a hotel name and a look. Prime had no such page:
	 * this one is built from the Prime register page (one step, with the live preview beside it).
	 */
	let { data, form }: { data: SocialSignupData; form: SocialSignupForm } = $props();

	const translate = useTranslator();
	const t = $derived(translate());
	const hotel = $derived(data.site.hotelName);
	const errors = $derived(form?.errors ?? {});
	const PROVIDER_NAMES: Record<SocialProvider, string> = { google: 'Google', facebook: 'Facebook', apple: 'Apple' };
	const providerName = $derived(data.signup ? PROVIDER_NAMES[data.signup.provider as SocialProvider] : '');

	let username = $state('');
	let gender = $state<'M' | 'F'>('M');
	let look = $state('');
	let busy = $state(false);

	$effect(() => {
		const answer = form;
		const signup = data.signup;
		untrack(() => {
			username = answer?.values?.username ?? signup?.username ?? '';
			if (answer?.values) {
				gender = answer.values.gender === 'F' ? 'F' : 'M';
				look = answer.values.look ?? '';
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
</script>

<svelte:head><title>{t('Create account')} - {hotel}</title></svelte:head>

<section class="hp-onboard-page hp-prime-page hp-social-signup">
	<div class="hp-onboard-wash" aria-hidden="true"></div>

	<div class="hp-onboard-shell">
		{#if data.notice || !data.signup}
			<header class="hp-onboard-intro">
				<div>
					<span class="hp-onboard-kicker"><i></i>{t('Login with one of these')}</span>
					<h1>{t('That did not work.')}<br /><strong>{t('Try again.')}</strong></h1>
				</div>
			</header>

			<div class="hp-onboard-alert" role="alert">
				<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 8v5m0 3h.01M10.3 3.9 2.6 17.2A2 2 0 0 0 4.3 20h15.4a2 2 0 0 0 1.7-2.8L13.7 3.9a2 2 0 0 0-3.4 0Z" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" /></svg>
				<div><strong>{t(data.notice ?? 'The sign-in did not work. Please try again.')}</strong></div>
			</div>

			<div class="hp-social-signup__links">
				<a href="/" class="hp-onboard-button hp-onboard-button--primary">{t('Home')}</a>
				<a href="/register" class="hp-onboard-button hp-onboard-button--secondary">{t('Create an account')}</a>
			</div>
		{:else}
			<header class="hp-onboard-intro">
				<div>
					<span class="hp-onboard-kicker"><i></i>{t('Your start at :hotel', { hotel })}</span>
					<h1>{t('Almost there!')}<br /><strong>{t('Create your avatar.')}</strong></h1>
					<p>{t('You signed in with :provider. Choose the name and look you will have in :hotel.', { provider: providerName, hotel })}</p>
				</div>
				<div class="hp-onboard-intro__meta">
					<span>{t('Signed in with :provider', { provider: providerName })}</span>
					<span>{t('Free')}</span>
				</div>
			</header>

			{#if firstError}
				<div class="hp-onboard-alert" role="alert">
					<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 8v5m0 3h.01M10.3 3.9 2.6 17.2A2 2 0 0 0 4.3 20h15.4a2 2 0 0 0 1.7-2.8L13.7 3.9a2 2 0 0 0-3.4 0Z" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" /></svg>
					<div><strong>{t('Some details still need your attention.')}</strong><span>{firstError}</span></div>
				</div>
			{/if}

			<form
				method="POST"
				class="hp-onboard-form"
				use:enhance={() => {
					busy = true;
					return async ({ update }) => {
						busy = false;
						await update({ reset: false });
					};
				}}
			>
				<div class="hp-onboard-workspace">
					<div class="hp-onboard-stage">
						<fieldset class="hp-onboard-step is-active">
							<legend class="sr-only">{t('Create account')}</legend>
							<div class="hp-onboard-step__head">
								<span>{t('Your resident account')}</span>
								<h2>{t('Name, look, done')}</h2>
								<p>{t('Your email address comes from :provider; you can change it here.', { provider: providerName })}</p>
							</div>

							<div class="hp-onboard-account-grid">
								<div class="hp-onboard-control">
									<label for="social-username">{t('Username')}</label>
									<div class={['hp-onboard-field', errors.username && 'is-invalid']}>
										<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 8a7 7 0 0 1 14 0" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" /></svg>
										<!-- svelte-ignore a11y_autofocus -->
										<input id="social-username" type="text" name="username" bind:value={username} placeholder={t('Your name in the hotel')} autocomplete="username" maxlength="25" required autofocus />
									</div>
									<small class="hp-onboard-help">{t('This is the name other residents know you by. You also log in with it.')}</small>
									{#if errors.username}<small class="hp-onboard-error">{errors.username}</small>{/if}
								</div>

								<div class="hp-onboard-control">
									<label for="social-mail">{t('Email address')}</label>
									<div class={['hp-onboard-field', errors.mail && 'is-invalid']}>
										<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m4 6 8 6 8-6M5 19h14a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2Z" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" /></svg>
										<input id="social-mail" type="email" name="mail" value={form?.values?.mail ?? data.signup.mail} placeholder={t('your@email.com')} autocomplete="email" required />
									</div>
									{#if errors.mail}<small class="hp-onboard-error">{errors.mail}</small>{/if}
								</div>
							</div>

							<div class="hp-onboard-privacy-grid hp-social-signup__gender">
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
										<input type="radio" name="look" value={figure} bind:group={look} />
										<span class="hp-onboard-avatar-option__figure"><img src={avatar(figure)} alt={t('Look')} onerror={ghost} /></span>
										<span class="hp-onboard-avatar-option__copy"><strong>{t('Start look :number', { number: index + 1 })}</strong><small>{t(gender === 'F' ? 'Girl' : 'Boy')}</small></span>
										<span class="hp-onboard-avatar-option__check">✓</span>
									</label>
								{/each}
							</div>
							{#if errors.look}<small class="hp-onboard-error hp-onboard-error--block">{errors.look}</small>{/if}

							{#if data.requiresBetaCode}
								<div class="hp-onboard-control hp-social-signup__beta">
									<label for="social-beta-code">{t('Beta code')}</label>
									<div class={['hp-onboard-field', errors.beta_code && 'is-invalid']}>
										<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M15 3a6 6 0 0 0-5.7 8H2v4h3v3h3v3h4l3.3-3.3A6 6 0 1 0 15 3Z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" /></svg>
										<input id="social-beta-code" type="text" name="beta_code" value={form?.values?.beta_code ?? ''} placeholder={t('Enter your beta code')} autocomplete="off" />
									</div>
									{#if errors.beta_code}<small class="hp-onboard-error">{errors.beta_code}</small>{/if}
								</div>
							{/if}

							<label class={['hp-onboard-terms', errors.terms && 'is-invalid']}>
								<input type="checkbox" name="terms" value="1" />
								<span class="hp-onboard-terms__box">✓</span>
								<span><a href="/help-center/rules" target="_blank" rel="noopener">{t('I accept the :hotel terms & rules.', { hotel })}</a></span>
							</label>
							{#if errors.terms}<small class="hp-onboard-error hp-onboard-error--block">{errors.terms}</small>{/if}
						</fieldset>

						<footer class="hp-onboard-actions">
							<a href="/" class="hp-onboard-button hp-onboard-button--secondary hp-social-signup__cancel">{t('Cancel')}</a>
							<div class="hp-onboard-actions__status"></div>
							<button type="submit" class={['hp-onboard-button hp-onboard-button--submit', busy && 'is-loading']} disabled={busy} aria-busy={busy}>
								<span>{busy ? t('Your avatar is being created …') : t('Create account')}</span><b>→</b>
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
							<div><dt>{t('Sign-in')}</dt><dd>{providerName}</dd></div>
						</dl>
					</aside>
				</div>
			</form>
		{/if}
	</div>
</section>

<style>
	/* The page has no register context on <body>: below the floating navigation bar like the other Prime pages. */
	.hp-social-signup {
		padding-top: 132px;
	}

	.hp-social-signup__gender {
		grid-template-columns: repeat(2, minmax(0, 1fr));
		margin: 22px 0 14px;
	}

	.hp-social-signup__gender :global(.hp-onboard-privacy-option) {
		min-height: 52px;
	}

	.hp-social-signup__beta {
		margin-top: 18px;
	}

	.hp-social-signup__links {
		display: flex;
		flex-wrap: wrap;
		gap: 10px;
	}

	.hp-social-signup__links a,
	.hp-social-signup__cancel {
		display: inline-flex;
		align-items: center;
	}

	@media (max-width: 680px) {
		.hp-social-signup {
			padding-top: 104px;
		}
	}
</style>
