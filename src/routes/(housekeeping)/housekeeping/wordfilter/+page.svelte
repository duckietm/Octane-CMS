<script lang="ts">
	import { enhance } from '$app/forms';
	import Empty from '#lib/housekeeping/Empty.svelte';
	import Flash from '#lib/housekeeping/Flash.svelte';
	import Icon from '#lib/housekeeping/Icon.svelte';
	import PageHead from '#lib/housekeeping/PageHead.svelte';
	import Pager from '#lib/housekeeping/Pager.svelte';
	import Panel from '#lib/housekeeping/Panel.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { ActionData, PageData } from './$types';

	let { data, form }: { data: PageData; form: ActionData } = $props();
	const t = useTranslator();
	/** The word being edited (its key), or null. */
	let editing = $state<string | null>(null);
	const duration = (seconds: number) => (seconds === 0 ? '–' : seconds % 3600 === 0 ? `${seconds / 3600} h` : seconds % 60 === 0 ? `${seconds / 60} min` : `${seconds} s`);
	const after = () => async ({ result, update }: { result: { type: string }; update: (options?: { reset?: boolean }) => Promise<void> }) => {
		if (result.type === 'success') editing = null;
		await update({ reset: result.type === 'success' });
	};
</script>

<PageHead title={t()('Hotel chat filter')} subtitle={t()('Words the emulator filters in the hotel chat (the website has its own word filter under Word filter & beta codes).')} />
<Flash success={form && 'success' in form ? form.success : null} error={form && 'error' in form ? form.error : null} />

{#snippet fields(word: { key: string; replacement: string; hide: boolean; report: boolean; mute: number } | null, id: string)}
	<div class="hk-field">
		<label class="hk-label" for={`${id}-key`}>{t()('Word')}</label>
		<input id={`${id}-key`} name="key" value={word?.key ?? ''} maxlength="256" required class="hk-input" />
	</div>
	<div class="hk-field">
		<label class="hk-label" for={`${id}-replacement`}>{t()('Replacement')}</label>
		<input id={`${id}-replacement`} name="replacement" value={word?.replacement ?? 'bobba'} maxlength="16" required class="hk-input" />
	</div>
	<div class="hk-field">
		<label class="hk-label" for={`${id}-mute`}>{t()('Mute (seconds)')}</label>
		<input id={`${id}-mute`} name="mute" type="number" min="0" max={data.maxMute} value={word?.mute ?? 0} class="hk-input" />
	</div>
	<div class="hk-field flex flex-col justify-end gap-2">
		<label class="hk-check-row"><input type="checkbox" name="hide" class="hk-check" checked={word?.hide ?? false} />{t()('Hide the whole message')}</label>
		<label class="hk-check-row"><input type="checkbox" name="report" class="hk-check" checked={word?.report ?? false} />{t()('Report it to the moderators')}</label>
	</div>
{/snippet}

<Panel title={t()('Add a word')}>
	<form method="POST" action="?/add" {@attach enhance(after)} class="hk-form-grid">
		{@render fields(null, 'new')}
		<div class="hk-span"><button class="hk-btn hk-btn-primary"><Icon name="plus" />{t()('Add')}</button></div>
	</form>
</Panel>

<Panel title={`${t()('Filtered words')} (${data.total})`} flush>
	{#snippet actions()}
		<form method="GET" class="hk-toolbar" role="search">
			<label class="hk-search"><Icon name="search" /><input name="q" value={data.search} placeholder={t()('Search words')} aria-label={t()('Search')} class="hk-input" /></label>
			<button class="hk-btn hk-btn-primary">{t()('Search')}</button>
		</form>
	{/snippet}
	{#if data.rows.length === 0}
		<Empty text={t()('Nothing found.')} />
	{:else}
		<div class="hk-table-wrap">
			<table class="hk-table">
				<thead><tr><th>{t()('Word')}</th><th>{t()('Replacement')}</th><th>{t()('Hide')}</th><th>{t()('Report')}</th><th>{t()('Mute')}</th><th class="hk-actions"></th></tr></thead>
				<tbody>
					{#each data.rows as word (word.key)}
						{#if editing === word.key}
							<tr>
								<td colspan="6">
									<form method="POST" action="?/update" {@attach enhance(after)} class="hk-form-grid">
										<input type="hidden" name="original" value={word.key} />
										{@render fields(word, `w-${word.key}`)}
										<div class="hk-span flex gap-2">
											<button class="hk-btn hk-btn-primary">{t()('Save')}</button>
											<button type="button" class="hk-btn hk-btn-ghost" onclick={() => (editing = null)}>{t()('Cancel')}</button>
										</div>
									</form>
								</td>
							</tr>
						{:else}
							<tr>
								<td class="break-all">{word.key}</td>
								<td class="hk-mono">{word.replacement}</td>
								<td>{#if word.hide}<span class="hk-badge hk-badge-amber">{t()('Yes')}</span>{:else}<span class="hk-muted">–</span>{/if}</td>
								<td>{#if word.report}<span class="hk-badge hk-badge-red">{t()('Yes')}</span>{:else}<span class="hk-muted">–</span>{/if}</td>
								<td class="whitespace-nowrap">{duration(word.mute)}</td>
								<td class="hk-actions">
									<div class="flex justify-end gap-1">
										<button type="button" class="hk-btn hk-btn-sm" onclick={() => (editing = word.key)}>{t()('Edit')}</button>
										<form method="POST" action="?/delete" {@attach enhance(({ cancel }) => { if (!confirm(t()('Remove this word from the filter?'))) cancel(); })}>
											<input type="hidden" name="key" value={word.key} />
											<button class="hk-btn hk-btn-sm hk-btn-ghost hk-icon-btn" aria-label={t()('Remove')}><Icon name="trash" /></button>
										</form>
									</div>
								</td>
							</tr>
						{/if}
					{/each}
				</tbody>
			</table>
		</div>
	{/if}
	<Pager page={data.page} more={data.more} />
</Panel>
