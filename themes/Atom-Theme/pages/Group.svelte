<script lang="ts">
	import ContentCard from '#theme/components/ContentCard.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { GroupData } from '#lib/theme.ts';

	/** A group: its badge, story and leader, its members (leaders first) and its forum, as the game lets the viewer read it. */
	let { data }: { data: GroupData } = $props();
	const t = useTranslator();
	const date = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString(data.locale) : '');
	const home = (username: string) => `/home/${encodeURIComponent(username)}`;
	const ROLE: Record<string, string> = { owner: 'Owner', admin: 'Admin', member: 'Member' };
	const JOIN: Record<string, string> = { open: 'Anyone may join', request: 'Players ask to join', closed: 'Closed to new members' };
	const ACCESS: Record<string, string> = { MEMBERS: "Only the group's members can read its forum.", ADMINS: "Only the group's admins can read its forum." };
</script>

<svelte:head><title>{data.group.name} - {data.site.hotelName}</title></svelte:head>

<div class="col-span-12 flex flex-col gap-4">
	<ContentCard icon="camera-icon" title={data.group.name} subtitle={t()(JOIN[data.group.join]!)}>
		<div class="flex flex-col gap-4 sm:flex-row [overflow-wrap:anywhere]">
			<span class="flex h-16 w-16 shrink-0 items-center justify-center rounded bg-current/10 text-2xl font-semibold">
				{#if data.group.badge}<img src={data.group.badge} alt="" class="h-16 w-16 object-none" />{:else}{data.group.name.charAt(0).toUpperCase()}{/if}
			</span>
			<div class="min-w-0">
				{#if data.group.description}<p class="whitespace-pre-line">{data.group.description}</p>{/if}
				<p class="mt-2 text-sm opacity-75">
					{#if data.group.owner}{t()('Led by')} <a href={home(data.group.owner.username)} class="font-semibold hover:underline">{data.group.owner.username}</a>{' · '}{/if}
					{t()('Members: :count', { count: data.memberCount })}{#if data.group.created}{' · '}{t()('Since :date', { date: date(data.group.created) })}{/if}
				</p>
				{#if data.role}<p class="mt-1 text-sm font-semibold">{t()('You are in this group: :role', { role: t()(ROLE[data.role]!) })}</p>{/if}
				{#if data.group.room}<a href={`/game/nitro?room=${data.group.room.id}`} class="mt-2 inline-block rounded border border-current/30 px-3 py-1.5 text-sm font-semibold hover:bg-current/10">{t()('Go to :room', { room: data.group.room.name })}</a>{/if}
			</div>
		</div>
	</ContentCard>

	<div class="grid grid-cols-1 gap-4 lg:grid-cols-3">
		<div class="lg:col-span-2">
			<ContentCard icon="camera-icon" title={t()('Forum')}>
				{#if !data.forum.enabled}
					<p>{t()('This group has no forum.')}</p>
				{:else if !data.forum.readable}
					<p>{t()(ACCESS[data.forum.access] ?? ACCESS.ADMINS!)}</p>
				{:else}
					<ul class="divide-y divide-current/15">
						{#each data.forum.threads as thread (thread.id)}
							<li class="flex items-center justify-between gap-3 py-2 [overflow-wrap:anywhere]">
								<div class="min-w-0">
									<a href={`/community/groups/${data.group.id}/thread/${thread.id}`} class="font-semibold hover:underline">{thread.subject}</a>
									<p class="text-xs opacity-75">
										{#if thread.pinned}<span class="font-semibold">{t()('Pinned')}</span>{' · '}{/if}{#if thread.locked}{t()('Locked')}{' · '}{/if}{#if thread.author}{t()('By :name', { name: thread.author })}{' · '}{/if}{date(thread.updated)}
									</p>
								</div>
								<span class="shrink-0 text-sm">{t()('Posts: :count', { count: thread.posts })}</span>
							</li>
						{:else}
							<li class="py-2">{t()('No threads yet. Threads are started in the game.')}</li>
						{/each}
					</ul>
				{/if}
			</ContentCard>
		</div>
		<ContentCard icon="camera-icon" title={t()('Members')}>
			<ul class="flex flex-col gap-2">
				{#each data.members as member (member.username)}
					<li class="flex items-center gap-2">
						<img src={`${data.site.avatarImager}${member.look}&headonly=1&size=s`} alt="" class="h-8 w-8" loading="lazy" />
						<a href={home(member.username)} class="min-w-0 truncate font-semibold hover:underline">{member.username}</a>
						{#if member.role !== 'member'}<span class="ml-auto text-xs opacity-75">{t()(ROLE[member.role]!)}</span>{/if}
					</li>
				{/each}
			</ul>
			{#if data.memberCount > data.members.length}<p class="mt-2 text-sm opacity-75">{t()('And :count more', { count: data.memberCount - data.members.length })}</p>{/if}
		</ContentCard>
	</div>
</div>
