<script lang="ts">
	import { deserialize } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import HomeWidget from '#theme/components/home/HomeWidget.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { HomeInventoryEntry, HomePlacedItem, HomeShopItem, UserHomeData, UserHomeForm } from '#lib/theme.ts';

	/**
	 * A player's home: a canvas of stickers, notes and widgets on a background. Its owner edits it in place (drag,
	 * flip, colour, note text, remove), places items from their inventory and buys new ones in the home shop.
	 * Everything is checked again by the server when it is saved or bought. The hotel look of Atom's page: the logic,
	 * the canvas maths and the widgets are Atom's, only the bar, the edit panel, the bag dialog and the toast differ.
	 */
	let { data, form }: { data: UserHomeData; form: UserHomeForm } = $props();
	const t = useTranslator();

	type Item = HomePlacedItem;
	type Tab = 's' | 'n' | 'w' | 'b';
	type ShopTab = { type: Exclude<Tab, 's'> } | { category: number };

	const clone = <T,>(value: T): T => structuredClone(value);
	const image = (path: string) => (path.startsWith('/') || path.startsWith('http') ? path : `/storage/${path}`);

	let editing = $state(false);
	let saving = $state(false);
	// Rendered on the server too, so the home shows without waiting for the browser.
	const fresh = () => ({ items: clone(data.items), background: clone(data.background), bag: clone(data.editor?.inventory ?? []), balance: clone(data.editor?.balance ?? {}) });
	const start = fresh();
	let items = $state<Item[]>(start.items);
	let background = $state<Item | null>(start.background);
	let bag = $state<HomeInventoryEntry[]>(start.bag);
	let balance = $state<Record<string, number>>(start.balance);
	let selectedId = $state<number | null>(null);
	let toast = $state<{ text: string; error: boolean } | null>(null);

	// Fresh data from the server replaces the local copy whenever the owner is not in the middle of editing.
	$effect(() => {
		if (editing) return;
		({ items, background, bag, balance } = fresh());
		selectedId = null;
	});

	$effect(() => {
		if (form && 'error' in form && form.error) say(form.error, true);
		else if (form && 'success' in form && form.success) say(form.success);
	});

	let toastTimer: ReturnType<typeof setTimeout> | undefined;
	const say = (text: string, error = false) => {
		toast = { text, error };
		clearTimeout(toastTimer);
		toastTimer = setTimeout(() => (toast = null), 3500);
	};

	const selected = $derived(items.find((item) => item.id === selectedId) ?? null);
	const nextZ = () => Math.max(0, ...items.map((item) => item.z)) + 1;
	const randomSpot = () => ({ x: 60 + Math.floor(Math.random() * Math.max(1, data.canvas.width - 360)), y: 60 + Math.floor(Math.random() * 400) });

	// --- Dragging (mouse, pen and touch alike) ---
	let canvas: HTMLDivElement | undefined = $state();
	let drag: { item: Item; dx: number; dy: number; width: number; height: number } | null = null;

	const point = (event: PointerEvent) => {
		const box = canvas!.getBoundingClientRect();
		const scale = box.width / data.canvas.width;
		return { x: (event.clientX - box.left) / scale, y: (event.clientY - box.top) / scale, scale };
	};

	const startDrag = (event: PointerEvent, item: Item) => {
		if (!editing || !canvas || event.button > 0) return;
		const element = event.currentTarget as HTMLElement;
		const at = point(event);
		selectedId = item.id;
		item.z = nextZ();
		drag = { item, dx: at.x - item.x, dy: at.y - item.y, width: element.offsetWidth, height: element.offsetHeight };
		element.setPointerCapture(event.pointerId);
		event.preventDefault();
	};

	const moveDrag = (event: PointerEvent) => {
		if (!drag) return;
		const at = point(event);
		drag.item.x = Math.round(Math.max(0, Math.min(at.x - drag.dx, data.canvas.width - Math.min(drag.width, data.canvas.width - 10))));
		drag.item.y = Math.round(Math.max(0, Math.min(at.y - drag.dy, data.canvas.height - Math.min(drag.height, data.canvas.height - 10))));
	};

	const endDrag = () => (drag = null);

	const nudge = (event: KeyboardEvent, item: Item) => {
		if (!editing) return;
		const step = event.shiftKey ? 10 : 1;
		const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
		const move = moves[event.key];
		if (move) {
			item.x = Math.max(0, Math.min(data.canvas.width - 10, item.x + move[0]));
			item.y = Math.max(0, Math.min(data.canvas.height - 10, item.y + move[1]));
			event.preventDefault();
		} else if (event.key === 'Delete') remove(item);
		else if (event.key === 'Enter' || event.key === ' ') {
			selectedId = selectedId === item.id ? null : item.id;
			event.preventDefault();
		}
	};

	// --- Editing ---
	const toBag = (item: Item) => {
		const entry = bag.find((each) => each.homeItemId === item.homeItemId);
		if (entry) entry.ids.push(item.id);
		else bag.push({ homeItemId: item.homeItemId, type: item.type, name: item.name, image: item.image, ids: [item.id] });
	};

	const remove = (item: Item) => {
		items = items.filter((each) => each.id !== item.id);
		toBag(item);
		if (selectedId === item.id) selectedId = null;
	};

	const placeFrom = (entry: HomeInventoryEntry, quantity = 1): number => {
		let placed = 0;
		while (placed < quantity && entry.ids.length > 0) {
			const id = entry.ids.shift()!;
			if (entry.type === 'b') {
				if (background) toBag(background);
				background = { id, homeItemId: entry.homeItemId, type: 'b', name: entry.name, image: entry.image, x: 0, y: 0, z: 0, reversed: false, theme: null, text: '', widget: null };
				placed = 1;
				break;
			}
			const original = data.items.find((each: Item) => each.id === id);
			items.push({
				id,
				homeItemId: entry.homeItemId,
				type: entry.type,
				name: entry.name,
				image: entry.image,
				...randomSpot(),
				z: nextZ(),
				reversed: false,
				theme: entry.type === 'n' ? 'note' : entry.type === 'w' ? 'default' : null,
				text: '',
				widget: original?.widget ?? widgetOf(entry.name)
			});
			placed++;
		}
		bag = bag.filter((each) => each.ids.length > 0);
		return placed;
	};

	const WIDGET_NAMES: Record<string, string> = { 'My Profile': 'profile', 'My Friends': 'friends', 'My Guestbook': 'guestbook', 'My Badges': 'badges', 'My Rooms': 'rooms', 'My Groups': 'groups', 'My Rating': 'rating' };
	const widgetOf = (name: string) => (WIDGET_NAMES[name] ?? null) as Item['widget'];

	const cancel = () => {
		editing = false;
		bagOpen = false;
	};

	const post = async (action: string, fields: Record<string, string>) => {
		const body = new FormData();
		for (const [name, value] of Object.entries(fields)) body.set(name, value);
		const response = await fetch(`?/${action}`, { method: 'POST', body, headers: { accept: 'application/json', 'x-sveltekit-action': 'true' } });
		return deserialize(await response.text());
	};

	const save = async () => {
		saving = true;
		const placedIds = new Set(items.map((item) => item.id));
		const layout = {
			background: background?.id ?? null,
			items: [
				...items.map((item) => ({ id: item.id, placed: true, x: item.x, y: item.y, z: item.z, reversed: item.reversed, theme: item.theme, text: item.text })),
				...data.items.filter((item: Item) => !placedIds.has(item.id)).map((item: Item) => ({ id: item.id, placed: false }))
			]
		};

		try {
			const result = await post('save', { layout: JSON.stringify(layout) });
			if (result.type === 'success') {
				say(String(result.data?.success ?? t()('Home saved successfully.')));
				editing = false;
				bagOpen = false;
				await invalidateAll();
			} else if (result.type === 'failure') say(String(result.data?.error ?? t()('Failed to save home.')), true);
			else say(t()('Failed to save home.'), true);
		} catch {
			say(t()('Failed to save home.'), true);
		} finally {
			saving = false;
		}
	};

	// --- Inventory and shop ---
	let bagOpen = $state(false);
	let bagTab = $state<'inventory' | 'shop'>('inventory');
	let invTab = $state<Tab>('s');
	let shopTab = $state<ShopTab>({ type: 'n' });
	let shopList = $state<HomeShopItem[]>([]);
	let shopLoading = $state(false);
	let active = $state<HomeShopItem | null>(null);
	let quantity = $state(1);
	let buying = $state(false);
	let dialog: HTMLDialogElement | undefined = $state();

	$effect(() => {
		if (!dialog) return;
		if (bagOpen && !dialog.open) dialog.showModal();
		if (!bagOpen && dialog.open) dialog.close();
	});

	const openBag = (tab: 'inventory' | 'shop') => {
		bagTab = tab;
		bagOpen = true;
		if (tab === 'shop' && shopList.length === 0) loadShop(shopTab);
	};

	const loadShop = async (tab: ShopTab) => {
		shopTab = tab;
		active = null;
		quantity = 1;
		shopLoading = true;
		try {
			const query = 'type' in tab ? `type=${tab.type}` : `category=${tab.category}`;
			const response = await fetch(`/api/home-shop?${query}`);
			shopList = response.ok ? await response.json() : [];
		} finally {
			shopLoading = false;
		}
	};

	const currencies: [string, string, string][] = [
		['-1', 'Credits', '/themes/habbo-template/icons/credits.png'],
		['0', 'Duckets', '/themes/habbo-template/icons/duckets.png'],
		['5', 'Diamonds', '/themes/habbo-template/icons/diamonds.png'],
		['101', 'Points', '/themes/habbo-template/icons/diamonds.png']
	];
	const currency = (type: number) => currencies.find(([key]) => key === String(type)) ?? currencies[0];
	const once = (item: HomeShopItem) => item.type === 'b' || item.type === 'w';
	const affordable = (item: HomeShopItem, count: number) => item.price * count <= (balance[String(item.currency)] ?? 0);
	const inBag = $derived(bag.filter((entry) => entry.type === invTab));

	const buy = async (place: boolean) => {
		if (!active) return;
		buying = true;
		try {
			const result = await post('buy', { item_id: String(active.id), quantity: String(once(active) ? 1 : quantity) });
			if (result.type === 'success' && result.data?.bought) {
				const { ids, item } = result.data.bought as { ids: number[]; item: HomeShopItem };
				balance = result.data.balance as Record<string, number>;
				let entry = bag.find((each) => each.homeItemId === item.id);
				if (entry) entry.ids.push(...ids);
				else {
					bag.push({ homeItemId: item.id, type: item.type, name: item.name, image: item.image, ids: [...ids] });
					entry = bag[bag.length - 1];
				}
				if (place) {
					editing = true;
					// Place exactly the ones just bought.
					entry.ids = entry.ids.filter((id) => !ids.includes(id));
					placeFrom({ ...entry, ids: [...ids] }, ids.length);
					bagOpen = false;
				}
				say(String(result.data.success));
				if (active && item.left !== undefined) active.left = item.left;
			} else if (result.type === 'failure') say(String(result.data?.error ?? t()('Purchase failed.')), true);
			else say(t()('Purchase failed.'), true);
		} catch {
			say(t()('Purchase failed.'), true);
		} finally {
			buying = false;
		}
	};

	const typeName: Record<Tab, string> = { s: 'Stickers', n: 'Notes', w: 'Widgets', b: 'Backgrounds' };
	const themeClass = (item: Item) => `home-${item.type === 'n' ? 'note' : 'widget'}-${item.theme ?? (item.type === 'n' ? 'note' : 'default')}`;
</script>

<svelte:head><title>{t()('Home of :u', { u: data.owner.username })}</title></svelte:head>

<div class="uh col-span-12">
	<div class="uh-bar">
		<img class="uh-head" src={`${data.site.avatarImager}${data.owner.look}&headonly=1&direction=2&head_direction=2&gesture=sml`} alt="" />
		<h1 class="hb-condensed">{t()('Home of :u', { u: data.owner.username })}</h1>
		{#if data.isMe}
			{#if editing}
				<div class="uh-buttons">
					<button class="hb-btn hb-btn-blue" onclick={() => openBag('inventory')}>{t()('Inventory')}</button>
					<button class="hb-btn hb-btn-blue" onclick={() => openBag('shop')}>{t()('Shop')}</button>
					<button class="hb-btn uh-danger" disabled={saving} onclick={cancel}>{t()('Cancel')}</button>
					<button class="hb-btn hb-btn-green" disabled={saving} onclick={save}>{saving ? t()('Saving...') : t()('Save')}</button>
				</div>
			{:else}
				<div class="uh-buttons">
					<button class="hb-btn hb-btn-green" onclick={() => (editing = true)}>{t()('Edit Home')}</button>
				</div>
			{/if}
		{/if}
	</div>

	{#if editing && selected}
		<div class="uh-panel">
			<span class="uh-panel-name">{selected.name}</span>
			{#if selected.type === 's'}
				<button class="uh-chip" onclick={() => selected && (selected.reversed = !selected.reversed)}>{t()('Flip')}</button>
			{/if}
			{#if selected.type === 'n' || selected.type === 'w'}
				<label class="uh-look">
					{t()('Look')}
					<select bind:value={selected.theme} class="hb-input">
						{#each selected.type === 'n' ? data.noteThemes : data.widgetThemes as theme (theme)}<option value={theme}>{t()(theme)}</option>{/each}
					</select>
				</label>
			{/if}
			<button class="uh-chip" onclick={() => selected && (selected.z = nextZ())}>{t()('To front')}</button>
			<button class="uh-chip uh-chip-bad" onclick={() => selected && remove(selected)}>{t()('Remove')}</button>
			<button class="hb-dialog-close uh-panel-close" aria-label={t()('Close')} onclick={() => (selectedId = null)}>&times;</button>
			{#if selected.type === 'n'}
				<textarea bind:value={selected.text} maxlength="500" rows="3" class="hb-input uh-note" placeholder={t()('Write your note')}></textarea>
			{/if}
		</div>
	{/if}

	<div class="uh-frame">
		<div
			bind:this={canvas}
			class={['home-canvas uh-canvas relative overflow-hidden bg-cover bg-center bg-no-repeat', editing && 'is-editing']}
			style:width={`${data.canvas.width}px`}
			style:height={`${data.canvas.height}px`}
			style:background-image={background ? `url("${image(background.image)}")` : undefined}
			role="presentation"
			onpointerdown={(event) => editing && event.target === canvas && (selectedId = null)}
		>
			{#each items as item (item.id)}
				<!-- svelte-ignore a11y_no_noninteractive_tabindex (a button while editing, plain content otherwise) -->
				<div
					class={['absolute select-none', editing && 'cursor-grab touch-none active:cursor-grabbing', selectedId === item.id && 'rounded outline-2 outline-offset-2 outline-[#ffd54a]']}
					style:left={`${item.x}px`}
					style:top={`${item.y}px`}
					style:z-index={item.z}
					role={editing ? 'button' : undefined}
					tabindex={editing ? 0 : undefined}
					aria-label={editing ? item.name : undefined}
					onpointerdown={(event) => startDrag(event, item)}
					onpointermove={moveDrag}
					onpointerup={endDrag}
					onpointercancel={endDrag}
					onkeydown={(event) => nudge(event, item)}
				>
					{#if item.type === 's'}
						<img src={image(item.image)} alt={item.name} class={['pointer-events-none max-w-none', item.reversed && '-scale-x-100']} draggable="false" />
					{:else if item.type === 'n'}
						<div class={['home-note min-h-[80px] w-[180px] rounded p-3 text-xs break-words whitespace-pre-line shadow', themeClass(item), editing && 'pointer-events-none']}>{item.text}</div>
					{:else if item.type === 'w'}
						<div class={['home-widget w-[300px] overflow-hidden rounded-lg border shadow', themeClass(item)]}>
							<div class="home-widget-title px-3 py-2 text-sm font-semibold">{t()(item.name)}</div>
							<div class={['text-sm', editing && 'pointer-events-none']}>
								<HomeWidget kind={item.widget} {data} interactive={!editing} />
							</div>
						</div>
					{/if}
				</div>
			{/each}
		</div>
	</div>
</div>

{#if data.isMe && data.editor}
	<dialog bind:this={dialog} class="hb-dialog uh-bag" onclose={() => (bagOpen = false)}>
		<div class="hb-dialog-head uh-bag-head">
			<div class="uh-bag-tabs hb-condensed">
				<button class={[bagTab === 'inventory' && 'is-on']} onclick={() => (bagTab = 'inventory')}>{t()('Inventory')}</button>
				<button class={[bagTab === 'shop' && 'is-on']} onclick={() => openBag('shop')}>{t()('Shop')}</button>
			</div>
			<button class="hb-dialog-close" aria-label={t()('Close')} onclick={() => (bagOpen = false)}>&times;</button>
		</div>

		<div class="uh-bag-body">
			{#if bagTab === 'inventory'}
				<nav class="uh-bag-menu">
					{#each ['s', 'n', 'w', 'b'] as const as tab (tab)}
						<button class={[invTab === tab && 'is-on']} onclick={() => (invTab = tab)}>
							{t()(typeName[tab])} <span class="uh-count">({bag.filter((entry) => entry.type === tab).reduce((sum, entry) => sum + entry.ids.length, 0)})</span>
						</button>
					{/each}
				</nav>
				<div class="uh-bag-list">
					<p class="uh-hint">{t()('Click an item to place it on your home.')}</p>
					<div class="uh-tiles">
						{#each inBag as entry (entry.homeItemId)}
							<button
								class="uh-tile"
								title={entry.name}
								onclick={() => {
									if (placeFrom(entry) > 0) say(t()(':n placed', { n: entry.name }));
								}}
							>
								<img src={image(entry.image)} alt={entry.name} loading="lazy" />
								{#if entry.ids.length > 1}<span class="uh-badge">{entry.ids.length}</span>{/if}
							</button>
						{:else}
							<p class="uh-none">{t()('No items here.')}</p>
						{/each}
					</div>
				</div>
			{:else}
				<nav class="uh-bag-menu uh-shop-menu">
					{#each ['n', 'w', 'b'] as const as type (type)}
						<button class={['type' in shopTab && shopTab.type === type && 'is-on']} onclick={() => loadShop({ type })}>{t()(typeName[type])}</button>
					{/each}
					<p class="uh-menu-head">{t()('Stickers')}</p>
					{#each data.editor.categories as category (category.id)}
						<button class={['category' in shopTab && shopTab.category === category.id && 'is-on']} onclick={() => loadShop({ category: category.id })}>
							{#if category.icon}<img src={image(category.icon)} alt="" />{/if}<span class="truncate">{category.name}</span>
						</button>
					{/each}
				</nav>
				<div class="uh-bag-list">
					{#if shopLoading}
						<p class="uh-none">{t()('Loading...')}</p>
					{:else}
						<div class="uh-tiles">
							{#each shopList as item (item.id)}
								<button
									class={['uh-tile', active?.id === item.id && 'is-on']}
									title={item.name}
									onclick={() => {
										active = item;
										quantity = 1;
									}}
								>
									<img src={image(item.image)} alt={item.name} loading="lazy" />
									<span class="uh-price-tag">{item.price}</span>
								</button>
							{:else}
								<p class="uh-none">{t()('No items.')}</p>
							{/each}
						</div>
					{/if}
				</div>
				<aside class="uh-buy">
					<p class="uh-menu-head">{t()('Your balance')}</p>
					<div class="uh-balance">
						{#each currencies as [key, label, icon] (key)}
							<span title={t()(label)}><img src={icon} alt="" />{(balance[key] ?? 0).toLocaleString(data.locale)}</span>
						{/each}
					</div>
					{#if active}
						{const [, label, icon] = $derived(currency(active.currency))}
						<div class="uh-offer">
							<p class="uh-offer-name">{active.name}</p>
							<img src={image(active.image)} alt="" class="uh-offer-pic" />
							<p class="uh-offer-price"><img src={icon} alt={t()(label)} />{active.price * (once(active) ? 1 : quantity)}</p>
							{#if active.left !== null}<p class="uh-hint">{t()(':n left', { n: active.left })}</p>{/if}
							{#if !once(active)}
								<input type="number" bind:value={quantity} min="1" max="100" class="hb-input uh-qty" aria-label={t()('Quantity')} />
							{/if}
							{#if !affordable(active, once(active) ? 1 : quantity)}<p class="hb-field-error">{t()('Not enough :currency', { currency: t()(label) })}</p>{/if}
							<button class="hb-btn hb-btn-blue hb-btn-wide" disabled={buying || !affordable(active, once(active) ? 1 : quantity)} onclick={() => buy(false)}>{buying ? t()('Buying...') : t()('Buy')}</button>
							<button class="hb-btn hb-btn-green hb-btn-wide" disabled={buying || !affordable(active, once(active) ? 1 : quantity)} onclick={() => buy(true)}>{t()('Buy & Place')}</button>
						</div>
					{:else}
						<p class="uh-hint uh-center">{t()('Click an item to see its price.')}</p>
					{/if}
				</aside>
			{/if}
		</div>
	</dialog>
{/if}

{#if toast}
	<div role="status" class={['hb-notice uh-toast', toast.error ? 'hb-notice-bad' : 'hb-notice-ok']}>{toast.text}</div>
{/if}

<style>
	.uh {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 16px;
		min-width: 0;
	}

	.uh-bar,
	.uh-panel,
	.uh-frame {
		width: 100%;
		max-width: 928px;
	}

	/* The owner's bar: a dark hotel head with the name and the edit buttons. */
	.uh-bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 10px 14px;
		padding: 8px 16px;
		background: var(--hb-box-head);
		box-shadow: 0 3px 0 rgb(0 0 0 / 0.2);
	}

	.uh-head {
		flex: none;
		width: 54px;
		height: 62px;
		margin: -4px 0 -8px;
		object-fit: none;
		image-rendering: pixelated;
	}

	.uh-bar h1 {
		flex: 1 1 160px;
		min-width: 0;
		overflow-wrap: anywhere;
		font-size: 26px;
		line-height: 1.1;
		text-transform: uppercase;
		color: #fff;
	}

	.uh-buttons {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}

	.uh-buttons .hb-btn {
		min-height: 38px;
		padding: 0 16px;
		font-size: 14px;
	}

	.uh-danger {
		background: #c0392b;
		border-color: #e86a5c;
	}

	.uh-danger:hover {
		background: #d84535;
	}

	.hb-btn:disabled {
		opacity: 0.5;
		cursor: not-allowed;
	}

	/* The panel of the selected item while editing. */
	.uh-panel {
		position: sticky;
		top: 96px;
		z-index: 40;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
		padding: 10px 12px;
		background: var(--hb-box);
		box-shadow: 0 4px 14px rgb(0 0 0 / 0.35);
		font-size: 14px;
		color: #e6f1fb;
	}

	.uh-panel-name {
		font-weight: 700;
		color: #fff;
	}

	.uh-chip {
		min-height: 32px;
		padding: 0 12px;
		border: 2px solid #59b6f3;
		border-radius: 4px;
		background: var(--hb-blue);
		font-size: 13px;
		font-weight: 500;
		text-transform: uppercase;
		color: #fff;
		cursor: pointer;
	}

	.uh-chip:hover {
		background: var(--hb-blue-hover);
	}

	.uh-chip-bad {
		border-color: #e86a5c;
		background: #c0392b;
	}

	.uh-chip-bad:hover {
		background: #d84535;
	}

	.uh-look {
		display: flex;
		align-items: center;
		gap: 6px;
	}

	.uh-look select {
		width: auto;
		min-height: 32px;
		padding: 2px 8px;
	}

	.uh-panel-close {
		margin-left: auto;
	}

	.uh-note {
		width: 100%;
	}

	/* The canvas keeps its own background (the owner's picture); it scrolls inside its frame on small screens. */
	.uh-frame {
		overflow-x: auto;
		box-shadow: 0 3px 0 rgb(0 0 0 / 0.2);
	}

	.uh-canvas {
		border: 3px solid var(--hb-box-head);
		background-color: #0a2a46;
	}

	.uh-canvas.is-editing {
		border-color: #ffd54a;
	}

	/* The bag: inventory and shop in a wide hotel dialog. */
	.uh-bag {
		width: min(860px, calc(100vw - 32px));
		overflow: hidden;
	}

	.uh-bag-head {
		padding: 6px 12px 0;
		align-items: flex-end;
	}

	.uh-bag-tabs {
		display: flex;
		gap: 4px;
	}

	.uh-bag-tabs button {
		padding: 8px 16px;
		border-bottom: 3px solid transparent;
		font-size: 19px;
		text-transform: uppercase;
		color: #9fc8ea;
		cursor: pointer;
	}

	.uh-bag-tabs button:hover {
		color: #fff;
	}

	.uh-bag-tabs button.is-on {
		border-bottom-color: #5fd0ff;
		color: #fff;
	}

	.uh-bag-head .hb-dialog-close {
		align-self: center;
	}

	.uh-bag-body {
		display: flex;
		flex-direction: column;
		max-height: 70vh;
		min-height: 320px;
	}

	@media (min-width: 640px) {
		.uh-bag-body {
			flex-direction: row;
		}
	}

	.uh-bag-menu {
		display: flex;
		flex-shrink: 0;
		gap: 4px;
		overflow-x: auto;
		padding: 8px;
		border-bottom: 1px solid rgb(255 255 255 / 0.1);
		background: rgb(0 0 0 / 0.15);
	}

	@media (min-width: 640px) {
		.uh-bag-menu {
			width: 160px;
			flex-direction: column;
			overflow-y: auto;
			border-right: 1px solid rgb(255 255 255 / 0.1);
			border-bottom: 0;
		}

		.uh-shop-menu {
			width: 192px;
		}
	}

	.uh-bag-menu button {
		display: flex;
		align-items: center;
		gap: 6px;
		padding: 7px 12px;
		border-radius: 3px;
		font-size: 14px;
		font-weight: 700;
		text-align: left;
		white-space: nowrap;
		color: #cfe9ff;
		cursor: pointer;
	}

	.uh-bag-menu button:hover {
		background: rgb(255 255 255 / 0.08);
		color: #fff;
	}

	.uh-bag-menu button.is-on {
		background: var(--hb-blue);
		color: #fff;
	}

	.uh-bag-menu img {
		flex: none;
		width: 16px;
		height: 16px;
		object-fit: contain;
	}

	.uh-count {
		font-weight: 400;
		opacity: 0.75;
	}

	.uh-menu-head {
		display: none;
		margin-top: 4px;
		padding: 0 12px;
		font-size: 11px;
		letter-spacing: 0.06em;
		text-transform: uppercase;
		color: #9fc8ea;
	}

	@media (min-width: 640px) {
		.uh-menu-head {
			display: block;
		}
	}

	.uh-buy .uh-menu-head {
		display: block;
		padding: 0;
	}

	.uh-bag-list {
		flex: 1;
		min-width: 0;
		overflow-y: auto;
		padding: 12px;
	}

	.uh-hint {
		margin-bottom: 8px;
		font-size: 12px;
		color: #9fc8ea;
	}

	.uh-center {
		margin-top: 24px;
		text-align: center;
	}

	.uh-none {
		width: 100%;
		padding: 40px 0;
		text-align: center;
		font-size: 14px;
		color: #9fc8ea;
	}

	.uh-tiles {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
	}

	.uh-tile {
		position: relative;
		display: flex;
		align-items: center;
		justify-content: center;
		width: 76px;
		height: 76px;
		border: 2px solid rgb(255 255 255 / 0.12);
		border-radius: 4px;
		background: rgb(0 0 0 / 0.2);
		cursor: pointer;
	}

	.uh-tile:hover {
		border-color: var(--hb-link);
	}

	.uh-tile.is-on {
		border-color: #ffd54a;
		background: rgb(255 213 74 / 0.12);
	}

	/* A picture that fits is shown at its own size (sharp); a bigger one is scaled down smoothly: pixel scaling of
	   an odd step drops whole rows of pixels and makes the preview look broken. */
	.uh-tile img {
		max-width: 68px;
		max-height: 68px;
		object-fit: contain;
		image-rendering: auto;
	}

	.uh-badge {
		position: absolute;
		top: -6px;
		right: -6px;
		display: flex;
		align-items: center;
		justify-content: center;
		min-width: 18px;
		height: 18px;
		padding: 0 3px;
		border-radius: 9px;
		background: var(--hb-green);
		font-size: 10px;
		font-weight: 700;
		color: #fff;
	}

	.uh-price-tag {
		position: absolute;
		right: 0;
		bottom: 0;
		padding: 0 4px;
		border-top-left-radius: 3px;
		background: rgb(0 0 0 / 0.65);
		font-size: 10px;
		line-height: 1.4;
		color: #fff;
	}

	.uh-buy {
		display: flex;
		flex-shrink: 0;
		flex-direction: column;
		gap: 8px;
		padding: 12px;
		border-top: 1px solid rgb(255 255 255 / 0.1);
		background: rgb(0 0 0 / 0.15);
	}

	@media (min-width: 640px) {
		.uh-buy {
			width: 220px;
			overflow-y: auto;
			border-top: 0;
			border-left: 1px solid rgb(255 255 255 / 0.1);
		}
	}

	.uh-balance {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 6px;
		font-size: 13px;
		color: #fff;
	}

	.uh-balance span,
	.uh-offer-price {
		display: flex;
		align-items: center;
		gap: 6px;
	}

	.uh-balance img,
	.uh-offer-price img {
		width: 20px;
		height: 20px;
		object-fit: contain;
	}

	.uh-offer {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 8px;
		margin-top: 6px;
		padding-top: 10px;
		border-top: 1px solid rgb(255 255 255 / 0.12);
		text-align: center;
	}

	.uh-offer-name {
		font-weight: 700;
		color: #fff;
		overflow-wrap: anywhere;
	}

	.uh-offer-pic {
		max-width: 120px;
		max-height: 120px;
		object-fit: contain;
		image-rendering: auto;
	}

	.uh-offer-price {
		font-weight: 700;
		color: #fff;
	}

	.uh-offer .hb-field-error {
		margin: 0;
	}

	.uh-qty {
		width: 90px;
		background: #fff;
		text-align: center;
	}

	.uh-offer .hb-btn {
		min-height: 38px;
		padding: 0 12px;
		font-size: 14px;
	}

	.uh-toast {
		position: fixed;
		right: 16px;
		bottom: 16px;
		z-index: 60;
		max-width: calc(100vw - 32px);
		margin: 0;
		font-weight: 700;
		box-shadow: 0 6px 20px rgb(0 0 0 / 0.4);
	}
</style>
