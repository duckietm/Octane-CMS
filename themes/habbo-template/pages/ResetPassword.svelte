<script lang="ts">
	import { enhance } from '$app/forms';
	import AuthPanel from '#theme/components/AuthPanel.svelte';
	import PasswordFields from '#theme/components/PasswordFields.svelte';
	import PrimaryButton from '#theme/components/form/PrimaryButton.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import { newPasswordError } from '#lib/passwordStrength.ts';
	import type { ResetPasswordForm } from '#lib/theme.ts';

	/** Choose a new password from the reset mail's link: password + repeat with the strength bar. */
	let { form }: { form: ResetPasswordForm } = $props();
	const t = useTranslator();
	// A password the server would refuse is not sent: the first rule it misses shows under the field.
	let passwordError = $state<string | null>(null);
</script>

<svelte:head><title>{t()('Reset Password')}</title></svelte:head>

<AuthPanel title={t()('Choose a new password for your Account.')}>
	<form
		method="POST"
		class="hb-reg-form"
		oninput={() => (passwordError = null)}
		{@attach enhance(({ formData, cancel }) => {
			const problem = newPasswordError(String(formData.get('password') ?? ''), String(formData.get('password_confirmation') ?? ''));
			passwordError = problem ? t()(problem) : null;
			if (problem) cancel();
		})}
	>
		<PasswordFields error={passwordError ?? form?.error ?? null} />
		<PrimaryButton>{t()('Reset Password')}</PrimaryButton>
	</form>
</AuthPanel>
