<script lang="ts">
	import { errorText } from '#lib/errorPage.ts';
	import { useTranslator } from '#lib/i18n.ts';

	/**
	 * The error page in the hotel box: the code big on the dark head, what happened in the blue body, and the way
	 * back as the theme's buttons. `bare`: without the site's layout (the box then sits on the page blue alone).
	 */
	let { status, message, hotel, bare = false }: { status: number; message: string; hotel: string; bare?: boolean } = $props();
	const t = useTranslator();
	const text = $derived(errorText(status, message));
</script>

<svelte:head><title>{t()(text.heading)}{hotel ? ` - ${hotel}` : ''}</title></svelte:head>

<div class={['hb-oops', bare && 'hb-oops-bare']}>
	<section class="hb-box hb-oops-box">
		<header class="hb-box-head hb-oops-head">
			<span class="hb-oops-code hb-condensed">{status}</span>
			<h1 class="hb-condensed">{t()(text.heading)}</h1>
		</header>
		<div class="hb-box-body hb-oops-body">
			{#if text.detail}<p class="hb-oops-detail">{t()(text.detail)}</p>{/if}
			<p>{t()(text.line)}</p>
			<div class="hb-oops-actions">
				{#if text.kind === 'broken'}<button type="button" class="hb-btn hb-btn-blue" onclick={() => location.reload()}>{t()('Try again')}</button>{/if}
				<a href="/" class="hb-btn hb-btn-green">{t()('Back to the front page')}</a>
				<a href="/help-center" class="hb-btn hb-btn-blue">{t()('Help center')}</a>
			</div>
		</div>
	</section>
</div>
