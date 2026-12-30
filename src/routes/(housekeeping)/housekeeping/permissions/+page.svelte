<script lang="ts">
	import { enhance } from '$app/forms';
	import Flash from '#lib/housekeeping/Flash.svelte';
	import PageHead from '#lib/housekeeping/PageHead.svelte';
	import Panel from '#lib/housekeeping/Panel.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import { allowedRanks, changedPermissions, holds, sectionsOpen, startRank } from '#lib/permissionGrid.ts';
	import type { ActionData, PageData } from './$types';

	/** Every website permission against every rank: a permission is held from the rank picked in its row up. */
	let { data, form }: { data: PageData; form: ActionData } = $props();
	const t = useTranslator();
	const errors = $derived<Record<string, string>>(form && 'errors' in form ? (form.errors as Record<string, string>) : {});
	const keep = () => async ({ update }: { update: (options?: { reset?: boolean }) => Promise<void> }) => update({ reset: false });

	const saved = $derived(Object.fromEntries(data.permissions.map((p) => [p.key, p.minRank])));
	// The grid's own state, so the preview follows every click before it is saved.
	let edited = $state<Record<string, string | null>>({});
	let previewRank = $state(0);
	$effect.pre(() => {
		edited = { ...saved };
		if (!data.ranks.some((r) => r.id === previewRank)) previewRank = data.actor.rank;
	});

	const rankIds = $derived(data.ranks.map((r) => r.id));
	const allowed = $derived(Object.fromEntries(data.permissions.map((p) => [p.key, allowedRanks(p.key, p.minRank, rankIds, data.actor)])));
	const changed = $derived(changedPermissions(saved, edited));
	const groups = $derived([
		{ title: t()('Housekeeping'), rows: data.permissions.filter((p) => p.key.startsWith('housekeeping')) },
		{ title: t()('Website'), rows: data.permissions.filter((p) => !p.key.startsWith('housekeeping')) }
	]);
	const open = $derived(sectionsOpen(edited, data.sections, previewRank));
	const openBefore = $derived(sectionsOpen(saved, data.sections, previewRank));
	const label = (section: string) => section.charAt(0).toUpperCase() + section.slice(1).replace(/-/g, ' ');
</script>

<PageHead title={t()('Permissions')} subtitle={t()('Who may do what on the website. A permission is held by the rank picked in its row and every rank above it.')} />

<Panel title={t()('What a rank sees in the housekeeping')} subtitle={t()('Follows the grid below as you change it, before saving.')}>
	<nav class="hk-tabs mb-3" aria-label={t()('Rank')}>
		{#each data.ranks as rank (rank.id)}
			<button type="button" class="hk-tab" aria-current={rank.id === previewRank ? 'page' : undefined} onclick={() => (previewRank = rank.id)}>{rank.name}</button>
		{/each}
	</nav>
	{#if open.length === 0}
		<p class="hk-muted">{t()('This rank cannot enter the housekeeping.')}</p>
	{:else}
		<p class="hk-muted mb-2 text-sm">{t()(':count sections', { count: open.length })}</p>
		<ul class="flex flex-wrap gap-1.5">
			{#each open as section (section)}<li class={['hk-badge', !openBefore.includes(section) && 'hk-new']}>{label(section)}</li>{/each}
			{#each openBefore.filter((s) => !open.includes(s)) as section (section)}<li class="hk-badge hk-gone">{label(section)}</li>{/each}
		</ul>
	{/if}
</Panel>

<form method="POST" {@attach enhance(keep)}>
	<Panel title={t()('Permissions by rank')} subtitle={changed.length ? t()(':count changes not saved yet.', { count: changed.length }) : t()('Pick the lowest rank that holds each permission. Greyed ranks are beyond what you may give.')} flush>
		<Flash success={form && 'success' in form ? form.success : null} error={Object.keys(errors).length ? t()('Nothing was saved; see the marked rows.') : null} />
		<div class="hk-table-wrap">
			<table class="hk-table hk-grid">
				<thead>
					<tr>
						<th>{t()('Permission')}</th>
						{#each data.ranks as rank (rank.id)}<th class="text-center" title={t()(':n players', { n: rank.players })}>{rank.name}<span class="hk-muted block text-xs font-normal">#{rank.id}</span></th>{/each}
					</tr>
				</thead>
				{#each groups as group (group.title)}
					<tbody>
						<tr><th colspan={data.ranks.length + 1} class="hk-group">{group.title}</th></tr>
						{#each group.rows as permission (permission.key)}
							{const start = $derived(startRank(edited[permission.key]))}
							<tr class={[changed.includes(permission.key) && 'hk-changed']}>
								<td>
									<span class="hk-settings-key">{permission.key}</span>
									{#if permission.description}<span class="hk-help block">{permission.description}</span>{/if}
									{#if start === null}<span class="hk-help block">{t()('Held by nobody')}</span>{/if}
									{#if errors[permission.key]}<p class="hk-error">{errors[permission.key]}</p>{/if}
								</td>
								{#each data.ranks as rank (rank.id)}
									{const can = $derived(allowed[permission.key]?.includes(rank.id))}
									<td class={['text-center', holds(edited[permission.key], rank.id) && 'hk-holds']}>
										<input
											type="radio"
											name={`permission:${permission.key}`}
											value={String(rank.id)}
											class="hk-check"
											checked={start === rank.id}
											disabled={!can}
											aria-label={t()(':permission from :rank up', { permission: permission.key, rank: rank.name })}
											onchange={() => (edited[permission.key] = String(rank.id))}
										/>
									</td>
								{/each}
							</tr>
						{/each}
					</tbody>
				{/each}
			</table>
		</div>
		{#snippet footer()}
			<button type="button" class="hk-btn" disabled={changed.length === 0} onclick={() => (edited = { ...saved })}>{t()('Undo changes')}</button>
			<button class="hk-btn hk-btn-primary" disabled={changed.length === 0}>{t()('Save permissions')}</button>
		{/snippet}
	</Panel>
</form>

<style>
	.hk-grid td.hk-holds {
		background: var(--hk-accent-soft);
	}
	.hk-grid tr.hk-changed td:first-child {
		box-shadow: inset 3px 0 0 var(--hk-accent);
	}
	.hk-grid .hk-group {
		text-align: left;
		font-size: 0.75rem;
		text-transform: uppercase;
		letter-spacing: 0.05em;
	}
	.hk-new {
		outline: 2px solid var(--hk-accent);
	}
	.hk-gone {
		text-decoration: line-through;
		opacity: 0.6;
	}
</style>
