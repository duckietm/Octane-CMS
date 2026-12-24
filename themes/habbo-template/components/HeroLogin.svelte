<script lang="ts">
	import { applyAction, enhance } from '$app/forms';
	import { page } from '$app/state';
	import Captcha from '#lib/components/Captcha.svelte';
	import SocialLinks from '#theme/components/SocialLinks.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { SocialProvider } from '#lib/theme.ts';

	/** The front page's login panel: the social sign-ins the hotel has keys for, and username + password. */
	let { providers, next = null }: { providers: readonly SocialProvider[]; /** The page to come back to after logging in. */ next?: string | null } = $props();
	const t = useTranslator();
	// The form posts to /login, another route: its answer is kept here (reloading /login would only redirect home).
	let failure = $state<{ loginError?: string; username?: string } | null>(null);
	const error = $derived(failure?.loginError ?? (page.form as { loginError?: string } | null)?.loginError ?? null);
	const username = $derived(failure?.username ?? (page.form as { username?: string } | null)?.username ?? '');
	let busy = $state(false);
	let captcha = $state<{ reset: () => void }>();
	const captchaConfig = $derived((page.data as { captcha?: { turnstile: string | null; recaptcha: string | null } }).captcha ?? { turnstile: null, recaptcha: null });
	const locale = $derived((page.data as { locale?: string }).locale ?? 'en');

	const shown = $derived(providers.length);
</script>

<div class="hb-login">
	<div class={['hb-login-cols', shown === 0 && 'hb-single']}>
		{#if shown > 0}
			<div>
				<p class="hb-login-title">{t()('Login with one of these')}</p>
				<SocialLinks {providers} />
			</div>
		{/if}

		<div>
			<p class="hb-login-title">{shown > 0 ? t()('Or use your username & password:') : t()('Login with your username & password:')}</p>
			<form
				class="hb-form"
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
				{#if error}<p class="hb-error" role="alert">{error}</p>{/if}
				{#if next}<input type="hidden" name="next" value={next} />{/if}
				<input class="hb-input" name="username" value={username} placeholder={t()('Username')} aria-label={t()('Username')} autocomplete="username" autocapitalize="none" spellcheck="false" required aria-invalid={error ? 'true' : undefined} />
				<input class="hb-input" name="password" type="password" placeholder={t()('Password')} aria-label={t()('Password')} autocomplete="current-password" required />
				<Captcha bind:this={captcha} config={captchaConfig} {locale} />
				<button class="hb-btn hb-btn-blue" disabled={busy}>{t()("Let's go!")}</button>
			</form>
			<a href="/forgot-password" class="hb-small-link">{t()("I've forgotten my password")}</a>
			<a href="/register" class="hb-small-link">{t()('Dont have an account? Join now!')}</a>
		</div>
	</div>
</div>
