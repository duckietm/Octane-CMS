<script lang="ts">
	import { enhance } from '$app/forms';
	import Flash from '#lib/housekeeping/Flash.svelte';
	import Icon from '#lib/housekeeping/Icon.svelte';
	import PageHead from '#lib/housekeeping/PageHead.svelte';
	import Panel from '#lib/housekeeping/Panel.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { ActionData, PageData } from './$types';

	/** One help article: section, place, published, and its title and text (HTML) in every language. */
	let { data, form }: { data: PageData; form: ActionData } = $props();
	const t = useTranslator();
	const errors = $derived<Record<string, string>>(form?.errors ?? {});
	const source = $derived(form?.values ?? data.article);

	// Every language's texts, kept here so switching tabs keeps what was typed.
	let texts = $state<Record<string, { title: string; body: string }>>({});
	$effect(() => {
		texts = Object.fromEntries(data.locales.map((locale) => [locale, { title: source.texts[locale]?.title ?? '', body: source.texts[locale]?.body ?? '' }]));
	});
	let tab = $state('en');
	let preview = $state(false);
	const hasError = (locale: string) => !!(errors[`title_${locale}`] || errors[`body_${locale}`]);
	const filled = (locale: string) => !!(texts[locale]?.title && texts[locale]?.body);
</script>

<PageHead title={source.id === null ? t()('New article') : (data.article.texts.en?.title ?? t()('Article'))} subtitle={t()('A help article. Links can go to any page of this website, such as /help-center/tickets/create or /user/settings/password.')}>
	{#snippet actions()}
		{#if data.article.id}<a href={`/help-center/articles/${data.article.id}`} class="hk-btn" target="_blank" rel="noopener">{t()('View on the site')}</a>{/if}
		<a href="/housekeeping/community/help-articles" class="hk-btn"><Icon name="back" />{t()('Help articles')}</a>
	{/snippet}
</PageHead>

<Flash success={data.saved ? t()('The article was saved.') : null} error={Object.keys(errors).length ? t()('Some values were not saved; see below.') : null} />

<form method="POST" {@attach enhance(() => async ({ update }) => update({ reset: false }))}>
	<Panel title={t()('Article')}>
		<div class="hk-form-grid">
			<div class="grid gap-4 sm:grid-cols-3">
				<label class="hk-field">
					<span class="hk-label">{t()('Section')}</span>
					<select name="section_id" class="hk-input" required>
						{#each data.sections as section (section.id)}<option value={section.id} selected={section.id === source.sectionId}>{section.name}</option>{/each}
					</select>
					{#if errors.section_id}<span class="hk-error">{errors.section_id}</span>{/if}
				</label>
				<label class="hk-field">
					<span class="hk-label">{t()('Position')}</span>
					<input type="number" name="position" value={source.position} min="0" max="100000" class="hk-input" />
				</label>
				<label class="hk-check-row self-end"><input type="checkbox" name="published" checked={source.published} class="hk-check" /> {t()('Published (shown on the help center)')}</label>
			</div>
		</div>
	</Panel>

	<Panel title={t()('Title and text per language')} subtitle={t()('English is required. A language left empty shows the English text. ":hotel" becomes the hotel\'s name.')}>
		<div class="hk-tabs mb-3" role="tablist" aria-label={t()('Language')}>
			{#each data.locales as locale (locale)}
				<button type="button" role="tab" aria-selected={tab === locale} aria-current={tab === locale ? 'page' : undefined} class={['hk-tab hk-mono', hasError(locale) && 'hk-danger-text']} title={filled(locale) ? undefined : t()('Empty: the English text is shown')} onclick={() => (tab = locale)}>
					{locale.toUpperCase()}{filled(locale) ? '' : ' ·'}
				</button>
			{/each}
		</div>
		{#each data.locales as locale (locale)}
			<!-- Every language stays in the form (hidden ones too), so all are saved at once. -->
			<div class={['hk-form-grid', tab !== locale && 'hidden']}>
				{#if texts[locale]}
					<label class="hk-field">
						<span class="hk-label">{t()('Title')} ({locale.toUpperCase()}){locale === 'en' ? ' *' : ''}</span>
						<input name={`title_${locale}`} bind:value={texts[locale].title} maxlength="255" class="hk-input" />
						{#if errors[`title_${locale}`]}<span class="hk-error">{errors[`title_${locale}`]}</span>{/if}
					</label>
					<div class="hk-field">
						<div class="flex items-center justify-between">
							<label class="hk-label" for={`body_${locale}`}>{t()('Text (HTML)')}</label>
							<button type="button" class="hk-btn hk-btn-ghost hk-btn-sm" onclick={() => (preview = !preview)}>{preview ? t()('Edit') : t()('Preview')}</button>
						</div>
						<textarea id={`body_${locale}`} name={`body_${locale}`} bind:value={texts[locale].body} rows="16" class={['hk-input hk-mono', preview && 'hidden']}></textarea>
						{#if preview}
							<!-- The preview is the staff's own text in their own browser; the site cleans it when saved and shown. -->
							<div class="hk-article-preview">
								<p class="hk-article-preview-title">{texts[locale].title || texts.en?.title || ''}</p>
								<div class="hk-article-preview-body">{@html texts[locale].body}</div>
							</div>
						{/if}
						<span class="hk-help">{t()('Paragraphs (<p>), lists (<ul><li>), bold (<strong>), headings (<h2>), links (<a href="/shop">) and pictures (<img>) are kept; scripts are removed.')}</span>
						{#if errors[`body_${locale}`]}<span class="hk-error">{errors[`body_${locale}`]}</span>{/if}
					</div>
				{/if}
			</div>
		{/each}
		{#snippet footer()}
			<a href="/housekeeping/community/help-articles" class="hk-btn">{t()('Cancel')}</a>
			<button class="hk-btn hk-btn-primary">{t()('Save article')}</button>
		{/snippet}
	</Panel>
</form>
