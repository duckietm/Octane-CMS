<script lang="ts">
	import { enhance } from '$app/forms';
	import AuthPanel from '#theme/components/AuthPanel.svelte';
	import Input from '#theme/components/form/Input.svelte';
	import Label from '#theme/components/form/Label.svelte';
	import PrimaryButton from '#theme/components/form/PrimaryButton.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { TwoFactorForm } from '#lib/theme.ts';

	/** The second login step: an authenticator code, or one of the recovery codes. */
	let { form }: { form: TwoFactorForm } = $props();
	const t = useTranslator();
	let recovery = $state(false);
</script>

<svelte:head><title>{t()('Two factor authentication')}</title></svelte:head>

<AuthPanel
	title={t()('Two factor authentication')}
	lead={recovery
		? t()('Please confirm access to your account by entering one of your emergency recovery codes.')
		: t()('Please confirm access to your account by entering the authentication code provided by your authenticator application.')}
>
	<form method="POST" {@attach enhance()} class="hb-reg-form">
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
		<button type="button" class="hb-2fa-switch" onclick={() => (recovery = !recovery)}>
			{recovery ? t()('Use an authentication code') : t()('Use a recovery code')}
		</button>
	</form>
</AuthPanel>

<style>
	.hb-2fa-switch {
		align-self: center;
		padding: 4px 8px;
		font-size: 14px;
		font-weight: 700;
		color: var(--hb-link);
		cursor: pointer;
	}

	.hb-2fa-switch:hover {
		text-decoration: underline;
	}

	.hb-2fa-switch:focus-visible {
		outline: 3px solid #ffd54a;
		outline-offset: 2px;
	}
</style>
