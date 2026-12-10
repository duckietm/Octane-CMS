<script lang="ts">
	import { useTranslator } from '#lib/i18n.ts';

	/** The search box of the help articles (GET /help-center/search?query=). */
	let { query = '' }: { query?: string } = $props();
	const t = useTranslator();
</script>

<form action="/help-center/search" method="GET" role="search" class="flex gap-2">
	<input type="search" name="query" value={query} maxlength="100" placeholder={t()('Search')} aria-label={t()('Search')} class="min-w-0 flex-1 rounded border-4 border-gray-200 px-3 py-2 dark:border-gray-700 dark:bg-gray-900" />
	<button class="rounded bg-[var(--atom-accent,#eeb425)] px-4 font-semibold text-white hover:bg-[var(--atom-accent-dark,#d49f1c)]">{t()('Search')}</button>
</form>
