<script lang="ts">
	import { formatDate, formatDateTime } from '#lib/datetime.ts';
	import { enhance } from '$app/forms';
	import { useTranslator } from '#lib/i18n.ts';
	import type { ArticleData, ArticleForm } from '#lib/theme.ts';

	/** One news article: picture, title, date and tags, summary, the story, related and latest news, then reactions and comments. */
	let { data, form }: { data: ArticleData; form: ArticleForm } = $props();
	const t = useTranslator();
	const article = $derived(data.article);
	let picker = $state(false);
	const shown = $derived((Object.entries(data.reactions) as [string, { count: number; users: string[]; mine: boolean }][]).filter(([, reaction]) => reaction.count > 0));
	const day = (iso: string | null) => (iso ? formatDate(new Date(iso), data.locale, { year: 'numeric', month: 'short', day: 'numeric' }) : '');
	const when = (iso: string | null) => (iso ? formatDateTime(new Date(iso), data.locale) : '');
	const href = (slug: string) => `/community/article/${encodeURIComponent(slug)}`;
	const keep = () => async ({ update }: { update: (options?: { reset?: boolean }) => Promise<void> }) => update({ reset: false });
</script>

<svelte:head>
	<title>{article.title} - {data.site.hotelName}</title>
	<meta name="description" content={article.shortStory} />
</svelte:head>

<div class="hb-home hb-home-flat">
	<div class="min-w-0">
		<article class="hb-article">
			{#if article.image}<img class="hb-article-banner" src={`/storage/${article.image}`} alt={article.title} />{/if}
			<h1 class="hb-condensed">{article.title}</h1>
			<p class="hb-meta">
				{day(article.createdAt)}{#if article.tags.length}<span>&nbsp;|&nbsp;</span>{#each article.tags as tag, index (tag.id)}<a href={`/community/articles?tag=${tag.id}`}><b>{tag.name}</b></a>{index < article.tags.length - 1 ? ', ' : ''}{/each}{/if}
			</p>
			{#if article.shortStory}<p class="hb-article-summary">{article.shortStory}</p>{/if}
			<!-- Cleaned on the server (src/lib/server/html.ts) before it gets here. -->
			<div class="hb-article-body" id="article-content">{@html article.body}</div>

			<div class="hb-article-footer">
				{#if data.related.length}
					<aside class="hb-news-box">
						<h4 class="hb-condensed">{t()('Related news')}</h4>
						<ul>
							{#each data.related as other (other.slug)}<li><a href={href(other.slug)}>{other.title}</a> <time>({day(other.createdAt)})</time></li>{/each}
						</ul>
					</aside>
				{/if}
				<aside class="hb-news-box">
					<h4 class="hb-condensed">{t()('Latest news')}</h4>
					<ul>
						{#each data.others.slice(0, 5) as other (other.slug)}<li><a href={href(other.slug)}>{other.title}</a> <time>({day(other.createdAt)})</time></li>{:else}<li>{t()('There is currently no other articles')}</li>{/each}
					</ul>
				</aside>
			</div>
		</article>

		<section class="hb-panel" aria-label={t()('Reactions')}>
			<div class="flex flex-wrap items-center gap-2">
				{#each shown as [name, reaction] (name)}
					<form method="POST" action="?/react" {@attach enhance(keep)}>
						<input type="hidden" name="reaction" value={name} />
						<button disabled={!data.user} title={reaction.users.join(', ')} class={['hb-chip', reaction.mine && 'hb-chip-on']}>
							<img src={`/assets/images/icons/reactions/${name}.png`} alt={name} class="h-5 w-5" />{reaction.count}
						</button>
					</form>
				{/each}
				{#if data.user}
					<button type="button" class="hb-chip" aria-expanded={picker} onclick={() => (picker = !picker)}>+ {t()('React')}</button>
				{:else if shown.length === 0}
					<p class="text-sm text-[#9fc8ea]">{t()('Log in to react to this article.')}</p>
				{/if}
			</div>
			{#if picker}
				<div class="mt-2 flex flex-wrap gap-1">
					{#each data.reactionNames as name (name)}
						<form method="POST" action="?/react" {@attach enhance(() => async ({ update }) => { picker = false; await update({ reset: false }); })}>
							<input type="hidden" name="reaction" value={name} />
							<button class="rounded p-1 hover:bg-white/10" aria-label={name}><img src={`/assets/images/icons/reactions/${name}.png`} alt="" class="h-6 w-6" /></button>
						</form>
					{/each}
				</div>
			{/if}
		</section>

		<section class="hb-panel" aria-label={t()('Comments')}>
			<h2 class="hb-condensed hb-panel-title">{t()('Comments')} ({data.comments.length})</h2>
			{#if form && 'success' in form && form.success}<p class="hb-ok" role="status">{form.success}</p>{/if}
			{#if form && 'error' in form && form.error}<p class="hb-error" role="alert">{form.error}</p>{/if}

			{#each data.comments as comment (comment.id)}
				<div class="hb-comment">
					<img class="hb-comment-head" src={`${data.site.avatarImager}${comment.author?.look ?? ''}&headonly=1&direction=2&head_direction=3`} alt="" />
					<div class="min-w-0 flex-1">
						<p class="text-sm"><a class="font-medium text-white hover:underline" href={`/home/${encodeURIComponent(comment.author?.username ?? '')}`}>{comment.author?.username ?? '?'}</a> <span class="text-[#9fc8ea]">{when(comment.createdAt)}</span></p>
						<p class="break-words">{comment.comment}</p>
					</div>
					{#if comment.canDelete}
						<form method="POST" action="?/deleteComment" {@attach enhance()}>
							<input type="hidden" name="comment_id" value={comment.id} />
							<button class="text-sm text-[#ff9b9b] hover:underline">{t()('Delete')}</button>
						</form>
					{/if}
				</div>
			{:else}
				<p class="text-[#9fc8ea]">{t()('There is currently no comments')}</p>
			{/each}

			{#if data.user && article.canComment}
				<form method="POST" action="?/comment" {@attach enhance()} class="mt-2 flex flex-col gap-2">
					<label for="comment" class="font-medium">{t()('Write a comment')}</label>
					<textarea id="comment" name="comment" minlength="2" maxlength="255" required rows="3" class="hb-input h-auto! py-2"></textarea>
					<button class="hb-btn hb-btn-blue self-end">{t()('Post comment')}</button>
				</form>
			{:else if !article.canComment}
				<p class="text-sm text-[#9fc8ea]">{t()('This article has been locked from receiving comments')}</p>
			{/if}
		</section>
	</div>

	<aside class="flex flex-col gap-6">
		<section class="hb-box">
			<h3 class="hb-condensed">{t()('Safety tips')}</h3>
			<p class="hb-box-body">{t()('Protect yourself with awareness!')} <a href="/safety">{t()('Learn how to stay safe on the internet.')}</a></p>
		</section>
	</aside>
</div>
