<script lang="ts">
	import { enhance } from '$app/forms';
	import Empty from '#lib/housekeeping/Empty.svelte';
	import Flash from '#lib/housekeeping/Flash.svelte';
	import PageHead from '#lib/housekeeping/PageHead.svelte';
	import Panel from '#lib/housekeeping/Panel.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { ActionData, PageData } from './$types';

	/** The navigator: the categories players file their rooms under, and the featured room lists. */
	let { data, form }: { data: PageData; form: ActionData } = $props();
	const t = useTranslator();
	const nextOrder = (orders: number[]) => (orders.length ? Math.max(...orders) + 1 : 1);
	const ask = (text: string) => ({ cancel }: { cancel: () => void }) => {
		if (!confirm(text)) cancel();
	};
</script>

<PageHead title={t()('Navigator')} subtitle={t()('The room categories and featured rooms of the in-game navigator. After each change the emulator reloads the navigator.')} />

<Flash success={form && 'success' in form ? form.success : null} error={form && 'error' in form ? form.error : null} />
{#if !data.live}
	<div class="hk-alert hk-alert-info mb-4"><span>{t()('The emulator cannot be reached right now: changes are saved and show in the hotel after its next navigator reload.')}</span></div>
{/if}
{#if data.orphans.length > 0}
	<div class="hk-alert hk-alert-danger mb-4">
		<span>{t()('Some rooms are filed under categories that no longer exist, so the navigator hides them:')} {data.orphans.map((o) => `#${o.category} (${o.rooms})`).join(', ')}</span>
	</div>
{/if}

{#snippet categoryFields(c: { caption: string; minRank: number; maxUsers: number; order: number; canTrade: boolean; official: boolean; thumbnails: boolean })}
	<label class="hk-field md:col-span-2"><span class="hk-label">{t()('Caption')}</span><input name="caption" value={c.caption} required maxlength={data.limits.caption} class="hk-input" /></label>
	<label class="hk-field"><span class="hk-label">{t()('Lowest rank that sees it')}</span><input name="min_rank" type="number" min="0" max={data.limits.rank} value={c.minRank} class="hk-input" /></label>
	<label class="hk-field"><span class="hk-label">{t()('Most players per room')}</span><input name="max_users" type="number" min="1" max={data.limits.maxUsers} value={c.maxUsers} class="hk-input" /></label>
	<label class="hk-field"><span class="hk-label">{t()('Order')}</span><input name="order" type="number" value={c.order} class="hk-input" /></label>
	<div class="flex flex-wrap items-center gap-4 text-sm md:col-span-2">
		<label class="inline-flex items-center gap-1"><input type="checkbox" name="can_trade" checked={c.canTrade} />{t()('Trading allowed')}</label>
		<label class="inline-flex items-center gap-1"><input type="checkbox" name="official" checked={c.official} />{t()('Official category')}</label>
		<label class="inline-flex items-center gap-1"><input type="checkbox" name="thumbnails" checked={c.thumbnails} />{t()('Rooms as thumbnails')}</label>
	</div>
{/snippet}

<Panel title={t()('Room categories')} subtitle={t()('Players choose one of these for their room. A category with rooms in it cannot be deleted.')} flush>
	{#if data.categories.length === 0}
		<Empty text={t()('No categories yet.')} />
	{:else}
		<div class="hk-table-wrap">
			<table class="hk-table">
				<thead><tr><th>{t()('Caption')}</th><th class="hk-num">{t()('Rank')}</th><th class="hk-num">{t()('Rooms')}</th><th class="hk-num">{t()('Order')}</th><th class="hk-actions"></th></tr></thead>
				<tbody>
					{#each data.categories as c (c.id)}
						<tr>
							<td>
								<details>
									<summary class="cursor-pointer"><strong>{c.caption}</strong> <span class="hk-muted text-xs">#{c.id} · {c.key}</span>{c.official ? ` · ${t()('Official')}` : ''}</summary>
									<form method="POST" action="?/saveCategory" {@attach enhance()} class="hk-form-grid mt-3 md:grid-cols-2">
										<input type="hidden" name="id" value={c.id} />
										{@render categoryFields(c)}
										<div class="md:col-span-2"><button class="hk-btn hk-btn-primary hk-btn-sm">{t()('Save')}</button></div>
									</form>
								</details>
							</td>
							<td class="hk-num">{c.minRank}</td>
							<td class="hk-num">{c.rooms}</td>
							<td class="hk-num">{c.order}</td>
							<td class="hk-actions">
								<form method="POST" action="?/deleteCategory" {@attach enhance(ask(t()('Delete this category?')))}>
									<input type="hidden" name="id" value={c.id} />
									<button class="hk-btn hk-btn-ghost hk-btn-sm" disabled={c.rooms > 0} title={c.rooms > 0 ? t()('Rooms are filed under this category: move them to another one first.') : undefined}>{t()('Delete')}</button>
								</form>
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{/if}
	<details class="p-4">
		<summary class="hk-btn hk-btn-sm cursor-pointer">{t()('New category')}</summary>
		<form method="POST" action="?/saveCategory" {@attach enhance()} class="hk-form-grid mt-3 md:grid-cols-2">
			{@render categoryFields({ caption: '', minRank: 1, maxUsers: 50, order: nextOrder(data.categories.map((c) => c.order)), canTrade: true, official: false, thumbnails: false })}
			<div class="md:col-span-2"><button class="hk-btn hk-btn-primary hk-btn-sm">{t()('Create')}</button></div>
		</form>
	</details>
</Panel>

<div class="mt-5">
	<Panel title={t()('Featured rooms')} subtitle={t()('Lists of rooms the navigator puts forward. A list with rooms in it cannot be deleted.')}>
		{#if data.lists.length === 0}
			<Empty text={t()('No featured lists yet.')} />
		{/if}
		<div class="grid grid-cols-1 gap-4 lg:grid-cols-2">
			{#each data.lists as list (list.id)}
				<div class="hk-card p-4">
					<form method="POST" action="?/saveList" {@attach enhance()} class="flex flex-wrap items-end gap-2">
						<input type="hidden" name="id" value={list.id} />
						<label class="hk-field grow"><span class="hk-label">{t()('Name')}</span><input name="name" value={list.name} required maxlength={data.limits.listName} class="hk-input" /></label>
						<label class="hk-field w-20"><span class="hk-label">{t()('Order')}</span><input name="order" type="number" value={list.order} class="hk-input" /></label>
						<label class="inline-flex items-center gap-1 pb-2 text-sm"><input type="checkbox" name="visible" checked={list.visible} />{t()('Visible')}</label>
						<button class="hk-btn hk-btn-sm">{t()('Save')}</button>
					</form>
					<ul class="mt-3 flex flex-col gap-1">
						{#each list.rooms as room (room.id)}
							<li class="flex items-center gap-2">
								<span class="grow">{room.name ?? t()('Deleted room')} <span class="hk-muted text-xs">#{room.id}</span></span>
								<form method="POST" action="?/roomVisible" {@attach enhance()}>
									<input type="hidden" name="list" value={list.id} /><input type="hidden" name="room" value={room.id} /><input type="hidden" name="visible" value={room.visible ? '0' : '1'} />
									<button class="hk-btn hk-btn-ghost hk-btn-sm">{room.visible ? t()('Hide') : t()('Show')}</button>
								</form>
								<form method="POST" action="?/removeRoom" {@attach enhance()}>
									<input type="hidden" name="list" value={list.id} /><input type="hidden" name="room" value={room.id} />
									<button class="hk-btn hk-btn-ghost hk-btn-sm">{t()('Remove')}</button>
								</form>
							</li>
						{/each}
					</ul>
					<div class="mt-3 flex flex-wrap items-end gap-2">
						<form method="POST" action="?/addRoom" {@attach enhance()} class="flex items-end gap-2">
							<input type="hidden" name="list" value={list.id} />
							<label class="hk-field"><span class="hk-label">{t()('Room number')}</span><input name="room" inputmode="numeric" required class="hk-input w-28" /></label>
							<button class="hk-btn hk-btn-sm">{t()('Add')}</button>
						</form>
						<form method="POST" action="?/deleteList" {@attach enhance(ask(t()('Delete this list?')))} class="ml-auto">
							<input type="hidden" name="id" value={list.id} />
							<button class="hk-btn hk-btn-ghost hk-btn-sm" disabled={list.rooms.length > 0}>{t()('Delete list')}</button>
						</form>
					</div>
				</div>
			{/each}
		</div>
		<form method="POST" action="?/saveList" {@attach enhance()} class="mt-4 flex flex-wrap items-end gap-2">
			<label class="hk-field"><span class="hk-label">{t()('New list')}</span><input name="name" required maxlength={data.limits.listName} class="hk-input" /></label>
			<input type="hidden" name="order" value={nextOrder(data.lists.map((l) => l.order))} />
			<input type="hidden" name="visible" value="1" />
			<button class="hk-btn hk-btn-primary hk-btn-sm">{t()('Create')}</button>
		</form>
	</Panel>
</div>
