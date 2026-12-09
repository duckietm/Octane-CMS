<script lang="ts">
	import '../css/horizon-tickets.css';
	import '../components/help-prime.css';
	import { enhance } from '$app/forms';
	import { useTranslator } from '#lib/i18n.ts';
	import type { TicketFormData, TicketFormForm } from '#lib/theme.ts';
	import HelpTicketNav from '../components/HelpTicketNav.svelte';
	import { ticketReference } from '../components/help-icons';

	/** Create a ticket, or edit one (data.ticket set): help-center/tickets/create.blade.php and edit.blade.php. */
	let { data, form }: { data: TicketFormData; form: TicketFormForm } = $props();

	const translate = useTranslator();
	const t = $derived(translate());
	const errors = $derived<Record<string, string>>(form?.errors ?? {});
	const editing = $derived(!!data.ticket);

	const TITLE_MAX = 255;
	const CONTENT_MAX = 10000;
	// The ticket's values, or what was sent when the server refused it (editable: bound to the fields).
	let title = $derived(String(form?.values.title ?? data.ticket?.title ?? ''));
	let content = $derived(String(form?.values.content ?? data.ticket?.content ?? ''));
	let categoryId = $derived(String(form?.values.category_id || data.ticket?.category_id || ''));
	const number = (value: number) => new Intl.NumberFormat(data.locale).format(value);
</script>

<svelte:head><title>{editing ? t('Edit ticket') : t('Create a ticket')} - {data.site.hotelName}</title></svelte:head>

<section class="hp-ticket-page hp-prime-page">
	<div class="hp-ticket-page__glow" aria-hidden="true"></div>
	<div class="hp-container hp-ticket-shell">
		<HelpTicketNav active={editing ? null : 'create'} />

		<header class="hp-ticket-hero hp-ticket-hero--compact">
			<div>
				<span class="hp-ticket-kicker"><i></i> {editing && data.ticket ? `#${ticketReference(data.ticket.id)}` : t('Direct contact to the team')}</span>
				<h1>{editing ? t('Edit ticket') : t('Create a ticket')}</h1>
				<p>{t('Describe your request as precisely as possible. The more complete your details are, the faster we can help.')}</p>
			</div>
		</header>

		<div class="hp-ticket-create-grid">
			<section class="hp-ticket-panel hp-ticket-form-panel">
				{#if data.categories.length === 0}
					<div class="hp-ticket-empty">
						<span>⌁</span>
						<h2>{t('Help center')}</h2>
						<p>{t('The help center is not set up yet. Please try again later.')}</p>
					</div>
				{:else}
					<form method="POST" class="hp-ticket-form" use:enhance={() => async ({ update }) => update({ reset: false })}>
						{#if errors.form}<p class="hp-help-flash is-error" role="alert"><span>!</span> {errors.form}</p>{/if}

						<div class="hp-ticket-field">
							<label for="category_id">{t('Category')} <b>*</b></label>
							<select id="category_id" name="category_id" required bind:value={categoryId}>
								<option value="">{t('Please choose')}</option>
								{#each data.categories as category (category.id)}<option value={String(category.id)}>{category.name}</option>{/each}
							</select>
							{#if errors.category_id}<small class="hp-ticket-error">{errors.category_id}</small>{/if}
						</div>

						<div class="hp-ticket-field">
							<label for="title">{t('Short title')} <b>*</b></label>
							<input id="title" name="title" type="text" minlength="10" maxlength={TITLE_MAX} bind:value={title} placeholder={t('For example: credits not received after a purchase')} required />
							<small>{t(':min to :max characters – please do not put personal details in the title.', { min: 10, max: TITLE_MAX })}</small>
							{#if errors.title}<small class="hp-ticket-error">{errors.title}</small>{/if}
						</div>

						<div class="hp-ticket-field">
							<label for="content">{t('Description')} <b>*</b></label>
							<textarea id="content" name="content" rows="10" minlength="10" maxlength={CONTENT_MAX} bind:value={content} placeholder={t('What happened? When did it happen? What have you already tried?')} required></textarea>
							<div class="hp-ticket-field__hint">
								<small>{t('At least :min characters. Never send passwords or other sensitive data.', { min: 10 })}</small>
								<small>{number(content.length)} / {number(CONTENT_MAX)}</small>
							</div>
							{#if errors.content}<small class="hp-ticket-error">{errors.content}</small>{/if}
						</div>

						<div class="hp-ticket-notice">
							<strong>{t('Before you submit')}</strong>
							<p>{t('Check your details. You can have up to :count open tickets at a time.', { count: 5 })}</p>
						</div>

						<div class="hp-ticket-form__actions">
							<a class="hp-ticket-button hp-ticket-button--secondary" href={data.ticket ? `/help-center/tickets/${data.ticket.id}` : '/help-center'}>{t('Cancel')}</a>
							<button class="hp-ticket-button hp-ticket-button--primary" type="submit">{editing ? t('Save') : t('Submit ticket')}</button>
						</div>
					</form>
				{/if}
			</section>

			<aside class="hp-ticket-sidebar">
				<section class="hp-ticket-panel hp-ticket-guide">
					<span class="hp-ticket-guide__icon">✓</span>
					<h2>{t('How we get all the important details')}</h2>
					<ol>
						<li><b>{t('Describe the problem')}</b><span>{t('What exactly is not working?')}</span></li>
						<li><b>{t('Name the time')}</b><span>{t('When did the problem occur?')}</span></li>
						<li><b>{t('Keep evidence')}</b><span>{t('You can provide screenshots when asked.')}</span></li>
						<li><b>{t('Be patient')}</b><span>{t('Several tickets about the same case slow down the handling.')}</span></li>
					</ol>
				</section>
			</aside>
		</div>
	</div>
</section>
