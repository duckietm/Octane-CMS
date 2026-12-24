<script lang="ts">
	import { enhance } from '$app/forms';
	import PrimaryButton from '#theme/components/form/PrimaryButton.svelte';
	import Notice from '#theme/components/Notice.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { TicketFormData, TicketFormForm } from '#lib/theme.ts';

	/** Create a ticket, or edit one (data.ticket set), in a hotel box. */
	let { data, form }: { data: TicketFormData; form: TicketFormForm } = $props();
	const t = useTranslator();
	const errors = $derived<Record<string, string>>(form?.errors ?? {});
	const values = $derived({
		category_id: form?.values.category_id ?? data.ticket?.category_id ?? '',
		title: form?.values.title ?? data.ticket?.title ?? '',
		content: form?.values.content ?? data.ticket?.content ?? ''
	});
	const heading = $derived(data.ticket ? t()('Edit ticket') : t()('Create a ticket'));
	const describedBy = (name: string) => (errors[name] ? `${name}-error` : undefined);
</script>

<svelte:head><title>{heading} - {data.site.hotelName}</title></svelte:head>

<header class="hb-static hb-page-head">
	<h1 class="hb-condensed">{heading}</h1>
</header>

<section class="hb-box col-span-12 hb-ticket-form" aria-label={heading}>
	<div class="hb-box-body hb-box-flow">
		<form method="POST" {@attach enhance(() => async ({ update }) => update({ reset: false }))} class="flex flex-col gap-4">
			<Notice error={errors.form ?? null} />
			<!-- Only when the hotel has categories (Help center boxes); without them a ticket has none. -->
			{#if data.categories.length}
				<div>
					<label for="category_id" class="hb-label">{t()('Category')}</label>
					<select id="category_id" name="category_id" required class="hb-input" aria-invalid={errors.category_id ? 'true' : undefined} aria-describedby={describedBy('category_id')}>
						<option value="">-</option>
						{#each data.categories as category (category.id)}<option value={category.id} selected={Number(values.category_id) === category.id}>{category.name}</option>{/each}
					</select>
					{#if errors.category_id}<p class="hb-field-error" id="category_id-error">{errors.category_id}</p>{/if}
				</div>
			{/if}
			<div>
				<label for="title" class="hb-label">{t()('Title')}</label>
				<input id="title" name="title" value={values.title} minlength="10" maxlength="255" required class="hb-input hb-field" aria-invalid={errors.title ? 'true' : undefined} aria-describedby={describedBy('title')} />
				{#if errors.title}<p class="hb-field-error" id="title-error">{errors.title}</p>{/if}
			</div>
			<div>
				<label for="content" class="hb-label">{t()('Describe your question or problem')}</label>
				<textarea id="content" name="content" rows="10" minlength="10" maxlength="10000" required class="hb-input" aria-invalid={errors.content ? 'true' : undefined} aria-describedby={describedBy('content')}>{values.content}</textarea>
				{#if errors.content}<p class="hb-field-error" id="content-error">{errors.content}</p>{/if}
			</div>
			<PrimaryButton classes="hb-ticket-form-submit">{data.ticket ? t()('Save') : t()('Submit ticket')}</PrimaryButton>
		</form>
	</div>
</section>

<style>
	.hb-ticket-form {
		max-width: 760px;
	}

	.hb-ticket-form :global(.hb-ticket-form-submit) {
		width: auto;
		align-self: flex-start;
	}

	@media (max-width: 479px) {
		.hb-ticket-form :global(.hb-ticket-form-submit) {
			width: 100%;
		}
	}
</style>
