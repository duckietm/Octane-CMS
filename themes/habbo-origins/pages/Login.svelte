<script lang="ts">
	import { applyAction, enhance } from '$app/forms';
	import Panel from '../components/Panel.svelte';
	import SocialButtons from '../../Atom-Theme/components/SocialButtons.svelte';
	import Captcha from '#lib/components/Captcha.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { LoginData, LoginForm } from '#lib/theme.ts';

	/**
	 * habbo-origins' login page (/login): the steel-blue Origins box with the fields of the top bar and "Let's go!" on
	 * the left, and for newcomers a paper box with the waving guide and the check-in on the right. Posts the same form
	 * as the top bar.
	 */
	let { data, form }: { data: LoginData; form: LoginForm } = $props();
	const translate = useTranslator();
	const t = $derived(translate());
	const hotel = $derived(data.site.hotelName);
	let busy = $state(false);
	let captcha = $state<{ reset: () => void }>();
	// With JavaScript the answer of a failed login stays here; without it, the page comes back with `form`.
	let failure = $state<{ loginError?: string; username?: string } | null>(null);
	const error = $derived(failure?.loginError ?? form?.loginError ?? null);
	const username = $derived(failure?.username ?? form?.username ?? '');
</script>

<svelte:head><title>{t('Login')} - {hotel}</title></svelte:head>

<div class="ho-signin-page">
	<section class="ho-signin ho-frame" aria-labelledby="ho-signin-title">
		<h1 id="ho-signin-title" class="ho-signin-head">{t('Log in')}</h1>
		<form
			method="POST"
			action="/login"
			class="ho-signin-body"
			{@attach enhance(() => {
				busy = true;
				failure = null;
				return async ({ result }) => {
					busy = false;
					if (result.type === 'failure') {
						failure = (result.data as typeof failure) ?? { loginError: t('These credentials do not match our records.') };
						captcha?.reset();
					} else await applyAction(result);
				};
			})}
		>
			{#if error}<p class="ho-signin-error" role="alert">{error}</p>{/if}
			<label class="ho-signin-label" for="login-username">{t('Name of your Habbo')}</label>
			<!-- svelte-ignore a11y_autofocus -->
			<input id="login-username" class="ho-input" name="username" value={username} autocomplete="username" required autofocus />
			<label class="ho-signin-label" for="login-password">{t('Password')}</label>
			<input id="login-password" class="ho-input" name="password" type="password" autocomplete="current-password" required />
			{#if data.next}<input type="hidden" name="next" value={data.next} />{/if}
			<Captcha bind:this={captcha} config={data.captcha} locale={data.locale} />
			<div class="ho-signin-actions">
				<a href="/forgot-password" class="ho-signin-link">{t("I've forgotten my password")}</a>
				<button class="ho-button" disabled={busy}>{t("Let's go!")}</button>
			</div>
			{#if data.socialProviders?.length}<div class="ho-signin-social"><SocialButtons /></div>{/if}
		</form>
	</section>

	<Panel title={t('New to :hotel?', { hotel })}>
		<div class="ho-signin-new">
			<img src="/themes/habbo-origins/guide-hello.png" alt="" class="ho-signin-new-guide" />
			<div>
				<p>{t('Join :hotel and become part of a friendly online community.', { hotel })}</p>
				<p>{t('Choose your clothes and a name for your Habbo, enter your email address and accept the rules: then you are a Habbo!')}</p>
			</div>
		</div>
		<a href="/register" class="ho-play ho-signin-join"><span>{t('Check-in!')}</span></a>
	</Panel>
</div>
