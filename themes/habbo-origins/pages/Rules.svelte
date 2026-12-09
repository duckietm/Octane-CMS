<script lang="ts">
	import Fallback from '../../Atom-Theme/pages/Rules.svelte';
	import SubNav from '../components/help/SubNav.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import { helpArticlesOn, type RulesData } from '#lib/theme.ts';

	let { data }: { data: RulesData } = $props();
	const t = useTranslator();
	const title = $derived(t()(':hotel rules', { hotel: data.site.hotelName }));
</script>

<svelte:head>{#if helpArticlesOn(data.themeSettings)}<title>{title} – {data.site.hotelName}</title>{/if}</svelte:head>

{#if helpArticlesOn(data.themeSettings)}
	<div class="zd-container">
		<SubNav crumbs={[{ label: title }]} />
		<header class="zd-page-header"><h1>{title}</h1></header>
		<p class="zd-page-header-description">{t()('Please follow these rules, so everyone can have a good time.')}</p>
		{#each data.categories as category (category.id)}
			<section class="zd-rules-category">
				<header>
					{#if category.badge}<img src={`${data.site.badgesPath}${category.badge}.gif`} alt="" />{/if}
					<div><h2>{category.name}</h2>{#if category.description}<p class="zd-empty" style="margin:0">{category.description}</p>{/if}</div>
				</header>
				<ol>
					{#each category.rules as rule (rule.id)}<li><b>{rule.paragraph}</b><span style="white-space: pre-line">{rule.rule}</span></li>{/each}
				</ol>
			</section>
		{:else}
			<p class="zd-empty">{t()('There is currently nothing to show here')}</p>
		{/each}
	</div>
{:else}
	<Fallback {data} />
{/if}
