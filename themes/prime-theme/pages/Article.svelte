<script lang="ts">
	import '../css/hubbo-article.css';
	import { enhance } from '$app/forms';
	import { useTranslator } from '#lib/i18n.ts';
	import type { ArticleData, ArticleForm } from '#lib/theme.ts';
	import { backgroundImage, formatDate, timeAgo } from '../components/prime';
	import { articleHref, displayTitle, limit, NEWS_ARTWORK, newsImage, profileHref } from '../components/community-1';

	/**
	 * One article (community/article.blade.php): the hero with the facts, the story, the reactions and the comments
	 * (livewire article-reactions / article-comments), the author and more news beside it.
	 */
	let { data, form }: { data: ArticleData; form: ArticleForm } = $props();

	const translate = useTranslator();
	const t = $derived(translate());
	const hotel = $derived(data.site.hotelName);
	const article = $derived(data.article);
	/** The short story as text: some hotels wrote HTML in it, which would show as tags here. */
	const plainShortStory = $derived((article.shortStory ?? '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim());
	const author = $derived(article.author);
	const day = (iso: string | null) => formatDate(data.locale, iso);

	type Reaction = { count: number; users: string[]; mine: boolean };
	const reactions = $derived((Object.entries(data.reactions) as [string, Reaction][]).filter(([, reaction]) => reaction.count > 0));
	const reactionCount = $derived(reactions.reduce((sum, [, reaction]) => sum + reaction.count, 0));
	const comments = $derived([...data.comments].reverse());
	// Prime shows the article headings one level down (the page title is the only h1).
	const body = $derived(article.body.replace(/<(\/?)h1\b/gi, '<$1h2'));
	const readingMinutes = $derived(Math.max(1, Math.ceil(body.replace(/<[^>]*>/g, ' ').split(/\s+/).filter(Boolean).length / 180)));
	const icon = (name: string) => `/assets/images/icons/reactions/${name}.png`;

	let picker = $state(false);
	let comment = $state('');
	let sending = $state(false);
	const when = (iso: string | null) => (iso && Date.now() - new Date(iso).getTime() < 60_000 ? t('Just now') : timeAgo(data.locale, iso));
</script>

<svelte:head>
	<title>{article.title} - {hotel}</title>
	<meta name="description" content={plainShortStory} />
	{#if article.image}<meta property="og:image" content={newsImage(article.image)} />{/if}
</svelte:head>

<svelte:window onkeydown={(event) => event.key === 'Escape' && (picker = false)} />

<div class="hp-article-bg"></div>
<div class="hp-article-wrap hp-prime-page">
	<a href="/community/articles" class="hp-back">← {t('Back to the news')}</a>

	<section class="hp-hero">
		<div class="hp-hero-bg" style:background-image={`${backgroundImage(newsImage(article.image))}, ${backgroundImage(NEWS_ARTWORK)}`}></div>
		<div class="hp-hero-body">
			{#if article.category}
				<a class="hp-label hp-article-tag" href={`/community/articles?category=${encodeURIComponent(article.category.slug)}`} style:background-color={article.category.color}>{article.category.name}</a>
			{/if}
			{#if article.tags.length}
				{#each article.tags as tag (tag.id)}
					<a class="hp-label hp-article-tag" href={`/community/articles?tag=${tag.id}`} style:background-color={tag.color}>{tag.name}</a>
				{/each}
			{:else if !article.category}
				<span class="hp-label">{t('News')}</span>
			{/if}
			<h1>{displayTitle(article.title)}</h1>
			<p>{plainShortStory}</p>
			<div class="hp-meta">
				<span>▣ {day(article.createdAt)}</span>
				<span>♟ {author?.username ?? '[SYSTEM]'}</span>
				<span>☁ {t(':count comments', { count: data.comments.length })}</span>
				<span>♡ {t(':count reactions', { count: reactionCount })}</span>
				<span>◷ {t(':count min. reading time', { count: readingMinutes })}</span>
			</div>
		</div>
	</section>

	<section class="hp-article-grid">
		<div>
			<!-- Cleaned on the server (src/lib/server/html.ts) before it gets here. -->
			<article class="hp-card hp-content">{@html body}</article>

			<section class="hp-card hp-section hp-reaction-panel" aria-label={t('Reactions')}>
				<div class="hp-section-head">
					<div>
						<h2>{t('Reactions')}</h2>
						<div class="hp-muted">{t('Show how you like this news.')}</div>
					</div>
				</div>
				<div class="hp-reactions-root">
					<div class="hp-reactions-bar">
						{#each reactions as [name, reaction] (name)}
							<form method="POST" action="?/react" use:enhance={() => async ({ update }) => update({ reset: false })}>
								<input type="hidden" name="reaction" value={name} />
								<button type="submit" class={['hp-reaction-chip', reaction.mine && 'is-active']} disabled={!data.user} title={reaction.users.join(', ')} aria-pressed={reaction.mine}>
									<img class="hp-reaction-emoji" src={icon(name)} alt={name} /><span>{reaction.count}</span>
								</button>
							</form>
						{:else}
							<div class="hp-reaction-empty"><span>✨</span><div><strong>{t('No reactions yet')}</strong><span>{t('Be the first to react to this news.')}</span></div></div>
						{/each}
						{#if data.user}
							<span class="hp-reaction-picker">
								<button type="button" class="hp-reaction-add" aria-expanded={picker} onclick={() => (picker = !picker)}>+ {t('React')}</button>
								{#if picker}
									<div class="hp-reaction-popover">
										<div class="hp-reaction-popover-head">
											<h3>{t('Choose a reaction')}</h3>
											<button type="button" class="hp-reaction-close" aria-label={t('Close')} onclick={() => (picker = false)}>×</button>
										</div>
										<div class="hp-reaction-grid">
											{#each data.reactionNames as name (name)}
												<form method="POST" action="?/react" use:enhance={() => async ({ update }) => { picker = false; await update({ reset: false }); }}>
													<input type="hidden" name="reaction" value={name} />
													<button type="submit" class="hp-reaction-choice" title={name} aria-label={name}><img src={icon(name)} alt="" /></button>
												</form>
											{/each}
										</div>
									</div>
								{/if}
							</span>
						{/if}
					</div>
					{#if form && form.action === 'react' && 'error' in form}<p class="hp-comment-error" role="alert">{form.error}</p>{/if}
				</div>
			</section>

			<section class="hp-card hp-section hp-comment-panel" aria-label={t('Comments')}>
				<div class="hp-comments-root">
					<div class="hp-comments-head">
						<div>
							<h2>{t('Comments')} ({data.comments.length})</h2>
							<div class="hp-comments-sub">{t('Your opinion counts')}</div>
						</div>
					</div>

					{#if form && form.action !== 'react' && 'success' in form && form.success}<p class="hp-comment-success" role="status">{form.success}</p>{/if}

					{#if article.canComment}
						{#if data.user}
							<form
								class="hp-comment-form"
								method="POST"
								action="?/comment"
								use:enhance={() => {
									sending = true;
									return async ({ result, update }) => {
										sending = false;
										if (result.type === 'success') comment = '';
										await update({ reset: false });
									};
								}}
							>
								<textarea
									class="hp-comment-textarea"
									name="comment"
									bind:value={comment}
									minlength="2"
									maxlength="255"
									required
									placeholder={t('Write a comment...')}
									aria-label={t('Write a comment')}
									onkeydown={(event) => {
										if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
											event.preventDefault();
											event.currentTarget.form?.requestSubmit();
										}
									}}
								></textarea>
								{#if form && form.action === 'comment' && 'error' in form}<div class="hp-comment-error" role="alert">{form.error}</div>{/if}
								<button type="submit" class="hp-comment-send" disabled={sending}>{t('Send')}</button>
								<div class="hp-comment-footer"><span>{t('CTRL + Enter sends your comment right away.')}</span><span>{comment.length}/255</span></div>
							</form>
						{/if}

						<div class="hp-comments-list">
							{#each comments as entry (entry.id)}
								<div class="hp-comment-item">
									<a href={profileHref(entry.author?.username ?? '')} class="hp-comment-avatar">
										<img src={`${data.site.avatarImager}${entry.author?.look ?? ''}&direction=2&head_direction=3&gesture=sml`} alt={entry.author?.username ?? ''} />
									</a>
									<div class="hp-comment-body">
										<div class="hp-comment-top">
											<a class="hp-comment-name" href={profileHref(entry.author?.username ?? '')}>{entry.author?.username ?? '?'}</a>
											<span class="hp-comment-time">{when(entry.createdAt)}</span>
										</div>
										<p class="hp-comment-text">{entry.comment}</p>
									</div>
									{#if entry.canDelete}
										<form method="POST" action="?/deleteComment" use:enhance>
											<input type="hidden" name="comment_id" value={entry.id} />
											<button type="submit" class="hp-comment-delete" title={t('Delete comment')} aria-label={t('Delete comment')}>×</button>
										</form>
									{/if}
								</div>
							{:else}
								<div class="hp-comment-empty"><span>💬</span><div><strong>{t('No comments yet')}</strong><span class="hp-comment-empty-sub">{t('Be the first and start the discussion.')}</span></div></div>
							{/each}
						</div>
					{:else}
						<div class="hp-comment-empty"><span>🔒</span><div><strong>{t('This article has been locked from receiving comments')}</strong></div></div>
					{/if}
				</div>
			</section>
		</div>

		<aside class="hp-sidebar">
			<div class="hp-card hp-side-card">
				<h3 class="hp-side-title">{t('Author')}</h3>
				<div class="hp-author-row">
					<div class="hp-author-avatar">
						{#if author}
							<img src={`${data.site.avatarImager}${author.look}&direction=2&head_direction=3&gesture=sml`} alt={author.username} />
						{:else}
							<img src="/themes/prime-theme/images/dusk/ghost.png" alt="System" />
						{/if}
					</div>
					<div>
						<div class="hp-author-name">{author?.username ?? '[SYSTEM]'}</div>
						<div class="hp-author-rank">{author ? article.authorRank : t('Official accounts')}</div>
					</div>
				</div>
				{#if author}<a class="hp-side-btn" href={profileHref(author.username)}>{t('View profile')}</a>{/if}
			</div>

			{#if data.related.length}
				<div class="hp-card hp-side-card">
					<h3 class="hp-side-title">{t('Related news')}</h3>
					<div class="hp-more-list">
						{#each data.related as other (other.slug)}
							<a class="hp-more-item hp-more-item--text" href={articleHref(other.slug)}>
								<span><strong>{limit(displayTitle(other.title), 42)}</strong><small>{day(other.createdAt)}</small></span>
							</a>
						{/each}
					</div>
				</div>
			{/if}

			<div class="hp-card hp-side-card">
				<h3 class="hp-side-title">{t('More news')}</h3>
				<div class="hp-more-list">
					{#each data.others.slice(0, 4) as other (other.slug)}
						<a class="hp-more-item" href={articleHref(other.slug)}>
							<img src={newsImage(other.image)} alt={other.title} />
							<span><strong>{limit(displayTitle(other.title), 42)}</strong><small>{day(other.createdAt)}</small></span>
						</a>
					{:else}
						<div class="hp-muted">{t('There are no other news.')}</div>
					{/each}
				</div>
				<a class="hp-all-news" href="/community/articles">{t('View all news')}</a>
			</div>
		</aside>
	</section>
</div>

<style>
	/* The CMS keeps tags on articles and reaction pictures: they get the Prime chip look. */
	.hp-article-tag {
		margin: 0 6px 6px 0;
		color: #fff;
		text-decoration: none;
	}

	img.hp-reaction-emoji {
		width: 22px;
		height: 22px;
		object-fit: contain;
		image-rendering: pixelated;
	}

	.hp-reaction-choice img {
		width: 24px;
		height: 24px;
		object-fit: contain;
		image-rendering: pixelated;
	}

	.hp-reaction-chip:disabled {
		cursor: default;
	}

	.hp-reactions-bar form,
	.hp-reaction-grid form {
		display: contents;
	}

	.hp-more-item--text {
		grid-template-columns: 1fr;
	}

	.hp-comment-success {
		margin: 0 0 14px;
		padding: 12px 16px;
		border-radius: 14px;
		background: rgba(var(--prime-accent-rgb), 0.1);
		border: 1px solid rgba(var(--prime-accent-rgb), 0.22);
		color: #f7fbf3;
		font-weight: 800;
	}

	.hp-comment-send:disabled {
		opacity: 0.6;
		cursor: wait;
	}
</style>
