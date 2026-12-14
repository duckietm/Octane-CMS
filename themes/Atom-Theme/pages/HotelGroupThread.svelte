<script lang="ts">
	import ContentCard from '#theme/components/ContentCard.svelte';
	import { formatDateTime } from '#lib/datetime.ts';
	import { useTranslator } from '#lib/i18n.ts';
	import type { HotelGroupThreadData } from '#lib/theme.ts';

	/** One thread of a group forum, read-only: players write in the game. */
	let { data }: { data: HotelGroupThreadData } = $props();
	const t = useTranslator();
	const when = (seconds: number) => (seconds > 0 ? formatDateTime(new Date(seconds * 1000), data.locale) : '');
</script>

<svelte:head><title>{data.readable ? data.thread.subject : data.group.name} - {data.site.hotelName}</title></svelte:head>

<div class="col-span-12">
	{#if !data.readable}
		<ContentCard icon="camera-icon" title={t()('Forum')}>
			<p class="mb-3 text-sm"><a href={`/community/groups/${data.group.id}`} class="font-semibold hover:underline">&laquo; {data.group.name}</a></p>
			<p class="text-sm">{t()('Only members can read this forum.')}{data.user ? '' : ` ${t()('Log in to see more.')}`}</p>
		</ContentCard>
	{:else}
		<ContentCard icon="camera-icon" title={data.thread.subject} subtitle={data.thread.locked ? t()('This thread is locked.') : t()('Reply in the hotel, from the group forum.')}>
			<p class="mb-3 text-sm"><a href={`/community/groups/${data.group.id}`} class="font-semibold hover:underline">&laquo; {data.group.name}</a></p>
			<ol class="flex flex-col gap-3">
				{#each data.comments as comment (comment.id)}
					<li class="flex gap-3 rounded border-2 border-current/15 p-3 [overflow-wrap:anywhere]">
						<img src={`${data.site.avatarImager}${comment.author.look}&headonly=1&head_direction=3`} alt="" width="54" height="62" loading="lazy" class="shrink-0 self-start" style="image-rendering: pixelated" />
						<div class="min-w-0">
							<p class="text-xs opacity-75"><a href={`/home/${encodeURIComponent(comment.author.username)}`} class="font-semibold hover:underline">{comment.author.username}</a> · {when(comment.at)}</p>
							{#if comment.message === null}<p class="text-sm italic opacity-75">{t()('This message has been hidden.')}</p>{:else}<p class="text-sm whitespace-pre-line">{comment.message}</p>{/if}
						</div>
					</li>
				{:else}
					<li class="text-sm opacity-75">{t()('No messages yet.')}</li>
				{/each}
			</ol>
		</ContentCard>
	{/if}
</div>
