<script lang="ts">
	import { imageError } from '#lib/imageError.ts';
	import Crumbs from '../components/help/Crumbs.svelte';
	import HelpSide from '../components/help/HelpSide.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { RulesData } from '#lib/theme.ts';

	/** habbo-origins' rules: every category as an Origins box with its badge, the rules numbered inside. */
	let { data }: { data: RulesData } = $props();
	const t = useTranslator();
	const title = $derived(t()(':hotel rules', { hotel: data.site.hotelName }));
	/** A badge the CDN does not have is hidden. */
	const broken = (event: Event) => ((event.currentTarget as HTMLImageElement).style.display = 'none');
</script>

<svelte:head><title>{title} - {data.site.hotelName}</title></svelte:head>

<div class="ho-community ho-split">
	<div class="ho-split-main">
		<Crumbs crumbs={[{ label: t()('Rules') }]} />
		<h1 class="ho-title ho-title-big">{title}</h1>
		<p class="ho-lead">{t()('Please follow these rules, so everyone can have a good time.')}</p>
		{#each data.categories as category (category.id)}
			<section class="ho-panel">
				<h2 class="ho-panel-title ho-rules-head">
					{#if category.badge}<img src={`${data.site.badgesPath}${category.badge}.gif`} alt="" {@attach imageError(broken)} />{/if}{category.name}
				</h2>
				{#if category.description}<p class="ho-panel-sub">{category.description}</p>{/if}
				<div class="ho-panel-body">
					<ol class="ho-rules-list">
						{#each category.rules as rule (rule.id)}<li><b>{rule.paragraph}</b><span>{rule.rule}</span></li>{/each}
					</ol>
				</div>
			</section>
		{:else}
			<p class="ho-shop-empty">{t()('There is currently nothing to show here')}</p>
		{/each}
	</div>
	<HelpSide loggedIn={!!data.user} />
</div>
