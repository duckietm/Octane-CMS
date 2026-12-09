<script lang="ts">
	import { deserialize } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import '../css/account1-profile.css';
	import HomeWidget from '#theme/components/home/HomeWidget.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { HomeInventoryEntry, HomePlacedItem, HomeShopItem, UserHomeData, UserHomeForm } from '#lib/theme.ts';
	import { formatDate, formatNumber } from '../components/prime';

	/**
	 * A player's home (home/show.blade.php) in the Prime public profile (user/profile.blade.php): the profile hero
	 * (avatar, online status, motto, badges, actions, joined), the stats the home has data for and, in a Prime card,
	 * the Habbo Home canvas of stickers, notes and widgets. Its owner edits it in place (drag, flip, colour, note
	 * text, remove), places items from their inventory and buys new ones in the home shop; the editor is Atom-Theme's,
	 * unchanged. Everything is checked again by the server when it is saved or bought.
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
		['-1', 'Credits', '/themes/prime-theme/images/icons/currency/credits.png'],
		['0', 'Duckets', '/themes/prime-theme/images/icons/currency/duckets.png'],
		['5', 'Diamonds', '/themes/prime-theme/images/icons/currency/diamonds.png'],
		['101', 'Points', '/themes/prime-theme/images/icons/currency/diamonds.png']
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

	// --- The Prime profile around the home (user/profile.blade.php) ---
	const number = (value: number) => formatNumber(data.locale, value);
	const ownerAvatar = $derived(`${data.site.avatarImager}${data.owner.look}&direction=2&head_direction=2&gesture=sml&action=wav&size=l`);
	const joined = $derived(data.owner.memberSince > 0 ? formatDate(data.locale, data.owner.memberSince, { day: '2-digit', month: 'long', year: 'numeric' }) : '');
	const showcase = $derived((data.widgets.badges?.codes ?? []).slice(0, 8));
	const stats = $derived([
		{ icon: 'home', value: number(data.items.length), label: t()('Home items') },
		{ icon: 'room', value: data.widgets.rooms ? number(data.widgets.rooms.length) : '–', label: t()('Rooms') },
		{ icon: 'group', value: data.widgets.groups ? number(data.widgets.groups.length) : '–', label: t()('Groups') },
		{ icon: 'message', value: data.widgets.guestbook ? number(data.widgets.guestbook.length) : '–', label: t()('Guestbook entries') },
		{
			icon: 'badge',
			value: data.widgets.rating && data.widgets.rating.total > 0 ? new Intl.NumberFormat(data.locale, { maximumFractionDigits: 1 }).format(data.widgets.rating.average) : '–',
			label: data.widgets.rating && data.widgets.rating.total > 0 ? t()('Home rating') : t()('No rating')
		}
	]);

	let shareStatus = $state('');
	const share = async () => {
		const url = `${location.origin}/home/${encodeURIComponent(data.owner.username)}`;
		try {
			if (navigator.share) await navigator.share({ title: t()(':u on :hotel', { u: data.owner.username, hotel: data.site.hotelName }), url });
			else {
				await navigator.clipboard.writeText(url);
				shareStatus = t()('Link copied');
				setTimeout(() => (shareStatus = ''), 2200);
			}
		} catch {}
	};
</script>

{#snippet glyph(name: string)}
	<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
		{#if name === 'badge'}<path d="m12 3 2.4 4.9 5.4.8-3.9 3.8.9 5.4-4.8-2.5-4.8 2.5.9-5.4-3.9-3.8 5.4-.8L12 3Z"></path>
		{:else if name === 'friends'}<circle cx="8" cy="8" r="3"></circle><circle cx="17" cy="9" r="2.5"></circle><path d="M2.5 20c.4-4 2.4-6 5.5-6s5.1 2 5.5 6M13.5 15c3.2-.5 5.4 1.2 6 5"></path>
		{:else if name === 'room'}<path d="M4 4h16v16H4z"></path><path d="M8 20V7h8v13M13 13h.01"></path>
		{:else if name === 'group'}<circle cx="8" cy="8" r="3"></circle><circle cx="17" cy="8" r="3"></circle><path d="M2 20c.4-4 2.4-6 6-6s5.6 2 6 6M12 20c.4-4 2.1-6 5-6s4.6 2 5 6"></path>
		{:else if name === 'home'}<path d="m3 11 9-7 9 7"></path><path d="M5 10v10h14V10M9 20v-6h6v6"></path>
		{:else if name === 'message'}<path d="M4 4h16v12H8l-4 4V4Z"></path>
		{:else if name === 'settings'}<circle cx="12" cy="12" r="3"></circle><path d="M19 12a7 7 0 0 0-.1-1l2-1.5-2-3.4-2.4 1A8 8 0 0 0 15 6l-.3-2.6h-4L10.4 6a8 8 0 0 0-1.5.9l-2.4-1-2 3.4 2 1.5a7 7 0 0 0 0 2.2l-2 1.5 2 3.4 2.4-1a8 8 0 0 0 1.5.9l.3 2.6h4l.3-2.6a8 8 0 0 0 1.5-.9l2.4 1 2-3.4-2-1.5a7 7 0 0 0 .1-1Z"></path>
		{:else if name === 'share'}<circle cx="18" cy="5" r="3"></circle><circle cx="6" cy="12" r="3"></circle><circle cx="18" cy="19" r="3"></circle><path d="m8.7 10.7 6.6-3.8M8.7 13.3l6.6 3.8"></path>
		{:else if name === 'edit'}<path d="M4 20h4L19 9l-4-4L4 16v4Z"></path><path d="m13.5 6.5 4 4"></path>
		{:else if name === 'bag'}<path d="M5 8h14l-1 12H6L5 8Z"></path><path d="M9 8V6a3 3 0 0 1 6 0v2"></path>
		{:else if name === 'shop'}<path d="M4 9h16l-1.5-5h-13L4 9Z"></path><path d="M5 9v11h14V9M9 20v-6h6v6"></path>
		{:else if name === 'check'}<path d="m5 12 4 4L19 6"></path>
		{:else if name === 'login'}<path d="M10 5H5v14h5M14 8l4 4-4 4M18 12H9"></path>
		{:else}<path d="m13 2-8 12h7l-1 8 8-12h-7l1-8Z"></path>{/if}
	</svg>
{/snippet}

<svelte:head><title>{t()('Home of :u', { u: data.owner.username })} - {data.site.hotelName}</title></svelte:head>

<section class="hp-public-profile hp-profile-banner--genesis hp-prime-page">
	<div class="hp-public-profile__bg"></div>

	<div class="hp-public-profile__shell">
		<header class="hp-profile-card hp-profile-hero">
			<div class="hp-profile-avatar">
				<span class="hp-profile-avatar__ring"></span>
				<img src={ownerAvatar} alt={t()('Avatar of :u', { u: data.owner.username })} />
			</div>

			<div class="hp-profile-identity">
				<span class="hp-profile-kicker">
					<i class={data.owner.online ? 'is-online' : ''}></i>
					{data.owner.online ? t()('Online now') : t()('Offline')}
				</span>

				<h1>{data.owner.username}</h1>
				<p class="hp-profile-motto">{data.owner.motto || t()(':hotel – Dreaming is so easy!', { hotel: data.site.hotelName })}</p>
				{#if showcase.length > 0}
					<div class="account1-hero-badges" aria-label={t()('Badges')}>
						{#each showcase as code (code)}<span title={code}><img src={`${data.site.badgesPath}${code}.gif`} alt={code} loading="lazy" /></span>{/each}
					</div>
				{/if}

				<div class="hp-profile-actions">
					{#if data.isMe}
						{#if !editing}
							<button class="hp-profile-button hp-profile-button--primary" type="button" onclick={() => (editing = true)}>{@render glyph('edit')}{t()('Edit Home')}</button>
						{/if}
						<a class="hp-profile-button" href="/user/settings/account">{@render glyph('settings')}{t()('Edit profile')}</a>
					{:else if !data.signedIn}
						<a class="hp-profile-button hp-profile-button--primary" href="/#login">{@render glyph('login')}{t()('Log in to write in the guestbook')}</a>
					{/if}
					<button class="hp-profile-button" type="button" onclick={share}>{@render glyph('share')}{t()('Share home')}</button>
					<a class="hp-profile-button" href="/community">{@render glyph('friends')}{t()('To the community')}</a>
					<span class="hp-profile-share-status" aria-live="polite">{shareStatus}</span>
				</div>
			</div>

			<div class="hp-profile-meta">
				<article>
					<span>{t()('Joined')}</span>
					<strong>{joined || t()('Not public')}</strong>
				</article>
				<article>
					<span>{t()('Status')}</span>
					<strong>{data.owner.online ? t()('Online now') : t()('Not in the hotel')}</strong>
				</article>
			</div>
		</header>

		<section class="hp-profile-stats" aria-label={t()('Home statistics')}>
			{#each stats as stat (stat.label)}
				<article class="hp-profile-card hp-profile-stat">
					<span class="hp-profile-stat__icon">{@render glyph(stat.icon)}</span>
					<div><strong>{stat.value}</strong><span>{stat.label}</span></div>
				</article>
			{/each}
		</section>

		<section class="hp-profile-card hp-profile-section account1-home">
			<div class="hp-profile-section__head">
				<div>
					<span class="hp-profile-section__icon">{@render glyph('home')}</span>
					<div><small>{editing ? t()('Editing') : t()('Habbo Home')}</small><h2>{t()('Home of :u', { u: data.owner.username })}</h2></div>
				</div>
				{#if data.isMe}
					<div class="hp-profile-actions account1-home__tools">
						{#if editing}
							<button class="hp-profile-button" type="button" onclick={() => openBag('inventory')}>{@render glyph('bag')}{t()('Inventory')}</button>
							<button class="hp-profile-button" type="button" onclick={() => openBag('shop')}>{@render glyph('shop')}{t()('Shop')}</button>
							<button class="hp-profile-button" type="button" disabled={saving} onclick={cancel}>{t()('Cancel')}</button>
							<button class="hp-profile-button hp-profile-button--primary" type="button" disabled={saving} onclick={save}>{@render glyph('check')}{saving ? t()('Saving...') : t()('Save')}</button>
						{:else}
							<button class="hp-profile-button hp-profile-button--primary" type="button" onclick={() => (editing = true)}>{@render glyph('edit')}{t()('Edit Home')}</button>
						{/if}
					</div>
				{/if}
			</div>

			{#if editing && selected}
				<div class="account1-home__selected">
					<strong>{selected.name}</strong>
					{#if selected.type === 's'}
						<button type="button" onclick={() => selected && (selected.reversed = !selected.reversed)}>{t()('Flip')}</button>
					{/if}
					{#if selected.type === 'n' || selected.type === 'w'}
						<label>
							{t()('Look')}
							<select bind:value={selected.theme}>
								{#each selected.type === 'n' ? data.noteThemes : data.widgetThemes as theme (theme)}<option value={theme}>{t()(theme)}</option>{/each}
							</select>
						</label>
					{/if}
					<button type="button" onclick={() => selected && (selected.z = nextZ())}>{t()('To front')}</button>
					<button type="button" class="is-danger" onclick={() => selected && remove(selected)}>{t()('Remove')}</button>
					<button type="button" class="account1-home__close" aria-label={t()('Close')} onclick={() => (selectedId = null)}>&times;</button>
					{#if selected.type === 'n'}
						<textarea bind:value={selected.text} maxlength="500" rows="3" placeholder={t()('Write your note')}></textarea>
					{/if}
				</div>
			{/if}

			<div class="account1-home__scroll">
				<div
					bind:this={canvas}
					class={['home-canvas relative overflow-hidden bg-cover bg-center bg-no-repeat', 'account1-home__canvas', editing && 'is-editing']}
					style:width={`${data.canvas.width}px`}
					style:height={`${data.canvas.height}px`}
					style:background-image={background ? `url("${image(background.image)}")` : undefined}
					role="presentation"
					onpointerdown={(event) => editing && event.target === canvas && (selectedId = null)}
				>
					{#each items as item (item.id)}
						<!-- svelte-ignore a11y_no_noninteractive_tabindex (a button while editing, plain content otherwise) -->
						<div
							class={['absolute select-none', editing && 'cursor-grab touch-none active:cursor-grabbing', selectedId === item.id && 'rounded outline-2 outline-offset-2 outline-[var(--prime-accent)]']}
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
		</section>
	</div>

{#if data.isMe && data.editor}
	<dialog bind:this={dialog} class="account1-bag m-auto w-[calc(100%-2rem)] max-w-[860px] overflow-hidden p-0 backdrop:bg-black/60" onclose={() => (bagOpen = false)}>
		<div class="account1-bag__tabs flex items-center gap-1 px-3 py-2">
			<button class={['rounded-lg px-4 py-1.5 text-sm font-bold', bagTab === 'inventory' ? 'is-active' : '']} onclick={() => (bagTab = 'inventory')}>{t()('Inventory')}</button>
			<button class={['rounded-lg px-4 py-1.5 text-sm font-bold', bagTab === 'shop' ? 'is-active' : '']} onclick={() => openBag('shop')}>{t()('Shop')}</button>
			<button class="account1-bag__close ml-auto px-2 text-2xl leading-none" aria-label={t()('Close')} onclick={() => (bagOpen = false)}>&times;</button>
		</div>

		<div class="flex max-h-[70vh] min-h-[320px] flex-col sm:flex-row">
			{#if bagTab === 'inventory'}
				<nav class="account1-bag__side flex shrink-0 gap-1 overflow-x-auto p-2 sm:w-40 sm:flex-col">
					{#each ['s', 'n', 'w', 'b'] as const as tab (tab)}
						<button class={['rounded-lg px-3 py-1.5 text-left text-sm whitespace-nowrap', invTab === tab && 'is-active']} onclick={() => (invTab = tab)}>
							{t()(typeName[tab])} <span class="opacity-70">({bag.filter((entry) => entry.type === tab).reduce((sum, entry) => sum + entry.ids.length, 0)})</span>
						</button>
					{/each}
				</nav>
				<div class="flex-1 overflow-y-auto p-3">
					<p class="account1-bag__hint mb-2 text-xs">{t()('Click an item to place it on your home.')}</p>
					<div class="flex flex-wrap gap-1.5">
						{#each inBag as entry (entry.homeItemId)}
							<button
								class="account1-bag__item relative flex h-16 w-16 items-center justify-center rounded-lg"
								title={entry.name}
								onclick={() => {
									if (placeFrom(entry) > 0) say(t()(':n placed', { n: entry.name }));
								}}
							>
								<img src={image(entry.image)} alt={entry.name} class="max-h-14 max-w-14 object-contain" loading="lazy" />
								{#if entry.ids.length > 1}<span class="account1-bag__count absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full px-0.5 text-[9px]">{entry.ids.length}</span>{/if}
							</button>
						{:else}
							<p class="account1-bag__hint w-full py-10 text-center text-sm">{t()('No items here.')}</p>
						{/each}
					</div>
				</div>
			{:else}
				<nav class="account1-bag__side flex shrink-0 gap-1 overflow-x-auto p-2 sm:max-h-[70vh] sm:w-48 sm:flex-col sm:overflow-y-auto">
					{#each ['n', 'w', 'b'] as const as type (type)}
						<button class={['rounded-lg px-3 py-1.5 text-left text-sm whitespace-nowrap', 'type' in shopTab && shopTab.type === type && 'is-active']} onclick={() => loadShop({ type })}>{t()(typeName[type])}</button>
					{/each}
					<p class="account1-bag__hint mt-1 hidden px-3 text-[10px] tracking-wider uppercase sm:block">{t()('Stickers')}</p>
					{#each data.editor.categories as category (category.id)}
						<button class={['flex items-center gap-1.5 rounded-lg px-3 py-1 text-left text-sm whitespace-nowrap', 'category' in shopTab && shopTab.category === category.id && 'is-active']} onclick={() => loadShop({ category: category.id })}>
							{#if category.icon}<img src={image(category.icon)} alt="" class="h-4 w-4 shrink-0 object-contain" />{/if}<span class="truncate">{category.name}</span>
						</button>
					{/each}
				</nav>
				<div class="flex-1 overflow-y-auto p-3">
					{#if shopLoading}
						<p class="account1-bag__hint py-10 text-center text-sm">{t()('Loading...')}</p>
					{:else}
						<div class="flex flex-wrap gap-1.5">
							{#each shopList as item (item.id)}
								<button
									class={['account1-bag__item relative flex h-16 w-16 items-center justify-center rounded-lg', active?.id === item.id && 'is-active']}
									title={item.name}
									onclick={() => {
										active = item;
										quantity = 1;
									}}
								>
									<img src={image(item.image)} alt={item.name} class="max-h-14 max-w-14 object-contain" loading="lazy" />
									<span class="absolute right-0 bottom-0 rounded-tl bg-black/70 px-1 text-[9px] leading-tight text-white">{item.price}</span>
								</button>
							{:else}
								<p class="account1-bag__hint w-full py-10 text-center text-sm">{t()('No items.')}</p>
							{/each}
						</div>
					{/if}
				</div>
				<aside class="account1-bag__buy flex shrink-0 flex-col gap-2 p-3 sm:w-52">
					<p class="account1-bag__hint text-[10px] tracking-wider uppercase">{t()('Your balance')}</p>
					<div class="grid grid-cols-2 gap-1 text-[11px]">
						{#each currencies as [key, label, icon] (key)}
							<span class="flex items-center gap-1" title={t()(label)}><img src={icon} alt="" class="h-3.5 w-3.5" />{(balance[key] ?? 0).toLocaleString(data.locale)}</span>
						{/each}
					</div>
					{#if active}
						{@const [, label, icon] = currency(active.currency)}
						<div class="account1-bag__offer mt-2 flex flex-col items-center gap-2 pt-2 text-center">
							<p class="text-sm font-semibold">{active.name}</p>
							<img src={image(active.image)} alt="" class="max-h-[72px] max-w-[72px] object-contain" />
							<p class="flex items-center gap-1 text-sm font-semibold"><img src={icon} alt={t()(label)} class="h-4 w-4" />{active.price * (once(active) ? 1 : quantity)}</p>
							{#if active.left !== null}<p class="account1-bag__hint text-[11px]">{t()(':n left', { n: active.left })}</p>{/if}
							{#if !once(active)}
								<input type="number" bind:value={quantity} min="1" max="100" class="account1-bag__quantity w-20 rounded-lg px-2 py-1 text-center text-sm" aria-label={t()('Quantity')} />
							{/if}
							{#if !affordable(active, once(active) ? 1 : quantity)}<p class="text-[11px] font-semibold text-red-400">{t()('Not enough :currency', { currency: t()(label) })}</p>{/if}
							<button class="hp-profile-button w-full" disabled={buying || !affordable(active, once(active) ? 1 : quantity)} onclick={() => buy(false)}>{buying ? t()('Buying...') : t()('Buy')}</button>
							<button class="hp-profile-button hp-profile-button--primary w-full" disabled={buying || !affordable(active, once(active) ? 1 : quantity)} onclick={() => buy(true)}>{t()('Buy & Place')}</button>
						</div>
					{:else}
						<p class="account1-bag__hint mt-6 text-center text-xs">{t()('Click an item to see its price.')}</p>
					{/if}
				</aside>
			{/if}
		</div>
	</dialog>
{/if}

{#if toast}
	<div role="status" class={['account1-toast', toast.error && 'is-error']}>{toast.text}</div>
{/if}
</section>

<style>
	/* The hero's badge strip (the badges widget's first page, when the home has one). */
	.account1-hero-badges {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		margin: 0 0 18px;
	}

	.account1-hero-badges span {
		display: grid;
		place-items: center;
		width: 48px;
		height: 48px;
		border-radius: 14px;
		border: 1px solid rgba(255, 255, 255, 0.07);
		background: rgba(255, 255, 255, 0.045);
	}

	.account1-hero-badges img {
		max-width: 40px;
		max-height: 40px;
		image-rendering: pixelated;
	}

	/* The home itself: the canvas keeps its size and scrolls sideways on small screens. */
	.account1-home__tools {
		margin: 0;
	}

	.account1-home__scroll {
		overflow-x: auto;
		border-radius: 18px;
		border: 1px solid rgba(255, 255, 255, 0.07);
		background: rgba(0, 0, 0, 0.25);
	}

	.account1-home__canvas {
		margin: 0 auto;
		border-radius: 18px;
	}

	.account1-home__canvas.is-editing {
		outline: 2px dashed color-mix(in srgb, var(--profile-accent) 60%, transparent);
		outline-offset: -2px;
	}

	.account1-home__selected {
		position: sticky;
		top: 96px;
		z-index: 40;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
		margin-bottom: 12px;
		padding: 10px 12px;
		border-radius: 16px;
		border: 1px solid color-mix(in srgb, var(--profile-accent) 22%, transparent);
		background: rgba(8, 14, 10, 0.96);
		color: #eef5ec;
		font-size: 13px;
	}

	.account1-home__selected button,
	.account1-home__selected select {
		padding: 6px 10px;
		border-radius: 10px;
		border: 1px solid rgba(255, 255, 255, 0.1);
		background: rgba(255, 255, 255, 0.06);
		color: inherit;
		font-size: 12px;
		cursor: pointer;
	}

	.account1-home__selected select option {
		color: #111;
	}

	.account1-home__selected label {
		display: inline-flex;
		align-items: center;
		gap: 6px;
	}

	.account1-home__selected .is-danger {
		border-color: rgba(255, 103, 103, 0.35);
		color: #ff8a84;
	}

	.account1-home__selected .account1-home__close {
		margin-left: auto;
		border: 0;
		background: none;
		font-size: 20px;
		line-height: 1;
	}

	.account1-home__selected textarea {
		width: 100%;
		padding: 8px 10px;
		border-radius: 12px;
		border: 1px solid rgba(255, 255, 255, 0.1);
		background: rgba(255, 255, 255, 0.05);
		color: inherit;
	}

	/* The inventory and shop window in Prime colours. */
	.account1-bag {
		border-radius: 22px;
		border: 1px solid color-mix(in srgb, var(--prime-accent, #8edb32) 20%, transparent);
		background: linear-gradient(180deg, rgba(17, 27, 20, 0.98), rgba(6, 13, 8, 0.98));
		color: #eef5ec;
		box-shadow: 0 28px 84px rgba(0, 0, 0, 0.5);
	}

	.account1-bag__tabs {
		border-bottom: 1px solid rgba(255, 255, 255, 0.07);
		background: rgba(0, 0, 0, 0.2);
	}

	.account1-bag__tabs button,
	.account1-bag__side button {
		color: #b7c2b8;
	}

	.account1-bag__tabs button:hover,
	.account1-bag__side button:hover {
		background: rgba(255, 255, 255, 0.06);
		color: #fff;
	}

	.account1-bag__tabs .is-active,
	.account1-bag__side .is-active,
	.account1-bag__tabs .is-active:hover,
	.account1-bag__side .is-active:hover {
		background: var(--prime-accent, #8edb32);
		color: var(--prime-accent-text, #071006);
	}

	.account1-bag__close {
		color: #87948a;
	}

	.account1-bag__side {
		border-bottom: 1px solid rgba(255, 255, 255, 0.07);
	}

	.account1-bag__buy {
		border-top: 1px solid rgba(255, 255, 255, 0.07);
	}

	@media (min-width: 40rem) {
		.account1-bag__side {
			border-bottom: 0;
			border-right: 1px solid rgba(255, 255, 255, 0.07);
		}

		.account1-bag__buy {
			border-top: 0;
			border-left: 1px solid rgba(255, 255, 255, 0.07);
		}
	}

	.account1-bag__hint {
		color: #87948a;
	}

	.account1-bag__item {
		border: 1px solid rgba(255, 255, 255, 0.09);
		background: rgba(255, 255, 255, 0.04);
	}

	.account1-bag__item:hover,
	.account1-bag__item.is-active {
		border-color: var(--prime-accent, #8edb32);
		background: color-mix(in srgb, var(--prime-accent, #8edb32) 10%, transparent);
	}

	.account1-bag__count {
		background: var(--prime-accent, #8edb32);
		color: var(--prime-accent-text, #071006);
	}

	.account1-bag__offer {
		border-top: 1px solid rgba(255, 255, 255, 0.07);
	}

	.account1-bag__quantity {
		border: 1px solid rgba(255, 255, 255, 0.12);
		background: rgba(255, 255, 255, 0.05);
		color: inherit;
	}

	.account1-toast {
		position: fixed;
		right: 24px;
		bottom: 24px;
		z-index: 60;
		padding: 12px 16px;
		border-radius: 14px;
		border: 1px solid color-mix(in srgb, var(--prime-accent, #8edb32) 35%, transparent);
		background: rgba(8, 14, 10, 0.96);
		color: #eef5ec;
		font-size: 13px;
		font-weight: 800;
		box-shadow: 0 18px 50px rgba(0, 0, 0, 0.45);
	}

	.account1-toast.is-error {
		border-color: rgba(255, 103, 103, 0.45);
		color: #ffb3ae;
	}
</style>
