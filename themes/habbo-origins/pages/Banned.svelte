<script lang="ts">
	import BanAppeal from '#lib/components/BanAppeal.svelte';
	import Panel from '../components/Panel.svelte';
	import { formatDay } from '#lib/datetime.ts';
	import { useTranslator } from '#lib/i18n.ts';
	import type { BannedData } from '#lib/theme.ts';

	/** habbo-origins' ban page: an Origins box with the warning sign, why and until when, and where to ask about it. */
	let { data }: { data: BannedData } = $props();
	const translate = useTranslator();
	const t = $derived(translate());
	const expires = $derived(data.ban ? formatDay(new Date(data.ban.expires * 1000), data.locale) : '');
</script>

<svelte:head><title>{t('Banned')} - {data.site.hotelName}</title></svelte:head>

<div class="ho-error">
	<Panel title={t('Banned')} heading="h1">
		<div class="ho-error-body">
			<img src="/themes/habbo-origins/warning.png" alt="" class="ho-error-image" />
			<div class="ho-error-text">
				<p class="ho-notice ho-notice-error">{t('It seems like you are banned off :hotel', { hotel: data.site.hotelName })}</p>
				{#if data.ban}
					<dl class="ho-ban-facts">
						<dt>{t('Ban type:')}</dt><dd>{data.ban.type}</dd>
						<dt>{t('Ban reason:')}</dt><dd>{data.ban.reason}</dd>
						<dt>{t('Ban expiration:')}</dt><dd>{expires}</dd>
					</dl>
				{/if}
				<p>{t('If you believe this is a mistake, please reach out to one of our staff members through our Discord server!')}</p>
				<div class="ho-error-actions">
					{#if data.site.discord}<a href={data.site.discord} target="_blank" rel="noopener" class="ho-button ho-button-green">{t('Join discord')}</a>{/if}
					<a href="/help-center" class="ho-button">{t('Help center')}</a>
				</div>
				<BanAppeal {data} fieldClass="ho-input" buttonClass="ho-button ho-button-green" />
			</div>
		</div>
	</Panel>
</div>
