<script lang="ts">
	import { useTranslator } from '#lib/i18n.ts';

	/** The line under the header on every inner help page: the breadcrumbs, and the search box on the right. */
	let { crumbs, query = '' }: { crumbs: { label: string; href?: string }[]; query?: string } = $props();
	const t = useTranslator();
</script>

<div class="zd-sub-nav">
	<ol class="zd-breadcrumbs">
		<li><a href="/help-center">{t()('Help center')}</a></li>
		{#each crumbs as crumb, index (index)}
			<li>{#if crumb.href}<a href={crumb.href}>{crumb.label}</a>{:else}{crumb.label}{/if}</li>
		{/each}
	</ol>
	<form role="search" class="zd-search" action="/help-center/search" method="GET">
		<input type="search" name="query" value={query} maxlength="100" placeholder={t()('Search')} aria-label={t()('Search')} />
		<input type="submit" value={t()('Search')} />
	</form>
</div>
