<script lang="ts">
	import { enhance } from '$app/forms';
	import Flash from '#lib/housekeeping/Flash.svelte';
	import Icon from '#lib/housekeeping/Icon.svelte';
	import PageHead from '#lib/housekeeping/PageHead.svelte';
	import Panel from '#lib/housekeeping/Panel.svelte';
	import { PLAYER_PLACEHOLDER } from '#lib/housekeeping/cannedReplies.ts';
	import { useTranslator } from '#lib/i18n.ts';
	import type { CannedReply } from '#lib/housekeeping/cannedReplies.ts';

	type Typed = { id?: string; title?: string; text?: string; error?: string; success?: string };

	/** A canned replies page (tickets or ban appeals); the routes give the list and where "back" goes. */
	let {
		data,
		form,
		back,
		subtitle,
		example
	}: { data: { replies: CannedReply[]; max: { replies: number; title: number; text: number } }; form: Typed | null | undefined; back: { href: string; label: string }; subtitle: string; example: string } =
		$props();
	const t = useTranslator();
	/** What was typed in a refused form comes back: the new reply's fields, or the reply being edited. */
	const typed = (id: string) => (form?.id === id ? form : null);
	const full = $derived(data.replies.length >= data.max.replies);
</script>

<PageHead title={t()('Canned replies')} subtitle={t()(subtitle)}>
	{#snippet actions()}
		<a href={back.href} class="hk-btn"><Icon name="back" />{t()(back.label)}</a>
	{/snippet}
</PageHead>
<Flash success={form?.success ?? null} error={form?.error ?? null} />

<p class="hk-muted mb-4 text-sm">{t()('Write :placeholder where the player\'s name goes; it is filled in when the reply is inserted.', { placeholder: PLAYER_PLACEHOLDER })}</p>

{#each data.replies as reply, index (reply.id)}
	<form method="POST" action="?/update" {@attach enhance(() => ({ update }) => update({ reset: false }))} class="mb-4">
		<input type="hidden" name="id" value={reply.id} />
		<Panel title={reply.title}>
			{#snippet actions()}
				<button formaction="?/up" formnovalidate class="hk-btn hk-btn-ghost hk-btn-sm" disabled={index === 0} aria-label={t()('Move up')} title={t()('Move up')}>↑</button>
				<button formaction="?/down" formnovalidate class="hk-btn hk-btn-ghost hk-btn-sm" disabled={index === data.replies.length - 1} aria-label={t()('Move down')} title={t()('Move down')}>↓</button>
			{/snippet}
			<label class="hk-label mb-1 block" for={`title-${reply.id}`}>{t()('Title')}</label>
			<input id={`title-${reply.id}`} name="title" class="hk-input mb-3" required minlength="2" maxlength={data.max.title} value={typed(reply.id)?.title ?? reply.title} />
			<label class="hk-label mb-1 block" for={`text-${reply.id}`}>{t()('Text')}</label>
			<textarea id={`text-${reply.id}`} name="text" rows="4" class="hk-input" required minlength="10" maxlength={data.max.text}>{typed(reply.id)?.text ?? reply.text}</textarea>
			{#snippet footer()}
				<button formaction="?/remove" formnovalidate class="hk-btn hk-btn-ghost hk-danger-text mr-auto" onclick={(event) => { if (!confirm(t()('Delete this canned reply?'))) event.preventDefault(); }}>{t()('Delete')}</button>
				<button class="hk-btn hk-btn-primary">{t()('Save')}</button>
			{/snippet}
		</Panel>
	</form>
{:else}
	<p class="hk-muted mb-4 text-sm">{t()('No canned replies yet.')}</p>
{/each}

{#if full}
	<div class="hk-alert hk-alert-info"><Icon name="info" /><span>{t()('At most :n canned replies.', { n: data.max.replies })}</span></div>
{:else}
	<form method="POST" action="?/add" {@attach enhance()}>
		<input type="hidden" name="id" value="" />
		<Panel title={t()('New canned reply')}>
			<label class="hk-label mb-1 block" for="new-title">{t()('Title')}</label>
			<input id="new-title" name="title" class="hk-input mb-3" required minlength="2" maxlength={data.max.title} placeholder={t()('Problem solved')} value={typed('')?.title ?? ''} />
			<label class="hk-label mb-1 block" for="new-text">{t()('Text')}</label>
			<textarea id="new-text" name="text" rows="4" class="hk-input" required minlength="10" maxlength={data.max.text} placeholder={t()(example)}>{typed('')?.text ?? ''}</textarea>
			{#snippet footer()}
				<button class="hk-btn hk-btn-primary ml-auto">{t()('Save')}</button>
			{/snippet}
		</Panel>
	</form>
{/if}
