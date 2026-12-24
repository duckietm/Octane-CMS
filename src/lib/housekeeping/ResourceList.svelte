<script lang="ts">
	import { formatDateTime } from '#lib/datetime.ts';
	import { enhance } from '$app/forms';
	import Empty from './Empty.svelte';
	import Flash from './Flash.svelte';
	import Icon from './Icon.svelte';
	import PageHead from './PageHead.svelte';
	import Panel from './Panel.svelte';
	import { useTranslator } from '#lib/i18n.ts';

	type Cell = string | number | boolean | null;

	interface Props {
		data: {
			resource: { key: string; title: string; singular: string; section: string };
			columns: { name: string; label: string; type: string; options: { value: string; label: string; color?: string }[] | null }[];
			rows: Record<string, Cell>[];
			locale: string;
			generate?: number | null;
			duplicate?: boolean;
		};
		form: { success?: string; error?: string; generated?: string[] } | null;
	}

	let { data, form }: Props = $props();
	const t = useTranslator();
	const base = $derived(`/housekeeping/${data.resource.section}/${data.resource.key}`);

	const show = (column: Props['data']['columns'][number], value: Cell): string => {
		if (value === null || value === undefined || value === '') return '-';
		if (column.type === 'checkbox') return value === 1 || value === true ? '✔' : '–';
		if (column.options) return column.options.find((option) => option.value === String(value))?.label ?? String(value);
		if (column.type === 'datetime') return formatDateTime(new Date(String(value)), data.locale);
		return String(value).length > 80 ? `${String(value).slice(0, 80)}...` : String(value);
	};
</script>

<PageHead title={t()(data.resource.title)} subtitle={data.rows.length === 1 ? t()('1 entry') : t()(':n entries', { n: data.rows.length })}>
	{#snippet actions()}<a href={`${base}/new`} class="hk-btn hk-btn-primary"><Icon name="plus" />{t()('Add')}</a>{/snippet}
</PageHead>
<Flash success={form?.success ?? null} error={form?.error ?? null} />

{#if data.generate}
	<Panel title={t()('Generate')}>
		<form method="POST" action="?/generate" {@attach enhance()} class="flex flex-wrap items-end gap-3">
			<label class="hk-field">
				<span class="hk-label">{t()('How many?')}</span>
				<input name="count" type="number" min="1" max={data.generate} value="10" required class="hk-input w-28" />
			</label>
			<button class="hk-btn hk-btn-primary"><Icon name="plus" />{t()('Generate')}</button>
		</form>
		{#if form?.generated?.length}
			<label class="hk-field mt-4">
				<span class="hk-label">{t()('New codes (copy them now)')}</span>
				<textarea readonly rows={Math.min(10, form.generated.length)} class="hk-input hk-mono" onfocus={(event) => event.currentTarget.select()}>{form.generated.join('\n')}</textarea>
			</label>
		{/if}
	</Panel>
{/if}

<Panel title={t()(data.resource.title)} flush>
	{#if data.rows.length === 0}
		<Empty text={t()('Nothing here yet.')} />
	{:else}
		<div class="hk-table-wrap">
			<table class="hk-table">
				<thead><tr>{#each data.columns as column (column.name)}<th>{t()(column.label)}</th>{/each}<th class="hk-actions"><span class="sr-only">{t()('Actions')}</span></th></tr></thead>
				<tbody>
					{#each data.rows as row (row.id)}
						<tr>
							{#each data.columns as column, index (column.name)}
								<td>
									{#if index === 0}<a href={`${base}/${row.id}`} class="hk-row-link">{show(column, row[column.name])}</a>
									{:else if column.type === 'checkbox'}<span class={['hk-badge', row[column.name] === 1 || row[column.name] === true ? 'hk-badge-green hk-yes' : 'hk-no']}>{row[column.name] === 1 || row[column.name] === true ? t()('Yes') : t()('No')}</span>
									{:else if column.options?.find((option) => option.value === String(row[column.name]))?.color}
										{const option = $derived(column.options.find((option) => option.value === String(row[column.name])))}
										<span class="hk-kind" style:--hk-kind={option?.color}>{t()(option?.label ?? '')}</span>
									{:else if column.type === 'color' && row[column.name]}<span class="inline-flex items-center gap-2"><span class="inline-block h-4 w-4 rounded" style:background-color={String(row[column.name])}></span><span class="hk-mono">{row[column.name]}</span></span>
									{:else}{show(column, row[column.name])}{/if}
								</td>
							{/each}
							<td class="hk-actions">
								<a href={`${base}/${row.id}`} class="hk-btn hk-btn-ghost hk-btn-sm">{t()('Edit')}</a>
								{#if data.duplicate}
									<form method="POST" action="?/duplicate" class="inline" {@attach enhance()}>
										<input type="hidden" name="id" value={row.id} />
										<button class="hk-btn hk-btn-ghost hk-btn-sm" title={t()('Make a copy and edit it')}>{t()('Duplicate')}</button>
									</form>
								{/if}
								<form method="POST" action="?/delete" class="inline" {@attach enhance(({ cancel }) => { if (!confirm(t()('Remove this?'))) cancel(); })}>
									<input type="hidden" name="id" value={row.id} />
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
