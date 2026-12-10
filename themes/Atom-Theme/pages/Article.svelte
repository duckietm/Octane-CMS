<script lang="ts">
	import { formatDateTime } from '#lib/datetime.ts';
	import { enhance } from '$app/forms';
	import ContentCard from '#theme/components/ContentCard.svelte';
	import Notice from '#theme/components/Notice.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { ArticleData, ArticleForm } from '#lib/theme.ts';

	let { data, form }: { data: ArticleData; form: ArticleForm } = $props();
	const t = useTranslator();
	const article = $derived(data.article);
	let picker = $state(false);
	const shown = $derived((Object.entries(data.reactions) as [string, { count: number; users: string[]; mine: boolean }][]).filter(([, reaction]) => reaction.count > 0));
	const when = (iso: string | null) => (iso ? formatDateTime(new Date(iso), data.locale) : '');
</script>

<svelte:head>
	<title>{article.title} - {data.site.hotelName}</title>
	<meta name="description" content={article.shortStory} />
	<meta property="og:image" content={`/storage/${article.image}`} />
</svelte:head>

<div class="order-last col-span-12 min-w-0 space-y-3 md:order-none md:col-span-4 lg:col-span-3">
	<div class="relative mt-6 h-24 w-full overflow-hidden rounded border bg-white shadow-sm md:mt-0 dark:border-gray-900 dark:bg-gray-800">
		<div class="absolute top-1 right-1 z-10 rounded bg-white px-2 text-sm font-semibold dark:bg-gray-700 dark:text-gray-100">{article.authorRank}</div>
		<div class="staff-bg h-[65%] w-full" style:background={`rgba(0, 0, 0, 0.5) url(${JSON.stringify(`/assets/images/${article.authorBackground}`)})`}></div>
		{#if article.author}
			<a href={`/home/${encodeURIComponent(article.author.username)}`} class="drop-shadow absolute top-4 left-1">
				<img style="image-rendering: pixelated" class="transition duration-300 ease-in-out hover:scale-105" src={`${data.site.avatarImager}${article.author.look}&direction=2&head_direction=3&gesture=sml&action=wav`} alt="" />
			</a>
		{/if}
		<p class="-mt-[35px] ml-[70px] text-2xl font-semibold text-white">{article.author?.username ?? data.site.hotelName}</p>
		<div class="flex w-full items-center justify-between px-4">
			<p class="mt-[10px] ml-[57px] truncate text-sm font-semibold text-gray-500">{article.author?.motto ?? ''}</p>
			{#if article.author}<div class={['mt-2 h-4 w-4 rounded-full', article.author.online ? 'bg-green-600' : 'bg-red-600']}></div>{/if}
		</div>
	</div>

	<ContentCard icon="article-icon" title={t()('Other articles')} subtitle={t()('Our most recent articles')} classes="border dark:border-gray-900">
		<div class="flex flex-col gap-y-2">
			{#each data.others as other (other.slug)}
				<a href={`/community/article/${encodeURIComponent(other.slug)}`} class="recent-articles flex h-12 w-full overflow-hidden px-1 text-center leading-tight [overflow-wrap:anywhere] items-center justify-center rounded bg-blue-200 font-bold text-white transition duration-200 ease-in-out hover:scale-[103%]" style:background={`rgba(0, 0, 0, 0.5) url(${JSON.stringify(`/storage/${other.image}`)}) center`}>
					{other.title.length > 20 ? `${other.title.slice(0, 20)}...` : other.title}
				</a>
			{:else}
				<p class="dark:text-gray-400">{t()('There is currently no other articles')}</p>
			{/each}
		</div>
	</ContentCard>
</div>

<div class="col-span-12 min-w-0 space-y-4 md:col-span-8 lg:col-span-9">
	<article class="relative flex flex-col gap-y-8 overflow-hidden rounded bg-white p-3 shadow-sm dark:bg-gray-800 dark:text-gray-300">
		<div class="relative flex h-24 flex-col items-center justify-center gap-y-1 overflow-hidden rounded bg-cover bg-center px-2 text-white" style:background-image={`url(${JSON.stringify(`/storage/${article.image}`)})`}>
			<div class="absolute h-full w-full bg-black/50"></div>
			<h1 class="relative w-full truncate text-center text-xl font-semibold lg:text-2xl xl:text-3xl">{article.title}</h1>
			<p class="relative w-full truncate text-center">{article.shortStory}</p>
		</div>
		{#if article.tags.length}
			<div class="flex flex-wrap gap-2 px-2">
				{#each article.tags as tag (tag.id)}<a href={`/community/articles?tag=${tag.id}`} class="rounded px-2 py-0.5 text-sm text-white" style:background-color={tag.color}>{tag.name}</a>{/each}
			</div>
		{/if}
		<!-- Cleaned on the server (src/lib/server/html.ts) before it gets here. -->
		<div class="prose max-w-none px-2 [overflow-wrap:anywhere] dark:prose-invert [&_pre]:overflow-x-auto [&_table]:block [&_table]:max-w-full [&_table]:overflow-x-auto [&_table]:[overflow-wrap:normal]" id="article-content">{@html article.body}</div>
	</article>

	<section class="rounded bg-white p-3 shadow-sm dark:bg-gray-800 dark:text-gray-300" aria-label={t()('Reactions')}>
		<div class="flex flex-wrap items-center gap-2">
			{#each shown as [name, reaction] (name)}
				<form method="POST" action="?/react" use:enhance={() => async ({ update }) => update({ reset: false })}>
					<input type="hidden" name="reaction" value={name} />
					<button disabled={!data.user} title={reaction.users.join(', ')} class={['flex items-center gap-1 rounded-full border px-2 py-1 text-sm', reaction.mine ? 'border-[var(--atom-accent,#eeb425)] bg-yellow-50 dark:bg-gray-700' : 'border-gray-200 dark:border-gray-700']}>
						<img src={`/assets/images/icons/reactions/${name}.png`} alt={name} class="h-5 w-5" />{reaction.count}
					</button>
				</form>
			{/each}
			{#if data.user}
				<button type="button" class="rounded-full border border-gray-200 px-3 py-1 text-sm dark:border-gray-700" aria-expanded={picker} onclick={() => (picker = !picker)}>+ {t()('React')}</button>
			{/if}
		</div>
		{#if picker}
			<div class="mt-2 flex flex-wrap gap-1">
				{#each data.reactionNames as name (name)}
					<form method="POST" action="?/react" use:enhance={() => async ({ update }) => { picker = false; await update({ reset: false }); }}>
						<input type="hidden" name="reaction" value={name} />
						<button class="rounded p-1 hover:bg-gray-100 dark:hover:bg-gray-700" aria-label={name}><img src={`/assets/images/icons/reactions/${name}.png`} alt="" class="h-6 w-6" /></button>
					</form>
				{/each}
			</div>
		{/if}
	</section>

	<section class="flex flex-col gap-3 rounded bg-white p-3 shadow-sm dark:bg-gray-800 dark:text-gray-300" aria-label={t()('Comments')}>
		<h2 class="font-semibold">{t()('Comments')} ({data.comments.length})</h2>
		<Notice success={form && 'success' in form ? form.success : null} error={form && 'error' in form ? form.error : null} />

		{#each data.comments as comment (comment.id)}
			<div class="flex gap-3 rounded bg-gray-50 p-2 dark:bg-gray-900">
				<div class="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800">
					<img src={`${data.site.avatarImager}${comment.author?.look ?? ''}&headonly=1&direction=2&head_direction=3`} alt="" />
				</div>
				<div class="min-w-0 flex-1">
					<p class="text-sm"><a class="font-semibold hover:underline" href={`/home/${encodeURIComponent(comment.author?.username ?? '')}`}>{comment.author?.username ?? '?'}</a> <span class="text-gray-500">{when(comment.createdAt)}</span></p>
					<p class="break-words">{comment.comment}</p>
				</div>
				{#if comment.canDelete}
					<form method="POST" action="?/deleteComment" use:enhance>
						<input type="hidden" name="comment_id" value={comment.id} />
						<button class="text-sm text-red-600 hover:underline">{t()('Delete')}</button>
					</form>
				{/if}
			</div>
		{:else}
			<p class="text-gray-500">{t()('There is currently no comments')}</p>
		{/each}

		{#if data.user && article.canComment}
			<form method="POST" action="?/comment" use:enhance class="flex flex-col gap-2">
				<label for="comment" class="font-semibold">{t()('Write a comment')}</label>
				<textarea id="comment" name="comment" minlength="2" maxlength="255" required class="rounded border-4 border-gray-200 dark:border-gray-700 dark:bg-gray-800"></textarea>
				<button class="self-end rounded bg-[var(--atom-accent,#eeb425)] px-6 py-2 font-semibold text-white hover:bg-[var(--atom-accent-dark,#d49f1c)]">{t()('Post comment')}</button>
			</form>
		{:else if !article.canComment}
			<p class="text-sm text-gray-500">{t()('This article has been locked from receiving comments')}</p>
		{/if}
	</section>
</div>
