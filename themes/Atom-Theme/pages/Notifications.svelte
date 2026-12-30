<script lang="ts">
	import { enhance } from '$app/forms';
	import { formatDateTime } from '#lib/datetime.ts';
	import ContentCard from '#theme/components/ContentCard.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { NotificationsData, NotificationsForm } from '#lib/theme.ts';

	/**
	 * The player's notifications: staff answers on their help tickets, messages on their home page, friend requests and
	 * currency other players sent. Opening one marks it read and goes where it leads; the kinds can be switched off.
	 */
	let { data, form }: { data: NotificationsData; form: NotificationsForm } = $props();
	const t = useTranslator();
	const feed = $derived(data.feed);
	const KIND: Record<string, string> = { support: 'Help tickets', home: 'Home page messages', friends: 'Friend requests', gifts: 'Currency received' };
	const when = (iso: string) => formatDateTime(new Date(iso), data.locale);
	/** A "one|many" text (Octane's plural keys), with :n filled in. */
	const counted = (key: string, n: number) => {
		const [one, many] = t()(key).split('|');
		return (n === 1 ? one! : (many ?? one!)).replace(':n', String(n));
	};
	const line = (item: (typeof data.feed.items)[number]) =>
		item.kind === 'support'
			? t()(':name answered your ticket ":title"', { name: item.actor ?? t()('Staff'), title: item.subject ?? '' })
			: item.kind === 'home'
				? t()(':name wrote on your home page', { name: item.actor ?? '?' })
				: item.kind === 'friends'
					? t()(':name wants to be your friend', { name: item.actor ?? '?' })
					: t()(':name sent you :amount :currency', { name: item.actor ?? '?', amount: item.amount ?? 0, currency: item.currency ?? '' });
</script>

<svelte:head><title>{t()('Notifications')} - {data.site.hotelName}</title></svelte:head>

<div class="col-span-12 flex flex-col gap-4 lg:col-span-8">
	<ContentCard icon="hotel-icon" title={t()('Notifications')} subtitle={feed.unread > 0 ? counted(':n unread|:n unread', feed.unread) : t()('All caught up')}>
		{#if form && 'error' in form}<p class="mb-3 rounded-lg bg-red-100 p-3 text-sm text-red-800 dark:bg-red-900/40 dark:text-red-200">{form.error}</p>{/if}
		{#if form && 'success' in form}<p class="mb-3 rounded-lg bg-green-100 p-3 text-sm text-green-800 dark:bg-green-900/40 dark:text-green-200">{form.success}</p>{/if}
		{#if feed.unread > 0}
			<form method="POST" action="?/readAll" {@attach enhance()} class="mb-3 flex justify-end">
				<button class="rounded-md border border-black/10 px-3 py-1 text-sm font-semibold hover:bg-black/5 dark:border-white/10 dark:hover:bg-white/5">{t()('Mark everything as read')}</button>
			</form>
		{/if}
		<ul class="flex flex-col gap-2">
			{#each feed.items as item (item.key)}
				<li>
					<form method="POST" action="?/open">
						<input type="hidden" name="key" value={item.key} />
						<button
							class={`flex w-full flex-wrap items-center gap-3 rounded-lg border p-3 text-left hover:bg-black/5 dark:hover:bg-white/5 ${item.read ? 'border-black/10 opacity-70 dark:border-white/10' : 'border-current/30 font-semibold'}`}
						>
							{#if !item.read}<span class="h-2 w-2 shrink-0 rounded-full bg-current" aria-hidden="true"></span>{/if}
							<span class="min-w-0 flex-1">
								<span class="block">{line(item)}</span>
								{#if item.excerpt}<span class="block truncate text-sm font-normal opacity-80">“{item.excerpt}”</span>{/if}
								<span class="block text-xs font-normal opacity-70">{t()(KIND[item.kind] ?? item.kind)}{item.at ? ` · ${when(item.at)}` : ''}{#if !item.read}<span class="sr-only"> · {t()('Unread')}</span>{/if}</span>
							</span>
						</button>
					</form>
				</li>
			{:else}
				<li class="opacity-70">{t()('No notifications.')}</li>
			{/each}
		</ul>
		{#if feed.pages > 1}
			<nav class="mt-4 flex items-center justify-between text-sm" aria-label={t()('Pages')}>
				{#if feed.page > 1}<a href={`?page=${feed.page - 1}`} class="font-semibold">&larr; {t()('Previous')}</a>{:else}<span></span>{/if}
				<span>{feed.page} / {feed.pages}</span>
				{#if feed.page < feed.pages}<a href={`?page=${feed.page + 1}`} class="font-semibold">{t()('Next')} &rarr;</a>{:else}<span></span>{/if}
			</nav>
		{/if}
	</ContentCard>
</div>

<div class="col-span-12 lg:col-span-4">
	<ContentCard icon="hotel-icon" title={t()('What to show')} subtitle={t()('Switch off what you do not want to hear about')}>
		<form method="POST" action="?/preferences" {@attach enhance()} class="flex flex-col gap-2">
			{#each data.kinds as kind (kind)}
				<label class="flex items-center gap-2"><input type="checkbox" name={kind} checked={!feed.muted.includes(kind)} />{t()(KIND[kind] ?? kind)}</label>
			{/each}
			<button class="mt-2 self-start rounded-md border border-black/10 px-3 py-1 text-sm font-semibold hover:bg-black/5 dark:border-white/10 dark:hover:bg-white/5">{t()('Save')}</button>
		</form>
	</ContentCard>
</div>
