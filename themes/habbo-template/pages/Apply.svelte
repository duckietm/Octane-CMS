<script lang="ts">
	import { enhance } from '$app/forms';
	import CommunityTabs from '#theme/components/CommunityTabs.svelte';
	import Label from '#theme/components/form/Label.svelte';
	import PrimaryButton from '#theme/components/form/PrimaryButton.svelte';
	import Notice from '#theme/components/Notice.svelte';
	import Captcha from '#lib/components/Captcha.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { ApplyData, ApplyForm } from '#lib/theme.ts';

	/** The application form of one staff or team position, in a hotel box. */
	let { data, form }: { data: ApplyData; form: ApplyForm } = $props();
	const t = useTranslator();
	const position = $derived(data.position);
	let captcha = $state<{ reset: () => void }>();
</script>

<svelte:head>
	<title>{t()('Apply for :position', { position: position.name })} - {data.site.hotelName}</title>
</svelte:head>

<CommunityTabs />

<section class="hb-box hb-apply col-span-12" aria-labelledby="hb-apply-title">
	<header class="hb-box-head">
		<h1 id="hb-apply-title" class="hb-condensed">{t()('Apply for :position', { position: position.name })}</h1>
	</header>
	<div class="hb-box-body hb-box-flow">
		<p class="whitespace-pre-line">{position.description}</p>

		{#if position.status}
			<p class="hb-apply-done">{t()('You have already applied for this position.')}</p>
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
				<div>
					<Label for="content">{t()('Why should we pick you?')}</Label>
					<textarea id="content" name="content" rows="10" minlength="10" maxlength="5000" required class="hb-input"></textarea>
				</div>
				<Captcha bind:this={captcha} config={data.captcha} locale={data.locale} />
				<PrimaryButton>{t()('Send application')}</PrimaryButton>
			</form>
		{/if}
	</div>
</section>

<style>
	.hb-apply {
		width: 100%;
		max-width: 820px;
	}

	.hb-apply h1 {
		min-width: 0;
		font-size: 26px;
		line-height: 1.1;
		text-transform: uppercase;
		color: #fff;
		overflow-wrap: anywhere;
	}

	.hb-apply textarea {
		resize: vertical;
	}

	.hb-apply-done {
		padding: 12px;
		border-radius: 3px;
		background: rgb(0 0 0 / 0.2);
		font-weight: 700;
		color: #cfe9ff;
	}
</style>
