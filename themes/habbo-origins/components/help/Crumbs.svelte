<script lang="ts">
	import { useTranslator } from '#lib/i18n.ts';

	/** The help center's breadcrumbs, over the page title: Help center › … */
	let { crumbs }: { crumbs: { label: string; href?: string }[] } = $props();
	const t = useTranslator();
</script>

<nav class="ho-help-crumbs" aria-label={t()('Help center')}>
	<a href="/help-center">{t()('Help center')}</a>
	{#each crumbs as crumb, index (index)}
		<span aria-hidden="true">›</span>{#if crumb.href}<a href={crumb.href}>{crumb.label}</a>{:else}<span aria-current="page">{crumb.label}</span>{/if}
	{/each}
</nav>
