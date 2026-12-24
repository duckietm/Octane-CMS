<script lang="ts">
	import { deserialize } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import HomeWidget from '#theme/components/home/HomeWidget.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { HomeInventoryEntry, HomePlacedItem, HomeShopItem, UserHomeData, UserHomeForm } from '#lib/theme.ts';

	/**
	 * A player's home: a canvas of stickers, notes and widgets on a background. Its owner edits it in place (drag,
	 * flip, colour, note text, remove), places items from their inventory and buys new ones in the home shop.
	 * Everything is checked again by the server when it is saved or bought.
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
		['-1', 'Credits', '/assets/images/icons/currency/credits.png'],
		['0', 'Duckets', '/assets/images/icons/currency/duckets.png'],
		['5', 'Diamonds', '/assets/images/icons/currency/diamonds.png'],
		['101', 'Points', '/assets/images/icons/currency/diamonds.png']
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

<div class="col-span-12 flex flex-col items-center gap-4">
	<div class="flex w-full max-w-[928px] flex-wrap items-center justify-between gap-2">
		<h2 class="text-xl font-semibold dark:text-white">{t()('Home of :u', { u: data.owner.username })}</h2>
		{#if data.isMe}
			{#if editing}
				<div class="flex flex-wrap gap-2">
					<button class="rounded border-2 border-blue-400 bg-blue-500 px-4 py-1.5 text-sm font-semibold text-white hover:bg-blue-600" onclick={() => openBag('inventory')}>{t()('Inventory')}</button>
					<button class="rounded border-2 border-yellow-400 bg-[var(--atom-accent,#eeb425)] px-4 py-1.5 text-sm font-semibold text-white hover:bg-[var(--atom-accent-dark,#d49f1c)]" onclick={() => openBag('shop')}>{t()('Shop')}</button>
					<button class="rounded border-2 border-red-400 bg-red-500 px-4 py-1.5 text-sm font-semibold text-white hover:bg-red-600" disabled={saving} onclick={cancel}>{t()('Cancel')}</button>
					<button class="rounded border-2 border-green-500 bg-green-600 px-4 py-1.5 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-50" disabled={saving} onclick={save}>{saving ? t()('Saving...') : t()('Save')}</button>
				</div>
			{:else}
				<button class="rounded border-2 border-yellow-400 bg-[var(--atom-accent,#eeb425)] px-5 py-1.5 text-sm font-semibold text-white hover:bg-[var(--atom-accent-dark,#d49f1c)]" onclick={() => (editing = true)}>{t()('Edit Home')}</button>
			{/if}
		{/if}
	</div>

	{#if editing && selected}
		<div class="sticky top-2 z-40 flex w-full max-w-[928px] flex-wrap items-center gap-2 rounded-lg border border-gray-300 bg-white p-2 text-sm shadow dark:border-gray-600 dark:bg-gray-800 dark:text-gray-200">
			<span class="font-semibold">{selected.name}</span>
			{#if selected.type === 's'}
				<button class="rounded border px-2 py-1 hover:bg-gray-100 dark:border-gray-600 dark:hover:bg-gray-700" onclick={() => selected && (selected.reversed = !selected.reversed)}>{t()('Flip')}</button>
			{/if}
			{#if selected.type === 'n' || selected.type === 'w'}
				<label class="flex items-center gap-1">
					{t()('Look')}
					<select bind:value={selected.theme} class="rounded border py-0.5 text-sm dark:border-gray-600 dark:bg-gray-700">
						{#each selected.type === 'n' ? data.noteThemes : data.widgetThemes as theme (theme)}<option value={theme}>{t()(theme)}</option>{/each}
					</select>
				</label>
			{/if}
			<button class="rounded border px-2 py-1 hover:bg-gray-100 dark:border-gray-600 dark:hover:bg-gray-700" onclick={() => selected && (selected.z = nextZ())}>{t()('To front')}</button>
			<button class="rounded border border-red-300 px-2 py-1 text-red-600 hover:bg-red-50 dark:hover:bg-red-900/30" onclick={() => selected && remove(selected)}>{t()('Remove')}</button>
			<button class="ml-auto text-lg leading-none text-gray-400 hover:text-gray-700" aria-label={t()('Close')} onclick={() => (selectedId = null)}>&times;</button>
			{#if selected.type === 'n'}
				<textarea bind:value={selected.text} maxlength="500" rows="3" class="w-full rounded border p-2 text-sm dark:border-gray-600 dark:bg-gray-700" placeholder={t()('Write your note')}></textarea>
			{/if}
		</div>
	{/if}

	<div class="w-full max-w-[928px] overflow-x-auto rounded-lg shadow-sm">
		<div
			bind:this={canvas}
			class={['home-canvas relative overflow-hidden rounded-lg border bg-cover bg-center bg-no-repeat', editing ? 'border-[var(--atom-accent,#eeb425)]' : 'border-gray-300 dark:border-gray-700']}
			style:width={`${data.canvas.width}px`}
			style:height={`${data.canvas.height}px`}
			style:background-image={background ? `url("${image(background.image)}")` : undefined}
			role="presentation"
			onpointerdown={(event) => editing && event.target === canvas && (selectedId = null)}
		>
			{#each items as item (item.id)}
				<!-- svelte-ignore a11y_no_noninteractive_tabindex (a button while editing, plain content otherwise) -->
				<div
					class={['absolute select-none', editing && 'cursor-grab touch-none active:cursor-grabbing', selectedId === item.id && 'rounded outline-2 outline-offset-2 outline-[var(--atom-accent,#eeb425)]']}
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
	<dialog bind:this={dialog} class="m-auto w-[calc(100%-2rem)] max-w-[860px] overflow-hidden rounded-lg bg-white p-0 text-black shadow-2xl backdrop:bg-black/50 dark:bg-gray-800 dark:text-gray-200" onclose={() => (bagOpen = false)}>
		<div class="flex items-center gap-1 border-b bg-gray-50 px-3 py-2 dark:border-gray-700 dark:bg-gray-900">
			<button class={['rounded px-4 py-1.5 text-sm font-semibold', bagTab === 'inventory' ? 'bg-blue-500 text-white' : 'text-gray-500 hover:bg-gray-200 dark:hover:bg-gray-700']} onclick={() => (bagTab = 'inventory')}>{t()('Inventory')}</button>
			<button class={['rounded px-4 py-1.5 text-sm font-semibold', bagTab === 'shop' ? 'bg-[var(--atom-accent,#eeb425)] text-white' : 'text-gray-500 hover:bg-gray-200 dark:hover:bg-gray-700']} onclick={() => openBag('shop')}>{t()('Shop')}</button>
			<button class="ml-auto px-2 text-2xl leading-none text-gray-400 hover:text-gray-700 dark:hover:text-white" aria-label={t()('Close')} onclick={() => (bagOpen = false)}>&times;</button>
		</div>

		<div class="flex max-h-[70vh] min-h-[320px] flex-col sm:flex-row">
			{#if bagTab === 'inventory'}
				<nav class="flex shrink-0 gap-1 overflow-x-auto border-b p-2 sm:w-40 sm:flex-col sm:border-r sm:border-b-0 dark:border-gray-700">
					{#each ['s', 'n', 'w', 'b'] as const as tab (tab)}
						<button class={['rounded px-3 py-1.5 text-left text-sm whitespace-nowrap', invTab === tab ? 'bg-blue-500 text-white' : 'hover:bg-gray-100 dark:hover:bg-gray-700']} onclick={() => (invTab = tab)}>
							{t()(typeName[tab])} <span class="opacity-70">({bag.filter((entry) => entry.type === tab).reduce((sum, entry) => sum + entry.ids.length, 0)})</span>
						</button>
					{/each}
				</nav>
				<div class="flex-1 overflow-y-auto p-3">
					<p class="mb-2 text-xs text-gray-400">{t()('Click an item to place it on your home.')}</p>
					<div class="flex flex-wrap gap-1.5">
						{#each inBag as entry (entry.homeItemId)}
							<button
								class="relative flex h-16 w-16 items-center justify-center rounded border border-gray-200 hover:border-[var(--atom-accent,#eeb425)] dark:border-gray-600"
								title={entry.name}
								onclick={() => {
									if (placeFrom(entry) > 0) say(t()(':n placed', { n: entry.name }));
								}}
							>
								<img src={image(entry.image)} alt={entry.name} class="max-h-14 max-w-14 object-contain" loading="lazy" />
								{#if entry.ids.length > 1}<span class="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-blue-500 px-0.5 text-[9px] text-white">{entry.ids.length}</span>{/if}
							</button>
						{:else}
							<p class="w-full py-10 text-center text-sm text-gray-400">{t()('No items here.')}</p>
						{/each}
					</div>
				</div>
			{:else}
				<nav class="flex shrink-0 gap-1 overflow-x-auto border-b p-2 sm:max-h-[70vh] sm:w-48 sm:flex-col sm:overflow-y-auto sm:border-r sm:border-b-0 dark:border-gray-700">
					{#each ['n', 'w', 'b'] as const as type (type)}
						<button class={['rounded px-3 py-1.5 text-left text-sm whitespace-nowrap', 'type' in shopTab && shopTab.type === type ? 'bg-[var(--atom-accent,#eeb425)] text-white' : 'hover:bg-gray-100 dark:hover:bg-gray-700']} onclick={() => loadShop({ type })}>{t()(typeName[type])}</button>
					{/each}
					<p class="mt-1 hidden px-3 text-[10px] tracking-wider text-gray-400 uppercase sm:block">{t()('Stickers')}</p>
					{#each data.editor.categories as category (category.id)}
						<button class={['flex items-center gap-1.5 rounded px-3 py-1 text-left text-sm whitespace-nowrap', 'category' in shopTab && shopTab.category === category.id ? 'bg-[var(--atom-accent,#eeb425)] text-white' : 'hover:bg-gray-100 dark:hover:bg-gray-700']} onclick={() => loadShop({ category: category.id })}>
							{#if category.icon}<img src={image(category.icon)} alt="" class="h-4 w-4 shrink-0 object-contain" />{/if}<span class="truncate">{category.name}</span>
						</button>
					{/each}
				</nav>
				<div class="flex-1 overflow-y-auto p-3">
					{#if shopLoading}
						<p class="py-10 text-center text-sm text-gray-400">{t()('Loading...')}</p>
					{:else}
						<div class="flex flex-wrap gap-1.5">
							{#each shopList as item (item.id)}
								<button
									class={['relative flex h-16 w-16 items-center justify-center rounded border', active?.id === item.id ? 'border-[var(--atom-accent,#eeb425)] bg-yellow-50 dark:bg-[var(--atom-accent,#eeb425)]/10' : 'border-gray-200 hover:border-gray-400 dark:border-gray-600']}
									title={item.name}
									onclick={() => {
										active = item;
										quantity = 1;
									}}
								>
									<img src={image(item.image)} alt={item.name} class="max-h-14 max-w-14 object-contain" loading="lazy" />
									<span class="absolute right-0 bottom-0 rounded-tl bg-black/60 px-1 text-[9px] leading-tight text-white">{item.price}</span>
								</button>
							{:else}
								<p class="w-full py-10 text-center text-sm text-gray-400">{t()('No items.')}</p>
							{/each}
						</div>
					{/if}
				</div>
				<aside class="flex shrink-0 flex-col gap-2 border-t p-3 sm:w-52 sm:border-t-0 sm:border-l dark:border-gray-700">
					<p class="text-[10px] tracking-wider text-gray-400 uppercase">{t()('Your balance')}</p>
					<div class="grid grid-cols-2 gap-1 text-[11px]">
						{#each currencies as [key, label, icon] (key)}
							<span class="flex items-center gap-1" title={t()(label)}><img src={icon} alt="" class="h-3.5 w-3.5" />{(balance[key] ?? 0).toLocaleString(data.locale)}</span>
						{/each}
					</div>
					{#if active}
						{const [, label, icon] = $derived(currency(active.currency))}
						<div class="mt-2 flex flex-col items-center gap-2 border-t pt-2 text-center dark:border-gray-700">
							<p class="text-sm font-semibold">{active.name}</p>
							<img src={image(active.image)} alt="" class="max-h-[72px] max-w-[72px] object-contain" />
							<p class="flex items-center gap-1 text-sm font-semibold"><img src={icon} alt={t()(label)} class="h-4 w-4" />{active.price * (once(active) ? 1 : quantity)}</p>
							{#if active.left !== null}<p class="text-[11px] text-gray-500">{t()(':n left', { n: active.left })}</p>{/if}
							{#if !once(active)}
								<input type="number" bind:value={quantity} min="1" max="100" class="w-20 rounded border px-2 py-1 text-center text-sm dark:border-gray-600 dark:bg-gray-700" aria-label={t()('Quantity')} />
							{/if}
							{#if !affordable(active, once(active) ? 1 : quantity)}<p class="text-[11px] font-semibold text-red-500">{t()('Not enough :currency', { currency: t()(label) })}</p>{/if}
							<button class="w-full rounded border-2 border-yellow-400 bg-[var(--atom-accent,#eeb425)] py-1.5 text-sm font-semibold text-white hover:bg-[var(--atom-accent-dark,#d49f1c)] disabled:opacity-50" disabled={buying || !affordable(active, once(active) ? 1 : quantity)} onclick={() => buy(false)}>{buying ? t()('Buying...') : t()('Buy')}</button>
							<button class="w-full rounded border-2 border-green-500 bg-green-600 py-1.5 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-50" disabled={buying || !affordable(active, once(active) ? 1 : quantity)} onclick={() => buy(true)}>{t()('Buy & Place')}</button>
						</div>
					{:else}
						<p class="mt-6 text-center text-xs text-gray-400">{t()('Click an item to see its price.')}</p>
					{/if}
				</aside>
			{/if}
		</div>
	</dialog>
{/if}

{#if toast}
	<div role="status" class={['fixed right-6 bottom-6 z-[60] rounded-lg px-4 py-2.5 text-sm font-semibold text-white shadow-lg', toast.error ? 'bg-red-500' : 'bg-green-600']}>{toast.text}</div>
{/if}
