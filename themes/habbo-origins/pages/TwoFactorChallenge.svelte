<script lang="ts">
	import { enhance } from '$app/forms';
	import Panel from '../components/Panel.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { TwoFactorForm } from '#lib/theme.ts';

	/**
	 * habbo-origins' two-factor step after the password: the steel-blue sign-in box with the code (or a recovery code)
	 * on the left, and a paper Origins box with the guide and some help on the right, laid out as the login page.
	 */
	let { form }: { form: TwoFactorForm } = $props();
	const translate = useTranslator();
	const t = $derived(translate());
	let recovery = $state(false);
</script>

<svelte:head><title>{t('Two factor authentication')}</title></svelte:head>

<div class="ho-signin-page">
	<section class="ho-signin ho-frame" aria-labelledby="ho-signin-title">
		<h1 id="ho-signin-title" class="ho-signin-head">{t('Two factor authentication')}</h1>
		<form method="POST" class="ho-signin-body" {@attach enhance()}>
			<p class="ho-signin-text">
				{recovery
					? t('Please confirm access to your account by entering one of your emergency recovery codes.')
					: t('Please confirm access to your account by entering the authentication code provided by your authenticator application.')}
			</p>
			{#if form?.error}<p class="ho-signin-error" role="alert">{form.error}</p>{/if}
			{#if recovery}
				<label class="ho-signin-label" for="recovery_code">{t('Recovery code')}</label>
				<!-- svelte-ignore a11y_autofocus -->
				<input id="recovery_code" class="ho-input" name="recovery_code" autocomplete="one-time-code" required autofocus />
			{:else}
				<label class="ho-signin-label" for="code">{t('Code')}</label>
				<!-- svelte-ignore a11y_autofocus -->
				<input id="code" class="ho-input ho-signin-code" name="code" inputmode="numeric" autocomplete="one-time-code" required autofocus />
			{/if}
			<div class="ho-signin-actions">
				<button type="button" class="ho-signin-link" onclick={() => (recovery = !recovery)}>{recovery ? t('Use an authentication code') : t('Use a recovery code')}</button>
				<button class="ho-button">{t('Login')}</button>
			</div>
		</form>
	</section>

	<Panel title={t('Need help?')}>
		<div class="ho-signin-new">
			<img src="/themes/habbo-origins/guide-hello.png" alt="" class="ho-signin-new-guide" />
			<ul class="ho-signin-tips">
				<li>{t('Open your authenticator app and type the code it shows for this hotel. The code changes every 30 seconds.')}</li>
				<li>{t('Lost your phone? Use one of the recovery codes you saved when you turned on two factor authentication.')}</li>
			</ul>
		</div>
		<div class="ho-signin-help-links">
			<a href="/help-center" class="ho-button">{t('Help center')}</a>
		</div>
	</Panel>
</div>
