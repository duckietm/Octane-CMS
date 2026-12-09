<script lang="ts">
	import { useTranslator } from '#lib/i18n.ts';

	/**
	 * A news category as the website shows it: the coloured badge (themes that use the colour), the news page's category strip
	 * with this one chosen, the line under an article, the description shown when it is chosen and its address.
	 */
	let { values }: { values: Record<string, string> } = $props();
	const t = useTranslator();
	const name = $derived(values.name || '…');
	const today = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date());
</script>

<div class="hk-cat-preview">
	<span class="hk-kind hk-cat-preview-badge" style:--hk-kind={values.color || '#4da3ff'}>{name}</span>
	<p class="hk-cat-preview-strip"><span>{t()('Everything')}</span><b>{name}</b></p>
	<p class="hk-cat-preview-info">{today}<span aria-hidden="true">|</span><u>{name}</u></p>
	{#if values.description}<p class="hk-cat-preview-desc">{values.description}</p>{/if}
	<p class="hk-cat-preview-url hk-mono">/community/articles?category={values.slug || '…'}</p>
</div>
