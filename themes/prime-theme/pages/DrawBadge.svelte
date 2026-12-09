<script lang="ts">
	import '../css/horizon-tickets.css';
	import '../components/help-prime.css';
	import { deserialize } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { useTranslator } from '#lib/i18n.ts';
	import type { DrawBadgeData, DrawBadgeForm } from '#lib/theme.ts';
	import { backgroundImage } from '../components/prime';

	/**
	 * The Prime badge drawer (draw-badge.blade.php: two dark cards, the drawer and the details with the avatar box).
	 * The drawing, the pixel encoding and the purchase are exactly those of Atom-Theme's page: a 40x40 pixel canvas
	 * (draw, erase, fill, pick a colour, undo, import a picture). The drawing is sent as raw pixels; the server builds
	 * the GIF and sends it to staff for inspection.
	 */
	let { data, form }: { data: DrawBadgeData; form: DrawBadgeForm } = $props();
	const t = useTranslator();

	const SIZE = 40;
	const PALETTE = [
		'#000000', '#FFFFFF', '#808080', '#C0C0C0', '#FF0000', '#800000', '#FFFF00', '#808000', '#00FF00', '#008000', '#00FFFF', '#008080',
		'#0000FF', '#000080', '#FF00FF', '#800080', '#FF4500', '#FFA500', '#FFD700', '#F0E68C', '#90EE90', '#98FB98', '#AFEEEE', '#ADD8E6',
		'#87CEFA', '#6495ED', '#DDA0DD', '#EE82EE', '#A52A2A', '#D2691E', '#CD853F', '#F4A460', '#FFC0CB', '#9370DB', '#228B22', '#20B2AA'
	];
	type Tool = 'draw' | 'erase' | 'fill' | 'pick';

	let color = $state('#000000');
	let recent = $state<string[]>([]);
	let tool = $state<Tool>('draw');
	let grid = $state(true);
	let name = $state('');
	let description = $state('');
	let drawn = $state(false);
	let busy = $state(false);
	let message = $state<{ text: string; error: boolean } | null>(null);
	let canvas: HTMLCanvasElement | undefined = $state();
	let preview: HTMLCanvasElement | undefined = $state();
	let fileInput: HTMLInputElement | undefined = $state();

	const pixels = new Uint8ClampedArray(SIZE * SIZE * 4);
	const history: Uint8ClampedArray[] = [];
	let canUndo = $state(false);

	const render = () => {
		const image = new ImageData(new Uint8ClampedArray(pixels), SIZE, SIZE);
		canvas?.getContext('2d')?.putImageData(image, 0, 0);
		preview?.getContext('2d')?.putImageData(image, 0, 0);
		drawn = pixels.some((value, index) => index % 4 === 3 && value >= 128);
	};

	$effect(() => {
		if (canvas && preview) render();
	});

	const remember = () => {
		history.push(new Uint8ClampedArray(pixels));
		if (history.length > 50) history.shift();
		canUndo = true;
	};

	const undo = () => {
		const last = history.pop();
		if (last) pixels.set(last);
		canUndo = history.length > 0;
		render();
	};

	const rgb = (hex: string): [number, number, number] => [Number.parseInt(hex.slice(1, 3), 16), Number.parseInt(hex.slice(3, 5), 16), Number.parseInt(hex.slice(5, 7), 16)];
	const hex = (index: number) => `#${[0, 1, 2].map((offset) => pixels[index + offset].toString(16).padStart(2, '0')).join('').toUpperCase()}`;

	const useColour = (value: string) => {
		color = value.toUpperCase();
		if (tool === 'erase' || tool === 'pick') tool = 'draw';
	};

	const noteRecent = () => {
		recent = [color, ...recent.filter((each) => each !== color)].slice(0, 12);
	};

	const paint = (x: number, y: number) => {
		const index = (y * SIZE + x) * 4;
		if (tool === 'erase') pixels.set([0, 0, 0, 0], index);
		else pixels.set([...rgb(color), 255], index);
	};

	const fill = (x: number, y: number) => {
		const start = (y * SIZE + x) * 4;
		const target = [...pixels.slice(start, start + 4)];
		const replacement = [...rgb(color), 255];
		const same = (index: number) => (target[3] < 128 ? pixels[index + 3] < 128 : pixels[index + 3] >= 128 && pixels[index] === target[0] && pixels[index + 1] === target[1] && pixels[index + 2] === target[2]);
		if (target[3] >= 128 && target.slice(0, 3).every((value, i) => value === replacement[i])) return;
		const stack = [[x, y]];
		while (stack.length) {
			const [cx, cy] = stack.pop()!;
			if (cx < 0 || cy < 0 || cx >= SIZE || cy >= SIZE) continue;
			const index = (cy * SIZE + cx) * 4;
			if (!same(index)) continue;
			pixels.set(replacement, index);
			stack.push([cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]);
		}
	};

	let drawing = false;
	let last: [number, number] | null = null;

	const cell = (event: PointerEvent): [number, number] => {
		const box = canvas!.getBoundingClientRect();
		return [Math.min(SIZE - 1, Math.max(0, Math.floor(((event.clientX - box.left) / box.width) * SIZE))), Math.min(SIZE - 1, Math.max(0, Math.floor(((event.clientY - box.top) / box.height) * SIZE)))];
	};

	const down = (event: PointerEvent) => {
		if (event.button > 0) return;
		const [x, y] = cell(event);
		event.preventDefault();

		if (tool === 'pick' || event.ctrlKey) {
			const index = (y * SIZE + x) * 4;
			if (pixels[index + 3] >= 128) useColour(hex(index));
			return;
		}

		remember();
		if (tool === 'fill') {
			fill(x, y);
			noteRecent();
			render();
			return;
		}

		if (tool === 'draw') noteRecent();
		drawing = true;
		last = [x, y];
		canvas!.setPointerCapture(event.pointerId);
		paint(x, y);
		render();
	};

	const move = (event: PointerEvent) => {
		if (!drawing || !last) return;
		const [x, y] = cell(event);
		// Fill the cells between two pointer events, so a fast stroke has no gaps.
		const steps = Math.max(Math.abs(x - last[0]), Math.abs(y - last[1]));
		for (let step = 1; step <= steps; step++) paint(Math.round(last[0] + ((x - last[0]) * step) / steps), Math.round(last[1] + ((y - last[1]) * step) / steps));
		last = [x, y];
		render();
	};

	const up = () => {
		drawing = false;
		last = null;
	};

	const clear = () => {
		remember();
		pixels.fill(0);
		render();
	};

	const importPicture = (event: Event) => {
		const file = (event.currentTarget as HTMLInputElement).files?.[0];
		(event.currentTarget as HTMLInputElement).value = '';
		if (!file) return;
		if (!['image/png', 'image/gif', 'image/jpeg'].includes(file.type)) {
			message = { text: t()('Only PNG and GIF files are allowed.'), error: true };
			return;
		}
		const url = URL.createObjectURL(file);
		const image = new Image();
		image.onload = () => {
			const scratch = document.createElement('canvas');
			scratch.width = SIZE;
			scratch.height = SIZE;
			const context = scratch.getContext('2d')!;
			context.imageSmoothingEnabled = false;
			const scale = Math.min(SIZE / image.width, SIZE / image.height, 1);
			const width = Math.round(image.width * scale);
			const height = Math.round(image.height * scale);
			context.drawImage(image, Math.floor((SIZE - width) / 2), Math.floor((SIZE - height) / 2), width, height);
			const data = context.getImageData(0, 0, SIZE, SIZE).data;
			// Half-transparent pixels become fully opaque or fully clear, as in a GIF.
			for (let i = 3; i < data.length; i += 4) data[i] = data[i] >= 128 ? 255 : 0;
			remember();
			pixels.set(data);
			render();
			URL.revokeObjectURL(url);
		};
		image.onerror = () => {
			message = { text: t()('Only PNG and GIF files are allowed.'), error: true };
			URL.revokeObjectURL(url);
		};
		image.src = url;
	};

	const download = () => {
		const link = document.createElement('a');
		link.href = canvas!.toDataURL('image/png');
		link.download = 'badge.png';
		link.click();
	};

	const encode = () => {
		let binary = '';
		for (const value of pixels) binary += String.fromCharCode(value);
		return btoa(binary);
	};

	const valid = $derived(drawn && name.trim().length > 0 && name.trim().length <= data.nameMax && description.trim().length > 0 && description.trim().length <= data.descriptionMax && !data.problem);

	const buy = async () => {
		if (!valid || busy) return;
		if (!confirm(t()('badge_purchase_confirmation', { cost: data.cost, currency: data.currency }))) return;
		busy = true;
		message = null;
		try {
			const body = new FormData();
			body.set('pixels', encode());
			body.set('name', name);
			body.set('description', description);
			const result = deserialize(await (await fetch('?/buy', { method: 'POST', body, headers: { accept: 'application/json', 'x-sveltekit-action': 'true' } })).text());
			if (result.type === 'success') {
				message = { text: String(result.data?.success ?? ''), error: false };
				name = '';
				description = '';
				pixels.fill(0);
				history.length = 0;
				canUndo = false;
				render();
				await invalidateAll();
			} else message = { text: String(result.type === 'failure' ? result.data?.error : t()('badge_purchase_error_general')), error: true };
		} catch {
			message = { text: t()('badge_purchase_error_general'), error: true };
		} finally {
			busy = false;
		}
	};

	const tools: [Tool, string, string][] = [
		['draw', 'Draw', '✏️'],
		['erase', 'Erase mode:', '🧽'],
		['fill', 'Fill', '🪣'],
		['pick', 'Copy color:', '💧']
	];
</script>

<svelte:head><title>{t()('Badge Generator')} - {data.site.hotelName}</title></svelte:head>

<section class="hp-draw-badge hp-prime-page">
	<div class="hp-container hp-draw-badge__grid">
		<section class="hp-draw-badge__card">
			<div class="hp-draw-badge__head">
				<div class="hp-draw-badge__icon hotel-icon" aria-hidden="true"></div>
				<div>
					<p>{t()('Badge Drawer')}</p>
					<p>{t()('Draw your very own badge')}</p>
				</div>
			</div>

			<div class="hp-draw-badge__body">
				{#if data.problem}<p class="hp-help-flash is-error" role="alert"><span>!</span> {t()(data.problem)}</p>{/if}

				<div class="hp-draw-badge__tools">
					{#each tools as [value, label, icon] (value)}
						<button type="button" class="hp-draw-badge__tool" aria-pressed={tool === value} onclick={() => (tool = value)}>{t()(label).replace(/:$/, '')} <span aria-hidden="true">{icon}</span></button>
					{/each}
					<button type="button" class="hp-draw-badge__tool" disabled={!canUndo} onclick={undo}>{t()('Undo')} <span aria-hidden="true">↶</span></button>
					<button type="button" class="hp-draw-badge__tool" onclick={() => fileInput?.click()}>{t()('Import Picture:').replace(/:$/, '')} <span aria-hidden="true">📁</span></button>
					<button type="button" class="hp-draw-badge__tool" aria-pressed={grid} onclick={() => (grid = !grid)}>{t()('Show Grid:').replace(/:$/, '')} <span aria-hidden="true">▦</span></button>
					<input bind:this={fileInput} type="file" accept="image/png,image/gif,image/jpeg" hidden onchange={importPicture} />
				</div>

				<div class="hp-draw-badge__board">
					<canvas
						bind:this={canvas}
						width={SIZE}
						height={SIZE}
						class={[tool === 'pick' && 'is-pick']}
						aria-label={t()('Badge Drawer')}
						onpointerdown={down}
						onpointermove={move}
						onpointerup={up}
						onpointercancel={up}
					></canvas>
					{#if grid}<div class="hp-draw-badge__board-grid"></div>{/if}
				</div>

				<div class="hp-draw-badge__colours">
					<div>
						<p class="hp-draw-badge__label">{t()('Choose Color')}</p>
						<label class="hp-draw-badge__current">
							<input type="color" value={color.toLowerCase()} oninput={(event) => useColour(event.currentTarget.value)} aria-label={t()('Choose Color')} />
							<span style:background-color={color}></span>
						</label>
						<p class="hp-draw-badge__label">{t()('Recent color')}</p>
						<div class="hp-draw-badge__swatches">
							{#each recent as swatch (swatch)}
								<button type="button" class="hp-draw-badge__swatch" style:background-color={swatch} aria-label={swatch} onclick={() => useColour(swatch)}></button>
							{/each}
							{#each { length: 12 - recent.length } as _, index (index)}
								<span class="hp-draw-badge__swatch"></span>
							{/each}
						</div>
					</div>
					<div>
						<p class="hp-draw-badge__label">{t()('Palette')}</p>
						<div class="hp-draw-badge__swatches">
							{#each PALETTE as swatch (swatch)}
								<button type="button" class={['hp-draw-badge__swatch', color === swatch && 'is-active']} style:background-color={swatch} aria-label={swatch} onclick={() => useColour(swatch)}></button>
							{/each}
						</div>
					</div>
				</div>

				<div class="hp-draw-badge__actions">
					<button type="button" class="hp-draw-badge__clear" onclick={clear}>{t()('Clear All')}</button>
					<button type="button" class="hp-draw-badge__download" onclick={download}>{t()('Download badge')}</button>
				</div>
			</div>
		</section>

		<div class="hp-draw-badge__side">
			<section class="hp-draw-badge__card">
				<div class="hp-draw-badge__head">
					<div class="hp-draw-badge__icon hotel-icon" aria-hidden="true"></div>
					<div>
						<p>{t()('Badge Drawer Details')}</p>
						<p>{t()('My Badge Details')}</p>
					</div>
				</div>

				<div class="hp-draw-badge__body">
					<div>
						<p class="hp-draw-badge__label">{t()('Preview')}</p>
						<div class="hp-draw-badge__avatarbox">
							<div class="username">{data.user?.username}</div>
							<div class="avatara" style:background-image={backgroundImage(`${data.site.avatarImager}${data.user?.look ?? ''}&direction=4&head_direction=3`)}></div>
							<canvas bind:this={preview} width={SIZE} height={SIZE} aria-label={t()('Preview')}></canvas>
						</div>
					</div>
					<label class="hp-draw-badge__field">
						{t()('Badge Name:')}
						<input bind:value={name} maxlength={data.nameMax} />
					</label>
					<label class="hp-draw-badge__field">
						{t()('Badge Description:')}
						<input bind:value={description} maxlength={data.descriptionMax} />
					</label>
					{#if message}
						<p class={['hp-help-flash', message.error && 'is-error']} role={message.error ? 'alert' : 'status'}><span>{message.error ? '!' : '✓'}</span> {message.text}</p>
					{:else if form && 'error' in form}
						<p class="hp-help-flash is-error" role="alert"><span>!</span> {form.error}</p>
					{/if}
					<button type="button" class="hp-draw-badge__buy" disabled={!valid || busy} onclick={buy}>
						{busy ? t()('Buying...') : t()('Buy badge for :cost :currency', { cost: data.cost, currency: t()(data.currency.charAt(0).toUpperCase() + data.currency.slice(1)) })}
					</button>
					{#if !drawn || !name.trim() || !description.trim()}<p class="hp-draw-badge__hint">{t()('Please fill in the badge name, description, and draw something on the canvas.')}</p>{/if}
				</div>
			</section>

			{#if data.mine.length}
				<section class="hp-draw-badge__card">
					<div class="hp-draw-badge__head">
						<div class="hp-draw-badge__icon hotel-icon" aria-hidden="true"></div>
						<div><p>{t()('My badges')}</p></div>
					</div>
					<ul class="hp-draw-badge__body hp-draw-badge__mine">
						{#each data.mine as badge (badge.id)}
							<li>
								<img src={badge.badge_url} alt="" />
								<span>{badge.badge_name}</span>
								<span class={['hp-ticket-status', badge.published ? 'is-open' : 'is-in-progress']}>{badge.published ? t()('Published') : t()('Waiting for staff')}</span>
							</li>
						{/each}
					</ul>
				</section>
			{/if}
		</div>
	</div>
</section>
