<script lang="ts">
	import ContentCard from '#theme/components/ContentCard.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { RulesData } from '#lib/theme.ts';

	let { data }: { data: RulesData } = $props();
	const t = useTranslator();
</script>

<svelte:head><title>{t()('Rules')} - {data.site.hotelName}</title></svelte:head>

<div class="col-span-12 flex flex-col gap-4">
	<ContentCard icon="rules-icon" title={t()(':hotel rules', { hotel: data.site.hotelName })} subtitle={t()('Please follow these rules, so everyone can have a good time.')}>
		{#if data.categories.length === 0}<p class="text-gray-500">{t()('There is currently nothing to show here')}</p>{/if}
	</ContentCard>

	{#each data.categories as category (category.id)}
		<section class="rounded-lg bg-white p-4 shadow-sm [overflow-wrap:anywhere] dark:bg-gray-800 dark:text-gray-200">
			<div class="mb-3 flex items-center gap-3">
				{#if category.badge}<img src={`${data.site.badgesPath}${category.badge}.gif`} alt="" />{/if}
				<div class="min-w-0">
					<h2 class="text-lg font-semibold">{category.name}</h2>
					<p class="text-sm text-gray-500">{category.description}</p>
				</div>
			</div>
			<ol class="flex flex-col gap-2">
				{#each category.rules as rule (rule.id)}
					<li class="flex gap-3"><span class="shrink-0 font-semibold text-[var(--atom-accent,#eeb425)]">{rule.paragraph}</span><span class="min-w-0 whitespace-pre-line">{rule.rule}</span></li>
				{/each}
			</ol>
		</section>
	{/each}
</div>
