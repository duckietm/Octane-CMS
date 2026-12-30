<script lang="ts">
	import { enhance } from '$app/forms';
	import PasswordMatch from '../../Atom-Theme/components/form/PasswordMatch.svelte';
	import PasswordRules from '../../Atom-Theme/components/form/PasswordRules.svelte';
	import Panel from '../components/Panel.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import { newPasswordError } from '#lib/passwordStrength.ts';
	import type { ResetPasswordForm } from '#lib/theme.ts';

	/**
	 * habbo-origins' "choose a new password" page (from the reset mail): the steel-blue sign-in box with the two
	 * password fields on the left, and a paper Origins box with the guide and tips for a safe password on the right,
	 * laid out as the login page.
	 */
	let { form }: { form: ResetPasswordForm } = $props();
	const translate = useTranslator();
	const t = $derived(translate());
	let password = $state('');
	let repeat = $state('');
	// A password the server would refuse is not sent: the first rule it misses shows above the fields.
	let passwordError = $state<string | null>(null);
	const checkPassword = (cancel: () => void) => {
		const problem = newPasswordError(password, repeat);
		passwordError = problem ? t(problem) : null;
		if (problem) cancel();
	};
	const error = $derived(passwordError ?? form?.error ?? null);
</script>

<svelte:head><title>{t('Reset Password')}</title></svelte:head>

<div class="ho-signin-page">
	<section class="ho-signin ho-frame" aria-labelledby="ho-signin-title">
		<h1 id="ho-signin-title" class="ho-signin-head">{t('Choose a new password for your Account.')}</h1>
		<form method="POST" class="ho-signin-body" {@attach enhance(({ cancel }) => checkPassword(cancel))} oninput={() => (passwordError = null)}>
			{#if error}<p class="ho-signin-error" role="alert">{error}</p>{/if}
			<label class="ho-signin-label" for="password">{t('Password')}</label>
			<!-- svelte-ignore a11y_autofocus -->
			<input id="password" class="ho-input" name="password" type="password" bind:value={password} placeholder={t('Choose a secure password')} autocomplete="new-password" required autofocus aria-describedby="password-rules" />
			<div class="ho-signin-rules"><PasswordRules id="password-rules" {password} /></div>
			<label class="ho-signin-label" for="password_confirmation">{t('Repeat Password')}</label>
			<input id="password_confirmation" class="ho-input" name="password_confirmation" type="password" bind:value={repeat} placeholder={t('Repeat your chosen password')} autocomplete="new-password" required />
			{#if repeat}<div class="ho-signin-rules"><PasswordMatch {password} {repeat} /></div>{/if}
			<div class="ho-signin-actions">
				<span></span>
				<button class="ho-button">{t('Reset Password')}</button>
			</div>
		</form>
	</section>

	<Panel title={t('Safety tips')}>
		<div class="ho-signin-new">
			<img src="/themes/habbo-origins/guide-hello.png" alt="" class="ho-signin-new-guide" />
			<ul class="ho-signin-tips">
				<li>{t('Pick a password you do not use on any other site.')}</li>
				<li>{t('A short sentence is easy to remember and hard to guess.')}</li>
				<li>{t('Never give your password to anyone, not even to staff. Staff will never ask for it.')}</li>
			</ul>
		</div>
		<div class="ho-signin-help-links">
			<a href="/help-center" class="ho-button">{t('Help center')}</a>
		</div>
	</Panel>
</div>
