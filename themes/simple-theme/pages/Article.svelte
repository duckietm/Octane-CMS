<script lang="ts">
	import { enhance } from '$app/forms';
	import { formatDate, formatDateTime } from '#lib/datetime.ts';
	import { useTranslator } from '#lib/i18n.ts';
	import type { ArticleData, ArticleForm } from '#lib/theme.ts';
	import { articleImage, grouped, plainText } from '../components/classic/news';

	/**
	 * One news article in the style of a 2010 hotel website: the headlines by day on the left (this one marked), the
	 * article in a white box on the right with its picture, writer and text, and the comments under it.
	 */
	let { data, form }: { data: ArticleData; form: ArticleForm } = $props();
	const t = useTranslator();
	const article = $derived(data.article);
	const headlines = $derived([{ slug: article.slug, title: article.title, createdAt: article.createdAt }, ...data.others].sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? '')));
	const day = (iso: string | null) => (iso ? formatDate(iso, data.locale, { day: 'numeric', month: 'long', year: 'numeric' }) : '');
	const link = (slug: string) => `/community/article/${encodeURIComponent(slug)}`;
	const image = $derived(articleImage(article.image));
</script>

<svelte:head>
	<title>{article.title} - {data.site.hotelName}</title>
	<meta name="description" content={plainText(article.shortStory)} />
	{#if image}<meta property="og:image" content={image} />{/if}
</svelte:head>

<div class="classic-page">
	<div class="classic-columns classic-columns-article">
		<aside class="classic-column-side">
			<section class="classic-box classic-box-blue">
				<h2 class="classic-box-title">{t()('News')}</h2>
				<div class="classic-box-body classic-headlines">
					{#each grouped(headlines) as { group, articles } (group)}
						<h3>{t()(group)}</h3>
						<ul>
							{#each articles as each (each.slug)}
								<li class:is-current={each.slug === article.slug}>
									{#if each.slug === article.slug}<span aria-current="page">{each.title}</span>{:else}<a href={link(each.slug)}>{each.title}</a>{/if}
								</li>
							{/each}
						</ul>
					{/each}
					<a href="/community/articles" class="classic-more">&laquo; {t()('Back to the news')}</a>
				</div>
			</section>
		</aside>

		<div class="classic-column-main">
			<article class="classic-box classic-box-blue">
				<h1 class="classic-box-title">{t()('Hotel News')}</h1>
				<div class="classic-box-body classic-article">
					{#if image}<img src={image} alt="" class="classic-article-image" />{/if}
					<h2 class="classic-article-title">{article.title}</h2>
					<p class="classic-article-meta">
						{#if article.author}
							<img src={`${data.site.avatarImager}${article.author.look}&headonly=1&direction=2&head_direction=3`} alt="" />
							<span>{t()('Written by :name', { name: article.author.username })} &middot; {day(article.createdAt)}</span>
						{:else}
							<span>{day(article.createdAt)}</span>
						{/if}
					</p>
					{#if plainText(article.shortStory)}<p class="classic-article-lead">{plainText(article.shortStory)}</p>{/if}
					<!-- Cleaned on the server (src/lib/server/html.ts) before it gets here. -->
					<div class="classic-article-text">{@html article.body}</div>
					{#if article.tags.length}
						<p class="classic-article-tags">
							{#each article.tags as tag (tag.id)}<a href={`/community/articles?tag=${tag.id}`}>{tag.name}</a>{/each}
						</p>
					{/if}
				</div>
			</article>

			<section class="classic-box classic-box-green" aria-label={t()('Comments')}>
				<h2 class="classic-box-title">{t()('Comments')} ({data.comments.length})</h2>
				<div class="classic-box-body">
					{#if form && 'error' in form && form.error}<p class="classic-notice classic-notice-error" role="alert">{form.error}</p>{/if}
					{#if form && 'success' in form && form.success}<p class="classic-notice" role="status">{form.success}</p>{/if}

					{#each data.comments as comment (comment.id)}
						<div class="classic-comment">
							<img src={`${data.site.avatarImager}${comment.author?.look ?? ''}&headonly=1&direction=2&head_direction=3`} alt="" />
							<div class="classic-comment-bubble">
								<div class="classic-comment-head">
									<a href={`/home/${encodeURIComponent(comment.author?.username ?? '')}`}>{comment.author?.username ?? '?'}</a>
									<span class="classic-date">{comment.createdAt ? formatDateTime(new Date(comment.createdAt), data.locale) : ''}</span>
									{#if comment.canDelete}
										<form method="POST" action="?/deleteComment" use:enhance class="classic-inline">
											<input type="hidden" name="comment_id" value={comment.id} />
											<button class="classic-link-button">{t()('Delete')}</button>
										</form>
									{/if}
								</div>
								<p>{comment.comment}</p>
							</div>
						</div>
					{:else}
						<p class="classic-empty">{t()('There is currently no comments')}</p>
					{/each}

					{#if data.user && article.canComment}
						<form method="POST" action="?/comment" use:enhance class="classic-comment-form">
							<label for="comment">{t()('Write a comment')}</label>
							<textarea id="comment" name="comment" minlength="2" maxlength="255" rows="3" required></textarea>
							<button class="classic-button classic-button-green">{t()('Post comment')}</button>
						</form>
					{:else if !article.canComment}
						<p class="classic-empty">{t()('This article has been locked from receiving comments')}</p>
					{/if}
				</div>
			</section>
		</div>
	</div>
</div>
