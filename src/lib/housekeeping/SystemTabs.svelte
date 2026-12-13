<script lang="ts">
	import { page } from '$app/state';
	import { useTranslator } from '#lib/i18n.ts';

	/** System's two pages: the status of each part, and the error log. */
	const t = useTranslator();
	const TABS = [
		{ href: '/housekeeping/system', label: 'Status' },
		{ href: '/housekeeping/system/errors', label: 'Errors' }
	];
</script>

<nav class="hk-tabs mb-4" aria-label={t()('System')}>
	{#each TABS as tab (tab.href)}
		<a href={tab.href} class="hk-tab" aria-current={page.url.pathname === tab.href ? 'page' : undefined}>{t()(tab.label)}</a>
	{/each}
</nav>
