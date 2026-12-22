<script lang="ts">
	import { useTranslator } from '#lib/i18n.ts';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();
	const translate = useTranslator();
	const t = $derived(translate());
</script>

<svelte:head>
	<title>{t('Livecam')}</title>
</svelte:head>

{#if data.livecamUrl}
	<iframe class="livecam-frame" title={t('Livecam')} src={data.livecamUrl} allow="fullscreen"></iframe>
{:else}
	<div class="livecam-off">
		<p>{data.busy ? t('Too many requests. Please wait a minute and try again.') : t('The livecam is off right now. Check back soon!')}</p>
		<a href="/game/livecam">{t('Try again')}</a>
	</div>
{/if}

<style>
	/* Both cover the whole frame: the theme's own page background stays behind them. */
	.livecam-frame {
		position: fixed;
		inset: 0;
		width: 100%;
		height: 100%;
		border: 0;
		background: #0b1622;
	}

	.livecam-off {
		position: fixed;
		inset: 0;
		display: flex;
		flex-direction: column;
		gap: 14px;
		box-sizing: border-box;
		align-items: center;
		justify-content: center;
		padding: 16px;
		background: #0b1622;
		color: #fff;
		font-family: Ubuntu, sans-serif;
		font-size: 14px;
		text-align: center;
	}

	.livecam-off p {
		margin: 0;
	}

	.livecam-off a {
		display: inline-flex;
		align-items: center;
		min-height: 44px;
		padding: 0 20px;
		border: 2px solid #fff;
		border-radius: 8px;
		color: #fff;
		font-weight: 700;
		text-decoration: none;
	}
</style>
