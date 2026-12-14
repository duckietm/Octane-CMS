<script lang="ts">
	import { formatDateTime } from '#lib/datetime.ts';
	import Empty from '#lib/housekeeping/Empty.svelte';
	import Icon from '#lib/housekeeping/Icon.svelte';
	import PageHead from '#lib/housekeeping/PageHead.svelte';
	import Panel from '#lib/housekeeping/Panel.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();
	const t = useTranslator();
	const group = $derived(data.group);
	const when = (seconds: number) => (seconds > 0 ? formatDateTime(new Date(seconds * 1000), data.locale) : '–');
	const ROLE: Record<string, string> = { owner: 'Owner', admin: 'Admin', member: 'Member', request: 'Asked to join' };
	const JOIN: Record<string, string> = { open: 'Open', exclusive: 'Exclusive', closed: 'Closed' };
	const READ: Record<string, string> = { EVERYONE: 'Everyone reads the forum', MEMBERS: 'Members read the forum', ADMINS: 'Admins read the forum' };
</script>

<PageHead title={group.name} subtitle={`#${group.id} · ${t()(JOIN[group.join])} · ${t()(':n members', { n: data.memberCount })}`}>
	{#snippet actions()}
		<a href="/housekeeping/groups" class="hk-btn"><Icon name="back" />{t()('Groups')}</a>
		<a href={`/community/groups/${group.id}`} target="_blank" class="hk-btn"><Icon name="external" />{t()('Group page')}</a>
	{/snippet}
</PageHead>

<div class="grid grid-cols-1 gap-5 xl:grid-cols-3 xl:items-start">
	<div class="flex flex-col gap-5 xl:col-span-2">
		<Panel title={t()('Group')}>
			<dl class="hk-dl">
				<dt>{t()('Owner')}</dt><dd>{#if group.owner}<a href={`/housekeeping/users/${group.owner.id}`}>{group.owner.username}</a>{:else}–{/if}</dd>
				<dt>{t()('Room')}</dt><dd>{#if group.room}{group.room.name} <span class="hk-muted text-xs">#{group.room.id}</span>{:else}–{/if}</dd>
				<dt>{t()('Created')}</dt><dd>{when(group.created)}</dd>
				<dt>{t()('Forum')}</dt><dd>{group.forum ? t()(READ[group.readForum]) : t()('Off')}</dd>
				<dt>{t()('Description')}</dt><dd class="whitespace-pre-line [overflow-wrap:anywhere]">{group.description || '–'}</dd>
			</dl>
			<p class="hk-muted mt-3 text-xs">{t()('To act on a member, open their player page: ban, mute or kick from there. A group is changed in the game, by its owner or by staff with the in-game tools.')}</p>
		</Panel>

		<Panel title={t()('Forum threads')} subtitle={t()('Hidden threads and messages are shown here, marked, with who hid them.')} flush>
			{#if data.threads.length === 0}
				<Empty text={t()('No threads.')} />
			{:else}
				<div class="hk-table-wrap">
					<table class="hk-table">
						<thead><tr><th>{t()('Thread')}</th><th>{t()('Started by')}</th><th class="hk-num">{t()('Posts')}</th><th>{t()('Last post')}</th></tr></thead>
						<tbody>
							{#each data.threads as thread (thread.id)}
								<tr aria-current={data.thread?.id === thread.id ? 'true' : undefined}>
									<td class="[overflow-wrap:anywhere]">
										<a class="hk-row-link" href={`?thread=${thread.id}#messages`} data-sveltekit-noscroll>{thread.subject}</a>
										{#if thread.pinned}<span class="hk-badge">{t()('Pinned')}</span>{/if}{#if thread.locked}<span class="hk-badge">{t()('Locked')}</span>{/if}{#if thread.hidden}<span class="hk-badge hk-badge-red">{thread.hiddenBy ? t()('Hidden by :name', { name: thread.hiddenBy }) : t()('Hidden')}</span>{/if}
									</td>
									<td><a href={`/housekeeping/users/${thread.opener.id}`}>{thread.opener.username}</a></td>
									<td class="hk-num">{thread.posts}</td>
									<td class="text-xs whitespace-nowrap">{when(thread.updated)}</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			{/if}
		</Panel>

		{#if data.thread}
			<div id="messages">
				<Panel title={data.thread.subject} subtitle={t()(':n messages', { n: data.thread.comments.length })} flush>
					{#if data.thread.comments.length === 0}
						<Empty text={t()('No messages.')} />
					{:else}
						<ul class="hk-feed">
							{#each data.thread.comments as comment (comment.id)}
								<li class="flex-col items-start! gap-1">
									<span class="flex flex-wrap items-center gap-2 text-xs"><a href={`/housekeeping/users/${comment.author.id}`} class="font-semibold">{comment.author.username}</a><span class="hk-muted">{when(comment.at)}</span>{#if comment.hidden}<span class="hk-badge hk-badge-red">{comment.hiddenBy ? t()('Hidden by :name', { name: comment.hiddenBy }) : t()('Hidden')}</span>{/if}</span>
									<span class={['text-sm whitespace-pre-line [overflow-wrap:anywhere]', comment.hidden && 'hk-muted']}>{comment.message}</span>
								</li>
							{/each}
						</ul>
					{/if}
				</Panel>
			</div>
		{/if}
	</div>

	<Panel title={t()('Members')} subtitle={t()(':n members', { n: data.memberCount })} flush>
		<ul class="hk-feed">
			{#each data.members as member (member.id)}
				<li>
					<a href={`/housekeeping/users/${member.id}`} class="font-semibold">{member.username}</a>
					<span class="flex flex-wrap gap-1"><span class={['hk-badge', member.role === 'request' && 'hk-badge-amber']}>{t()(ROLE[member.role])}</span>{#if member.online}<span class="hk-badge hk-badge-green">{t()('Online')}</span>{/if}</span>
				</li>
			{/each}
		</ul>
	</Panel>
</div>
