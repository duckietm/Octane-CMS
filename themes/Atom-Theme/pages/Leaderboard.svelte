<script lang="ts">
	import ContentCard from '#theme/components/ContentCard.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { LeaderboardData } from '#lib/theme.ts';

	let { data }: { data: LeaderboardData } = $props();
	const t = useTranslator();
	const boards = [
		['credits', 'Most credits', 'nav-credit-icon'],
		['duckets', 'Most duckets', 'nav-ducket-icon'],
		['diamonds', 'Most diamonds', 'nav-diamond-icon'],
		['mostOnline', 'Most online time', 'hotel-icon'],
		['respectsReceived', 'Most respects', 'friends-icon'],
		['achievementScores', 'Highest achievement score', 'lighthouse-icon']
	] as const;
	const trophy = ['bg-yellow-400 text-yellow-900', 'bg-gray-300 text-gray-700', 'bg-amber-600 text-white'];
	const value = (key: string, amount: number) => (key === 'mostOnline' ? `${Math.floor(amount / 3600).toLocaleString(data.locale)} ${t()('hours')}` : amount.toLocaleString(data.locale));
</script>

<svelte:head><title>{t()('Leaderboards')} - {data.site.hotelName}</title></svelte:head>

{#each boards as [key, title, icon] (key)}
	<div class="col-span-12 md:col-span-6 lg:col-span-4">
		<ContentCard {icon} title={t()(title)}>
			<ol class="flex flex-col gap-2">
				{#each data.boards[key] ?? [] as entry, index (entry.user.username)}
					<li class="flex items-center gap-3 rounded bg-gray-50 p-2 dark:bg-gray-900 dark:text-gray-200">
						<span class={['flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold', index < 3 ? trophy[index] : 'bg-gray-200 dark:bg-gray-700']}>{index + 1}</span>
						<img src={`${data.site.avatarImager}${entry.user.look}&headonly=1&size=s`} alt="" class="h-8 w-8" />
						<a href={`/home/${encodeURIComponent(entry.user.username)}`} class="min-w-0 flex-1 truncate font-semibold hover:underline">{entry.user.username}</a>
						<span class="text-sm text-gray-500">{value(key, entry.value)}</span>
					</li>
				{:else}
					<li class="text-gray-500">{t()('There is currently nothing to show here')}</li>
				{/each}
			</ol>
		</ContentCard>
	</div>
{/each}
