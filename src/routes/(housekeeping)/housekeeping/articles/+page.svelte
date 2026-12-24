<script lang="ts">
	import { formatDay } from '#lib/datetime.ts';
	import { enhance } from '$app/forms';
	import Empty from '#lib/housekeeping/Empty.svelte';
	import Icon from '#lib/housekeeping/Icon.svelte';
	import PageHead from '#lib/housekeeping/PageHead.svelte';
	import Panel from '#lib/housekeeping/Panel.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();
	const t = useTranslator();
</script>

<PageHead title={t()('News')} subtitle={t()('Articles on the website; a hidden article stays here and can be shown again.')}>
	{#snippet actions()}<a href="/housekeeping/articles/new" class="hk-btn hk-btn-primary"><Icon name="plus" />{t()('Write an article')}</a>{/snippet}
</PageHead>

<Panel title={t()('Articles')} flush>
	{#if data.articles.length === 0}
		<Empty text={t()('No articles yet.')} />
	{:else}
		<div class="hk-table-wrap">
			<table class="hk-table">
				<thead><tr><th>{t()('Title')}</th><th>{t()('Author')}</th><th>{t()('Date')}</th><th>{t()('Status')}</th><th class="hk-actions"></th></tr></thead>
				<tbody>
					{#each data.articles as article (article.id)}
						<tr class={article.deleted ? 'hk-dim' : ''}>
							<td><a href={`/housekeeping/articles/${article.id}`} class="hk-row-link">{article.title}</a></td>
							<td>{article.author ?? '–'}</td>
							<td class="whitespace-nowrap">{article.createdAt ? formatDay(new Date(article.createdAt), data.locale) : ''}</td>
							<td><span class={['hk-badge', article.deleted ? '' : 'hk-badge-green']}>{article.deleted ? t()('Hidden') : t()('Live')}</span></td>
							<td class="hk-actions">
								<a href={`/housekeeping/articles/${article.id}`} class="hk-btn hk-btn-ghost hk-btn-sm">{t()('Edit')}</a>
								<form method="POST" action="?/toggle" {@attach enhance()} class="inline">
									<input type="hidden" name="id" value={article.id} /><input type="hidden" name="hide" value={article.deleted ? '0' : '1'} />
									<button class="hk-btn hk-btn-ghost hk-btn-sm">{article.deleted ? t()('Show again') : t()('Hide')}</button>
								</form>
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{/if}
</Panel>
