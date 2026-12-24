<script lang="ts">
	import { enhance } from '$app/forms';
	import Input from '#theme/components/form/Input.svelte';
	import Label from '#theme/components/form/Label.svelte';
	import PrimaryButton from '#theme/components/form/PrimaryButton.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { TwoFactorForm } from '#lib/theme.ts';

	let { form }: { form: TwoFactorForm } = $props();
	const t = useTranslator();
	let recovery = $state(false);
</script>

<svelte:head><title>{t()('Two factor authentication')}</title></svelte:head>

<div class="col-span-12 flex justify-center">
	<div class="w-full max-w-md rounded-lg bg-white p-6 shadow-sm dark:bg-gray-900 dark:text-gray-200">
		<h1 class="mb-2 text-xl font-semibold">{t()('Two factor authentication')}</h1>
		<p class="mb-4 text-sm text-gray-600 dark:text-gray-400">
			{recovery
				? t()('Please confirm access to your account by entering one of your emergency recovery codes.')
				: t()('Please confirm access to your account by entering the authentication code provided by your authenticator application.')}
		</p>

		<form method="POST" {@attach enhance()} class="flex flex-col gap-y-3">
			{#if recovery}
				<div>
					<Label for="recovery_code">{t()('Recovery code')}</Label>
					<Input name="recovery_code" autocomplete="one-time-code" autofocus error={form?.error} />
				</div>
			{:else}
				<div>
					<Label for="code">{t()('Code')}</Label>
					<Input name="code" autocomplete="one-time-code" autofocus error={form?.error} />
				</div>
			{/if}
			<PrimaryButton>{t()('Login')}</PrimaryButton>
			<button type="button" class="text-sm font-semibold text-gray-600 hover:underline dark:text-gray-400" onclick={() => (recovery = !recovery)}>
				{recovery ? t()('Use an authentication code') : t()('Use a recovery code')}
			</button>
		</form>
	</div>
</div>
