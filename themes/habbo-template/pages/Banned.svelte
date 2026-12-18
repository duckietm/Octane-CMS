<script lang="ts">
	import BanAppeal from '#lib/components/BanAppeal.svelte';
	import { formatDay } from '#lib/datetime.ts';
	import { useTranslator } from '#lib/i18n.ts';
	import type { BannedData } from '#lib/theme.ts';

	/** The ban: why and until when, and where to ask about it (Discord, help center). */
	let { data }: { data: BannedData } = $props();
	const t = useTranslator();
	const expires = $derived(data.ban ? formatDay(new Date(data.ban.expires * 1000), data.locale) : '');
</script>

<svelte:head><title>{t()('Banned')} - {data.site.hotelName}</title></svelte:head>

<section class="hb-ban col-span-12">
	<h1 class="hb-title hb-condensed">{t()('Banned')}</h1>
	<p class="hb-notice hb-notice-bad" role="alert">{t()('It seems like you are banned off :hotel', { hotel: data.site.hotelName })}</p>

	<div class="hb-ban-box">
		<div class="hb-ban-text">
			{#if data.ban}
				<dl class="hb-ban-facts">
					<div><dt>{t()('Ban type:')}</dt> <dd>{data.ban.type}</dd></div>
					<div><dt>{t()('Ban reason:')}</dt> <dd>{data.ban.reason}</dd></div>
					<div><dt>{t()('Ban expiration:')}</dt> <dd>{expires}</dd></div>
				</dl>
			{/if}
			<p>{t()('If you believe this is a mistake, please reach out to one of our staff members through our Discord server!')}</p>
			{#if data.site.discord}
				<a href={data.site.discord} target="_blank" rel="noopener" class="hb-btn hb-btn-blue">{t()('Join discord')}</a>
			{/if}
			<p><a href="/help-center" class="hb-ban-link">{t()('Help center')}</a></p>
			<BanAppeal {data} fieldClass="hb-input h-auto! py-2" buttonClass="hb-btn hb-btn-green" />
		</div>
		<img src="/assets/images/angry_frank.png" alt="" class="hb-ban-frank" />
	</div>
</section>

<style>
	.hb-ban {
		justify-self: center;
		width: 100%;
		max-width: 720px;
		min-width: 0;
	}

	.hb-ban .hb-notice {
		margin: 18px 0 0;
	}

	.hb-ban-box {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 24px;
		margin-top: 18px;
		padding: 20px 22px 24px;
		background: var(--hb-box);
		color: #e6f1fb;
		box-shadow: 0 3px 0 rgb(0 0 0 / 0.2);
	}

	.hb-ban-text {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 14px;
		min-width: 0;
		line-height: 1.5;
	}

	.hb-ban-facts {
		display: flex;
		flex-direction: column;
		gap: 6px;
		width: 100%;
		padding: 12px 14px;
		background: rgb(0 0 0 / 0.18);
		overflow-wrap: anywhere;
	}

	.hb-ban-facts dt {
		display: inline;
		font-weight: 700;
		color: #fff;
	}

	.hb-ban-facts dd {
		display: inline;
	}

	.hb-ban-link {
		font-size: 14px;
		font-weight: 700;
		color: var(--hb-link);
	}

	.hb-ban-link:hover {
		text-decoration: underline;
	}

	.hb-ban-frank {
		flex: none;
		image-rendering: pixelated;
	}

	@media (max-width: 640px) {
		.hb-ban-box {
			padding: 16px;
		}

		.hb-ban-frank {
			display: none;
		}
	}
</style>
