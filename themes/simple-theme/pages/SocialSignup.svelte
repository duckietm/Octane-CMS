<script lang="ts">
	import { enhance } from '$app/forms';
	import { useTranslator } from '#lib/i18n.ts';
	import { NameCheck } from '#lib/nameCheck.svelte.ts';
	import type { SocialProvider, SocialSignupData, SocialSignupForm } from '#lib/theme.ts';
	import Modal from '../components/reception/Modal.svelte';
	import Reception from '../components/reception/Reception.svelte';
	import T from '../components/reception/T.svelte';

	/**
	 * A new player who signed in with Google / Facebook / Apple: the client's "Habbo Details" window over the login
	 * screen, with only the avatar step (name, email, girl or boy and a look), as there is no password to choose.
	 */
	let { data, form }: { data: SocialSignupData; form: SocialSignupForm } = $props();
	const translate = useTranslator();
	const t = $derived(translate());

	const PROVIDER_NAMES: Record<SocialProvider, string> = { google: 'Google', facebook: 'Facebook', apple: 'Apple' };
	const providerName = $derived(data.signup ? PROVIDER_NAMES[data.signup.provider as SocialProvider] : '');

	let username = $state('');
	let mail = $state('');
	let gender = $state<'M' | 'F'>('M');
	let lookIndex = $state(0);
	let terms = $state(false);
	let betaCode = $state('');
	let busy = $state(false);
	let localError = $state<string | null>(null);
	const nameCheck = new NameCheck();

	const looks = $derived(data.looks[gender] as readonly string[]);
	const look = $derived(looks[Math.min(lookIndex, looks.length - 1)] ?? '');

	// The name and email the provider gave are filled in; a failed try comes back with what was typed.
	$effect.pre(() => {
		const values = form?.values;
		username = values?.username ?? data.signup?.username ?? '';
		mail = values?.mail ?? data.signup?.mail ?? '';
		gender = values?.gender === 'F' ? 'F' : 'M';
		const index = (data.looks[gender] as readonly string[]).indexOf(values?.look ?? '');
		lookIndex = index >= 0 ? index : 0;
		betaCode = values?.beta_code ?? '';
	});

	const errors = $derived((form?.errors ?? {}) as Record<string, string | undefined>);
	const error = $derived(
		localError ??
			errors.username ??
			errors.mail ??
			errors.look ??
			errors.gender ??
			errors.beta_code ??
			errors.terms ??
			errors.registration ??
			null
	);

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
	{#if data.notice || !data.signup}
		<Modal title={t('Login with one of these')} titleId="social-dialog-title" closeLabel={t('Close')}>
			<div class="card-body octane-card-content-shell">
				<div class="register-intro octane-card-panel">
					<T text={t(data.notice ?? 'The sign-in did not work. Please try again.')} />
				</div>
				<div class="step-footer step-footer-split">
					<a class="ok-button back-button" href="/"><T text={t('Home')} /></a>
					<a class="ok-button" href="/register"><T text={t('Create an account')} /></a>
				</div>
			</div>
		</Modal>
	{:else}
		<Modal title={t('Habbo Details')} titleId="social-dialog-title" closeLabel={t('Close')} dialogClass="dialog-avatar">
			<form
				class="card-body octane-card-content-shell"
				method="POST"
				autocomplete="on"
				oninput={() => (localError = null)}
				{@attach enhance(({ cancel }) => {
					localError = null;
					if (nameCheck.state === 'taken') {
						localError = nameCheck.message;
						cancel();
						document.getElementById('social-username')?.focus();
						return;
					}
					busy = true;
					return async ({ update }) => {
						busy = false;
						await update({ reset: false });
					};
				})}
			>
				<input type="hidden" name="gender" value={gender} />
				<input type="hidden" name="look" value={look} />

				<div class="register-intro octane-card-panel">
					<T text={t('You signed in with :provider. Choose the name and look you will have in :hotel.', { provider: providerName, hotel: data.site.hotelName })} />
				</div>
				<div class="field">
					<input id="social-username" name="username" type="text" maxlength="16" autocomplete="username" placeholder={t('HabboName')} bind:value={username} oninput={() => nameCheck.check(username)} aria-describedby="social-username-check" />
					<p id="social-username-check" class={['name-check', nameCheck.state === 'free' && 'is-met', (nameCheck.state !== 'free' && nameCheck.state !== 'taken') && 'is-empty']} aria-live="polite">
						{#if nameCheck.state === 'taken'}<span class="password-rule-mark">✗</span> <T text={nameCheck.message ?? ''} />{:else if nameCheck.state === 'free'}<span class="password-rule-mark">✓</span> <T text={t('This name is free.')} />{/if}
					</p>
				</div>
				<div class="field">
					<label for="social-email"><T text={t('Email')} /></label>
					<input id="social-email" name="mail" type="email" maxlength="120" autocomplete="email" bind:value={mail} />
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
								name="social-gender"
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
						<label for="social-beta"><T text={t('Beta code')} /></label>
						<input id="social-beta" name="beta_code" type="text" maxlength="64" autocomplete="off" bind:value={betaCode} />
					</div>
				{/if}

				<label class="remember-row">
					<i class="octane-checkbox" role="presentation" data-checked={terms ? '' : undefined} data-unchecked={terms ? undefined : ''}></i>
					<input type="checkbox" name="terms" bind:checked={terms} style="position: absolute; opacity: 0; width: 1px; height: 1px; pointer-events: none;" />
					<span><T text={t('I accept the :hotel terms & rules.', { hotel: data.site.hotelName })} /></span>
				</label>

				{#if error}<div class="error-line">{error}</div>{/if}

				<div class="step-footer">
					<button type="submit" class="ok-button" disabled={!username.trim() || busy}><T text={busy ? t('Creating…') : t('Finish')} /></button>
				</div>
			</form>
		</Modal>
	{/if}
</Reception>
