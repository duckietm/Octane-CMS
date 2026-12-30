<script lang="ts">
	import { enhance } from '$app/forms';
	import { useTranslator } from '#lib/i18n.ts';
	import type { TicketFormData, TicketFormForm } from '#lib/theme.ts';

	/** habbo-origins' Submit a request (or edit one): the form in a steel box, the help center beside it. */
	let { data, form }: { data: TicketFormData; form: TicketFormForm } = $props();
	const t = useTranslator();
	const errors = $derived<Record<string, string>>(form?.errors ?? {});
	const values = $derived({
		category_id: form?.values.category_id ?? data.ticket?.category_id ?? '',
		title: form?.values.title ?? data.ticket?.title ?? '',
		content: form?.values.content ?? data.ticket?.content ?? ''
	});
	const heading = $derived(data.ticket ? t()('Edit ticket') : t()('Submit a request'));
	const back = $derived(data.ticket ? `/help-center/tickets/${data.ticket.id}` : '/help-center/requests');
</script>

<svelte:head><title>{heading} - {data.site.hotelName}</title></svelte:head>

<div class="ho-community ho-split">
	<div class="ho-split-main">
		<section class="ho-signin ho-frame">
			<h1 class="ho-signin-head">{heading}</h1>
			<div class="ho-signin-body">
				<form method="POST" {@attach enhance(() => async ({ update }) => update({ reset: false }))} class="ho-ticket-form">
					{#if errors.form}<p class="ho-signin-error" role="alert">{errors.form}</p>{/if}
					<!-- Only when the hotel has categories (Help center boxes); without them a ticket has none. -->
					{#if data.categories.length}
						<label class="ho-signin-label" for="request-category">{t()('Please choose your issue below')}</label>
						<select id="request-category" name="category_id" class="ho-field" required aria-invalid={errors.category_id ? 'true' : undefined}>
							<option value="">-</option>
							{#each data.categories as category (category.id)}<option value={category.id} selected={Number(values.category_id) === category.id}>{category.name}</option>{/each}
						</select>
						{#if errors.category_id}<p class="ho-field-error">{errors.category_id}</p>{/if}
					{/if}
					<label class="ho-signin-label" for="request-subject">{t()('Subject')}</label>
					<input id="request-subject" name="title" class="ho-field" value={values.title} minlength="10" maxlength="255" required aria-invalid={errors.title ? 'true' : undefined} />
					{#if errors.title}<p class="ho-field-error">{errors.title}</p>{/if}
					<label class="ho-signin-label" for="request-description">{t()('Description')}</label>
					<textarea id="request-description" name="content" class="ho-field ho-ticket-text" rows="8" minlength="10" maxlength="10000" required aria-invalid={errors.content ? 'true' : undefined}>{values.content}</textarea>
					<p class="ho-field-help">{t()('Please enter the details of your request. A member of our staff will respond as soon as possible.')}</p>
					{#if errors.content}<p class="ho-field-error">{errors.content}</p>{/if}
					<div class="ho-signin-actions"><a href={back} class="ho-signin-link">« {t()('Back')}</a><button class="ho-button ho-button-green">{data.ticket ? t()('Save') : t()('Submit')}</button></div>
				</form>
			</div>
		</section>
	</div>
	<aside class="ho-split-side">
		<section class="ho-panel">
			<h2 class="ho-panel-title">{t()('Help center')}</h2>
			<div class="ho-panel-body">
				<p>{t()('Maybe your question has already been answered.')}</p>
				<a href="/help-center" class="ho-button">{t()('Help center')}</a>
				<a href="/help-center/requests" class="ho-ticket-side-link">{t()('My requests')} »</a>
			</div>
		</section>
	</aside>
</div>
