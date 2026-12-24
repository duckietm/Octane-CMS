<script lang="ts">
	import { enhance } from '$app/forms';
	import Empty from '#lib/housekeeping/Empty.svelte';
	import Flash from '#lib/housekeeping/Flash.svelte';
	import Icon from '#lib/housekeeping/Icon.svelte';
	import PageHead from '#lib/housekeeping/PageHead.svelte';
	import Panel from '#lib/housekeeping/Panel.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import { releaseStatus } from '#lib/changelog.ts';
	import type { ActionData, PageData } from './$types';

	/** The changelog's releases, newest first: open one to edit it and its changes. */
	let { data, form }: { data: PageData; form: ActionData } = $props();
	const t = useTranslator();
</script>

<PageHead title={t()('Changelog')} subtitle={t()('The releases on /changelog: what changed on the website, by version. Drafts stay hidden until they are published.')}>
	{#snippet actions()}
		<a href="/changelog" class="hk-btn" target="_blank" rel="noopener">{t()('View on the site')}</a>
		<a href="/housekeeping/community/changelog/new" class="hk-btn hk-btn-primary">{t()('New release')}</a>
	{/snippet}
</PageHead>

<Flash success={form && 'success' in form ? form.success : null} error={form && 'error' in form ? form.error : null} />

{#if !data.enabled}
	<div class="hk-alert hk-alert-info" role="status">
		<span>{t()('The changelog is switched off for the theme in use (:theme): players cannot open /changelog.', { theme: data.theme })} <a href={`/housekeeping/themes?theme=${encodeURIComponent(data.theme)}`} class="font-semibold underline">{t()('Switch it on in Theme settings')}</a></span>
	</div>
{/if}

{#if data.old}
	<Panel title={t()('Import from the old site')} subtitle={t()('The old site\'s changelog was found in the database. Its versions and changes can be copied here; versions you already have are skipped.')}>
		<div class="flex flex-wrap items-center justify-between gap-3">
			<p class="hk-help">
				<span class="hk-mono">{data.old.versions}</span>: {data.old.versionCount} {t()('versions')}{#if data.old.entries} · <span class="hk-mono">{data.old.entries}</span>: {data.old.entryCount} {t()('changes')}{:else} · {t()('no table with their changes was found')}{/if}
			</p>
			<form method="POST" action="?/import" {@attach enhance(({ cancel }) => { if (!confirm(t()('Copy the old changelog here?'))) cancel(); })}>
				<button class="hk-btn hk-btn-primary">{t()('Import')}</button>
			</form>
		</div>
	</Panel>
{/if}

<Panel title={t()('Releases')} flush>
	{#if data.releases.length === 0}
		<Empty text={t()('No releases yet. Add the first one with "New release".')} />
	{:else}
		<div class="hk-table-wrap">
			<table class="hk-table">
				<thead>
					<tr>
						<th>{t()('Version')}</th>
						<th>{t()('Title')}</th>
						<th>{t()('Area')}</th>
						<th>{t()('Status')}</th>
						<th>{t()('Date')}</th>
						<th>{t()('Changes')}</th>
						<th>{t()('Published')}</th>
						<th class="hk-actions"><span class="sr-only">{t()('Actions')}</span></th>
					</tr>
				</thead>
				<tbody>
					{#each data.releases as release (release.id)}
						<tr>
							<td><a href={`/housekeeping/community/changelog/${release.id}`} class="hk-row-link hk-mono">{release.version}</a></td>
							<td>{release.title}</td>
							<td>{release.area}</td>
							<td><span class="hk-badge hk-release-status" data-status={release.status}>{releaseStatus(release.status, t()).label}</span></td>
							<td class="hk-mono">{release.released_on}</td>
							<td>{release.entries}</td>
							<td><span class={['hk-badge', release.published ? 'hk-badge-green hk-yes' : 'hk-no']}>{release.published ? t()('Yes') : t()('Draft')}</span></td>
							<td class="hk-actions">
								<a href={`/housekeeping/community/changelog/${release.id}`} class="hk-btn hk-btn-ghost hk-btn-sm"><Icon name="chevron" class="h-4 w-4" />{t()('Edit')}</a>
								<form method="POST" action="?/delete" class="inline" {@attach enhance(({ cancel }) => { if (!confirm(t()('Remove this release and its changes?'))) cancel(); })}>
									<input type="hidden" name="id" value={release.id} />
									<button class="hk-btn hk-btn-ghost hk-btn-sm hk-danger-text">{t()('Remove')}</button>
								</form>
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{/if}
</Panel>
