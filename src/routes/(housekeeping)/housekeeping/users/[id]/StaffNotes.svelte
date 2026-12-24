<script lang="ts">
	import { formatDateTime } from '#lib/datetime.ts';
	import { enhance } from '$app/forms';
	import Panel from '#lib/housekeeping/Panel.svelte';
	import { useTranslator } from '#lib/i18n.ts';

	interface Note {
		id: number;
		body: string;
		pinned: boolean;
		createdAt: number;
		author: string | null;
		mayRemove: boolean;
	}

	/** Staff members' notes on a player: never shown to the player; a pinned note stays at the top. */
	let { notes, locale }: { notes: { max: number; list: Note[] }; locale: string } = $props();
	const t = useTranslator();
	let body = $state('');
</script>

<Panel title={t()('Staff notes')} subtitle={t()('Only staff see these notes, never the player.')}>
	<form method="POST" action="?/noteAdd" {@attach enhance(() => async ({ result, update }) => {
		await update({ reset: false });
		if (result.type === 'success') body = '';
	})} class="flex flex-col gap-2">
		<label class="sr-only" for="staff-note">{t()('New note')}</label>
		<textarea id="staff-note" name="body" rows="2" maxlength={notes.max} required bind:value={body} placeholder={t()('Warned for spam in the lobby, same person as …')} class="hk-input h-auto py-2"></textarea>
		<div class="flex items-center justify-end gap-3">
			<span class="hk-help">{body.length} / {notes.max}</span>
			<button class="hk-btn hk-btn-primary">{t()('Add note')}</button>
		</div>
	</form>

	{#if notes.list.length > 0}
		<ul class="mt-4 flex flex-col gap-3">
			{#each notes.list as note (note.id)}
				<li class={['rounded-lg border p-3', note.pinned ? 'border-[var(--hk-warning)] bg-[var(--hk-surface-2)]' : 'border-[var(--hk-border)]']}>
					<div class="mb-1 flex flex-wrap items-center gap-2 text-xs">
						{#if note.pinned}<span class="hk-badge hk-badge-amber">{t()('Pinned')}</span>{/if}
						<strong>{note.author ?? t()('Deleted staff member')}</strong>
						<span class="hk-muted">{formatDateTime(new Date(note.createdAt * 1000), locale)}</span>
						<span class="ml-auto flex gap-2">
							<form method="POST" action="?/notePin" {@attach enhance()}>
								<input type="hidden" name="note" value={note.id} />
								<input type="hidden" name="pinned" value={note.pinned ? '0' : '1'} />
								<button class="hk-btn hk-btn-sm">{note.pinned ? t()('Unpin') : t()('Pin')}</button>
							</form>
							{#if note.mayRemove}
								<form method="POST" action="?/noteRemove" {@attach enhance()}>
									<input type="hidden" name="note" value={note.id} />
									<button class="hk-btn hk-btn-sm hk-btn-danger">{t()('Remove')}</button>
								</form>
							{/if}
						</span>
					</div>
					<p class="whitespace-pre-line text-sm">{note.body}</p>
				</li>
			{/each}
		</ul>
	{:else}
		<p class="hk-help mt-3">{t()('No notes on this player yet.')}</p>
	{/if}
</Panel>
