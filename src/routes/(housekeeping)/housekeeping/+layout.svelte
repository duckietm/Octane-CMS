<script lang="ts">
	import '@fontsource/inter/400.css';
	import '@fontsource/inter/500.css';
	import '@fontsource/inter/600.css';
	import '@fontsource/inter/700.css';
	import '@fontsource/inter/800.css';
	import '#lib/housekeeping/housekeeping.css';
	import { page } from '$app/state';
	import Icon, { type IconName } from '#lib/housekeeping/Icon.svelte';
	import Logo from '#lib/housekeeping/Logo.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import { themeName } from '#lib/theme.ts';
	import { untrack, type Snippet } from 'svelte';
	import type { LayoutData } from './$types';

	let { data, children }: { data: LayoutData; children: Snippet } = $props();
	const t = useTranslator();

	/**
	 * The website theme's own settings (housekeeping: Theme settings), for a theme's housekeeping skin (the wrapper
	 * carries data-theme, so a skin in a theme other themes build on can keep to its own): its logo, and as CSS
	 * variables each colour (--hk-theme-<key>; the accent also as --hk-theme-accent with -rgb and -text) and each
	 * picture (--hk-theme-<key> as url(), and the site's header picture as --hk-theme-site-header). Only checked values
	 * get through.
	 */
	const themeLook = $derived<Record<string, string>>(data.themeSettings?.[themeName] ?? {});
	const brandLogo = $derived(themeLook.logo || data.site.logo);
	const themeStyle = $derived.by(() => {
		const variables: string[] = [];
		const picture = (value: string | undefined) => !!value && /^(\/|https:\/\/)[\w\/.\-%]+$/.test(value);
		const accent = themeLook.accent_colour;
		if (accent && /^#[0-9a-fA-F]{6}$/.test(accent)) {
			const rgb = [1, 3, 5].map((index) => Number.parseInt(accent.slice(index, index + 2), 16));
			const text = (rgb[0] * 299 + rgb[1] * 587 + rgb[2] * 114) / 1000 > 150 ? '#071005' : '#ffffff';
			variables.push(`--hk-theme-accent:${accent}`, `--hk-theme-accent-rgb:${rgb.join(' ')}`, `--hk-theme-accent-text:${text}`);
		}
		// Every colour and picture setting as --hk-theme-<key> (top_bar: --hk-theme-top-bar).
		for (const [key, value] of Object.entries(themeLook)) {
			if (!/^[a-z0-9_]{1,64}$/.test(key)) continue;
			const name = `--hk-theme-${key.replaceAll('_', '-')}`;
			if (/^#[0-9a-fA-F]{6}$/.test(value)) variables.push(`${name}:${value}`);
			else if (picture(value)) variables.push(`${name}:url("${value}")`);
		}
		if (picture(data.site.header)) variables.push(`--hk-theme-site-header:url("${data.site.header}")`);
		return variables.join(';') || undefined;
	});

	/** The menu: every section in a group, shown only when the staff member may use it. */
	const GROUPS: { label: string; items: { section: string; label: string; icon: IconName }[] }[] = [
		{ label: 'Overview', items: [{ section: 'dashboard', label: 'Dashboard', icon: 'dashboard' }] },
		{
			label: 'Content',
			items: [
				{ section: 'articles', label: 'News', icon: 'articles' },
				{ section: 'community', label: 'Community', icon: 'community' },
				{ section: 'prizes', label: 'Event prizes', icon: 'trophy' },
				{ section: 'polls', label: 'Polls', icon: 'check' },
				{ section: 'badges', label: 'Badges', icon: 'badges' },
				{ section: 'logo', label: 'Logo creator', icon: 'logo' }
			]
		},
		{
			label: 'Players',
			items: [
				{ section: 'users', label: 'Players', icon: 'users' },
				{ section: 'addresses', label: 'Multi-accounts', icon: 'search' },
				{ section: 'online', label: 'Online now', icon: 'online' },
				{ section: 'applications', label: 'Applications', icon: 'applications' },
				{ section: 'tickets', label: 'Help tickets', icon: 'inbox' },
				{ section: 'roles', label: 'Website roles', icon: 'ranks' }
			]
		},
		{
			label: 'Moderation',
			items: [
				{ section: 'reports', label: 'Reports', icon: 'alert' },
				{ section: 'bans', label: 'Bans', icon: 'bans' },
				{ section: 'chatlogs', label: 'Chat logs', icon: 'chat' },
				{ section: 'commands', label: 'Command log', icon: 'terminal' },
				{ section: 'photos', label: 'Camera photos', icon: 'camera' }
			]
		},
		{
			label: 'Economy',
			items: [
				{ section: 'economy', label: 'Currencies', icon: 'dashboard' },
				{ section: 'shop', label: 'Shop', icon: 'shop' },
				{ section: 'homes', label: 'Home shop', icon: 'homes' },
				{ section: 'battlepass', label: 'Battle pass', icon: 'ticket' },
				{ section: 'payments', label: 'Player payments', icon: 'payments' }
			]
		},
		{
			label: 'Hotel',
			items: [
				{ section: 'rooms', label: 'Rooms', icon: 'door' },
				{ section: 'navigator', label: 'Navigator', icon: 'compass' },
				{ section: 'groups', label: 'Groups', icon: 'users' },
				{ section: 'ranks', label: 'Ranks', icon: 'ranks' },
				{ section: 'achievements', label: 'Achievements', icon: 'trophy' },
				{ section: 'wordfilter', label: 'Hotel chat filter', icon: 'filter' },
				{ section: 'ads', label: 'Room ads', icon: 'image' },
				{ section: 'emulator', label: 'Emulator', icon: 'server' }
			]
		},
		{
			label: 'System',
			items: [
				{ section: 'settings', label: 'Website settings', icon: 'settings' },
				{ section: 'themes', label: 'Theme settings', icon: 'image' },
				{ section: 'languages', label: 'Languages', icon: 'settings' },
				{ section: 'permissions', label: 'Permissions', icon: 'security' },
				{ section: 'security', label: 'Word filter & beta codes', icon: 'security' },
				{ section: 'audit', label: 'Housekeeping log', icon: 'audit' },
				{ section: 'system', label: 'Status & errors', icon: 'server' }
			]
		}
	];
	const LABELS: Record<string, string> = { ...Object.fromEntries(GROUPS.flatMap((group) => group.items.map((item) => [item.section, item.label]))), paypal: 'PayPal top-ups', 'help-categories': 'Help center boxes' };

	const href = (section: string) => (section === 'dashboard' ? '/housekeeping' : `/housekeeping/${section}`);
	const active = (section: string) => (section === 'dashboard' ? page.url.pathname === '/housekeeping' : page.url.pathname === href(section) || page.url.pathname.startsWith(`${href(section)}/`));
	/** What waits for staff per section (only sections they may open, only when something waits). */
	const counts = $derived<Record<string, number>>(data.counts ?? {});
	const groups = $derived(GROUPS.map((group) => ({ ...group, items: group.items.filter((item) => data.sections.includes(item.section as never)) })).filter((group) => group.items.length > 0));

	/** Folders of the address with no page of their own: their crumb is text, not a link that leads nowhere. */
	const NO_PAGE = new Set(['/housekeeping/community/help-articles/sections']);
	/** Breadcrumbs from the address: Housekeeping / Section / the rest (ids and "new" shown as they are). */
	const crumbs = $derived.by(() => {
		const parts = page.url.pathname.replace(/^\/housekeeping\/?/, '').split('/').filter(Boolean);
		const list = [{ label: t()('Housekeeping'), href: '/housekeeping', link: true }];
		parts.forEach((part, index) => {
			const label = index === 0 || LABELS[part] ? t()(LABELS[part] ?? part) : part === 'new' ? t()('New') : /^\d+$/.test(part) ? `#${part}` : t()(part.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase()));
			const href = `/housekeeping/${parts.slice(0, index + 1).join('/')}`;
			list.push({ label, href, link: !NO_PAGE.has(href) });
		});
		return list;
	});

	/**
	 * Menu groups the staff member folded away, by label, remembered in this browser. The group of the page being
	 * shown always opens again, so the current page is never hidden.
	 */
	const COLLAPSED_KEY = 'hk-nav-collapsed';
	let collapsed = $state<string[]>([]);
	const saveCollapsed = () => {
		try {
			localStorage.setItem(COLLAPSED_KEY, JSON.stringify(collapsed));
		} catch {
			// private mode: only this page view
		}
	};
	$effect(() => {
		try {
			const stored: unknown = JSON.parse(localStorage.getItem(COLLAPSED_KEY) ?? '[]');
			if (Array.isArray(stored)) collapsed = stored.filter((label): label is string => typeof label === 'string');
		} catch {
			// nothing remembered, or private mode
		}
	});
	$effect(() => {
		void page.url.pathname;
		const current = groups.find((group) => group.items.some((item) => active(item.section)));
		if (current && untrack(() => collapsed.includes(current.label))) {
			collapsed = untrack(() => collapsed.filter((label) => label !== current.label));
			saveCollapsed();
		}
	});
	const toggleGroup = (label: string) => {
		collapsed = collapsed.includes(label) ? collapsed.filter((other) => other !== label) : [...collapsed, label];
		saveCollapsed();
	};

	// A long menu scrolls; keep the current page's item in view.
	let nav: HTMLElement | undefined = $state();
	$effect(() => {
		void page.url.pathname;
		nav?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: 'nearest' });
	});

	let menuOpen = $state(false);
	/** The staff member's menu (top right): closed again on another page or a click elsewhere. */
	let userOpen = $state(false);
	let userMenu = $state<HTMLDetailsElement>();
	$effect(() => {
		void page.url.pathname;
		userOpen = false;
	});
	$effect(() => {
		void page.url.pathname;
		menuOpen = false;
	});

	// Light or dark, shared with the website (the "dark" class on <html>, remembered in localStorage).
	let dark = $state(false);
	$effect(() => {
		// From the remembered choice: a light-only website theme drops the class on the way out.
		try {
			dark = localStorage.getItem('theme') === 'dark';
		} catch {
			dark = document.documentElement.classList.contains('dark');
		}
		document.documentElement.classList.toggle('dark', dark);
	});
	const toggleTheme = () => {
		dark = !dark;
		document.documentElement.classList.toggle('dark', dark);
		try {
			localStorage.setItem('theme', dark ? 'dark' : 'light');
		} catch {
			// private mode: only this page view
		}
	};
</script>

<svelte:window onclick={(event) => userOpen && userMenu && !userMenu.contains(event.target as Node) && (userOpen = false)} />

<svelte:head>
	<title>{crumbs.at(-1)?.label} · {t()('Housekeeping')} · {data.site.hotelName}</title>
	<meta name="robots" content="noindex" />
	<!-- Before the first paint, so a dark housekeeping never flashes light. -->
	<script src="/octane/dark.js"></script>
</svelte:head>

<div class="hk" data-theme={themeName} style={themeStyle}>
	<div class="hk-shell">
		{#if menuOpen}<button type="button" class="hk-backdrop" aria-label={t()('Close')} onclick={() => (menuOpen = false)}></button>{/if}

		<aside class="hk-sidebar" data-open={menuOpen} aria-label={t()('Housekeeping')}>
			<a href="/housekeeping" class="hk-brand" aria-label={`Octane CMS · ${data.site.hotelName}`}>
				<Logo inverse />
				<!-- The hotel's own logo: hidden here, a theme's housekeeping skin can show it in place of the Octane mark. -->
				{#if brandLogo}<img src={brandLogo} alt="" class="hk-brand-hotel" />{/if}
				<span class="hk-brand-sub">{data.site.hotelName} · {t()('Housekeeping')}</span>
			</a>
			<nav class="hk-nav" bind:this={nav}>
				{#each groups as group, index (group.label)}
					{const open = $derived(!collapsed.includes(group.label))}
					{const waiting = $derived(group.items.reduce((sum, item) => sum + (counts[item.section] ?? 0), 0))}
					<div class="hk-nav-group">
						<button type="button" class="hk-nav-label hk-nav-toggle" aria-expanded={open} aria-controls={`hk-nav-group-${index}`} onclick={() => toggleGroup(group.label)}>
							<span>{t()(group.label)}</span>
							<span class="ml-auto flex items-center gap-2">
								{#if !open && waiting > 0}<span class="hk-nav-count" title={t()(':n waiting', { n: waiting })}>{waiting}</span>{/if}
								<Icon name="chevron" />
							</span>
						</button>
						<div id={`hk-nav-group-${index}`} hidden={!open}>
							{#each group.items as item (item.section)}
								<a href={href(item.section)} class="hk-nav-link" aria-current={active(item.section) ? 'page' : undefined}
									><Icon name={item.icon} />{t()(item.label)}{#if counts[item.section]}<span class="hk-nav-count" title={t()(':n waiting', { n: counts[item.section] })}
											><span class="sr-only">: </span>{counts[item.section]}<span class="sr-only"> {t()('waiting')}</span></span
										>{/if}</a
								>
							{/each}
						</div>
					</div>
				{/each}
			</nav>
			<div class="hk-nav-foot">
				<a href="/user/me" class="hk-nav-link"><Icon name="external" />{t()('Back to website')}</a>
			</div>
		</aside>

		<div class="hk-main">
			<header class="hk-topbar">
				<button type="button" class="hk-btn hk-btn-ghost hk-icon-btn hk-menu-button" aria-label={t()('Menu')} aria-expanded={menuOpen} onclick={() => (menuOpen = !menuOpen)}><Icon name="menu" /></button>
				<nav class="hk-crumbs" aria-label={t()('Breadcrumbs')}>
					{#each crumbs as crumb, index (crumb.href)}
						{#if index > 0}<span class="hk-crumb-sep max-sm:hidden" aria-hidden="true">/</span>{/if}
						{#if index === crumbs.length - 1}<span aria-current="page">{crumb.label}</span>{:else if !crumb.link}<span class="max-sm:hidden">{crumb.label}</span>{:else}<a href={crumb.href} class="max-sm:hidden">{crumb.label}</a>{/if}
					{/each}
				</nav>
				<div class="hk-topbar-end">
					<button type="button" class="hk-btn hk-btn-ghost hk-icon-btn" aria-label={dark ? t()('Light mode') : t()('Dark mode')} onclick={toggleTheme}><Icon name={dark ? 'sun' : 'moon'} /></button>
					{#if data.user}
						<details class="hk-user" bind:open={userOpen} bind:this={userMenu}>
							<summary>
								<span class="hk-user-avatar"><img src={`${data.site.avatarImager}${data.user.look}&headonly=1&direction=3&head_direction=3&gesture=sml`} alt="" /></span>
								<span class="hk-user-text max-sm:hidden"><span class="hk-user-name">{data.user.username}</span>{#if data.rankName}<span class="hk-user-rank">{data.rankName}</span>{/if}</span>
								<span class="hk-user-caret" aria-hidden="true"></span>
							</summary>
							<div class="hk-user-menu">
								<a href={`/home/${encodeURIComponent(data.user.username)}`}>{t()('My Home')}</a>
								<a href="/user/settings/account">{t()('Settings')}</a>
								<a href="/user/me">{t()('Back to website')}</a>
								<hr />
								<form method="POST" action="/logout"><button>{t()('Logout')}</button></form>
							</div>
						</details>
					{/if}
				</div>
			</header>
			<main class="hk-content">{@render children()}</main>
		</div>
	</div>
</div>
