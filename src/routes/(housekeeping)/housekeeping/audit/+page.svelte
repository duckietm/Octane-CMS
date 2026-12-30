<script lang="ts">
	import { formatDateTime } from '#lib/datetime.ts';
	import { targetLink } from '#lib/housekeeping/auditLinks.ts';
	import Empty from '#lib/housekeeping/Empty.svelte';
	import Icon from '#lib/housekeeping/Icon.svelte';
	import PageHead from '#lib/housekeeping/PageHead.svelte';
	import Panel from '#lib/housekeeping/Panel.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();
	const t = useTranslator();
	const filtered = $derived(Object.values(data.filter).some((value) => value !== ''));

	/** A link to this log with the current filter, one field changed (and back to the first page). */
	const withFilter = (change: Partial<typeof data.filter>, page = 1) => {
		const params = new URLSearchParams(Object.entries({ ...data.filter, ...change }).filter(([, value]) => value !== ''));
		if (page > 1) params.set('page', String(page));
		const query = params.toString();
		return query ? `?${query}` : '?';
	};
</script>

<PageHead title={t()('Housekeeping log')} subtitle={t()('Every change made in the housekeeping, newest first.')} />

<form method="GET" class="hk-card mb-4 flex flex-wrap items-end gap-3 p-4" role="search" aria-label={t()('Filter the log')}>
	<label class="flex min-w-40 flex-1 flex-col gap-1 text-sm">
		<span class="hk-label">{t()('Who')}</span>
		<select name="who" class="hk-input">
			<option value="">{t()('Everyone')}</option>
			{#each data.choices.people as person (person)}<option value={person} selected={data.filter.who === person}>{person}</option>{/each}
		</select>
	</label>
	<label class="flex min-w-56 flex-[2] flex-col gap-1 text-sm">
		<span class="hk-label">{t()('What')}</span>
		<select name="action" class="hk-input">
			<option value="">{t()('Every action')}</option>
			{#each data.choices.kinds as group (group.kind)}
				<optgroup label={group.kind}>
					<option value={`${group.kind}.*`} selected={data.filter.action === `${group.kind}.*`}>{group.kind}.* ({t()('all')})</option>
					{#each group.actions as action (action)}<option value={action} selected={data.filter.action === action}>{action}</option>{/each}
				</optgroup>
			{/each}
		</select>
	</label>
	<label class="flex min-w-32 flex-1 flex-col gap-1 text-sm">
		<span class="hk-label">{t()('On')}</span>
		<input name="target" value={data.filter.target} class="hk-input" placeholder={t()('Id, e.g. a player\'s')} />
	</label>
	<label class="flex min-w-32 flex-1 flex-col gap-1 text-sm">
		<span class="hk-label">{t()('From')}</span>
		<input type="date" name="from" value={data.filter.from} class="hk-input" />
	</label>
	<label class="flex min-w-32 flex-1 flex-col gap-1 text-sm">
		<span class="hk-label">{t()('To')}</span>
		<input type="date" name="to" value={data.filter.to} class="hk-input" />
	</label>
	<div class="flex gap-2">
		<button class="hk-btn hk-btn-primary"><Icon name="search" />{t()('Filter')}</button>
		{#if filtered}<a href="?" class="hk-btn hk-btn-ghost">{t()('Clear')}</a>{/if}
	</div>
</form>

<Panel title={t()('Changes')} flush>
	{#if data.entries.length === 0}
		<Empty text={filtered ? t()('Nothing matches this filter.') : t()('Nothing changed yet.')} />
	{:else}
		<div class="hk-table-wrap">
			<table class="hk-table">
				<thead><tr><th>{t()('When')}</th><th>{t()('Who')}</th><th>{t()('What')}</th><th>{t()('On')}</th><th>{t()('Details')}</th><th>IP</th></tr></thead>
				<tbody>
					{#each data.entries as entry (entry.id)}
						{const link = $derived(targetLink(entry.action, entry.target))}
						<tr>
							<td class="hk-top whitespace-nowrap">{formatDateTime(new Date(entry.created_at), data.locale)}</td>
							<td class="hk-top font-semibold whitespace-nowrap">
								<a href={withFilter({ who: entry.username })} title={t()('Only this staff member')}>{entry.username}</a>
								<a href={`/housekeeping/users/${entry.user_id}`} class="hk-muted ml-1 text-xs" aria-label={t()('Player page')} title={t()('Player page')}>↗</a>
							</td>
							<td class="hk-top"><a href={withFilter({ action: entry.action })} class="hk-badge hk-badge-blue hk-mono" title={t()('Only this action')}>{entry.action}</a></td>
							<td class="hk-top min-w-40 max-w-56 break-all">
								{#if entry.target}
									<a href={withFilter({ target: entry.target })} title={t()('Only this target')}>{entry.target}</a>
									{#if link}<a href={link} class="hk-muted ml-1 text-xs" aria-label={t()('Open')} title={t()('Open')}>↗</a>{/if}
								{/if}
							</td>
							<td class="hk-top hk-mono hk-muted min-w-64 max-w-md text-xs break-all">{entry.details ?? ''}</td>
							<td class="hk-top hk-mono">{entry.ip_address ?? ''}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{/if}
	{#if data.page > 1 || data.more}
		<div class="hk-pager">
			{#if data.page > 1}<a href={withFilter({}, data.page - 1)} class="hk-btn hk-btn-sm">&larr; {t()('Newer')}</a>{:else}<span></span>{/if}
			<span>{t()('Page :n', { n: data.page })}</span>
			{#if data.more}<a href={withFilter({}, data.page + 1)} class="hk-btn hk-btn-sm">{t()('Older')} &rarr;</a>{:else}<span></span>{/if}
		</div>
	{/if}
</Panel>
