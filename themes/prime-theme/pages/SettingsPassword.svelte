<script lang="ts">
	import { enhance } from '$app/forms';
	import { useTranslator } from '#lib/i18n.ts';
	import { passwordProblems } from '#lib/passwordStrength.ts';
	import type { SettingsPasswordData, SettingsPasswordForm } from '#lib/theme.ts';
	import Alert from '../components/account1-Alert.svelte';
	import PasswordInput from '../components/account1-PasswordInput.svelte';
	import SettingsShell from '../components/account1-SettingsShell.svelte';

	/**
	 * Prime settings, "Passwort" (the password section of user/settings/identity.blade.php): current password, the new
	 * one with its strength bar and the rules (the CMS' own rules), the repetition. Posts to the CMS' default action.
	 */
	let { data, form }: { data: SettingsPasswordData; form: SettingsPasswordForm } = $props();

	const translate = useTranslator();
	const t = $derived(translate());
	let password = $state('');

	const rules = $derived([
		{ key: 'length', text: t('At least 12 characters'), ok: password.length >= 12 },
		{ key: 'mixed', text: t('Upper and lower case letters'), ok: /\p{Lu}/u.test(password) && /\p{Ll}/u.test(password) },
		{ key: 'number', text: t('At least one number'), ok: /\p{N}/u.test(password) },
		{ key: 'symbol', text: t('At least one symbol'), ok: /[\p{P}\p{S}]/u.test(password) }
	]);
	const score = $derived(password ? 4 - passwordProblems(password).length : 0);
	const strength = $derived(!password ? t('No password entered yet') : score >= 4 ? t('Strong password') : score >= 3 ? t('Almost there') : t('Weak password'));
</script>

<svelte:head><title>{t('Password')} - {data.site.hotelName}</title></svelte:head>

<SettingsShell {data} title={t('Password')} text={t('A strong password protects your hotel account.')}>
	<div class="hp-identity-stack">
		<section class="hp-identity-card">
			<div class="hp-identity-card__head"><div><span>{t('Access protection')}</span><h2>{t('Change password')}</h2><p>{t('Use a unique password that you do not use anywhere else.')}</p></div></div>
			<form
				method="POST"
				class="hp-identity-form"
				use:enhance={() =>
					async ({ result, update }) => {
						await update();
						if (result.type === 'success') password = '';
					}}
			>
				{#if form && 'success' in form}<Alert icon="✓">{form.success}</Alert>{/if}
				{#if form && 'error' in form}<Alert variant="danger" icon="!">{form.error}</Alert>{/if}

				<label><span>{t('Current password')}</span><PasswordInput name="current_password" autocomplete="current-password" /></label>
				<label><span>{t('New password')}</span><PasswordInput name="password" autocomplete="new-password" bind:value={password} /></label>
				<div class="hp-password-strength" data-score={score || undefined}><i></i><span>{strength}</span></div>
				<ul class="hp-password-rules">
					{#each rules as rule (rule.key)}<li class={rule.ok ? 'is-valid' : ''}>{rule.text}</li>{/each}
				</ul>
				<label><span>{t('Repeat new password')}</span><PasswordInput name="password_confirmation" autocomplete="new-password" /></label>
				<div class="hp-form-security-note"><i>!</i><span>{t('After the change, all your other active sessions are signed out automatically.')}</span></div>
				<button class="hp-identity-button hp-identity-button--primary">{t('Update password')}</button>
			</form>
		</section>
	</div>
</SettingsShell>

<style>
	.hp-identity-card :global(.hp-ui-alert) {
		margin-bottom: 14px;
	}
</style>
