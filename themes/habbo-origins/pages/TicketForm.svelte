<script lang="ts">
	import { enhance } from '$app/forms';
	import Fallback from '../../Atom-Theme/pages/TicketForm.svelte';
	import SubNav from '../components/help/SubNav.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import { helpArticlesOn, type TicketFormData, type TicketFormForm } from '#lib/theme.ts';

	/** Submit a request (or edit one), as the request form of the Origins help site. */
	let { data, form }: { data: TicketFormData; form: TicketFormForm } = $props();
	const t = useTranslator();
	const errors = $derived<Record<string, string>>(form?.errors ?? {});
	const values = $derived({
		category_id: form?.values.category_id ?? data.ticket?.category_id ?? '',
		title: form?.values.title ?? data.ticket?.title ?? '',
		content: form?.values.content ?? data.ticket?.content ?? ''
	});
	const heading = $derived(data.ticket ? t()('Edit ticket') : t()('Submit a request'));
</script>

<svelte:head>{#if helpArticlesOn(data.themeSettings)}<title>{heading} – {data.site.hotelName}</title>{/if}</svelte:head>

{#if helpArticlesOn(data.themeSettings)}
	<div class="zd-container">
		<SubNav crumbs={[{ label: heading }]} />
		<header class="zd-page-header"><h1>{heading}</h1></header>
		{#if data.categories.length === 0}
			<p class="zd-empty">{t()('The help center is not set up yet. Please try again later.')}</p>
		{:else}
			<form method="POST" use:enhance={() => async ({ update }) => update({ reset: false })} class="zd-form">
				{#if errors.form}<p class="zd-notification zd-notification-error" role="alert">{errors.form}</p>{/if}
				<div class="zd-form-field">
					<label for="request-category">{t()('Please choose your issue below')}</label>
					<select id="request-category" name="category_id" required>
						<option value="">-</option>
						{#each data.categories as category (category.id)}<option value={category.id} selected={Number(values.category_id) === category.id}>{category.name}</option>{/each}
					</select>
					{#if errors.category_id}<span class="zd-form-error">{errors.category_id}</span>{/if}
				</div>
				<div class="zd-form-field">
					<label for="request-subject">{t()('Subject')}</label>
					<input id="request-subject" name="title" value={values.title} minlength="10" maxlength="255" required />
					{#if errors.title}<span class="zd-form-error">{errors.title}</span>{/if}
				</div>
				<div class="zd-form-field">
					<label for="request-description">{t()('Description')}</label>
					<textarea id="request-description" name="content" rows="8" minlength="10" maxlength="10000" required>{values.content}</textarea>
					<p>{t()('Please enter the details of your request. A member of our staff will respond as soon as possible.')}</p>
					{#if errors.content}<span class="zd-form-error">{errors.content}</span>{/if}
				</div>
				<button type="submit">{data.ticket ? t()('Save') : t()('Submit')}</button>
			</form>
		{/if}
	</div>
{:else}
	<Fallback {data} {form} />
{/if}
