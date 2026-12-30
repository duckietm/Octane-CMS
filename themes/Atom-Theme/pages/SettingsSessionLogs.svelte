<script lang="ts">
	import { formatDateTime } from '#lib/datetime.ts';
	import { enhance } from '$app/forms';
	import Notice from '#theme/components/Notice.svelte';
	import SettingsMenu from '#theme/components/SettingsMenu.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { SettingsSessionLogsData, SettingsSessionLogsForm } from '#lib/theme.ts';

	let { data, form }: { data: SettingsSessionLogsData; form: SettingsSessionLogsForm } = $props();
	const t = useTranslator();
	const when = (seconds: number) => formatDateTime(new Date(seconds * 1000), data.locale);
</script>

<svelte:head><title>{t()('Session logs')} - {data.site.hotelName}</title></svelte:head>

<SettingsMenu />

<section class="col-span-12 rounded-lg bg-white p-6 shadow-sm md:col-span-9 dark:bg-gray-900 dark:text-gray-200">
	<h1 class="mb-4 text-xl font-semibold">{t()('Session logs')}</h1>
	<Notice success={form?.success ?? null} />

	<div class="mt-2 overflow-x-auto">
		<table class="w-full min-w-[29rem] text-left text-sm">
			<thead class="text-gray-500">
				<tr class="[&>th]:pr-2"><th class="py-2">{t()('IP address')}</th><th>{t()('Browser')}</th><th>{t()('Signed in')}</th><th>{t()('Last activity')}</th></tr>
			</thead>
			<tbody>
				{#each data.sessions as session, index (index)}
					<tr class="border-t dark:border-gray-800 [&>td]:pr-2">
						<td class="py-2 font-mono whitespace-nowrap">{session.ip}{#if session.current} <span class="ml-1 rounded bg-green-600 px-1 text-xs text-white">{t()('This device')}</span>{/if}</td>
						<td class="max-w-[7rem] truncate lg:max-w-[280px]" title={session.userAgent}>{session.userAgent}</td>
						<td class="whitespace-nowrap">{when(session.createdAt)}</td>
						<td class="whitespace-nowrap">{when(session.lastActivity)}</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>

	<form method="POST" action="?/endOthers" {@attach enhance()} class="mt-4">
		<button class="rounded border-2 border-red-500 bg-red-600 px-6 py-2 font-semibold text-white hover:bg-red-700">{t()('Sign out everywhere else')}</button>
	</form>
</section>
