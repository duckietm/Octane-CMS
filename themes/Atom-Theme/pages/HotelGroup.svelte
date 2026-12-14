<script lang="ts">
	import ContentCard from '#theme/components/ContentCard.svelte';
	import { formatDateTime } from '#lib/datetime.ts';
	import { imageError } from '#lib/imageError.ts';
	import { useTranslator } from '#lib/i18n.ts';
	import type { HotelGroupData } from '#lib/theme.ts';

	/** One group: what it is, who runs it, its members and, when this visitor may read it, its forum. */
	let { data }: { data: HotelGroupData } = $props();
	const t = useTranslator();
	/** The imager could not draw the badge: the group's initial shows instead. */
	let broken = $state(false);
	/** ':count member|:count members' style texts: the first half for one, the second for any other number. */
	const counted = (text: string, count: number) => (t()(text).split('|')[count === 1 ? 0 : 1] ?? t()(text)).replace(':count', String(count));
	const group = $derived(data.group);
	const when = (seconds: number) => (seconds > 0 ? formatDateTime(new Date(seconds * 1000), data.locale) : '');
	const JOIN: Record<string, string> = { open: 'Anyone can join', exclusive: 'Members are let in by an admin', closed: 'Closed to new members' };
	const ROLE: Record<string, string> = { owner: 'Owner', admin: 'Admin', member: 'Member' };
	const ACCESS: Record<string, string> = { MEMBERS: 'Only members can read this forum.', ADMINS: 'Only the group admins can read this forum.' };
</script>

<svelte:head><title>{group.name} - {data.site.hotelName}</title></svelte:head>

<div class="col-span-12 lg:col-span-8">
	<ContentCard icon="camera-icon" title={group.name} subtitle={t()(JOIN[group.join])}>
		<div class="flex gap-4 [overflow-wrap:anywhere]">
			<span class="flex size-16 shrink-0 items-center justify-center rounded bg-current/10 text-2xl font-bold">
				{#if group.badge && !broken}<img src={group.badge} alt="" width="39" height="39" class="scale-150" style="image-rendering: pixelated" {@attach imageError(() => (broken = true))} />{:else}{group.name.slice(0, 1)}{/if}
			</span>
			<div class="min-w-0 text-sm">
				{#if group.description}<p class="mb-2 whitespace-pre-line">{group.description}</p>{/if}
				{#if group.owner}<p>{t()('By :name', { name: group.owner.username })}</p>{/if}
				<p>{counted(':count member|:count members', data.memberCount)}{group.created ? ` · ${t()('Since :date', { date: when(group.created) })}` : ''}</p>
				{#if group.room}<p><a href={`/game/nitro?room=${group.room.id}`} class="font-semibold hover:underline">{t()('Visit the group room: :room', { room: group.room.name })}</a></p>{/if}
				{#if data.role}<p class="mt-2"><span class="rounded bg-green-600 px-2 py-0.5 text-xs font-semibold text-white">{t()(ROLE[data.role])}</span></p>{/if}
			</div>
		</div>
	</ContentCard>

	{#if data.forum.enabled}
		<div class="mt-4">
			<ContentCard icon="camera-icon" title={t()('Forum')}>
				{#if !data.forum.readable}
					<p class="text-sm">{t()(ACCESS[data.forum.access] ?? 'Only members can read this forum.')}{data.user ? '' : ` ${t()('Log in to see more.')}`}</p>
				{:else}
					<ul class="divide-y divide-current/15">
						{#each data.forum.threads as thread (thread.id)}
							<li class="flex flex-wrap items-baseline justify-between gap-2 py-2 [overflow-wrap:anywhere]">
								<a href={`/community/groups/${group.id}/forum/${thread.id}`} class="min-w-0 font-semibold hover:underline">{#if thread.pinned}📌 {/if}{thread.subject}{#if thread.locked} 🔒{/if}</a>
								<span class="text-xs opacity-75">{counted(':count post|:count posts', thread.posts)} · {thread.opener.username} · {when(thread.updated)}</span>
							</li>
						{:else}
							<li class="py-2 text-sm opacity-75">{t()('No threads yet.')}</li>
						{/each}
					</ul>
				{/if}
			</ContentCard>
		</div>
	{/if}
</div>

<div class="col-span-12 lg:col-span-4">
	<ContentCard icon="camera-icon" title={t()('Members')}>
		<ul class="grid grid-cols-3 gap-2">
			{#each data.members as member (member.id)}
				<li class="flex min-w-0 flex-col items-center text-center text-xs [overflow-wrap:anywhere]">
					<img src={`${data.site.avatarImager}${member.look}&headonly=1&head_direction=3`} alt="" width="54" height="62" loading="lazy" style="image-rendering: pixelated" />
					<a href={`/home/${encodeURIComponent(member.username)}`} class="font-semibold hover:underline">{member.username}</a>
					{#if member.role !== 'member'}<span class="opacity-75">{t()(ROLE[member.role] ?? '')}</span>{/if}
				</li>
			{/each}
		</ul>
		{#if data.memberCount > data.members.length}<p class="mt-2 text-xs opacity-75">{t()('And :count more', { count: data.memberCount - data.members.length })}</p>{/if}
	</ContentCard>
</div>
