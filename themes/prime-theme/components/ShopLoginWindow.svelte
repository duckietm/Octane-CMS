<script lang="ts">
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import Captcha from '#lib/components/Captcha.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { LayoutData } from '#lib/theme.ts';

	/**
	 * The shop's login window (Prime modal): a guest who wants to buy logs in here and comes back to the same page.
	 * `open` is bindable; Escape, the close button and a click beside the window close it.
	 */
	let { data, open = $bindable(false) }: { data: LayoutData; open?: boolean } = $props();

	const translate = useTranslator();
	const t = $derived(translate());
	const hotel = $derived(data.site.hotelName);
	let loginBusy = $state(false);
	let loginFailure = $state<{ loginError?: string; username?: string } | null>(null);
	let captcha = $state<{ reset: () => void }>();
	const hasCaptcha = $derived(!!(data.captcha.turnstile || data.captcha.recaptcha));
	$effect(() => {
		if (open) loginFailure = null;
	});
</script>

<svelte:window onkeydown={(event) => event.key === 'Escape' && (open = false)} />

<div class={['hp-ui-modal-backdrop hp-commerce-login', open && 'is-open']} role="presentation" onclick={(event) => event.target === event.currentTarget && (open = false)}>
	<div class="hp-ui-modal" role="dialog" aria-modal="true" aria-labelledby="commerce-login-title">
		<div class="hp-ui-modal__head">
			<div>
				<span class="hp-ui-card__eyebrow">{t('Log in to buy')}</span>
				<h2 id="commerce-login-title">{t('Log in to :hotel', { hotel })}</h2>
			</div>
			<button type="button" class="hp-ui-modal__close" aria-label={t('Close')} onclick={() => (open = false)}>✕</button>
		</div>

		<form
			action="/login"
			method="POST"
			class="hp-ui-form"
			use:enhance={() => {
				loginBusy = true;
				loginFailure = null;
				return async ({ result }) => {
					loginBusy = false;
					if (result.type === 'failure') {
						loginFailure = (result.data as typeof loginFailure) ?? { loginError: t('These credentials do not match our records.') };
						captcha?.reset();
					} else if (result.type === 'redirect') window.location.href = result.location;
					else window.location.reload();
				};
			}}
		>
			<input type="hidden" name="next" value={`${page.url.pathname}${page.url.search}`} />
			<label class="hp-ui-field">
				<span class="hp-ui-label">{t('Username')}</span>
				<input class="hp-ui-input" type="text" name="username" value={loginFailure?.username ?? ''} placeholder={t('Your username')} autocomplete="username" required />
			</label>
			<label class="hp-ui-field">
				<span class="hp-ui-label">{t('Password')} <small><a href="/forgot-password">{t('Forgot your password?')}</a></small></span>
				<input class="hp-ui-input" type="password" name="password" placeholder={t('Your password')} autocomplete="current-password" required />
			</label>
			{#if loginFailure?.loginError}<p class="hp-ui-field-error" role="alert">{loginFailure.loginError}</p>{/if}
			{#if hasCaptcha}<Captcha bind:this={captcha} config={data.captcha} locale={data.locale} />{/if}
			<button type="submit" class="hp-ui-button hp-ui-button--primary hp-ui-button--full" disabled={loginBusy}>{t('Log in')}</button>
			<p class="hp-ui-help">{t('No account yet?')} <a class="hp-ui-green" href="/register">{t('Register now')}</a></p>
		</form>
	</div>
</div>
