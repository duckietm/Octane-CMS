<script lang="ts">
	import { enhance } from '$app/forms';
	import PasswordMatch from '../../Atom-Theme/components/form/PasswordMatch.svelte';
	import PasswordRules from '../../Atom-Theme/components/form/PasswordRules.svelte';
	import SettingsMenu from '../components/SettingsMenu.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import { newPasswordError } from '#lib/passwordStrength.ts';
	import type { SettingsPasswordData, SettingsPasswordForm } from '#lib/theme.ts';

	/** habbo-origins' password page: the same form as Atom's, in the Origins settings frame. */
	let { data, form }: { data: SettingsPasswordData; form: SettingsPasswordForm } = $props();
	const translate = useTranslator();
	const t = $derived(translate());
	let password = $state('');
	let repeat = $state('');
	// A password the server would refuse is not sent: the first rule it misses shows under the field.
	let passwordError = $state<string | null>(null);
	const checkPassword = (cancel: () => void) => {
		const problem = newPasswordError(password, repeat);
		passwordError = problem ? t(problem) : null;
		if (problem) cancel();
	};
</script>

<svelte:head><title>{t('Password')} - {data.site.hotelName}</title></svelte:head>

<div class="ho-settings">
	<SettingsMenu />
	<div class="ho-settings-main">
		<h1 class="ho-title ho-title-big">{t('Password')}</h1>
		<form method="POST" {@attach enhance(({ cancel }) => checkPassword(cancel))} oninput={() => (passwordError = null)} class="ho-settings-form">
			{#if form && 'success' in form}<p class="ho-notice ho-notice-ok" role="status">{form.success}</p>{/if}
			{#if form && 'error' in form}<p class="ho-notice ho-notice-error" role="alert">{form.error}</p>{/if}
			<section class="ho-section">
				<label for="current_password">{t('Current password')}</label>
				<input id="current_password" name="current_password" type="password" class="ho-field" autocomplete="current-password" required />
			</section>
			<section class="ho-section">
				<label for="password">{t('New password')}</label>
				<input id="password" name="password" type="password" class="ho-field" bind:value={password} autocomplete="new-password" required aria-invalid={passwordError ? 'true' : undefined} aria-describedby="password-rules" />
				{#if passwordError}<p class="ho-field-error" role="alert">{passwordError}</p>{/if}
				<PasswordRules id="password-rules" {password} />
				<label for="password_confirmation" class="ho-field-gap">{t('Repeat Password')}</label>
				<input id="password_confirmation" name="password_confirmation" type="password" class="ho-field" bind:value={repeat} autocomplete="new-password" required />
				<PasswordMatch {password} {repeat} />
			</section>
			<button class="ho-button ho-button-green">{t('Change password')}</button>
		</form>
	</div>
</div>
