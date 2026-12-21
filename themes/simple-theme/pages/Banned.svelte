<script lang="ts">
	import BanAppeal from '#lib/components/BanAppeal.svelte';
	import { formatDay } from '#lib/datetime.ts';
	import { useTranslator } from '#lib/i18n.ts';
	import type { BannedData } from '#lib/theme.ts';

	/** The ban in the 2010 frame: a box with a red title bar, why and until when, and where to ask about it. */
	let { data }: { data: BannedData } = $props();
	const t = useTranslator();
	const expires = $derived(data.ban ? formatDay(new Date(data.ban.expires * 1000), data.locale) : '');
</script>

<svelte:head><title>{t()('Banned')} - {data.site.hotelName}</title></svelte:head>

<div class="classic-banned">
	<section class="classic-box classic-box-red">
		<h1 class="classic-box-title">{t()('Banned')}</h1>
		<div class="classic-box-body classic-banned-body">
			<img src="/assets/images/angry_frank.png" alt="" class="classic-banned-frank" />
			<p class="classic-notice classic-notice-error">{t()('It seems like you are banned off :hotel', { hotel: data.site.hotelName })}</p>
			{#if data.ban}
				<dl class="classic-banned-facts">
					<dt>{t()('Ban type:')}</dt><dd>{data.ban.type}</dd>
					<dt>{t()('Ban reason:')}</dt><dd>{data.ban.reason}</dd>
					<dt>{t()('Ban expiration:')}</dt><dd>{expires}</dd>
				</dl>
			{/if}
			<p>{t()('If you believe this is a mistake, please reach out to one of our staff members through our Discord server!')}</p>
			<p class="classic-banned-links">
				{#if data.site.discord}<a href={data.site.discord} target="_blank" rel="noopener" class="classic-button">{t()('Join discord')}</a>{/if}
				<a href="/help-center">{t()('Help center')} &raquo;</a>
			</p>
			<BanAppeal {data} buttonClass="classic-button" />
		</div>
	</section>
</div>
