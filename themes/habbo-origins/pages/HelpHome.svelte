<script lang="ts">
	import { useTranslator } from '#lib/i18n.ts';
	import type { HelpHomeData } from '#lib/theme.ts';

	/** The help center's front page, as on the Origins help site: welcome line, search banner, every section. */
	let { data }: { data: HelpHomeData } = $props();
	const t = useTranslator();
	const banner = $derived(data.themeSettings['habbo-origins']?.help_banner);
</script>

<svelte:head><title>{t()(':hotel Help Center', { hotel: data.site.hotelName })}</title></svelte:head>

<section class="zd-welcome-text">
	<p><strong>{t()('Welcome to the :hotel Help Tool!', { hotel: data.site.hotelName })}</strong></p>
</section>

<section class="zd-hero" style:background-image={banner ? `url("${banner}")` : undefined}>
	<form role="search" class="zd-search" action="/help-center/search" method="GET">
		<input type="search" name="query" maxlength="100" placeholder={t()('Search')} aria-label={t()('Search')} />
		<input type="submit" value={t()('Search')} />
	</form>
</section>

<section class="zd-knowledge-base zd-container">
	<div class="zd-section-tree">
		{#each data.sections as section (section.id)}
			<section class="zd-tree-section">
				<h3><a href={`/help-center/sections/${section.slug}`}>{section.name}</a></h3>
				<ul class="zd-article-list">
					{#each section.articles as article (article.id)}
						<li><a href={`/help-center/articles/${article.slug}`}>{article.title}</a></li>
					{/each}
				</ul>
				{#if section.count > section.articles.length}
					<a href={`/help-center/sections/${section.slug}`} class="zd-see-all">{t()('See all :count articles', { count: section.count })}</a>
				{/if}
			</section>
		{:else}
			<p class="zd-empty">{t()('There is currently nothing to show here')}</p>
		{/each}
	</div>
</section>
