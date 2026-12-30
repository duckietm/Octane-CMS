<script lang="ts">
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import { useTranslator } from '#lib/i18n.ts';
	import { newPasswordError } from '#lib/passwordStrength.ts';
	import type { LayoutData, ResetPasswordForm } from '#lib/theme.ts';
	import PasswordInput from '../components/reception/PasswordInput.svelte';
	import Modal from '../components/reception/Modal.svelte';
	import PasswordMatch from '../components/reception/PasswordMatch.svelte';
	import PasswordRules from '../components/reception/PasswordRules.svelte';
	import Reception from '../components/reception/Reception.svelte';
	import T from '../components/reception/T.svelte';

	/** The client's "Choose a new password" dialog over the login screen, opened from the reset mail's link. */
	let { form }: { form: ResetPasswordForm } = $props();
	const translate = useTranslator();
	const t = $derived(translate());
	const data = $derived(page.data as LayoutData);
	let busy = $state(false);
	let localError = $state<string | null>(null);
	let password = $state('');
	let repeat = $state('');
</script>

<svelte:head><title>{t('Choose a new password')} - {data.site.hotelName}</title></svelte:head>

<Reception {data}>
	<Modal title={t('Choose a new password')} titleId="reset-dialog-title" closeLabel={t('Close')}>
		<form
			class="card-body octane-card-content-shell"
			method="POST"
			autocomplete="on"
			oninput={() => (localError = null)}
			{@attach enhance(({ cancel }) => {
				// The server's own rules, so a password it would refuse is not sent.
				const problem = newPasswordError(password, repeat);
				localError = problem ? t(problem) : null;
				if (problem) {
					cancel();
					return;
				}
				busy = true;
				return async ({ update }) => {
					busy = false;
					await update({ reset: false });
				};
			})}
		>
			<div class="field">
				<label for="reset-new-password"><T text={t('New password')} /></label>
				<PasswordInput id="reset-new-password" name="password" maxlength={200} autocomplete="new-password" bind:value={password} describedby="reset-password-rules" />
				<PasswordRules id="reset-password-rules" {password} />
			</div>
			<div class="field">
				<label for="reset-confirm-password"><T text={t('Repeat new password')} /></label>
				<PasswordInput id="reset-confirm-password" name="password_confirmation" maxlength={200} autocomplete="new-password" bind:value={repeat} />
				<PasswordMatch {password} repeat={repeat} />
			</div>
			{#if localError || form?.error}<div class="error-line">{localError ?? form?.error}</div>{/if}
			<div class="submit-row">
				<button type="submit" class="ok-button" disabled={busy}><T text={t('Change password')} /></button>
			</div>
		</form>
	</Modal>
</Reception>
