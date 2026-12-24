<script lang="ts">
	import { enhance } from '$app/forms';
	import Empty from '#lib/housekeeping/Empty.svelte';
	import Flash from '#lib/housekeeping/Flash.svelte';
	import Icon from '#lib/housekeeping/Icon.svelte';
	import PageHead from '#lib/housekeeping/PageHead.svelte';
	import Panel from '#lib/housekeeping/Panel.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { ActionData, PageData } from './$types';

	/** The help center's sections and articles, in the order the site shows them. */
	let { data, form }: { data: PageData; form: ActionData } = $props();
	const t = useTranslator();
	const keep = () => async ({ update }: { update: (options?: { reset?: boolean }) => Promise<void> }) => update({ reset: false });
	const confirmed = (question: string) => ({ cancel }: { cancel: () => void }) => {
		if (!confirm(question)) cancel();
		return keep();
	};
</script>

<PageHead title={t()('Help articles')} subtitle={t()('The help center\'s knowledge base: sections of articles, each in every language of the site. A language left empty shows the English text.')}>
	{#snippet actions()}
		<a href="/help-center" class="hk-btn" target="_blank" rel="noopener">{t()('View on the site')}</a>
		<a href="/housekeeping/community/help-articles/sections/new" class="hk-btn">{t()('New section')}</a>
		<a href="/housekeeping/community/help-articles/new" class="hk-btn hk-btn-primary">{t()('New article')}</a>
	{/snippet}
</PageHead>

<Flash success={form && 'success' in form ? form.success : null} error={form && 'error' in form ? form.error : null} />

{#if !data.enabled}
	<div class="hk-alert hk-alert-info" role="status">
		<span>{t()('The help articles are switched off for the theme in use (:theme): the help center shows the ticket boxes instead.', { theme: data.theme })} <a href={`/housekeeping/themes?theme=${encodeURIComponent(data.theme)}`} class="font-semibold underline">{t()('Switch it on in Theme settings')}</a></span>
	</div>
{/if}

{#if data.sections.length === 0}
	<Panel title={t()('Sections')}>
		<Empty text={t()('No sections yet. Add one with "New section", or put the starter articles back.')} />
		<form method="POST" action="?/restore" {@attach enhance(keep)} class="mt-3"><button class="hk-btn">{t()('Put the starter articles back')}</button></form>
	</Panel>
{/if}

{#each data.sections as section, sectionIndex (section.id)}
	<Panel title={section.name} subtitle={section.missing.length ? `${t()('No name in')}: ${section.missing.join(', ')}` : ''} flush>
		{#snippet actions()}
			<form method="POST" action="?/move" {@attach enhance(keep)} class="inline"><input type="hidden" name="kind" value="section" /><input type="hidden" name="id" value={section.id} /><input type="hidden" name="by" value="up" /><button class="hk-btn hk-btn-ghost hk-btn-sm" disabled={sectionIndex === 0} aria-label={t()('Move up')}>↑</button></form>
			<form method="POST" action="?/move" {@attach enhance(keep)} class="inline"><input type="hidden" name="kind" value="section" /><input type="hidden" name="id" value={section.id} /><input type="hidden" name="by" value="down" /><button class="hk-btn hk-btn-ghost hk-btn-sm" disabled={sectionIndex === data.sections.length - 1} aria-label={t()('Move down')}>↓</button></form>
			<a href={`/housekeeping/community/help-articles/sections/${section.id}`} class="hk-btn hk-btn-sm">{t()('Edit section')}</a>
			<a href={`/housekeeping/community/help-articles/new?section=${section.id}`} class="hk-btn hk-btn-sm">+ {t()('Article')}</a>
			<form method="POST" action="?/deleteSection" {@attach enhance(confirmed(t()('Remove this section and all its articles?')))} class="inline"><input type="hidden" name="id" value={section.id} /><button class="hk-btn hk-btn-ghost hk-btn-sm hk-danger-text">{t()('Remove')}</button></form>
		{/snippet}
		{#if section.articles.length === 0}
			<Empty text={t()('No articles in this section yet.')} />
		{:else}
			<div class="hk-table-wrap">
				<table class="hk-table">
					<thead>
						<tr>
							<th>{t()('Title')}</th>
							<th>{t()('Languages')}</th>
							<th>{t()('Published')}</th>
							<th class="hk-actions"><span class="sr-only">{t()('Actions')}</span></th>
						</tr>
					</thead>
					<tbody>
						{#each section.articles as article, index (article.id)}
							<tr>
								<td><a href={`/housekeeping/community/help-articles/${article.id}`} class="hk-row-link">{article.title}</a></td>
								<td>
									{#if article.missing.length === 0}<span class="hk-badge hk-badge-green hk-lang-all">{t()('All')}</span>{:else}<span class="hk-badge hk-lang-missing" title={article.missing.join(', ')}>{t()('English shown for')}: {article.missing.join(', ')}</span>{/if}
								</td>
								<td>
									<form method="POST" action="?/publish" {@attach enhance(keep)} class="inline">
										<input type="hidden" name="id" value={article.id} /><input type="hidden" name="published" value={article.published ? '0' : '1'} />
										<button class={['hk-badge', article.published ? 'hk-badge-green hk-published' : 'hk-unpublished']} title={article.published ? t()('Hide') : t()('Publish')}>{article.published ? t()('Yes') : t()('Hidden')}</button>
									</form>
								</td>
								<td class="hk-actions">
									<form method="POST" action="?/move" {@attach enhance(keep)} class="inline"><input type="hidden" name="kind" value="article" /><input type="hidden" name="id" value={article.id} /><input type="hidden" name="by" value="up" /><button class="hk-btn hk-btn-ghost hk-btn-sm" disabled={index === 0} aria-label={t()('Move up')}>↑</button></form>
									<form method="POST" action="?/move" {@attach enhance(keep)} class="inline"><input type="hidden" name="kind" value="article" /><input type="hidden" name="id" value={article.id} /><input type="hidden" name="by" value="down" /><button class="hk-btn hk-btn-ghost hk-btn-sm" disabled={index === section.articles.length - 1} aria-label={t()('Move down')}>↓</button></form>
									<a href={`/housekeeping/community/help-articles/${article.id}`} class="hk-btn hk-btn-ghost hk-btn-sm"><Icon name="chevron" class="h-4 w-4" />{t()('Edit')}</a>
									<form method="POST" action="?/deleteArticle" {@attach enhance(confirmed(t()('Remove this article in every language?')))} class="inline"><input type="hidden" name="id" value={article.id} /><button class="hk-btn hk-btn-ghost hk-btn-sm hk-danger-text">{t()('Remove')}</button></form>
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{/if}
	</Panel>
{/each}

<p class="hk-help">{t()('Links in the starter articles go to this website\'s own pages (Submit a request, My requests, the rules, settings, the shop...). ":hotel" in any text becomes the hotel\'s name.')}</p>
