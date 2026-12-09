<script lang="ts">
	import { page } from '$app/state';
	import Icon from '#lib/housekeeping/Icon.svelte';
	import PageHead from '#lib/housekeeping/PageHead.svelte';
	import { errorText } from '#lib/errorPage.ts';
	import { useTranslator } from '#lib/i18n.ts';

	/**
	 * An error inside the housekeeping (a player or entry that is gone, a page that failed): shown in the housekeeping's
	 * own layout, so the menu stays, with a line for staff on where to look and the way back.
	 */
	const t = useTranslator();
	const text = $derived(errorText(page.status, page.error?.message ?? ''));
	const LINES: Record<string, string> = {
		missing: 'This housekeeping page or entry does not exist (any more).',
		denied: 'Your rank may not use this part of the housekeeping.',
		broken: 'The page could not be shown. The server log says why: often a table the emulator has not made yet.',
		other: 'The page could not be shown. Please try again in a moment.'
	};
</script>

<PageHead title={t()(text.heading)} subtitle={`${t()('Error')} ${page.status}`}>
	{#snippet actions()}<a href="/housekeeping" class="hk-btn"><Icon name="back" />{t()('Dashboard')}</a>{/snippet}
</PageHead>

<section class={['hk-card hk-error-page', `hk-error-is-${text.kind}`]}>
	<div class="hk-error-box">
		<span class="hk-error-code" aria-hidden="true">{page.status}</span>
		<div class="hk-error-text">
			{#if text.detail}<p class="hk-error-detail">{t()(text.detail)}</p>{/if}
			<p>{t()(LINES[text.kind])}</p>
			<div class="hk-error-actions">
				{#if text.kind !== 'missing'}<button type="button" class="hk-btn hk-btn-primary" onclick={() => location.reload()}>{t()('Try again')}</button>{/if}
				<button type="button" class="hk-btn" onclick={() => history.back()}>{t()('Go back')}</button>
				<a href="/housekeeping" class="hk-btn">{t()('Dashboard')}</a>
			</div>
		</div>
	</div>
</section>
