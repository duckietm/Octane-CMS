<script lang="ts">
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import { useTranslator } from '#lib/i18n.ts';
	import type { LayoutData, TwoFactorForm } from '#lib/theme.ts';
	import Modal from '../components/reception/Modal.svelte';
	import Reception from '../components/reception/Reception.svelte';
	import T from '../components/reception/T.svelte';

	/**
	 * The second login step as a client window over the login screen: the code from the authenticator app, or one
	 * of the recovery codes. The route only hands the form result to theme pages, so the site data is read from the page.
	 */
	let { form }: { form: TwoFactorForm } = $props();
	const data = $derived(page.data as LayoutData);
	const translate = useTranslator();
	const t = $derived(translate());
	let recovery = $state(false);
	let busy = $state(false);
	// An error belongs to the kind of code it was given for.
	let shownError = $state<string | null>(null);
	$effect.pre(() => {
		shownError = form?.error ?? null;
	});

	const toggle = () => {
		recovery = !recovery;
		shownError = null;
	};
</script>

<svelte:head><title>{t('Two factor authentication')} - {data.site.hotelName}</title></svelte:head>

<Reception {data}>
	<Modal title={t('Two factor authentication')} titleId="two-factor-dialog-title" closeLabel={t('Close')}>
		<form
			class="card-body octane-card-content-shell"
			method="POST"
			autocomplete="off"
			{@attach enhance(() => {
				busy = true;
				return async ({ update }) => {
					busy = false;
					await update();
				};
			})}
		>
			<div class="register-intro octane-card-panel">
				<T
					text={recovery
						? t('Please confirm access to your account by entering one of your emergency recovery codes.')
						: t('Please confirm access to your account by entering the authentication code provided by your authenticator application.')}
				/>
			</div>
			{#if recovery}
				<div class="field">
					<label for="two-factor-recovery"><T text={t('Recovery code')} /></label>
					<!-- svelte-ignore a11y_autofocus -->
					<input id="two-factor-recovery" name="recovery_code" type="text" maxlength="64" autocomplete="one-time-code" autofocus />
				</div>
			{:else}
				<div class="field">
					<label for="two-factor-code"><T text={t('Code')} /></label>
					<!-- svelte-ignore a11y_autofocus -->
					<input id="two-factor-code" name="code" type="text" inputmode="numeric" maxlength="6" autocomplete="one-time-code" autofocus />
				</div>
			{/if}
			{#if shownError}<div class="error-line">{shownError}</div>{/if}
			<div class="submit-row">
				<button type="submit" class="ok-button" disabled={busy}><T text={t('Login')} /></button>
			</div>
			<button type="button" class="forgot" onclick={toggle}><T text={recovery ? t('Use an authentication code') : t('Use a recovery code')} /></button>
		</form>
	</Modal>
</Reception>
