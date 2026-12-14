<script lang="ts">
	import ContentCard from '#theme/components/ContentCard.svelte';
	import Pagination from '#theme/components/Pagination.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { GroupThreadData } from '#lib/theme.ts';

	/** A thread of a group's forum, oldest post first. Replies are written in the game. */
	let { data }: { data: GroupThreadData } = $props();
	const t = useTranslator();
	const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString(data.locale, { dateStyle: 'medium', timeStyle: 'short' }) : '');
	const home = (username: string) => `/home/${encodeURIComponent(username)}`;
	const ACCESS: Record<string, string> = { MEMBERS: "Only the group's members can read its forum.", ADMINS: "Only the group's admins can read its forum." };
</script>

<svelte:head><title>{data.readable ? data.thread.subject : data.group.name} - {data.site.hotelName}</title></svelte:head>

<div class="col-span-12">
	<a href={`/community/groups/${data.group.id}`} class="mb-3 inline-block text-sm hover:underline">← {data.group.name}</a>
	{#if !data.readable}
		<ContentCard icon="camera-icon" title={t()('Forum')}><p>{t()(ACCESS[data.access] ?? ACCESS.ADMINS!)}</p></ContentCard>
	{:else}
		<ContentCard icon="camera-icon" title={data.thread.subject} subtitle={data.thread.locked ? t()('This thread is locked.') : t()('Replies are written in the game.')}>
			<ol class="flex flex-col gap-3">
				{#each data.posts as post (post.id)}
					<li class="flex gap-3 rounded bg-current/5 p-3 [overflow-wrap:anywhere] shadow-sm">
						{#if post.author}<img src={`${data.site.avatarImager}${post.author.look}&headonly=1&size=s`} alt="" class="h-8 w-8 shrink-0" loading="lazy" />{/if}
						<div class="min-w-0">
							<p class="text-sm">
								{#if post.author}<a href={home(post.author.username)} class="font-semibold hover:underline">{post.author.username}</a>{:else}<span class="font-semibold">?</span>{/if}
								<span class="opacity-75">· {when(post.created)}</span>
							</p>
							<p class="whitespace-pre-line">{post.message}</p>
						</div>
					</li>
				{:else}
					<li>{t()('No posts yet.')}</li>
				{/each}
			</ol>
		</ContentCard>
	{/if}
</div>

{#if data.readable && data.pages > 1}<Pagination page={data.page} pages={data.pages} />{/if}
