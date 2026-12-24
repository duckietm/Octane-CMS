<script lang="ts">
	import { enhance } from '$app/forms';
	import { useTranslator } from '#lib/i18n.ts';

	interface Values {
		title: string;
		slug: string;
		short_story: string;
		full_story: string;
		can_comment: boolean;
		tags: number[];
		category_id: number | null;
	}

	let {
		values,
		errors = {},
		image = null,
		tags = [],
		categories = []
	}: { values: Values; errors?: Record<string, string>; image?: string | null; tags?: { id: number; name: string; color: string }[]; categories?: { value: string; label: string }[] } = $props();
	const t = useTranslator();
	let preview = $state(false);
	/** The body as the published article shows it (cleaned on the server), or null while it loads. */
	let cleaned = $state<string | null>(null);
	const showPreview = async () => {
		preview = !preview;
		if (!preview) return;
		cleaned = null;
		const response = await fetch('/housekeeping/articles/preview', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ html: body }) }).catch(() => null);
		cleaned = response?.ok ? ((await response.json()) as { html: string }).html : '';
	};
	let body = $state('');
	$effect(() => {
		body = values.full_story;
	});
</script>

<form method="POST" enctype="multipart/form-data" {@attach enhance(() => async ({ update }) => update({ reset: false }))} class="hk-card">
	<div class="hk-card-body hk-form-grid">
	<label class="hk-field">
		<span class="hk-label">{t()('Title')}</span>
		<input name="title" value={values.title} required maxlength="255" class="hk-input" />
		{#if errors.title}<span class="hk-error">{errors.title}</span>{/if}
	</label>
	<label class="hk-field">
		<span class="hk-label">{t()('Address')} <span class="hk-help font-normal">/community/article/...</span></span>
		<input name="slug" value={values.slug} placeholder={t()('Made from the title when empty')} maxlength="100" class="hk-input" />
		{#if errors.slug}<span class="hk-error">{errors.slug}</span>{/if}
	</label>
	<label class="hk-field">
		<span class="hk-label">{t()('Short story')}</span>
		<input name="short_story" value={values.short_story} required maxlength="255" class="hk-input" />
		{#if errors.short_story}<span class="hk-error">{errors.short_story}</span>{/if}
	</label>
	<div class="hk-field">
		<div class="flex items-center justify-between">
			<label for="full_story" class="hk-label">{t()('Article')} <span class="hk-help font-normal">HTML</span></label>
			<button type="button" class="hk-btn hk-btn-sm" onclick={showPreview}>{preview ? t()('Edit') : t()('Preview')}</button>
		</div>
		<textarea id="full_story" name="full_story" bind:value={body} rows="16" class={['hk-input hk-mono', preview && 'hidden']}></textarea>
		{#if preview}
			<!-- Preview only; the server cleans the HTML again when it is saved and when it is shown. -->
			<div class="prose max-w-none rounded-lg border p-4 dark:prose-invert" style="border-color: var(--hk-border)">{#if cleaned === null}…{:else}{@html cleaned}{/if}</div>
		{/if}
		{#if errors.full_story}<span class="hk-error">{errors.full_story}</span>{/if}
	</div>
	<label class="hk-field">
		<span class="hk-label">{t()('Image')} <span class="hk-help font-normal">PNG, JPEG, GIF, WebP, max 5 MB</span></span>
		{#if image}<img src={`/storage/${image}`} alt="" class="h-24 w-fit rounded object-cover" />{/if}
		<input type="file" name="image" accept="image/png,image/jpeg,image/gif,image/webp" class="hk-input" />
		{#if errors.image}<span class="hk-error">{errors.image}</span>{/if}
	</label>
	<label class="hk-field">
		<span class="hk-label">{t()('Category')} <a href="/housekeeping/community/article-categories" class="hk-help font-normal">{t()('Manage categories')}</a></span>
		<select name="category_id" class="hk-input">
			<option value="" selected={!values.category_id}>{t()('No category')}</option>
			{#each categories as category (category.value)}<option value={category.value} selected={String(values.category_id) === category.value}>{category.label}</option>{/each}
		</select>
	</label>
	{#if tags.length}
		<fieldset class="hk-field">
			<legend class="hk-label mb-1.5">{t()('Tags')}</legend>
			<div class="flex flex-wrap gap-2">
				{#each tags as tag (tag.id)}
					<label class="flex items-center gap-1 rounded px-2 py-1 text-sm text-white" style:background-color={tag.color}>
						<input type="checkbox" name="tags" value={tag.id} checked={values.tags.includes(tag.id)} class="hk-check" />{tag.name}
					</label>
				{/each}
			</div>
		</fieldset>
	{/if}
	<label class="hk-check-row"><input type="checkbox" name="can_comment" checked={values.can_comment} class="hk-check" /> {t()('Players may comment')}</label>
	</div>
	<div class="hk-card-foot"><a href="/housekeeping/articles" class="hk-btn">{t()('Cancel')}</a><button class="hk-btn hk-btn-primary">{t()('Save article')}</button></div>
</form>
