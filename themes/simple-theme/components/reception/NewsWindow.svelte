<script lang="ts" module>
	export interface NewsItem {
		id: number;
		title: string;
		body: string;
		image: string | null;
		linkText: string;
		linkUrl: string;
		/** The article, for its window (Read more). */
		slug?: string;
	}
</script>

<script lang="ts">
	import { imageError } from '#lib/imageError.ts';
	import { goto } from '$app/navigation';
	import { useTranslator } from '#lib/i18n.ts';
	import { draggable } from './draggable';
	import T from './T.svelte';

	/**
	 * The client's "Hotel News" window: one item at a time, on to the next every ten seconds, with a pager. The news
	 * comes from the site's articles: given by the page, or loaded from /api/news (as the client loads login.news.url).
	 * Without news the window is not shown, as in the client.
	 */
	let { items: given, dragHint, onread }: { items?: NewsItem[]; dragHint: string; onread?: (slug: string) => void } = $props();

	let loaded = $state<NewsItem[]>([]);
	const items = $derived(given ?? loaded);

	$effect(() => {
		if (given) return;
		const controller = new AbortController();
		fetch('/api/news', { signal: controller.signal })
			.then((response) => (response.ok ? response.json() : { news: [] }))
			.then((json: { news?: NewsItem[] }) => (loaded = Array.isArray(json.news) ? json.news : []))
			.catch(() => {});
		return () => controller.abort();
	});

	const translate = useTranslator();
	const t = $derived(translate());
	const AUTO_ADVANCE_MS = 10000;

	let index = $state(0);
	let tick = $state(0);
	const current = $derived(items.length ? items[Math.min(index, items.length - 1)] : null);

	$effect(() => {
		void tick;
		void index;
		if (items.length < 2) return;
		const timer = window.setTimeout(() => (index = (index + 1) % items.length), AUTO_ADVANCE_MS);
		return () => window.clearTimeout(timer);
	});

	const previous = () => {
		index = (index - 1 + items.length) % items.length;
		tick++;
	};
	const next = () => {
		index = (index + 1) % items.length;
		tick++;
	};
	let hideImage = $state(false);
	$effect(() => {
		void current;
		hideImage = false;
	});
</script>

{#if current}
<div class="login-news-stack" {@attach draggable('news')}>
	{#key current.id}
		<div class="news-card-wrapper">
			<div class="octane-login-card octane-card-shell octane-news-card">
				<div class="card-title octane-card-header-shell login-drag-handle" title={dragHint}>
					<span class="octane-card-title"><T text={t('Hotel News')} /></span>
				</div>
				<div class="card-body octane-card-content-shell news-body">
					{#if current.image && !hideImage}
						<div class="news-image"><img src={current.image} alt={current.title || 'news'} {@attach imageError(() => (hideImage = true))} /></div>
					{/if}
					<div class="news-headline">{current.title}</div>
					{#if current.body}<div class="news-text">{current.body}</div>{/if}
					<div class="news-footer">
						{#if current.linkText && current.linkUrl}
							<button type="button" class="ok-button news-link-button" onclick={() => (onread && current.slug ? onread(current.slug) : goto(current.linkUrl))}><T text={current.linkText} /></button>
						{:else}
							<span></span>
						{/if}
						<a href="/community/articles" class="news-more-link"><T text={t('More news')} /></a>
						{#if items.length > 1}
							<div class="news-pager">
								<button type="button" class="arrow-btn" aria-label={t('Previous news')} onclick={previous}>&lsaquo;</button>
								<span class="news-counter">{index + 1}/{items.length}</span>
								<button type="button" class="arrow-btn" aria-label={t('Next news')} onclick={next}>&rsaquo;</button>
							</div>
						{/if}
					</div>
				</div>
			</div>
		</div>
	{/key}
</div>
{/if}
