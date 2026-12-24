<script lang="ts">
	import { enhance } from '$app/forms';
	import Flash from '#lib/housekeeping/Flash.svelte';
	import Icon from '#lib/housekeeping/Icon.svelte';
	import PageHead from '#lib/housekeeping/PageHead.svelte';
	import Panel from '#lib/housekeeping/Panel.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { ActionData, PageData } from './$types';

	/** A section of help articles: its name in every language and its place in the list. */
	let { data, form }: { data: PageData; form: ActionData } = $props();
	const t = useTranslator();
	const errors = $derived<Record<string, string>>(form?.errors ?? {});
	const source = $derived(form?.values ?? data.section);
</script>

<PageHead title={source.id === null ? t()('New section') : (data.section.names.en ?? t()('Section'))} subtitle={t()('A heading on the help center\'s front page, with its articles under it.')}>
	{#snippet actions()}<a href="/housekeeping/community/help-articles" class="hk-btn"><Icon name="back" />{t()('Help articles')}</a>{/snippet}
</PageHead>

<Flash success={data.saved ? t()('The section was saved.') : null} error={Object.keys(errors).length ? t()('Some values were not saved; see below.') : null} />

<form method="POST" {@attach enhance(() => async ({ update }) => update({ reset: false }))}>
	<Panel title={t()('Name per language')} subtitle={t()('English is required. A language left empty shows the English name.')}>
		<div class="hk-form-grid">
			<div class="grid gap-4 sm:grid-cols-2">
				{#each data.locales as locale (locale)}
					<label class="hk-field">
						<span class="hk-label hk-mono">{locale.toUpperCase()}{locale === 'en' ? ' *' : ''}</span>
						<input name={`name_${locale}`} value={source.names[locale] ?? ''} maxlength="120" required={locale === 'en'} class="hk-input" />
						{#if errors[`name_${locale}`]}<span class="hk-error">{errors[`name_${locale}`]}</span>{/if}
					</label>
				{/each}
			</div>
			<label class="hk-field sm:max-w-xs">
				<span class="hk-label">{t()('Position')}</span>
				<input type="number" name="position" value={source.position} min="0" max="100000" class="hk-input" />
				<span class="hk-help">{t()('Lower numbers come first. The arrows in the list change this too.')}</span>
			</label>
		</div>
		{#snippet footer()}
			<a href="/housekeeping/community/help-articles" class="hk-btn">{t()('Cancel')}</a>
			<button class="hk-btn hk-btn-primary">{t()('Save section')}</button>
		{/snippet}
	</Panel>
</form>
