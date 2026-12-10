<script lang="ts">
	import { imageError } from '#lib/imageError.ts';
	import { formatDate, formatDateTime } from '#lib/datetime.ts';
	import { enhance } from '$app/forms';
	import { useTranslator } from '#lib/i18n.ts';
	import type { ArticleData, ArticleForm } from '#lib/theme.ts';

	/**
	 * habbo-origins: one news article in the Origins style: the title in capitals, date and category, the banner, the
	 * text on the orange block; reactions and comments under it; the other news on the right.
	 */
	let { data, form }: { data: ArticleData; form: ArticleForm } = $props();
	const t = useTranslator();
	/** An article picture: a file in storage, or an address of its own (/assets/..., https://...). */
	const picture = (image: string) => (/^(https?:)?\//.test(image) ? image : `/storage/${image}`);
	const article = $derived(data.article);
	let picker = $state(false);
	const shown = $derived((Object.entries(data.reactions) as [string, { count: number; users: string[]; mine: boolean }][]).filter(([, reaction]) => reaction.count > 0));
	const day = (iso: string | null) => formatDate(iso, data.locale, { month: 'short', day: 'numeric', year: 'numeric' });
	const when = (iso: string | null) => (iso ? formatDateTime(new Date(iso), data.locale) : '');
	const keep = () => async ({ update }: { update: (options?: { reset?: boolean }) => Promise<void> }) => update({ reset: false });
</script>

<svelte:head>
	<title>{article.title} - {data.site.hotelName}</title>
	<meta name="description" content={article.shortStory} />
	{#if article.image}<meta property="og:image" content={picture(article.image)} />{/if}
</svelte:head>

<div class="ho-article-page">
	<article class="ho-article-main">
		<header>
			<h1 class="ho-news-title ho-article-heading">{article.title}</h1>
			<p class="ho-news-info">
				<time datetime={article.createdAt ?? undefined}>{day(article.createdAt)}</time>
				{#if article.category}<span class="ho-news-sep">|</span><a href={`/community/articles?category=${encodeURIComponent(article.category.slug)}`} class="ho-news-category">{article.category.name}</a>{/if}
				{#each article.tags as tag (tag.id)}<a href={`/community/articles?tag=${tag.id}`} class="ho-news-category">{tag.name}</a>{/each}
			</p>
		</header>
		{#if article.image}<img class="ho-article-banner" src={picture(article.image)} alt="" {@attach imageError((event) => ((event.currentTarget as HTMLImageElement).hidden = true))} />{/if}
		<!-- Cleaned on the server (src/lib/server/html.ts) before it gets here. -->
		<div class="ho-article-body" id="article-content">{@html article.body}</div>
		<p class="ho-article-author">
			{#if article.author}
				<a href={`/home/${encodeURIComponent(article.author.username)}`}><img src={`${data.site.avatarImager}${article.author.look}&headonly=1&direction=2&head_direction=3`} alt="" />{article.author.username}</a>
				{#if article.authorRank}<span>· {article.authorRank}</span>{/if}
			{:else}
				{data.site.hotelName}
			{/if}
		</p>

		<section class="ho-article-box" aria-label={t()('Reactions')}>
			<div class="ho-reactions">
				{#each shown as [name, reaction] (name)}
					<form method="POST" action="?/react" use:enhance={keep}>
						<input type="hidden" name="reaction" value={name} />
						<button disabled={!data.user} title={reaction.users.join(', ')} class={['ho-reaction', reaction.mine && 'ho-reaction-mine']}>
							<img src={`/assets/images/icons/reactions/${name}.png`} alt={name} />{reaction.count}
						</button>
					</form>
				{/each}
				{#if data.user}<button type="button" class="ho-reaction" aria-expanded={picker} onclick={() => (picker = !picker)}>+ {t()('React')}</button>{/if}
			</div>
			{#if picker}
				<div class="ho-reactions ho-reaction-picker">
					{#each data.reactionNames as name (name)}
						<form method="POST" action="?/react" use:enhance={() => async ({ update }) => { picker = false; await update({ reset: false }); }}>
							<input type="hidden" name="reaction" value={name} />
							<button class="ho-reaction" aria-label={name}><img src={`/assets/images/icons/reactions/${name}.png`} alt="" /></button>
						</form>
					{/each}
				</div>
			{/if}
		</section>

		<section class="ho-article-box" aria-label={t()('Comments')}>
			<h2 class="ho-box-title">{t()('Comments')} ({data.comments.length})</h2>
			{#if form && 'success' in form && form.success}<p class="ho-notice ho-notice-ok" role="status">{form.success}</p>{/if}
			{#if form && 'error' in form && form.error}<p class="ho-notice ho-notice-error" role="alert">{form.error}</p>{/if}
			{#each data.comments as comment (comment.id)}
				<div class="ho-comment">
					<img src={`${data.site.avatarImager}${comment.author?.look ?? ''}&headonly=1&direction=2&head_direction=3`} alt="" />
					<div>
						<p><a href={`/home/${encodeURIComponent(comment.author?.username ?? '')}`}><b>{comment.author?.username ?? '?'}</b></a> <span class="ho-comment-when">{when(comment.createdAt)}</span></p>
						<p class="ho-comment-text">{comment.comment}</p>
					</div>
					{#if comment.canDelete}
						<form method="POST" action="?/deleteComment" use:enhance>
							<input type="hidden" name="comment_id" value={comment.id} />
							<button class="ho-link-button">{t()('Delete')}</button>
						</form>
					{/if}
				</div>
			{:else}
				<p>{t()('There is currently no comments')}</p>
			{/each}
			{#if data.user && article.canComment}
				<form method="POST" action="?/comment" use:enhance class="ho-comment-form">
					<label for="comment">{t()('Write a comment')}</label>
					<textarea id="comment" name="comment" minlength="2" maxlength="255" required class="ho-input"></textarea>
					<button class="ho-button">{t()('Post comment')}</button>
				</form>
			{:else if !article.canComment}
				<p>{t()('This article has been locked from receiving comments')}</p>
			{/if}
		</section>
	</article>

	<aside class="ho-article-aside">
		<h2 class="ho-box-title">{t()('More news')}</h2>
		<ul>
			{#each data.others.slice(0, 10) as other (other.slug)}
				<li>
					<a href={`/community/article/${encodeURIComponent(other.slug)}`}>{other.title}</a>
					<time datetime={other.createdAt ?? undefined}>{day(other.createdAt)}</time>
				</li>
			{:else}
				<li>{t()('There is currently no other articles')}</li>
			{/each}
		</ul>
		<a href="/community/articles" class="ho-aside-more">{t()('All news')} &raquo;</a>
	</aside>
</div>
