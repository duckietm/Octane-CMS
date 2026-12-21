<script lang="ts">
	import BanAppeal from '#lib/components/BanAppeal.svelte';
	import { formatDay } from '#lib/datetime.ts';
	import PrimaryButton from '#theme/components/form/PrimaryButton.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { BannedData } from '#lib/theme.ts';

	let { data }: { data: BannedData } = $props();
	const t = useTranslator();
	const expires = $derived(data.ban ? formatDay(new Date(data.ban.expires * 1000), data.locale) : '');
</script>

<svelte:head><title>{t()('Banned')} - {data.site.hotelName}</title></svelte:head>

<div class="col-span-12 flex justify-center dark:text-gray-100">
	<div class="space-y-4 lg:w-1/2">
		<div class="w-full rounded-md bg-red-500 p-2 text-center text-white">{t()('It seems like you are banned off :hotel', { hotel: data.site.hotelName })}</div>
		<div class="rounded-md bg-white p-2 shadow-sm dark:bg-gray-800">
			<div class="flex justify-between">
				<div class="flex flex-col px-1">
					{#if data.ban}
						<div class="max-w-[380px]">
							<p><strong>{t()('Ban type:')}</strong> {data.ban.type}</p>
							<p><strong>{t()('Ban reason:')}</strong> {data.ban.reason}</p>
							<p><strong>{t()('Ban expiration:')}</strong> {expires}</p>
						</div>
					{/if}
					<div class="mt-4 max-w-[380px]">
						<p class="mb-4">{t()('If you believe this is a mistake, please reach out to one of our staff members through our Discord server!')}</p>
						{#if data.site.discord}
							<a href={data.site.discord} target="_blank" rel="noopener"><PrimaryButton type="button">{t()('Join discord')}</PrimaryButton></a>
						{/if}
						<p class="mt-3 text-sm"><a href="/help-center" class="hover:underline">{t()('Help center')}</a></p>
						<BanAppeal
							{data}
							class="mt-6"
							fieldClass="rounded border border-gray-200 p-2 text-sm dark:border-gray-600 dark:bg-gray-700"
							buttonClass="rounded border-2 border-yellow-400 bg-[var(--atom-accent,#eeb425)] px-6 py-2 font-semibold text-white hover:bg-[var(--atom-accent-dark,#d49f1c)] disabled:opacity-60"
						/>
					</div>
				</div>
				<div class="mr-8 hidden items-center lg:flex"><img src="/assets/images/angry_frank.png" alt="" /></div>
			</div>
		</div>
	</div>
</div>
