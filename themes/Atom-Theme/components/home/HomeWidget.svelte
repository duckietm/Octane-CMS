<script lang="ts">
	import { formatDateTime } from '#lib/datetime.ts';
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import { useTranslator } from '#lib/i18n.ts';
	import type { HomeWidgetData, UserHomeData } from '#lib/theme.ts';

	/**
	 * What one home widget shows. Only the widgets placed on the home get data (data.widgets); a widget placed while
	 * editing shows its content once the home is saved.
	 */
	let { kind, data, interactive }: { kind: string | null; data: UserHomeData; interactive: boolean } = $props();
	const t = useTranslator();
	const widgets: HomeWidgetData = $derived(data.widgets);
	const owner = $derived(data.owner);
	const avatar = (look: string, extra = '') => `${data.site.avatarImager}${look}${extra}`;
	const home = (username: string) => `/home/${encodeURIComponent(username)}`;
	const pageLink = (name: string, number: number) => {
		const url = new URL(page.url.href);
		url.searchParams.set(name, String(number));
		return `${url.pathname}${url.search}`;
	};
	const since = (seconds: number) => new Date(seconds * 1000).toISOString().slice(0, 10);
	const stateColour: Record<string, string> = { open: 'bg-green-400', invisible: 'bg-gray-400', locked: 'bg-yellow-400', password: 'bg-red-400' };
</script>

{#snippet pager(name: string, current: number, pages: number)}
	{#if pages > 1}
		<div class="mt-2 flex items-center justify-between text-xs">
			{#if current > 1}<a data-sveltekit-noscroll href={pageLink(name, current - 1)} class="text-blue-500 hover:underline">&larr; {t()('Previous')}</a>{:else}<span></span>{/if}
			<span class="text-gray-500">{current} / {pages}</span>
			{#if current < pages}<a data-sveltekit-noscroll href={pageLink(name, current + 1)} class="text-blue-500 hover:underline">{t()('Next')} &rarr;</a>{:else}<span></span>{/if}
		</div>
	{/if}
{/snippet}

{#if kind === 'profile'}
	<div class="flex flex-col gap-2 p-2">
		<div class="flex items-start gap-3 border-b border-gray-200 pb-3 dark:border-gray-600">
			<div class="flex flex-col">
				<a class="font-bold text-blue-500 hover:underline" href={home(owner.username)}>{owner.username}</a>
				{#if owner.online}<span class="text-xs font-semibold text-green-500">{t()('Online')}</span>{:else}<span class="text-xs text-gray-400">{t()('Offline')}</span>{/if}
				{#if owner.memberSince > 0}<span class="mt-1 text-xs text-gray-500">{t()('Member since')} {since(owner.memberSince)}</span>{/if}
			</div>
			<img class="ml-auto h-auto w-16 [image-rendering:pixelated]" src={avatar(owner.look, '&direction=4&head_direction=4&size=m&gesture=sml')} alt={owner.username} />
		</div>
		<p class="text-xs text-gray-600 italic dark:text-gray-300">{owner.motto}</p>
		{#if widgets.tags?.length}
			<div class="flex flex-wrap gap-1">
				{#each widgets.tags as tag (tag)}<a href={`/community/tags?tag=${encodeURIComponent(tag)}`} class="rounded-full bg-gray-100 px-2 text-[11px] hover:bg-[var(--atom-accent,#eeb425)] hover:text-white dark:bg-gray-700">{tag}</a>{/each}
			</div>
		{/if}
	</div>
{:else if kind === 'rooms' && widgets.rooms}
	<div class="flex max-h-72 flex-col gap-1 overflow-y-auto p-1">
		{#each widgets.rooms as room (room.id)}
			<div class="flex items-center gap-2 border-b border-gray-200 py-1 dark:border-gray-600">
				<span class={['h-3 w-3 shrink-0 rounded-full', stateColour[room.state] ?? 'bg-gray-300']} title={room.state}></span>
				<div class="min-w-0">
					<p class="truncate text-xs font-bold">{room.name}</p>
					<p class="truncate text-[10px] text-gray-500">{room.description}</p>
				</div>
				<span class="ml-auto text-[10px] text-gray-500">{room.users}</span>
			</div>
		{:else}
			<p class="text-center text-xs text-gray-500">{t()(':username does not have any rooms yet.', { username: owner.username })}</p>
		{/each}
	</div>
{:else if kind === 'badges' && widgets.badges}
	<div class="p-1">
		<div class="grid grid-cols-4 gap-1">
			{#each widgets.badges.codes as code, index (`${code}-${index}`)}
				<img class="h-10 w-10 object-none" src={`${data.site.badgesPath}${code}.gif`} alt={code} title={code} loading="lazy" />
			{:else}
				<p class="col-span-4 text-center text-xs text-gray-500">{t()(':username does not have any badges yet.', { username: owner.username })}</p>
			{/each}
		</div>
		{@render pager('badges', widgets.badges.page, widgets.badges.pages)}
	</div>
{:else if kind === 'friends' && widgets.friends}
	<div class="flex flex-col gap-1 p-1">
		<div class="grid grid-cols-2 gap-1.5">
			{#each widgets.friends.users as friend (friend.username)}
				<div class="flex items-center gap-2 rounded border border-gray-200 bg-gray-50 p-1 dark:border-gray-600 dark:bg-gray-700">
					<img class="h-14 w-8 object-cover object-[-7px_-7px] [image-rendering:pixelated]" src={avatar(friend.look, '&direction=4&head_direction=4&action=sml&size=s')} alt="" loading="lazy" />
					<a class="block truncate text-xs font-semibold text-blue-500 hover:underline" href={home(friend.username)}>{friend.username}</a>
				</div>
			{:else}
				<p class="col-span-2 text-center text-xs text-gray-500">{t()(':username does not have any friends yet.', { username: owner.username })}</p>
			{/each}
		</div>
		{@render pager('friends', widgets.friends.page, widgets.friends.pages)}
	</div>
{:else if kind === 'groups' && widgets.groups}
	<div class="flex max-h-72 flex-col gap-1 overflow-y-auto p-1">
		{#each widgets.groups as group (group.id)}
			<div class="flex items-center gap-2 border-b border-gray-200 py-1 dark:border-gray-600">
				{#if data.groupBadgesPath && group.badge}<img src={`${data.groupBadgesPath}${group.badge}.gif`} alt="" class="h-10 w-10 shrink-0 object-none" loading="lazy" />{/if}
				<p class="truncate text-xs font-bold">{group.name}</p>
			</div>
		{:else}
			<p class="text-center text-xs text-gray-500">{t()(':username is not in any groups yet.', { username: owner.username })}</p>
		{/each}
	</div>
{:else if kind === 'rating' && widgets.rating}
	{const rating = $derived(widgets.rating)}
	{const mayRate = $derived(interactive && data.signedIn && !data.isMe)}
	<form method="POST" action="?/rate" {@attach enhance(() => async ({ update }) => update({ reset: false, invalidateAll: true }))} class="flex flex-col items-center gap-2 p-2">
		<p class="text-xs font-semibold">{t()('Average rating: :n', { n: rating.average.toFixed(1) })}</p>
		<div class="flex gap-1">
			{#each [1, 2, 3, 4, 5] as star (star)}
				<button
					name="rating"
					value={star}
					disabled={!mayRate}
					class={['text-xl leading-none', (rating.mine ?? Math.round(rating.average)) >= star ? 'text-yellow-400' : 'text-gray-300 dark:text-gray-600', mayRate ? 'cursor-pointer hover:text-yellow-500' : 'cursor-default']}
					aria-label={t()('Rate :n stars', { n: star })}>&#9733;</button
				>
			{/each}
		</div>
		<div class="flex flex-col items-center text-xs text-gray-500">
			<span>{t()(':n votes total', { n: rating.total })}</span>
			<span>{t()('(:n users voted 4 or better)', { n: rating.positive })}</span>
			{#if rating.mine}<span>{t()('You rated :n', { n: rating.mine })}</span>{/if}
		</div>
	</form>
{:else if kind === 'guestbook' && widgets.guestbook}
	<div class="flex max-h-96 flex-col gap-2 overflow-y-auto p-1">
		{#if interactive && data.signedIn && !data.isMe}
			<form method="POST" action="?/message" {@attach enhance(() => async ({ update }) => update({ invalidateAll: true }))} class="flex flex-col gap-1 border-b border-gray-200 pb-2 dark:border-gray-600">
				<textarea name="content" maxlength="500" rows="2" required class="w-full rounded border border-gray-200 p-2 text-xs dark:border-gray-600 dark:bg-gray-700" placeholder={t()('Leave a message')}></textarea>
				<button class="self-end rounded bg-blue-500 px-3 py-1 text-xs font-semibold text-white hover:bg-blue-600">{t()('Post')}</button>
			</form>
		{/if}
		{#each widgets.guestbook as message (message.id)}
			<div class="flex gap-2 border-b border-gray-200 pb-2 dark:border-gray-600">
				<img class="h-14 w-8 shrink-0 object-cover object-[-9px_-7px] [image-rendering:pixelated]" src={avatar(message.look, '&direction=4&head_direction=4&action=sml&size=s')} alt="" loading="lazy" />
				<div class="flex min-w-0 flex-1 flex-col">
					<div class="flex items-center gap-1">
						<span class={['h-2 w-2 shrink-0 rounded-full', message.online ? 'bg-green-500' : 'bg-gray-400']}></span>
						<a class="truncate text-xs font-semibold text-blue-500 hover:underline" href={home(message.username)}>{message.username}</a>
						{#if interactive && message.mayDelete}
							<form method="POST" action="?/deleteMessage" {@attach enhance(() => async ({ update }) => update({ invalidateAll: true }))} class="ml-auto">
								<input type="hidden" name="message_id" value={message.id} />
								<button class="text-sm leading-none text-red-400 hover:text-red-600" aria-label={t()('Delete')}>&times;</button>
							</form>
						{/if}
					</div>
					<p class="mt-1 max-h-[100px] overflow-y-auto text-xs break-words whitespace-pre-line text-gray-700 dark:text-gray-300">{message.content}</p>
					{#if message.createdAt}<span class="mt-1 text-[10px] text-gray-400">{formatDateTime(new Date(message.createdAt), data.locale)}</span>{/if}
				</div>
			</div>
		{:else}
			<p class="text-center text-xs text-gray-500">{t()(":username hasn't received any messages yet.", { username: owner.username })}</p>
		{/each}
	</div>
{:else}
	<p class="p-2 text-center text-xs text-gray-500">{t()('Save your home to see this widget.')}</p>
{/if}
