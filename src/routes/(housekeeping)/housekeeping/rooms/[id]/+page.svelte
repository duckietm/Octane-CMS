<script lang="ts">
	import { enhance } from '$app/forms';
	import Flash from '#lib/housekeeping/Flash.svelte';
	import Icon from '#lib/housekeeping/Icon.svelte';
	import PageHead from '#lib/housekeeping/PageHead.svelte';
	import Panel from '#lib/housekeeping/Panel.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { ActionData, PageData } from './$types';

	/**
	 * One room: what it is, its settings, the door, the chat, who is inside, the owner, and deleting it. Every change
	 * goes through the emulator (players inside see it at once); without it the page only reads.
	 */
	let { data, form }: { data: PageData; form: ActionData } = $props();
	const t = useTranslator();
	const room = $derived(data.room);
	const can = $derived(data.live && data.mayChange);
	const DOOR: Record<string, string> = { open: 'Open', locked: 'Doorbell', password: 'Password', invisible: 'Invisible' };
	const TRADE: Record<number, string> = { 0: 'Nobody', 1: 'Only the owner', 2: 'Everyone' };
	const keep = () => async ({ update }: { update: (options?: { reset?: boolean }) => Promise<void> }) => update({ reset: false });
</script>

<PageHead title={room.name} subtitle={`#${room.id} · ${room.owner.name}`}>
	{#snippet actions()}<a href="/housekeeping/rooms" class="hk-btn"><Icon name="back" />{t()('Rooms')}</a>{/snippet}
</PageHead>

<Flash success={form && 'success' in form ? form.success : null} error={form && 'error' in form ? form.error : null} />
{#if !data.live}
	<div class="hk-alert hk-alert-info mb-4"><span>{t()('The emulator cannot be reached right now: the room can be read, but changes wait until it runs.')}</span></div>
{:else if !data.mayChange}
	<div class="hk-alert hk-alert-info mb-4"><span>{t()('The owner of this room is of your rank or higher: you can read it, not change it.')}</span></div>
{/if}

<div class="grid grid-cols-1 gap-5 xl:grid-cols-3 xl:items-start">
	<Panel title={t()('Room')}>
		<dl class="hk-dl">
			<dt>{t()('Owner')}</dt><dd><a href={`/housekeeping/users/${room.owner.id}`}>{room.owner.name}</a></dd>
			<dt>{t()('Players')}</dt><dd>{room.users} / {room.usersMax}</dd>
			<dt>{t()('Door')}</dt><dd>{t()(DOOR[room.state] ?? room.state)}</dd>
			<dt>{t()('Score')}</dt><dd>{room.score}</dd>
			<dt>{t()('Model')}</dt><dd class="hk-mono">{room.model}</dd>
			<dt>{t()('Group')}</dt><dd>{room.group?.name ?? '–'}</dd>
			<dt>{t()('Public room')}</dt><dd>{room.public ? t()('Yes') : t()('No')}</dd>
			<dt>{t()('Staff pick')}</dt><dd>{room.staffPicked ? t()('Yes') : t()('No')}</dd>
		</dl>
	</Panel>

	<div class="xl:col-span-2">
		<Panel title={t()('Settings')} subtitle={t()('Saved by the emulator: players inside see the change at once.')}>
			<form method="POST" action="?/settings" {@attach enhance(keep)} class="hk-form-grid md:grid-cols-2">
				<label class="hk-field md:col-span-2"><span class="hk-label">{t()('Name')}</span><input name="name" value={room.name} required maxlength={data.limits.name} class="hk-input" disabled={!can} /></label>
				<label class="hk-field md:col-span-2"><span class="hk-label">{t()('Description')}</span><textarea name="description" maxlength={data.limits.description} class="hk-input" disabled={!can}>{room.description}</textarea></label>
				<label class="hk-field"><span class="hk-label">{t()('Category')}</span>
					<select name="category" class="hk-input" disabled={!can}>
						{#each data.categories as category (category.id)}<option value={category.id} selected={category.id === room.category}>{category.caption}</option>{/each}
					</select>
				</label>
				<label class="hk-field"><span class="hk-label">{t()('Most players')}</span><input name="users_max" type="number" min="1" max={data.limits.usersMax} value={room.usersMax} class="hk-input" disabled={!can} /></label>
				<label class="hk-field"><span class="hk-label">{t()('Who may trade')}</span>
					<select name="trade_mode" class="hk-input" disabled={!can}>
						{#each data.tradeModes as mode (mode)}<option value={mode} selected={mode === room.tradeMode}>{t()(TRADE[mode] ?? String(mode))}</option>{/each}
					</select>
				</label>
				<label class="hk-field"><span class="hk-label">{t()('Tags (at most two, comma separated)')}</span><input name="tags" value={room.tags.join(', ')} class="hk-input" disabled={!can} /></label>
				<div class="md:col-span-2 md:justify-self-end"><button class="hk-btn hk-btn-primary" disabled={!can}>{t()('Save')}</button></div>
			</form>
		</Panel>
	</div>
</div>

<div class="mt-5 grid grid-cols-1 gap-5 xl:grid-cols-3 xl:items-start">
	<Panel title={t()('Door and chat')}>
		<div class="flex flex-wrap gap-2">
			{#if room.state === 'open'}
				<form method="POST" action="?/close" {@attach enhance()}><button class="hk-btn" disabled={!can}>{t()('Put a doorbell on it')}</button></form>
			{:else}
				<form method="POST" action="?/open" {@attach enhance()}><button class="hk-btn" disabled={!can}>{t()('Open the door')}</button></form>
			{/if}
			<form method="POST" action="?/mute" {@attach enhance()}><button class="hk-btn" disabled={!can}>{t()('Mute the room')}</button></form>
			<form method="POST" action="?/unmute" {@attach enhance()}><button class="hk-btn" disabled={!can}>{t()('Let it talk again')}</button></form>
		</div>
	</Panel>

	<Panel title={t()('Players inside')} subtitle={t()(':n now', { n: room.users })}>
		<form method="POST" action="?/kickAll" {@attach enhance(({ cancel }) => { if (!confirm(t()('Send everybody out of this room?'))) cancel(); })}>
			<button class="hk-btn" disabled={!can || room.users === 0}>{t()('Send everybody out')}</button>
		</form>
	</Panel>

	<Panel title={t()('Owner')}>
		<form method="POST" action="?/transfer" {@attach enhance(keep)} class="flex flex-col gap-2">
			<label class="hk-field"><span class="hk-label">{t()('New owner (player name)')}</span><input name="owner" required maxlength="50" class="hk-input" disabled={!can} /></label>
			<button class="hk-btn self-start" disabled={!can}>{t()('Give the room')}</button>
		</form>
	</Panel>
</div>

<div class="mt-5">
	<Panel title={t()('Delete the room')} subtitle={t()('As its owner does in the game: furni, bots and pets go back to their owners. It cannot be undone.')}>
		<form method="POST" action="?/delete" {@attach enhance()} class="flex flex-wrap items-end gap-2">
			<label class="hk-field"><span class="hk-label">{t()('Type :id to confirm', { id: room.id })}</span><input name="confirm" inputmode="numeric" autocomplete="off" class="hk-input w-40" disabled={!can} /></label>
			<button class="hk-btn hk-btn-danger" disabled={!can}>{t()('Delete for good')}</button>
		</form>
	</Panel>
</div>
