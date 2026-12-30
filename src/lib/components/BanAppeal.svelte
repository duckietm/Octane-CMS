<script lang="ts">
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import { formatDay } from '#lib/datetime.ts';
	import { useTranslator } from '#lib/i18n.ts';
	import type { BannedData } from '#lib/theme.ts';

	/**
	 * The appeal against a ban, on every theme's ban page: the form, the appeal waiting for an answer, or the staff's
	 * answer. Each theme passes its own classes for the field and the button; the rest takes the page's colours.
	 */
	let { data, fieldClass = '', buttonClass = '', class: className = '' }: { data: BannedData; fieldClass?: string; buttonClass?: string; class?: string } = $props();
	const t = useTranslator();
	const appeal = $derived(data.appeal);
	const day = (seconds: number) => formatDay(new Date(seconds * 1000), data.locale);
	const result = $derived(page.form as { appealError?: string; appealSent?: boolean } | null);
	let message = $state('');
	let sending = $state(false);
</script>

{#if appeal}
	<section class={['ban-appeal', className]} aria-labelledby="ban-appeal-title">
		<h2 id="ban-appeal-title" class="ban-appeal-title">{t()('Appeal this ban')}</h2>

		{#if appeal.state.kind === 'pending'}
			<p role="status">{t()('You appealed this ban on :date. The staff will answer here.', { date: day(appeal.state.appeal.createdAt) })}</p>
			<blockquote class="ban-appeal-quote">{appeal.state.appeal.message}</blockquote>
		{:else if appeal.state.kind === 'rejected'}
			<p role="status">{t()('Your appeal was rejected.')}</p>
			{#if appeal.state.appeal.reply}<blockquote class="ban-appeal-quote">{appeal.state.appeal.reply}</blockquote>{/if}
			<p>{appeal.state.again ? t()('You can appeal this ban again from :date.', { date: day(appeal.state.again) }) : t()('You cannot appeal this ban again.')}</p>
		{:else}
			{#if appeal.state.last?.status === 'rejected'}
				<p>{t()('Your earlier appeal was rejected. You may appeal once more.')}</p>
				{#if appeal.state.last.reply}<blockquote class="ban-appeal-quote">{appeal.state.last.reply}</blockquote>{/if}
			{/if}
			<form
				method="POST"
				action="?/appeal"
				{@attach enhance(() => {
					sending = true;
					return async ({ update }) => {
						await update();
						sending = false;
					};
				})}
				class="ban-appeal-form"
			>
				<label for="ban-appeal-message">{t()('Tell the staff why the ban should be lifted.')}</label>
				<textarea id="ban-appeal-message" name="message" rows="5" minlength={appeal.min} maxlength={appeal.max} required bind:value={message} class={['ban-appeal-field', fieldClass || 'ban-appeal-plain']}></textarea>
				<small class="ban-appeal-count">{message.length} / {appeal.max}</small>
				{#if result?.appealError}<p class="ban-appeal-error" role="alert">{result.appealError}</p>{/if}
				<button type="submit" disabled={sending} class={buttonClass}>{t()('Send the appeal')}</button>
			</form>
		{/if}
	</section>
{/if}

<style>
	.ban-appeal {
		display: flex;
		flex-direction: column;
		gap: 10px;
		width: 100%;
		min-width: 0;
		text-align: left;
		overflow-wrap: anywhere;
	}

	.ban-appeal-title {
		margin: 0;
		font-size: 1.1em;
		font-weight: 700;
	}

	.ban-appeal p {
		margin: 0;
	}

	.ban-appeal-quote {
		margin: 0;
		padding: 8px 12px;
		border-left: 3px solid currentColor;
		background: rgb(0 0 0 / 0.12);
		white-space: pre-line;
		opacity: 0.9;
	}

	.ban-appeal-form {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 6px;
	}

	.ban-appeal-field {
		box-sizing: border-box;
		width: 100%;
		min-height: 110px;
		resize: vertical;
		font: inherit;
	}

	.ban-appeal-plain {
		padding: 8px;
		border: 1px solid rgb(127 127 127 / 0.5);
		border-radius: 4px;
		background: rgb(255 255 255 / 0.92);
		color: #111;
	}

	.ban-appeal-count {
		align-self: flex-end;
		opacity: 0.7;
	}

	.ban-appeal-error {
		color: #d33;
		font-weight: 600;
	}
</style>
