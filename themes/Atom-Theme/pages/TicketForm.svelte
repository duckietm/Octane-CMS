<script lang="ts">
	import { enhance } from '$app/forms';
	import PrimaryButton from '#theme/components/form/PrimaryButton.svelte';
	import Notice from '#theme/components/Notice.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { TicketFormData, TicketFormForm } from '#lib/theme.ts';

	/** Create a ticket, or edit one (data.ticket set). */
	let { data, form }: { data: TicketFormData; form: TicketFormForm } = $props();
	const t = useTranslator();
	const errors = $derived<Record<string, string>>(form?.errors ?? {});
	const values = $derived({
		category_id: form?.values.category_id ?? data.ticket?.category_id ?? '',
		title: form?.values.title ?? data.ticket?.title ?? '',
		content: form?.values.content ?? data.ticket?.content ?? ''
	});
	const field = 'w-full rounded border-4 border-gray-200 dark:border-gray-700 dark:bg-gray-900';
</script>

<svelte:head><title>{data.ticket ? t()('Edit ticket') : t()('Create a ticket')} - {data.site.hotelName}</title></svelte:head>

<div class="col-span-12 rounded-lg bg-white p-6 shadow-sm dark:bg-gray-800 dark:text-gray-200">
	<h1 class="mb-4 text-xl font-semibold">{data.ticket ? t()('Edit ticket') : t()('Create a ticket')}</h1>
	<form method="POST" {@attach enhance(() => async ({ update }) => update({ reset: false }))} class="flex flex-col gap-4">
		<Notice error={errors.form ?? null} />
		<!-- Only when the hotel has categories (Help center boxes); without them a ticket has none. -->
		{#if data.categories.length}
			<label class="flex flex-col gap-1"><span class="font-semibold">{t()('Category')}</span>
				<select name="category_id" required class={field}>
					<option value="">-</option>
					{#each data.categories as category (category.id)}<option value={category.id} selected={Number(values.category_id) === category.id}>{category.name}</option>{/each}
				</select>
				{#if errors.category_id}<span class="text-xs text-red-500">{errors.category_id}</span>{/if}
			</label>
		{/if}
		<label class="flex flex-col gap-1"><span class="font-semibold">{t()('Title')}</span>
			<input name="title" value={values.title} minlength="10" maxlength="255" required class={field} />
			{#if errors.title}<span class="text-xs text-red-500">{errors.title}</span>{/if}
		</label>
		<label class="flex flex-col gap-1"><span class="font-semibold">{t()('Describe your question or problem')}</span>
			<textarea name="content" rows="10" minlength="10" maxlength="10000" required class={field}>{values.content}</textarea>
			{#if errors.content}<span class="text-xs text-red-500">{errors.content}</span>{/if}
		</label>
		<PrimaryButton>{data.ticket ? t()('Save') : t()('Submit ticket')}</PrimaryButton>
	</form>
</div>
