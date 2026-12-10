<script lang="ts">
	import { useTranslator } from '#lib/i18n.ts';
	import type { StaffData } from '#lib/theme.ts';
	import { backgroundImage } from './prime';

	/**
	 * The Prime team page (community/staff.blade.php): the hero with the numbers, a tab per group, search, grid/list
	 * view, "online first" per group and a card per member. Staff (ranks) and Teams (website_teams) both use it.
	 */
	interface Member {
		username: string;
		look: string;
		motto: string;
		online: boolean;
	}
	interface Group {
		id: number;
		name: string;
		badge: string | null;
		color: string | null;
		background: string | null;
		description: string | null;
		users: Member[];
	}

	let {
		groups,
		site,
		kicker,
		lead,
		intro,
		heroImage,
		heroLabel,
		allLabel
	}: {
		groups: Group[];
		site: StaffData['site'];
		kicker: string;
		lead: string;
		intro: string;
		heroImage: string;
		heroLabel: string;
		allLabel: string;
	} = $props();

	const translate = useTranslator();
	const t = $derived(translate());
	const hotel = $derived(site.hotelName);

	const accent = (color: string | null | undefined) => (/^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test((color ?? '').trim()) ? (color ?? '').trim() : '#8edb32');

	type IconKind = 'official' | 'management' | 'admin' | 'moderator' | 'guide' | 'support' | 'event' | 'default';
	const iconKind = (name: string): IconKind => {
		const key = name.toLowerCase();
		if (key.includes('offiziell') || key.includes('official') || key.includes('system')) return 'official';
		if (key.includes('projekt') || key.includes('management') || key.includes('owner')) return 'management';
		if (key.includes('admin')) return 'admin';
		if (key.includes('moder')) return 'moderator';
		if (key.includes('guide')) return 'guide';
		if (key.includes('support') || key.includes('helfer')) return 'support';
		if (key.includes('spiel') || key.includes('event')) return 'event';
		return 'default';
	};
	const rankEmoji: Record<IconKind, string> = { official: '🏅', management: '👑', admin: '🛡️', moderator: '🧙', guide: '📖', support: '🎧', event: '🏅', default: '⭐' };
	const compact = (name: string) => ['admin', 'moder', 'spiel', 'event', 'guide', 'support', 'helfer', 'game'].some((word) => name.toLowerCase().includes(word));

	const members = $derived(groups.flatMap((group) => group.users));
	const memberCount = $derived(new Set(members.map((user) => user.username)).size);
	const onlineCount = $derived(new Set(members.filter((user) => user.online).map((user) => user.username)).size);

	let active = $state<number | 'all'>('all');
	let term = $state('');
	let listView = $state(false);
	let onlineFirst = $state<Record<number, boolean>>({});

	const search = $derived(term.trim().toLowerCase());
	const haystack = (user: Member, group: Group) => `${user.username} ${user.motto} ${group.name}`.toLowerCase();
	const shown = $derived(
		groups.map((group) => {
			const matchesGroup = active === 'all' || active === group.id;
			const users = (onlineFirst[group.id] ? [...group.users].sort((a, b) => Number(b.online) - Number(a.online)) : group.users).filter(
				(user: Member) => matchesGroup && (!search || haystack(user, group).includes(search))
			);
			const visible = group.users.length === 0 ? matchesGroup && !search : users.length > 0;
			return { group, users, visible };
		})
	);
	const nothingFound = $derived(groups.length > 0 && !shown.some((entry) => entry.visible));

	const avatar = (look: string, extra: string) => `${site.avatarImager}${look}&direction=2&head_direction=2&gesture=sml&action=wav${extra}`;
	const staffBackground = (file: string | null) => `/assets/images/${(file ?? '').replaceAll('..', '').replaceAll('\\', '/').replace(/^\/+/, '').trim() || 'staff-bg.png'}`;
	const limit = (text: string, size: number) => (text.length > size ? `${text.slice(0, size).trimEnd()}...` : text);
</script>

{#snippet tabIcon(kind: IconKind)}
	{#if kind === 'official'}
		<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.75 14.4 7.6l5.35.78-3.87 3.77.91 5.33L12 14.96l-4.79 2.52.91-5.33-3.87-3.77 5.35-.78L12 2.75Z" /><path d="M8.3 15.9 6.8 21l5.2-2.45L17.2 21l-1.5-5.1" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" /></svg>
	{:else if kind === 'management'}
		<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 7 4.4 3.25L12 4l4.6 6.25L21 7l-1.55 10.25H4.55L3 7Z" /><path d="M5 20h14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" /></svg>
	{:else if kind === 'admin'}
		<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8 20 6v5.55c0 4.88-3.38 8.18-8 9.65-4.62-1.47-8-4.77-8-9.65V6l8-3.2Z" /><path d="m8.55 12.1 2.15 2.15 4.75-5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" /></svg>
	{:else if kind === 'moderator'}
		<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.15 11.2A4.15 4.15 0 1 0 8.15 2.9a4.15 4.15 0 0 0 0 8.3Zm7.7 1.25a3.35 3.35 0 1 0 0-6.7 3.35 3.35 0 0 0 0 6.7ZM1.9 20.8v-1.55c0-3.35 2.8-5.65 6.25-5.65s6.25 2.3 6.25 5.65v1.55H1.9Zm11.65 0v-1.2c0-1.98-.75-3.65-2-4.85 1.1-.66 2.48-1.05 4.3-1.05 3.25 0 5.85 2.15 5.85 5.25v1.85h-8.15Z" /></svg>
	{:else if kind === 'guide'}
		<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.4 4.4c2.95-.72 5.47-.08 8.6 1.62v14.05c-3.13-1.7-5.65-2.34-8.6-1.62V4.4Zm17.2 0c-2.95-.72-5.47-.08-8.6 1.62v14.05c3.13-1.7 5.65-2.34 8.6-1.62V4.4Z" /><path d="M12 6.02v14.05" fill="none" stroke="currentColor" stroke-width="1.5" /></svg>
	{:else if kind === 'support'}
		<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 13.2v-1.35a8 8 0 0 1 16 0v1.35" /><path d="M4 12.8h2.65v6H5.3A2.3 2.3 0 0 1 3 16.5v-1.4a2.3 2.3 0 0 1 1-1.9Zm16 0h-2.65v6h1.35a2.3 2.3 0 0 0 2.3-2.3v-1.4a2.3 2.3 0 0 0-1-1.9ZM17.35 18.8c-.45 1.55-1.65 2.35-3.6 2.35h-1.4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" /></svg>
	{:else if kind === 'event'}
		<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3.5v3M19 3.5v3M3 9h18M4.8 5h14.4A1.8 1.8 0 0 1 21 6.8v12.4a1.8 1.8 0 0 1-1.8 1.8H4.8A1.8 1.8 0 0 1 3 19.2V6.8A1.8 1.8 0 0 1 4.8 5Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" /><path d="M7.2 12.2h2.3v2.3H7.2v-2.3Zm3.65 0h2.3v2.3h-2.3v-2.3Zm3.65 0h2.3v2.3h-2.3v-2.3Zm-7.3 3.65h2.3v2.3H7.2v-2.3Zm3.65 0h2.3v2.3h-2.3v-2.3Z" /></svg>
	{:else}
		<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8 14.75 8l5.8.85-4.2 4.1.99 5.78L12 15.92l-5.34 2.81.99-5.78-4.2-4.1L9.25 8 12 2.8Z" /></svg>
	{/if}
{/snippet}

<div class="col-span-12">
	<section class={['hp-team-page hp-team-page--premium hp-prime-page', listView && 'is-list-view']}>
		<div class="hp-team-hero hp-team-hero--premium">
			<div class="hp-team-hero__copy">
				<span class="hp-team-kicker">{kicker}</span>
				<h1>{lead} <b>{hotel}</b></h1>
				<p>{intro}</p>

				<div class="hp-team-stats" aria-label={t('Team statistics')}>
					<div class="hp-team-stat hp-team-stat--members">
						<span class="hp-team-stat__icon" aria-hidden="true">
							<svg viewBox="0 0 24 24" focusable="false"><path d="M16 11c1.66 0 3-1.57 3-3.5S17.66 4 16 4s-3 1.57-3 3.5 1.34 3.5 3 3.5ZM8 11c1.66 0 3-1.57 3-3.5S9.66 4 8 4 5 5.57 5 7.5 6.34 11 8 11Zm0 2c-3.31 0-6 1.79-6 4v2h12v-2c0-2.21-2.69-4-6-4Zm8 0c-.45 0-.89.04-1.3.11 1.38 1.01 2.3 2.38 2.3 3.89v2h5v-2c0-2.21-2.69-4-6-4Z" /></svg>
						</span>
						<span class="hp-team-stat__copy"><strong>{memberCount}</strong><small>{t('Team members')}</small></span>
					</div>

					<div class="hp-team-stat hp-team-stat--departments">
						<span class="hp-team-stat__icon" aria-hidden="true">
							<svg viewBox="0 0 24 24" focusable="false"><path d="M19.43 12.98c.04-.32.07-.65.07-.98s-.03-.66-.08-.98l2.11-1.65a.5.5 0 0 0 .12-.64l-2-3.46a.5.5 0 0 0-.61-.22l-2.49 1a7.3 7.3 0 0 0-1.69-.98L14.5 2.42A.49.49 0 0 0 14 2h-4a.49.49 0 0 0-.49.42L9.13 5.07c-.61.25-1.17.59-1.69.98l-2.49-1a.49.49 0 0 0-.61.22l-2 3.46a.49.49 0 0 0 .12.64l2.11 1.65c-.04.32-.08.66-.08.98s.03.66.08.98l-2.11 1.65a.5.5 0 0 0-.12.64l2 3.46c.12.22.38.31.61.22l2.49-1c.52.4 1.08.73 1.69.98l.38 2.65c.04.24.24.42.49.42h4c.25 0 .46-.18.49-.42l.38-2.65c.61-.25 1.17-.58 1.69-.98l2.49 1c.23.08.49 0 .61-.22l2-3.46a.5.5 0 0 0-.12-.64l-2.11-1.65ZM12 15.5A3.5 3.5 0 1 1 12 8a3.5 3.5 0 0 1 0 7.5Z" /></svg>
						</span>
						<span class="hp-team-stat__copy"><strong>{groups.length}</strong><small>{t('Departments')}</small></span>
					</div>

					<div class="hp-team-stat hp-team-stat--players">
						<span class="hp-team-stat__icon" aria-hidden="true">
							<svg viewBox="0 0 24 24" focusable="false"><path d="M12 21.35 10.55 20C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09A6 6 0 0 1 16.5 3C19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.51L12 21.35Z" /></svg>
						</span>
						<span class="hp-team-stat__copy"><strong>{onlineCount}</strong><small>{t('Online now')}</small></span>
					</div>

					<div class="hp-team-stat hp-team-stat--availability">
						<span class="hp-team-stat__icon" aria-hidden="true">
							<svg viewBox="0 0 24 24" focusable="false"><path d="m12 2 2.96 6 6.62.96-4.79 4.67 1.13 6.6L12 17.15l-5.92 3.08 1.13-6.6-4.79-4.67L9.04 8 12 2Z" /></svg>
						</span>
						<span class="hp-team-stat__copy"><strong>{memberCount - onlineCount}</strong><small>{t('Offline')}</small></span>
					</div>
				</div>
			</div>

			<div class="hp-team-hero__art" role="img" aria-label={heroLabel} style:--hp-team-hero-image={backgroundImage(heroImage)}></div>
		</div>

		<div class="hp-team-tabs" role="tablist" aria-label={t('Team categories')}>
			<button type="button" class={[active === 'all' && 'is-active']} aria-label={allLabel} onclick={() => (active = 'all')}>
				<span class="hp-team-tab__icon hp-team-tab__icon--all" aria-hidden="true">
					<svg viewBox="0 0 24 24"><path d="M8.1 11.15A4.15 4.15 0 1 0 8.1 2.85a4.15 4.15 0 0 0 0 8.3Zm7.8 1.25a3.35 3.35 0 1 0 0-6.7 3.35 3.35 0 0 0 0 6.7ZM1.85 20.85V19.3c0-3.35 2.8-5.7 6.25-5.7s6.25 2.35 6.25 5.7v1.55H1.85Zm11.65 0v-1.2c0-1.95-.75-3.65-2-4.85 1.12-.68 2.52-1.08 4.4-1.08 3.25 0 5.8 2.18 5.8 5.28v1.85h-8.2Z" /></svg>
				</span>
				<span class="hp-team-tab__label">{allLabel}</span>
				<span class="hp-team-tab__count">{memberCount}</span>
			</button>
			{#each groups as group (group.id)}
				<button type="button" class={[active === group.id && 'is-active']} style:--team-color={accent(group.color)} aria-label={t('Show :group', { group: group.name })} onclick={() => (active = group.id)}>
					<span class="hp-team-tab__icon" aria-hidden="true">{@render tabIcon(iconKind(group.name))}</span>
					<span class="hp-team-tab__label">{group.name}</span>
					<span class="hp-team-tab__count">{group.users.length}</span>
				</button>
			{/each}
		</div>

		<div class="hp-team-toolbar">
			<label class="hp-team-search">
				<span>{t('Search team members')}</span>
				<input type="search" bind:value={term} placeholder={t('Search for a team member...')} autocomplete="off" />
				<i aria-hidden="true">
					<svg viewBox="0 0 24 24" focusable="false"><path d="m20.7 19.3-4.1-4.1a7.5 7.5 0 1 0-1.4 1.4l4.1 4.1a1 1 0 0 0 1.4-1.4ZM5 10.5a5.5 5.5 0 1 1 11 0 5.5 5.5 0 0 1-11 0Z" /></svg>
				</i>
			</label>

			<div class="hp-team-toolbar__actions">
				<div class="hp-team-view-toggle" role="group" aria-label={t('Choose a view')}>
					<button type="button" class={[!listView && 'is-active']} aria-label={t('Card view')} aria-pressed={!listView} onclick={() => (listView = false)}>
						<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h6v6H4V4Zm10 0h6v6h-6V4ZM4 14h6v6H4v-6Zm10 0h6v6h-6v-6Z" /></svg>
					</button>
					<button type="button" class={[listView && 'is-active']} aria-label={t('List view')} aria-pressed={listView} onclick={() => (listView = true)}>
						<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h3v3H4V5Zm5 0h11v3H9V5ZM4 10.5h3v3H4v-3Zm5 0h11v3H9v-3ZM4 16h3v3H4v-3Zm5 0h11v3H9v-3Z" /></svg>
					</button>
				</div>
			</div>
		</div>

		<div class="hp-team-groups">
			{#each shown as { group, users, visible } (group.id)}
				{@const isCompact = compact(group.name)}
				{@const kind = iconKind(group.name)}
				<section
					class={['hp-team-group', isCompact ? 'hp-team-group--compact' : 'hp-team-group--featured', group.users.length === 0 && 'hp-team-group--empty']}
					data-team-layout={isCompact ? 'compact' : 'featured'}
					data-member-count={group.users.length}
					style:--team-color={accent(group.color)}
					hidden={!visible}
				>
					<header class="hp-team-group__head">
						<div class="hp-team-group__title">
							<span>{rankEmoji[kind]}</span>
							<h2>{group.name}</h2>
							<small>{group.users.length}</small>
						</div>

						<div class="hp-team-group__tools">
							{#if group.users.length >= 2}
								<button
									type="button"
									class={['hp-team-online-toggle hp-team-online-toggle--group', onlineFirst[group.id] && 'is-active']}
									aria-pressed={!!onlineFirst[group.id]}
									onclick={() => (onlineFirst[group.id] = !onlineFirst[group.id])}
								>
									<span class="hp-team-online-toggle__label">{t('Online first')}</span>
									<span class="hp-team-online-toggle__switch" aria-hidden="true"><b></b></span>
								</button>
							{/if}
						</div>
					</header>

					<div class="hp-team-grid" data-member-count={group.users.length}>
						{#each users as user (user.username)}
							<article class="hp-team-card hp-team-card--premium hp-team-card--mockup" data-online={user.online ? '1' : '0'} style:--team-color={accent(group.color)} style:--team-background={backgroundImage(staffBackground(group.background))}>
								<div class="hp-team-card__avatar-wrap has-no-contacts">
									<div class="hp-team-card__avatar">
										<img class="hp-team-card__avatar-image hp-team-card__avatar-image--tile" src={avatar(user.look, '&size=l')} alt={user.username} />
										<img class="hp-team-card__avatar-image hp-team-card__avatar-image--list" src={avatar(user.look, '')} alt="" aria-hidden="true" />
									</div>
								</div>

								<div class="hp-team-card__body">
									<div class="hp-team-card__title">
										<h3>{user.username} <span>{rankEmoji[kind]}</span></h3>
										<strong>{group.name}</strong>
									</div>

									<p>„{limit(user.motto || t('For a better :hotel experience.', { hotel }), 72)}“</p>

									<div class="hp-team-card__meta">
										<span class={['hp-team-card__status', user.online ? 'is-online' : 'is-offline']}><i></i>{user.online ? t('Online') : t('Offline')}</span>
									</div>

									<a class="hp-team-card__profile" href={`/home/${encodeURIComponent(user.username)}`}>{t('View profile')}</a>
								</div>
							</article>
						{:else}
							{#if group.users.length === 0}
								<div class="hp-team-vacancy">
									<span class="hp-team-vacancy__icon" aria-hidden="true">
										<svg viewBox="0 0 24 24"><path d="M12 3.25a4.15 4.15 0 1 0 0 8.3 4.15 4.15 0 0 0 0-8.3ZM4.25 20.6v-1.45c0-3.45 3.1-5.95 7.75-5.95s7.75 2.5 7.75 5.95v1.45H4.25Z" /><path d="M18.7 5.1v4.8M16.3 7.5h4.8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" /></svg>
									</span>
									<span class="hp-team-vacancy__copy">
										<strong>{t('This area is currently not staffed.')}</strong>
										<small>{t('As soon as a team member is assigned, they appear here automatically.')}</small>
									</span>
								</div>
							{/if}
						{/each}
					</div>
				</section>
			{:else}
				<div class="hp-team-empty">
					<strong>{t('No visible team areas')}</strong>
					<p>{t('There is currently nothing to show here')}</p>
				</div>
			{/each}
		</div>

		<div class="hp-team-empty hp-team-empty--search" hidden={!nothingFound}>
			<strong>{t('No matching team members found')}</strong>
			<p>{t('Change your search or pick another department.')}</p>
		</div>
	</section>
</div>
