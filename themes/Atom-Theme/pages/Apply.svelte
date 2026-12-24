<script lang="ts">
	import { enhance } from '$app/forms';
	import PrimaryButton from '#theme/components/form/PrimaryButton.svelte';
	import Notice from '#theme/components/Notice.svelte';
	import Captcha from '#lib/components/Captcha.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { ApplyData, ApplyForm } from '#lib/theme.ts';

	let { data, form }: { data: ApplyData; form: ApplyForm } = $props();
	const t = useTranslator();
	const position = $derived(data.position);
	let captcha = $state<{ reset: () => void }>();
</script>

<svelte:head>
	<title>{t()('Apply for :position', { position: position.name })} - {data.site.hotelName}</title>
</svelte:head>

<div class="col-span-12 flex flex-col gap-4 rounded-lg bg-white p-6 shadow-sm dark:bg-gray-800 dark:text-gray-200">
	<h1 class="text-xl font-semibold">{t()('Apply for :position', { position: position.name })}</h1>
	<p class="whitespace-pre-line text-sm">{position.description}</p>

	{#if position.status}
		<p class="rounded bg-gray-100 p-3 dark:bg-gray-900">{t()('You have already applied for this position.')}</p>
	{:else}
		<form
			method="POST"
			class="flex flex-col gap-3"
			{@attach enhance(() => async ({ result, update }) => {
				await update({ reset: false });
				if (result.type === 'failure') captcha?.reset();
			})}
		>
			<Notice error={form?.error ?? null} />
			<label for="content" class="font-semibold">{t()('Why should we pick you?')}</label>
			<textarea id="content" name="content" rows="10" minlength="10" maxlength="5000" required class="rounded border-4 border-gray-200 dark:border-gray-700 dark:bg-gray-900"></textarea>
			<Captcha bind:this={captcha} config={data.captcha} locale={data.locale} />
			<PrimaryButton>{t()('Send application')}</PrimaryButton>
		</form>
	{/if}
</div>
