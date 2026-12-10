<script lang="ts">
	import { errorText } from '#lib/errorPage.ts';
	import { useTranslator } from '#lib/i18n.ts';

	/** The error page (an unknown address, a missing page, a failure): what happened and the way back. `bare`: without the site's layout. */
	let { status, message, hotel, bare = false }: { status: number; message: string; hotel: string; bare?: boolean } = $props();
	const t = useTranslator();
	const text = $derived(errorText(status, message));
</script>

<svelte:head><title>{t()(text.heading)}{hotel ? ` - ${hotel}` : ''}</title></svelte:head>

<div class={['col-span-12 flex justify-center dark:text-gray-100', bare && 'min-h-screen items-center bg-gray-100 p-4 dark:bg-gray-900']}>
	<div class="w-full max-w-xl rounded-md bg-white p-6 text-center shadow-sm dark:bg-gray-800">
		<p class="text-5xl font-bold text-[var(--atom-accent,#eeb425)]">{status}</p>
		<h1 class="mt-2 text-xl font-semibold">{t()(text.heading)}</h1>
		{#if text.detail}<p class="mt-2 font-semibold">{t()(text.detail)}</p>{/if}
		<p class="mt-2 text-gray-600 dark:text-gray-300">{t()(text.line)}</p>
		<div class="mt-5 flex flex-wrap justify-center gap-2">
			{#if text.kind === 'broken'}<button type="button" class="rounded bg-[var(--atom-accent,#eeb425)] px-4 py-2 font-semibold text-white" onclick={() => location.reload()}>{t()('Try again')}</button>{/if}
			<a href="/" class="rounded bg-[var(--atom-accent,#eeb425)] px-4 py-2 font-semibold text-white hover:bg-[var(--atom-accent-dark,#d49f1c)]">{t()('Back to the front page')}</a>
			<a href="/help-center" class="rounded bg-gray-100 px-4 py-2 font-semibold hover:bg-gray-200 dark:bg-gray-700 dark:hover:bg-gray-600">{t()('Help center')}</a>
		</div>
	</div>
</div>
