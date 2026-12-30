<script lang="ts">
	import { enhance } from '$app/forms';
	import Input from '#theme/components/form/Input.svelte';
	import Label from '#theme/components/form/Label.svelte';
	import PrimaryButton from '#theme/components/form/PrimaryButton.svelte';
	import Captcha from '#lib/components/Captcha.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { ForgotPasswordData, ForgotPasswordForm } from '#lib/theme.ts';

	let { data, form }: { data: ForgotPasswordData; form: ForgotPasswordForm } = $props();
	const t = useTranslator();
	let captcha = $state<{ reset: () => void }>();
</script>

<svelte:head><title>{t()('Forgot password')} - {data.site.hotelName}</title></svelte:head>

<div class="col-span-12 flex justify-center">
	<div class="w-full max-w-lg rounded-lg bg-white p-6 shadow-sm dark:bg-gray-900 dark:text-gray-200">
		<h1 class="mb-2 text-xl font-semibold">{t()('Did you forget your password?')}</h1>
		<p class="mb-4 text-sm text-gray-600 dark:text-gray-400">
			{t()('Forgot your password? No problem. Just let us know your email address and we will email you a password reset link that will allow you to choose a new one.')}
		</p>

		{#if data.expired}<p class="mb-4 rounded bg-red-500 p-3 text-white">{t()('This token has expired!')}</p>{/if}
		{#if !data.mailConfigured}<p class="mb-4 rounded bg-yellow-500 p-3 text-white">{t()('Password reset mails are not set up on this hotel yet.')}</p>{/if}

		{#if form && 'sent' in form && form.sent}
			<p class="rounded bg-green-600 p-3 text-white">{form.message}</p>
		{:else}
			<form
				method="POST"
				class="flex flex-col gap-y-3"
				{@attach enhance(() => async ({ result, update }) => {
					await update({ reset: false });
					if (result.type === 'failure') captcha?.reset();
				})}
			>
				<div>
					<Label for="mail">{t()('Email')}</Label>
					<Input name="mail" type="email" value={form && 'mail' in form ? form.mail : ''} placeholder={t()('Enter your email')} autofocus error={form && 'error' in form ? form.error : null} autocomplete="email" />
				</div>
				<Captcha bind:this={captcha} config={data.captcha} locale={data.locale} />
				<PrimaryButton>{t()('Email Password Reset Link')}</PrimaryButton>
			</form>
		{/if}
	</div>
</div>
