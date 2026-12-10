<script lang="ts">
	import { imageError } from '#lib/imageError.ts';
	import { useTranslator } from '#lib/i18n.ts';
	import Modal from './Modal.svelte';
	import T from './T.svelte';

	/**
	 * A news article in a window of the client's style over the login screen ("Read more" in Hotel News), closed by
	 * its cross, Escape or a click beside it. The text is the article's HTML as the site cleans it (/api/news/<slug>).
	 */
	let { slug, imager, onclose }: { slug: string; imager: string; onclose: () => void } = $props();

	const translate = useTranslator();
	const t = $derived(translate());

	type Article = { title: string; body: string; image: string | null; date: string | null; author: { username: string; look: string } | null };
	let article = $state<Article | null>(null);
	let failed = $state(false);
	let hideImage = $state(false);

	$effect(() => {
		const controller = new AbortController();
		article = null;
		failed = false;
		hideImage = false;
		fetch(`/api/news/${encodeURIComponent(slug)}`, { signal: controller.signal })
			.then((response) => (response.ok ? response.json() : Promise.reject(new Error(String(response.status)))))
			.then((json: Article) => (article = json))
			.catch((error: Error) => {
				if (error.name !== 'AbortError') failed = true;
			});
		return () => controller.abort();
	});

	const date = $derived(article?.date ? new Date(article.date).toLocaleDateString() : '');
</script>

<Modal title={t('Hotel News')} titleId="news-article-title" closeLabel={t('Close')} dialogClass="dialog-avatar simple-article-dialog" {onclose}>
	<div class="card-body octane-card-content-shell simple-article">
		{#if failed}
			<div class="error-line">{t('Article not found')}</div>
		{:else if !article}
			<div class="info-line"><T text={t('Loading...')} /></div>
		{:else}
			{#if article.image && !hideImage}
				<div class="simple-article-image"><img src={article.image} alt="" {@attach imageError(() => (hideImage = true))} /></div>
			{/if}
			<h2 id="news-article-title" class="simple-article-title">{article.title}</h2>
			{#if article.author || date}
				<div class="simple-article-meta">
					{#if article.author}<img src={`${imager}${article.author.look}&headonly=1&direction=2&head_direction=3&size=s`} alt="" />{/if}
					<span>{[article.author?.username, date].filter(Boolean).join(' · ')}</span>
				</div>
			{/if}
			<!-- The article's HTML, cleaned by the site (as on the article page). -->
			<div class="simple-article-text">{@html article.body}</div>
		{/if}
	</div>
</Modal>
