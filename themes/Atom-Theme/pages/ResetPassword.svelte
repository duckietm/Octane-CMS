<script lang="ts">
	import { enhance } from '$app/forms';
	import Input from '#theme/components/form/Input.svelte';
	import Label from '#theme/components/form/Label.svelte';
	import PrimaryButton from '#theme/components/form/PrimaryButton.svelte';
	import PasswordMatch from '#theme/components/form/PasswordMatch.svelte';
	import PasswordRules from '#theme/components/form/PasswordRules.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import { newPasswordError } from '#lib/passwordStrength.ts';
	import type { ResetPasswordForm } from '#lib/theme.ts';

	let { form }: { form: ResetPasswordForm } = $props();
	const t = useTranslator();
	let password = $state('');
	let repeat = $state('');
	// A password the server would refuse is not sent: the first rule it misses shows under the field.
	let passwordError = $state<string | null>(null);
	const checkPassword = (cancel: () => void) => {
		const problem = newPasswordError(password, repeat);
		passwordError = problem ? t()(problem) : null;
		if (problem) cancel();
		return !problem;
	};
</script>

<svelte:head><title>{t()('Reset Password')}</title></svelte:head>

<div class="col-span-12 flex justify-center">
	<div class="w-full max-w-lg rounded-lg bg-white p-6 shadow-sm dark:bg-gray-900 dark:text-gray-200">
		<h1 class="mb-4 text-xl font-semibold">{t()('Choose a new password for your Account.')}</h1>

		<form method="POST" {@attach enhance(({ cancel }) => void checkPassword(cancel))} oninput={() => (passwordError = null)} class="flex flex-col gap-y-3">
			<div>
				<Label for="password">{t()('Password')}</Label>
				<Input name="password" type="password" bind:value={password} placeholder={t()('Choose a secure password')} autofocus error={passwordError ?? form?.error} autocomplete="new-password" />
				<PasswordRules id="password-rules" {password} />
			</div>
			<div>
				<Label for="password_confirmation">{t()('Repeat Password')}</Label>
				<Input name="password_confirmation" type="password" bind:value={repeat} placeholder={t()('Repeat your chosen password')} autocomplete="new-password" />
				<PasswordMatch {password} {repeat} />
			</div>
			<PrimaryButton>{t()('Reset Password')}</PrimaryButton>
		</form>
	</div>
</div>
