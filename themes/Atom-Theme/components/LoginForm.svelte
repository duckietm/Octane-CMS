<script lang="ts">
	import { applyAction, enhance } from '$app/forms';
	import { page } from '$app/state';
	import Captcha from '#lib/components/Captcha.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import Input from '#theme/components/form/Input.svelte';
	import Label from '#theme/components/form/Label.svelte';
	import PrimaryButton from '#theme/components/form/PrimaryButton.svelte';
	import SocialButtons from '#theme/components/SocialButtons.svelte';

	let { error = null, username = '', next = '' }: { error?: string | null; username?: string; next?: string } = $props();
	const t = useTranslator();
	let busy = $state(false);
	let captcha = $state<{ reset: () => void }>();
	const captchaConfig = $derived((page.data as { captcha?: { turnstile: string | null; recaptcha: string | null } }).captcha ?? { turnstile: null, recaptcha: null });
	// The form posts to /login, another route: keep its answer here (reloading /login would only redirect home).
	let failure = $state<{ loginError?: string; username?: string } | null>(null);
	const shownError = $derived(failure?.loginError ?? error);
	const shownUsername = $derived(failure?.username ?? username);
</script>

<form
	class="flex flex-col gap-y-3"
	method="POST"
	action="/login"
	{@attach enhance(() => {
		busy = true;
		failure = null;
		return async ({ result }) => {
			busy = false;
			if (result.type === 'failure') {
				failure = (result.data as typeof failure) ?? { loginError: t()('These credentials do not match our records.') };
				captcha?.reset();
			} else await applyAction(result);
		};
	})}
>
	<div>
		<Label for="username">{t()('Username')}</Label>
		<Input name="username" value={shownUsername} placeholder={t()('Username')} autofocus error={shownError} autocomplete="username" />
	</div>

	<div>
		<Label for="password">{t()('Password')}</Label>
		<Input name="password" type="password" placeholder={t()('Password')} autocomplete="current-password" />
	</div>

	{#if next}<input type="hidden" name="next" value={next} />{/if}
	<Captcha bind:this={captcha} config={captchaConfig} locale={(page.data as { locale?: string }).locale ?? 'en'} />
	<PrimaryButton disabled={busy}>{t()('Login')}</PrimaryButton>

	<SocialButtons />

	<div class="text-center text-sm font-semibold text-gray-700 dark:text-gray-400">
		<a href="/forgot-password" class="hover:underline">{t()('Did you forget your password?')}</a>
	</div>
	<div class="text-center text-sm font-semibold text-gray-700 dark:text-gray-400">
		<a href="/register" class="hover:underline">{t()('Dont have an account? Join now!')}</a>
	</div>
</form>
