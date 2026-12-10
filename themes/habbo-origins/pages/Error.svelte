<script lang="ts">
	import Panel from '../components/Panel.svelte';
	import { errorText } from '#lib/errorPage.ts';
	import { useTranslator } from '#lib/i18n.ts';

	/**
	 * habbo-origins' error page: an Origins box with the status as a big red number on the paper, the hotel guide beside
	 * it (with her luggage when a page is gone, the warning sign when something broke), and the green way back.
	 * `bare` (housekeeping, game): on the striped page colour without the site's layout.
	 */
	let { status, message, hotel, bare = false }: { status: number; message: string; hotel: string; bare?: boolean } = $props();
	const translate = useTranslator();
	const t = $derived(translate());
	const text = $derived(errorText(status, message));
	const picture = $derived(text.kind === 'missing' ? '/themes/habbo-origins/guide-luggage.png' : text.kind === 'broken' ? '/themes/habbo-origins/warning.png' : '/themes/habbo-origins/guide-hello.png');
</script>

<svelte:head><title>{t(text.heading)}{hotel ? ` - ${hotel}` : ''}</title></svelte:head>

<div class={['ho-error', bare && 'ho ho-error-bare']}>
	<Panel title={t(text.heading)} heading="h1">
		<div class="ho-error-body">
			<img src={picture} alt="" class="ho-error-image" />
			<div class="ho-error-text">
				<p class="ho-error-code" aria-label={`${t('Error')} ${status}`}>{status}</p>
				{#if text.detail}<p class="ho-error-detail">{t(text.detail)}</p>{/if}
				<p>{t(text.line)}</p>
				<div class="ho-error-actions">
					{#if text.kind === 'broken'}<button type="button" class="ho-button" onclick={() => location.reload()}>{t('Try again')}</button>{/if}
					<a href="/" class="ho-button ho-button-green">{t('Back to the front page')}</a>
					<a href="/help-center" class="ho-button">{t('Help center')}</a>
				</div>
			</div>
		</div>
	</Panel>
</div>
