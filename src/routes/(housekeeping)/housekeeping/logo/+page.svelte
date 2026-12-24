<script lang="ts">
	import { deserialize, enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import Flash from '#lib/housekeeping/Flash.svelte';
	import Icon from '#lib/housekeeping/Icon.svelte';
	import PageHead from '#lib/housekeeping/PageHead.svelte';
	import Panel from '#lib/housekeeping/Panel.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { ActionData, PageData } from './$types';

	/**
	 * The logo creator: the hotel name in one of the pixel fonts (a PNG per letter under /assets/images/logo-generator),
	 * with letter spacing and a pixel-sharp size. The preview is the very canvas that is downloaded or saved.
	 */
	let { data, form }: { data: PageData; form: ActionData } = $props();
	const t = useTranslator();

	let font = $state('atom');
	let text = $state('');
	let spacing = $state(2);
	let scale = $state(1);
	let backdrop = $state<'header' | 'light' | 'dark' | 'check'>('header');
	let canvas: HTMLCanvasElement | undefined = $state();
	let empty = $state(true);
	let busy = $state(false);
	let message = $state<{ text: string; error: boolean } | null>(null);
	const SPACE = 15;

	$effect(() => {
		if (!text) text = data.site.hotelName;
	});

	const letters = $derived([...text.toLowerCase().replace(/[^a-z ]/g, '')].slice(0, 30));
	const letterUrl = (letter: string, name = font) => `/assets/images/logo-generator/${name}/${letter}.png`;

	const cache = new Map<string, Promise<HTMLImageElement>>();
	const load = (src: string) => {
		if (!cache.has(src)) {
			cache.set(
				src,
				new Promise((done, failed) => {
					const image = new Image();
					image.onload = () => done(image);
					image.onerror = failed;
					image.src = src;
				})
			);
		}
		return cache.get(src)!;
	};

	// Redrawn whenever a choice changes; letters stand on one baseline (bottoms aligned).
	$effect(() => {
		const target = canvas;
		const chosen = { letters: [...letters], font, spacing, scale };
		if (!target) return;
		let stale = false;
		(async () => {
			const images = await Promise.all(chosen.letters.map((letter) => (letter === ' ' ? null : load(letterUrl(letter, chosen.font)).catch(() => null))));
			if (stale) return;
			const drawn = images.filter((image) => image !== null);
			const width = images.reduce((sum, image) => sum + (image ? image.naturalWidth : SPACE), 0) + chosen.spacing * Math.max(0, images.length - 1);
			const height = Math.max(0, ...drawn.map((image) => image!.naturalHeight));
			empty = drawn.length === 0;
			target.width = Math.max(1, width * chosen.scale);
			target.height = Math.max(1, height * chosen.scale);
			const context = target.getContext('2d')!;
			context.imageSmoothingEnabled = false;
			context.clearRect(0, 0, target.width, target.height);
			let x = 0;
			for (const image of images) {
				if (image) context.drawImage(image, x * chosen.scale, (height - image.naturalHeight) * chosen.scale, image.naturalWidth * chosen.scale, image.naturalHeight * chosen.scale);
				x += (image ? image.naturalWidth : SPACE) + chosen.spacing;
			}
		})();
		return () => (stale = true);
	});

	const fileName = () => text.replace(/[^a-zA-Z0-9]/g, '_') || 'logo';

	const download = () => {
		if (!canvas || empty) return;
		const link = document.createElement('a');
		link.href = canvas.toDataURL('image/png');
		link.download = `${fileName()}.png`;
		link.click();
	};

	const use = async () => {
		if (!canvas || empty || !confirm(t()('Put this logo on the website?'))) return;
		busy = true;
		message = null;
		try {
			const blob = await new Promise<Blob | null>((done) => canvas!.toBlob(done, 'image/png'));
			if (!blob) throw new Error('no image');
			const body = new FormData();
			body.set('logo', blob, `${fileName()}.png`);
			const result = deserialize(await (await fetch('?/use', { method: 'POST', body, headers: { accept: 'application/json', 'x-sveltekit-action': 'true' } })).text());
			message = result.type === 'success' ? { text: String(result.data?.success ?? ''), error: false } : { text: String(result.type === 'failure' ? result.data?.error : t()('Something went wrong')), error: true };
			if (result.type === 'success') await invalidateAll();
		} catch {
			message = { text: t()('Something went wrong'), error: true };
		} finally {
			busy = false;
		}
	};

	const backdrops: [value: typeof backdrop, label: string][] = [
		['header', 'Site header'],
		['light', 'Light'],
		['dark', 'Dark'],
		['check', 'Transparent']
	];
</script>

<PageHead title={t()('Logo creator')} subtitle={t()('Write the hotel name in one of the pixel fonts and put it on the website.')} />

{#if message}<Flash success={message.error ? null : message.text} error={message.error ? message.text : null} />{:else}<Flash success={form && 'success' in form ? form.success : null} error={form && 'error' in form ? form.error : null} />{/if}

<div class="grid grid-cols-1 gap-5 xl:grid-cols-3 xl:items-start">
	<div class="xl:col-span-2">
		<Panel title={t()('Font')}>
			<div class="grid grid-cols-2 gap-3 sm:grid-cols-4" role="radiogroup" aria-label={t()('Font')}>
				{#each data.fonts as name (name)}
					<button type="button" role="radio" aria-checked={font === name} aria-label={name} class={['hk-font-option', font === name && 'is-active']} onclick={() => (font = name)}>
						{#each ['a', 'b', 'c'] as letter (letter)}<img src={letterUrl(letter, name)} alt="" />{/each}
					</button>
				{/each}
			</div>
		</Panel>

		<Panel title={t()('Preview')}>
			{#snippet actions()}
				<nav class="hk-tabs" aria-label={t()('Background')}>
					{#each backdrops as [value, label] (value)}
						<button type="button" class="hk-tab" aria-current={backdrop === value ? 'page' : undefined} onclick={() => (backdrop = value)}>{t()(label)}</button>
					{/each}
				</nav>
			{/snippet}
			<div class={['hk-logo-stage', `is-${backdrop}`]} style:background-image={backdrop === 'header' && data.header ? `url("${data.header}")` : undefined}>
				<canvas bind:this={canvas} class={['hk-logo-canvas', empty && 'hidden']} aria-label={t()('Preview')}></canvas>
				{#if empty}<p class="hk-muted">{t()('Type a name to see it here.')}</p>{/if}
			</div>
		</Panel>
	</div>

	<div>
		<Panel title={t()('Text and size')}>
			<div class="hk-form-grid">
				<label class="hk-field">
					<span class="hk-label">{t()('Logo text')}</span>
					<input bind:value={text} maxlength="30" class="hk-input" />
					<span class="hk-help">{t()('Letters a-z and spaces; up to 30.')}</span>
				</label>
				<label class="hk-field">
					<span class="hk-label">{t()('Letter spacing')} <span class="hk-muted font-normal">{spacing}px</span></span>
					<input type="range" min="-4" max="12" bind:value={spacing} class="hk-range" />
				</label>
				<div class="hk-field">
					<span class="hk-label">{t()('Size')}</span>
					<div class="hk-tabs">
						{#each [1, 2, 3] as factor (factor)}
							<button type="button" class="hk-tab" aria-current={scale === factor ? 'page' : undefined} onclick={() => (scale = factor)}>{factor}×</button>
						{/each}
					</div>
					<span class="hk-help">{t()('Bigger sizes keep the pixels sharp.')}</span>
				</div>
			</div>
			{#snippet footer()}
				<button type="button" class="hk-btn" disabled={empty} onclick={download}><Icon name="download" />{t()('Download')}</button>
				<button type="button" class="hk-btn hk-btn-primary" disabled={empty || busy} onclick={use}>{busy ? t()('Saving...') : t()('Use as logo')}</button>
			{/snippet}
		</Panel>

		<Panel title={t()('Current logo')}>
			<div class="hk-logo-stage is-check is-small">
				<img src={data.current} alt={t()('Current logo')} class="max-h-24 max-w-full [image-rendering:pixelated]" />
			</div>
			{#snippet footer()}
				<form method="POST" action="?/reset" {@attach enhance(({ cancel }) => { if (!confirm(t()('Go back to the default logo?'))) cancel(); })}>
					<button class="hk-btn" disabled={data.current === data.defaultLogo}><Icon name="reset" />{t()('Default logo')}</button>
				</form>
			{/snippet}
		</Panel>
	</div>
</div>
