<script lang="ts">
	import HelpSide from '../components/help/HelpSide.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { HelpHomeData } from '#lib/theme.ts';

	/** habbo-origins' help center: a steel welcome box with the search, then every section as an Origins box. */
	let { data }: { data: HelpHomeData } = $props();
	const t = useTranslator();
	const banner = $derived(data.themeSettings['habbo-origins']?.help_banner);
</script>

<svelte:head><title>{t()(':hotel Help Center', { hotel: data.site.hotelName })}</title></svelte:head>

<div class="ho-community ho-split">
	<div class="ho-split-main">
		<section class={['ho-help-hero ho-frame', banner && 'has-banner']} style:background-image={banner ? `linear-gradient(rgb(11 61 72 / 0.55), rgb(11 61 72 / 0.75)), url("${banner}")` : undefined}>
			<h1>{t()('Welcome to the :hotel Help Tool!', { hotel: data.site.hotelName })}</h1>
			<form role="search" action="/help-center/search" method="GET" class="ho-help-search">
				<input type="search" name="query" maxlength="100" class="ho-field" placeholder={t()('Search')} aria-label={t()('Search')} />
				<button class="ho-button ho-button-green">{t()('Search')}</button>
			</form>
		</section>

		{#if data.sections.length}
			<div class="ho-help-sections">
				{#each data.sections as section (section.id)}
					<section class="ho-panel">
						<h2 class="ho-panel-title"><a href={`/help-center/sections/${section.slug}`}>{section.name}</a></h2>
						<div class="ho-panel-body">
							<ul class="ho-help-list">
								{#each section.articles as article (article.id)}
									<li><a href={`/help-center/articles/${article.slug}`}>{article.title}</a></li>
								{/each}
							</ul>
							{#if section.count > section.articles.length}
								<a href={`/help-center/sections/${section.slug}`} class="ho-help-side-link">{t()('See all :count articles', { count: section.count })} »</a>
							{/if}
						</div>
					</section>
				{/each}
			</div>
		{:else}
			<p class="ho-shop-empty">{t()('There is currently nothing to show here')}</p>
		{/if}
	</div>
	<HelpSide loggedIn={!!data.user} search={false} />
</div>
