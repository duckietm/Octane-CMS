<script lang="ts">
	import { page as current } from '$app/state';
	import { useTranslator } from '#lib/i18n.ts';

	/** habbo-origins' page numbers (also for the pages it borrows from Atom-Theme): brown buttons around "2 / 5". */
	let { page, pages }: { page: number; pages: number } = $props();
	const translate = useTranslator();
	const t = $derived(translate());

	const href = (target: number) => {
		const url = new URL(current.url.href);
		url.searchParams.set('page', String(target));
		return `${url.pathname}${url.search}`;
	};
</script>

{#if pages > 1}
	<nav class="ho-pager" aria-label={t('Pages')}>
		{#if page > 1}<a class="ho-button" href={href(page - 1)} rel="prev">&laquo; {t('Previous')}</a>{/if}
		<span>{page} / {pages}</span>
		{#if page < pages}<a class="ho-button" href={href(page + 1)} rel="next">{t('Next')} &raquo;</a>{/if}
	</nav>
{/if}
