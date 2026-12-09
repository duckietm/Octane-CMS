<script lang="ts">
	import SubNav from '../components/help/SubNav.svelte';
	import type { HelpSectionData } from '#lib/theme.ts';

	let { data }: { data: HelpSectionData } = $props();
</script>

<svelte:head><title>{data.section.name} – {data.site.hotelName}</title></svelte:head>

<div class="zd-container zd-section">
	<SubNav crumbs={[{ label: data.section.name }]} />
	<header class="zd-page-header"><h1>{data.section.name}</h1></header>
	<ul class="zd-article-list">
		{#each data.section.articles as article (article.id)}
			<li><a href={`/help-center/articles/${article.slug}`}>{article.title}</a></li>
		{/each}
	</ul>
</div>
