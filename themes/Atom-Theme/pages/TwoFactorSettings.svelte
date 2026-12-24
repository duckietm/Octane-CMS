<script lang="ts">
	import { enhance } from '$app/forms';
	import Input from '#theme/components/form/Input.svelte';
	import Label from '#theme/components/form/Label.svelte';
	import PrimaryButton from '#theme/components/form/PrimaryButton.svelte';
	import SettingsMenu from '#theme/components/SettingsMenu.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { TwoFactorSettingsData, TwoFactorSettingsForm } from '#lib/theme.ts';

	let { data, form }: { data: TwoFactorSettingsData; form: TwoFactorSettingsForm } = $props();
	const t = useTranslator();
	const state = $derived(data.twoFactor);
	const codes = $derived(form && 'recoveryCodes' in form ? form.recoveryCodes : []);
	const error = (action: string) => (form && 'error' in form && form.action === action ? form.error : null);
</script>

<svelte:head><title>{t()('Two factor authentication')} - {data.site.hotelName}</title></svelte:head>

<SettingsMenu />

<div class="col-span-12 rounded-lg bg-white p-6 shadow-sm md:col-span-9 dark:bg-gray-900 dark:text-gray-200">
	<h1 class="text-xl font-semibold">{t()('Two factor authentication')}</h1>
	<p class="text-gray-500">{t()('Add an extra layer of security to your account by enabling two-factor authentication')}</p>

	{#if form && 'success' in form}<p class="mt-4 rounded bg-green-600 p-3 text-white">{form.success}</p>{/if}

	<p class="mt-4 text-sm">{t()('Here at :hotel we take security very serious and therefore we offer you as a user a way to secure your beloved account even further, by allowing you to enable Googles 2-factor authentication!', { hotel: data.site.hotelName })}</p>

	{#if state.pending}
		<div class="mt-6 flex flex-col gap-4 md:flex-row">
			<div class="h-48 w-48 shrink-0 rounded bg-white p-1">{@html state.qrSvg}</div>
			<div class="flex flex-col gap-3">
				<p class="text-sm">{t()('Validate your two-factor enabling by scanning the following QR-code and enter your auto-generated 2-factor code from your phone.')}</p>
				<p class="font-mono text-xs break-all text-gray-500">{state.secret}</p>
				<form method="POST" action="?/confirm" {@attach enhance()} class="flex flex-col gap-2">
					<Label for="code">{t()('Code')}</Label>
					<Input name="code" autocomplete="one-time-code" autofocus error={error('confirm')} />
					<PrimaryButton>{t()('Verify 2FA')}</PrimaryButton>
				</form>
			</div>
		</div>
	{:else if state.enabled}
		<div class="mt-6">
			<p class="text-sm font-semibold">{t()('Recovery codes:')}</p>
			<p class="text-sm text-gray-500">{t()('Please save your recovery codes somewhere safe! If you lose access to your 2FA codes, those recovery codes will be needed to regain access your account.')}</p>
			{#if codes.length > 0}
				<ul class="mt-2 grid grid-cols-1 gap-1 rounded bg-gray-100 p-3 font-mono text-sm sm:grid-cols-2 dark:bg-gray-800">
					{#each codes as code (code)}<li>{code}</li>{/each}
				</ul>
			{/if}
		</div>
	{/if}

	{#if !state.pending}
		<form method="POST" action={state.enabled ? '?/disable' : '?/enable'} {@attach enhance()} class="mt-6 flex max-w-md flex-col gap-2">
			<Label for="current_password">{t()('Current password')}</Label>
			<Input name="current_password" type="password" autocomplete="current-password" error={(state.enabled ? (error('disable') ?? error('codes')) : error('enable'))} />
			<!-- First in the form, so Enter in the password field shows the codes and never switches two-factor off. -->
			{#if state.enabled && codes.length === 0}<button formaction="?/codes" class="w-full rounded border-2 border-gray-300 bg-white px-6 py-2 font-semibold text-gray-700 transition duration-200 ease-in-out hover:bg-gray-100 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700">{t()('Show recovery codes')}</button>{/if}
			<PrimaryButton>{state.enabled ? t()('Disable 2FA') : t()('Activate 2FA')}</PrimaryButton>
		</form>
	{/if}
</div>
