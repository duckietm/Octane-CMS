<script lang="ts">
	import { useTranslator } from '#lib/i18n.ts';
	import type { RareValueData } from '#lib/theme.ts';

	/** One rare in the 2010 frame: the rare and its values in a box on the left, who owns it in a box on the right. */
	let { data }: { data: RareValueData } = $props();
	const translate = useTranslator();
	const t = $derived(translate());
	const currencyName = $derived(t(data.value.currencyType.charAt(0).toUpperCase() + data.value.currencyType.slice(1)));
</script>

<svelte:head><title>{data.value.name} - {data.site.hotelName}</title></svelte:head>

<div class="classic-settings classic-rare">
	<div class="classic-settings-main">
		<section class="classic-box classic-box-orange">
			<h1 class="classic-box-title">{data.value.name}</h1>
			<div class="classic-box-body classic-rare-detail">
				<span class="classic-rare-icon classic-rare-icon-big"><img src={data.value.icon} alt="" /></span>
				<dl class="classic-rare-values">
					{#if data.value.creditValue}
						<div><dt><img src="/assets/images/icons/currency/credits.png" alt="" />{t('Credits')}</dt><dd>{data.value.creditValue}</dd></div>
					{/if}
					{#if data.value.currencyValue}
						<div><dt><img src={`/assets/images/icons/currency/${data.value.currencyType}.png`} alt="" />{currencyName}</dt><dd>{data.value.currencyValue}</dd></div>
					{/if}
				</dl>
				<a href="/values" class="classic-rare-back">&laquo; {t('All values')}</a>
			</div>
		</section>
	</div>

	<div class="classic-settings-main">
		<section class="classic-box">
			<h2 class="classic-box-title">{t('Who owns it')}</h2>
			<div class="classic-box-body">
				<p class="classic-settings-lead">{t(':count players own this rare', { count: data.holders.length })}</p>
				{#if data.holders.length}
					<ul class="classic-rare-holders">
						{#each data.holders as holder (holder.username)}
							<li>
								<img src={`${data.site.avatarImager}${holder.look}&headonly=1&size=s`} alt="" />
								<a href={`/home/${encodeURIComponent(holder.username)}`}>{holder.username}</a>
								<span class="classic-date">x{holder.count}</span>
							</li>
						{/each}
					</ul>
				{:else}
					<p class="classic-empty">{t('Nobody owns this rare yet')}</p>
				{/if}
			</div>
		</section>
	</div>
</div>
