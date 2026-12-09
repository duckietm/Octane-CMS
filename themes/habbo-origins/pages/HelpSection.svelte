<script lang="ts">
	import Crumbs from '../components/help/Crumbs.svelte';
	import HelpSide from '../components/help/HelpSide.svelte';
	import type { HelpSectionData } from '#lib/theme.ts';

	/** habbo-origins' help section: its articles in one Origins box. */
	let { data }: { data: HelpSectionData } = $props();
</script>

<svelte:head><title>{data.section.name} - {data.site.hotelName}</title></svelte:head>

<div class="ho-community ho-split">
	<div class="ho-split-main">
		<Crumbs crumbs={[{ label: data.section.name }]} />
		<section class="ho-panel">
			<h1 class="ho-panel-title">{data.section.name}</h1>
			<div class="ho-panel-body">
				<ul class="ho-help-list">
					{#each data.section.articles as article (article.id)}
						<li><a href={`/help-center/articles/${article.slug}`}>{article.title}</a></li>
					{/each}
				</ul>
			</div>
		</section>
	</div>
	<HelpSide loggedIn={!!data.user} />
</div>
