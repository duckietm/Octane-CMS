<script lang="ts">
	import { enhance } from '$app/forms';
	import Empty from '#lib/housekeeping/Empty.svelte';
	import Flash from '#lib/housekeeping/Flash.svelte';
	import Icon from '#lib/housekeeping/Icon.svelte';
	import PageHead from '#lib/housekeeping/PageHead.svelte';
	import Pager from '#lib/housekeeping/Pager.svelte';
	import Panel from '#lib/housekeeping/Panel.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { ActionData, PageData } from './$types';

	let { data, form }: { data: PageData; form: ActionData } = $props();
	const t = useTranslator();
	/** Settings grouped by the first part of their key (hotel.*, wired.*, camera.*). */
	const groups = $derived.by(() => {
		const map = new Map<string, NonNullable<PageData['settings']>>();
		for (const setting of data.settings ?? []) {
			const group = setting.key.split('.')[0] || '-';
			map.set(group, [...(map.get(group) ?? []), setting]);
		}
		return [...map.entries()];
	});
	const keep = () => async ({ update }: { update: (options?: { reset?: boolean }) => Promise<void> }) => update({ reset: false });
</script>

<PageHead title={t()('Emulator')} subtitle={t()('The hotel settings and texts of the emulator; a save reloads them in the hotel.')}>
	{#snippet actions()}
		<nav class="hk-tabs" aria-label={t()('Emulator')}>
			<a href="?tab=settings" class="hk-tab" aria-current={data.tab === 'settings' ? 'page' : undefined}>{t()('Settings')}</a>
			<a href="?tab=texts" class="hk-tab" aria-current={data.tab === 'texts' ? 'page' : undefined}>{t()('Texts')}</a>
		</nav>
		<a href="/housekeeping/emulator/calendar" class="hk-btn">{t()('Campaign calendar')}</a>
	{/snippet}
</PageHead>
<Flash success={form && 'success' in form ? form.success : null} />

<form method="POST" action={`?/${data.tab}`} {@attach enhance(keep)}>
	<Panel title={data.tab === 'settings' ? t()('Emulator settings') : t()('Emulator texts')} flush>
		{#snippet actions()}
			<div class="hk-toolbar">
				<label class="hk-search"><Icon name="search" /><input form="emulator-search" name="q" value={data.search} placeholder={t()('Search keys and values')} aria-label={t()('Search')} class="hk-input" /></label>
				<button form="emulator-search" class="hk-btn">{t()('Search')}</button>
			</div>
		{/snippet}
		{#if data.settings}
			{#each groups as [group, settings] (group)}
				<details class="hk-group" open={groups.length <= 3 || !!data.search}>
					<summary class="hk-settings-group">{group} <span class="hk-badge ml-2">{settings.length}</span></summary>
					{#each settings as setting (setting.key)}
						<div class="hk-settings-row">
							<label for={`e-${setting.key}`}><span class="hk-settings-key">{setting.key}</span>{#if setting.comment}<span class="hk-help block">{setting.comment}</span>{/if}</label>
							{#if setting.locked}
								<input id={`e-${setting.key}`} value={setting.value} readonly disabled title={t()('Only the owner can change this setting.')} class="hk-input hk-mono opacity-60" />
							{:else}
								<input id={`e-${setting.key}`} name={`value:${setting.key}`} value={setting.value} maxlength="512" class="hk-input hk-mono" />
							{/if}
						</div>
					{/each}
				</details>
			{:else}
				<Empty text={t()('Nothing found.')} />
			{/each}
			{#if data.settings.length === 2000}<p class="hk-help px-5 py-3">{t()('Only the first 2000 are shown; search to narrow them down.')}</p>{/if}
		{:else if data.texts}
			{#each data.texts.rows as text (text.key)}
				<div class="hk-settings-row">
					<label for={`e-${text.key}`} class="hk-settings-key break-all">{text.key}</label>
					<textarea id={`e-${text.key}`} name={`value:${text.key}`} rows={text.value.length > 90 ? 3 : 1} maxlength="4096" class="hk-input min-h-0!">{text.value}</textarea>
				</div>
			{:else}
				<Empty text={t()('Nothing found.')} />
			{/each}
			<Pager page={data.page} more={data.texts.more} />
		{/if}
		{#snippet footer()}<span class="hk-help mr-auto self-center">{t()('Only changed values are saved.')}</span><button class="hk-btn hk-btn-primary">{t()('Save')}</button>{/snippet}
	</Panel>
</form>
<form id="emulator-search" method="GET" class="hidden"><input type="hidden" name="tab" value={data.tab} /></form>
