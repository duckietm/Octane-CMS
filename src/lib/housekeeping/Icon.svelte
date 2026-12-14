<script lang="ts" module>
	/** Outline icons of the housekeeping (24 x 24, stroke 1.8), drawn for Octane CMS. */
	export const ICONS = {
		dashboard: 'M4 13h6V4H4zM14 20h6v-9h-6zM4 20h6v-4H4zM14 8h6V4h-6z',
		settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 13a7.6 7.6 0 0 0 0-2l2-1.6-2-3.4-2.4 1a7.4 7.4 0 0 0-1.7-1L15 3.5h-4L10.7 6a7.4 7.4 0 0 0-1.7 1l-2.4-1-2 3.4 2 1.6a7.6 7.6 0 0 0 0 2l-2 1.6 2 3.4 2.4-1a7.4 7.4 0 0 0 1.7 1l.3 2.5h4l.3-2.5a7.4 7.4 0 0 0 1.7-1l2.4 1 2-3.4z',
		articles: 'M5 4h11l3 3v13H5zM15 4v4h4M8 11h8M8 15h8M8 7h4',
		users: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21a7 7 0 0 1 14 0M17 3.5a4 4 0 0 1 0 7.5M22 21a7 7 0 0 0-4.5-6.5',
		community: 'M4 5h16v10H9l-5 4zM8 9h8M8 12h5',
		applications: 'M9 4h6v3H9zM6 5.5h3M15 5.5h3v15H6v-15M9 12l2 2 4-4M9 17h6',
		security: 'M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6zM9 12l2 2 4-4',
		payments: 'M3 7h18v12H3zM3 11h18M7 15h4M16 3l3 4M8 3L5 7',
		shop: 'M5 8h14l-1 12H6zM9 8V6a3 3 0 0 1 6 0v2',
		homes: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z',
		badges: 'M12 15a6 6 0 1 0 0-12 6 6 0 0 0 0 12zM8.5 14l-1.5 7 5-3 5 3-1.5-7',
		audit: 'M12 8v4l3 2M12 21a9 9 0 1 0-9-9M3 12l-1-2M3 12l2-1.5',
		logo: 'M4 19l2-6 9-9 4 4-9 9zM13 6l4 4M4 19l4-1M18 14l.6 1.4L20 16l-1.4.6L18 18l-.6-1.4L16 16l1.4-.6zM6 3l.5 1.5L8 5l-1.5.5L6 7l-.5-1.5L4 5l1.5-.5z',
		download: 'M12 4v11M7 10l5 5 5-5M5 20h14',
		reset: 'M4 12a8 8 0 1 0 2.4-5.7M4 4v4h4',
		bans: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM5.6 5.6l12.8 12.8',
		chat: 'M4 5h16v11H8l-4 4zM8 9h8M8 12h5',
		terminal: 'M3 5h18v14H3zM7 9l3 3-3 3M13 15h4',
		camera: 'M4 8h3l2-3h6l2 3h3v11H4zM12 17a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z',
		ranks: 'M4 8l4 4 4-7 4 7 4-4-2 11H6zM6 19h12',
		server: 'M4 4h16v6H4zM4 14h16v6H4zM8 7h.01M8 17h.01',
		search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4',
		plus: 'M12 5v14M5 12h14',
		back: 'M15 18l-6-6 6-6',
		chevron: 'M9 6l6 6-6 6',
		menu: 'M4 7h16M4 12h16M4 17h16',
		close: 'M6 6l12 12M18 6L6 18',
		sun: 'M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM12 1.5v2M12 20.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M1.5 12h2M20.5 12h2M4.6 19.4L6 18M18 6l1.4-1.4',
		moon: 'M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z',
		external: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6',
		check: 'M5 12l5 5 9-10',
		alert: 'M12 9v4M12 17h.01M10.3 3.9L2 18a2 2 0 0 0 1.7 3h16.6a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z',
		info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5M12 8h.01',
		inbox: 'M3 13l3-8h12l3 8v6H3zM3 13h5l1 3h6l1-3h5',
		online: 'M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0M12 19.5h.01',
		trophy: 'M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 20h8M9 17h6',
		filter: 'M4 5h16l-6 7v6l-4 2v-8z',
		door: 'M6 21V3h12v18M3 21h18M14.5 12h.01',
		compass: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM15.5 8.5l-2 5-5 2 2-5z',
		image: 'M4 5h16v14H4zM4 16l5-5 4 4 2-2 5 5M15.5 9.5h.01',
		ticket: 'M3 7h18v3a2 2 0 0 0 0 4v3H3v-3a2 2 0 0 0 0-4zM14 7v2M14 11v2M14 15v2',
		trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13M10 11v6M14 11v6'
	} as const;

	export type IconName = keyof typeof ICONS;
</script>

<script lang="ts">
	let { name, class: className = '' }: { name: IconName; class?: string } = $props();
</script>

<svg class={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={ICONS[name]} /></svg>
