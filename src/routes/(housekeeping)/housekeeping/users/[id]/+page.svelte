<script lang="ts">
	import { formatDateTime } from '#lib/datetime.ts';
	import { enhance } from '$app/forms';
	import Flash from '#lib/housekeeping/Flash.svelte';
	import Icon from '#lib/housekeeping/Icon.svelte';
	import PageHead from '#lib/housekeeping/PageHead.svelte';
	import Panel from '#lib/housekeeping/Panel.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import StaffNotes from './StaffNotes.svelte';
	import type { ActionData, PageData } from './$types';

	let { data, form }: { data: PageData; form: ActionData } = $props();
	const t = useTranslator();
	const player = $derived(data.player);
	const when = (seconds: number) => (seconds > 0 ? formatDateTime(new Date(seconds * 1000), data.locale) : '–');
	const keep = () => async ({ update }: { update: (options?: { reset?: boolean }) => Promise<void> }) => update({ reset: false });
	const VIA: Record<string, string> = { current: 'Same IP now', registered: 'Same sign-up IP', session: 'Same website IP' };
	const SANCTION_LABEL: Record<string, string> = { ban: 'Ban', lift: 'Ban lifted', kick: 'Kick', alert: 'Alert', mute: 'Mute', demotion: 'Demoted', appeal: 'Appeal', 'appeal-accepted': 'Appeal accepted', 'appeal-rejected': 'Appeal rejected', note: 'Staff note' };
	const SANCTION_TONE: Record<string, string> = { ban: 'hk-badge-red', lift: 'hk-badge-green', kick: 'hk-badge-amber', alert: 'hk-badge-blue', mute: 'hk-badge-amber', demotion: 'hk-badge-red', appeal: 'hk-badge-blue', 'appeal-accepted': 'hk-badge-green', 'appeal-rejected': 'hk-badge-red', note: '' };
	const TAB_LABEL: Record<string, string> = { rooms: 'Rooms', tickets: 'Help tickets', reports: 'Reports', sanctions: 'Sanctions', shop: 'Shop', sessions: 'Website sign-ins', ranks: 'Rank history' };
	const KIND: Record<string, string> = { purchase: 'Purchase', 'gift-sent': 'Gift sent', 'gift-received': 'Gift received', voucher: 'Voucher', topup: 'Top-up' };
	const cents = (n: number | null) => (n === null ? '–' : (n / 100).toLocaleString(data.locale, { minimumFractionDigits: 2 }));
	const date = (iso: string | null) => (iso ? formatDateTime(new Date(iso), data.locale) : '–');
	const rankName = (id: number) => data.ranks.find((rank) => rank.id === id)?.rank_name ?? `#${id}`;
	const timed = $derived(data.timedRank);
	const mayRank = $derived(data.canEdit && player.id !== data.user?.id);
	// Days and hours left on a timed rank, shown next to its end.
	const left = (iso: string) => {
		const hours = Math.max(0, Math.round((new Date(iso).getTime() - Date.now()) / 3_600_000));
		return hours >= 48 ? t()(':n days left', { n: Math.round(hours / 24) }) : t()(':n hours left', { n: hours });
	};
</script>

<PageHead title={player.username} subtitle={player.motto ? `#${player.id} · ${player.motto}` : `#${player.id}`}>
	{#snippet actions()}
		<a href="/housekeeping/users" class="hk-btn"><Icon name="back" />{t()('Players')}</a>
		<a href={`/home/${encodeURIComponent(player.username)}`} target="_blank" class="hk-btn"><Icon name="external" />{t()('Home page')}</a>
	{/snippet}
</PageHead>
<Flash success={form && 'success' in form ? form.success : null} error={form && 'error' in form ? form.error : null} />
{#if player.id === data.user?.id}
	<div class="hk-alert hk-alert-info mb-5"><Icon name="info" /><span>{t()('This is your own account. Your rank and roles are changed by someone above you; your mail address in your account settings.')}</span></div>
{:else if !data.canEdit}
	<div class="hk-alert hk-alert-info mb-5"><Icon name="info" /><span>{t()(':name is :rank, not below your rank: you can look at this page but not change anything.', { name: player.username, rank: rankName(player.rank) })}</span></div>
{/if}

<section class="hk-card">
	<div class="hk-card-body flex flex-col gap-5 md:flex-row md:items-center">
		<img src={`${data.site.avatarImager}${player.look}&direction=2&head_direction=3`} alt="" class="h-[110px] w-16 shrink-0 object-none" />
		<div class="flex min-w-0 flex-1 flex-col gap-3">
			<div class="flex flex-wrap gap-2">
				<span class="hk-badge hk-badge-blue">{rankName(player.rank)}{timed ? ` · ${t()('until')} ${date(timed.expiresAt)}` : ''}</span>
				<span class={['hk-badge', player.online ? 'hk-badge-green' : '']}><span class="hk-dot"></span>{player.online ? t()('Online') : t()('Offline')}</span>
				<span class={['hk-badge', player.twoFactor ? 'hk-badge-blue' : '']}>{t()('Two-factor')}: {player.twoFactor ? t()('on') : t()('off')}</span>
				{#if player.ban}<span class="hk-badge hk-badge-red">{t()('Banned')}</span>{/if}
				{#each data.roles?.has ?? [] as role (role.id)}<span class="hk-badge"><span class="mr-1 inline-block h-2 w-2 rounded-full" style:background-color={role.color ?? 'currentColor'}></span>{role.name}</span>{/each}
			</div>
			<dl class="grid grid-cols-2 gap-x-6 gap-y-2 text-sm lg:grid-cols-4">
				<div><dt class="hk-muted text-xs">{t()('Registered')}</dt><dd>{when(player.account_created)}</dd></div>
				<div><dt class="hk-muted text-xs">{t()('Last online')}</dt><dd>{player.online ? t()('Now') : player.last_online > 0 ? when(player.last_online) : t()('Never')}</dd></div>
				<div><dt class="hk-muted text-xs">{t()('IP address')}</dt><dd class="hk-mono">{player.ip_current}</dd></div>
				<div><dt class="hk-muted text-xs">{t()('Registered from')}</dt><dd class="hk-mono">{player.ip_register}</dd></div>
			</dl>
		</div>
		{#if player.twoFactor && data.canEdit}
			<form method="POST" action="?/resetTwoFactor" {@attach enhance()} class="md:self-start">
				<button class="hk-btn hk-btn-sm">{t()('Switch off two-factor (lost phone)')}</button>
			</form>
		{/if}
	</div>
</section>

<div class="hk-stats">
	{#each data.wallet?.currencies ?? [{ type: -1, name: 'Credits', amount: player.credits }] as currency (currency.type)}
		<div class="hk-stat"><div><p class="hk-stat-label">{t()(currency.name)}</p><p class="hk-stat-value">{currency.amount.toLocaleString(data.locale)}</p></div></div>
	{/each}
	{#if data.canShop}<div class="hk-stat"><div><p class="hk-stat-label">{t()('Shop balance')}</p><p class="hk-stat-value">{data.balance}</p></div></div>{/if}
</div>

<div class="grid grid-cols-1 gap-x-5 xl:grid-cols-2 xl:items-start">
	<div>
		{#if !mayRank}
			<Panel title={t()('Rank')}>
				<dl class="hk-dl">
					<dt>{t()('Rank')}</dt><dd>{player.rank} – {rankName(player.rank)}</dd>
					{#if timed}<dt>{t()('Until')}</dt><dd>{t()(':date (:left), then back to :back', { date: date(timed.expiresAt), left: left(timed.expiresAt), back: rankName(timed.returnRank) })}</dd>{/if}
				</dl>
			</Panel>
		{:else}
		<form method="POST" action="?/rank" {@attach enhance(keep)}>
			<Panel title={t()('Rank')} subtitle={t()('Every change is kept in the rank history below.')}>
				{#if timed}
					<div class="hk-alert hk-alert-info mb-4">
						<Icon name="ranks" />
						<span class="flex-1">{t()(':rank until :date (:left), then back to :back.', { rank: rankName(timed.rank), date: date(timed.expiresAt), left: left(timed.expiresAt), back: rankName(timed.returnRank) })}</span>
						{#if mayRank}<button formaction="?/endTimedRank" formnovalidate class="hk-btn hk-btn-sm" onclick={(event) => { if (!confirm(t()('End the timed rank now and put the player back on :back?', { back: rankName(timed.returnRank) }))) event.preventDefault(); }}>{t()('End now')}</button>{/if}
					</div>
				{/if}
				<div class="hk-form-grid hk-two">
					<label class="hk-field"><span class="hk-label">{t()('Rank')}</span>
						<select name="rank" class="hk-input">
							{#each data.ranks as rank (rank.id)}<option value={rank.id} selected={rank.id === player.rank} disabled={rank.id > (data.user?.rank ?? 0)}>{rank.id} – {rank.rank_name}</option>{/each}
						</select>
					</label>
					<label class="hk-field"><span class="hk-label">{t()('For')}</span>
						<select name="days" class="hk-input">
							<option value="">{t()('Permanently')}</option>
							{#each data.rankDays as days (days)}<option value={days}>{days === 1 ? t()('1 day') : t()(':n days', { n: days })}</option>{/each}
						</select>
					</label>
					<label class="hk-field hk-span"><span class="hk-label">{t()('Reason')}</span><input name="reason" maxlength="255" placeholder={t()('Optional; kept in the rank history')} class="hk-input" /></label>
				</div>
				{#snippet footer()}<button class="hk-btn hk-btn-primary">{t()('Change the rank')}</button>{/snippet}
			</Panel>
		</form>
		{/if}
		{#if data.roles}
			{const missing = $derived(data.roles.all.filter((role) => !data.roles?.has.some((has) => has.id === role.id)))}
			<Panel title={t()('Website roles')} subtitle={t()('Extra website permissions apart from the rank. Made in Housekeeping → Website roles.')}>
				<div class="mb-3 flex flex-wrap gap-2">
					{#each data.roles.has as role (role.id)}
						<form method="POST" action="?/roleRemove" {@attach enhance()} class="hk-badge inline-flex items-center gap-1.5">
							<input type="hidden" name="role_id" value={role.id} />
							<span class="inline-block h-2.5 w-2.5 rounded-full" style:background-color={role.color ?? 'currentColor'}></span>
							<a href={`/housekeeping/roles/${role.id}`}>{role.name}</a>
							{#if mayRank}<button class="hk-badge-chip-remove" aria-label={`${t()('Take away')} ${role.name}`}>&times;</button>{/if}
						</form>
					{:else}
						<p class="hk-muted text-sm">{t()('No website roles.')}</p>
					{/each}
				</div>
				{#if mayRank && missing.length > 0}
					<form method="POST" action="?/roleAdd" {@attach enhance()} class="hk-toolbar">
						<select name="role_id" class="hk-input max-w-64" aria-label={t()('Role')}>{#each missing as role (role.id)}<option value={role.id}>{role.name}</option>{/each}</select>
						<button class="hk-btn hk-btn-primary">{t()('Give the role')}</button>
					</form>
				{/if}
			</Panel>
		{/if}
		{#if data.canEdit}
			<form method="POST" action="?/update" {@attach enhance(keep)}>
				<Panel title={t()('Account')}>
					<div class="hk-form-grid hk-two">
						<label class="hk-field"><span class="hk-label">{t()('Mail')}</span><input name="mail" type="email" value={player.mail ?? ''} readonly={player.id === data.user?.id} class="hk-input" /></label>
						<label class="hk-field"><span class="hk-label">{t()('Motto')}</span><input name="motto" value={player.motto} maxlength="127" class="hk-input" /></label>
					</div>
					{#snippet footer()}<button class="hk-btn hk-btn-primary">{t()('Save')}</button>{/snippet}
				</Panel>
			</form>
		{:else}
			<Panel title={t()('Account')}>
				<dl class="hk-dl">
					<dt>{t()('Mail')}</dt><dd>{player.mail || '–'}</dd>
					<dt>{t()('Motto')}</dt><dd>{player.motto || '–'}</dd>
				</dl>
			</Panel>
		{/if}
		{#if data.canBadges && !data.canEdit}
			<Panel title={t()('Badges')} subtitle={t()(':n badges', { n: data.badges.length })}>
				<div class="flex flex-wrap gap-2">
					{#each data.badges as code (code)}<span class="hk-badge-chip" title={code}><img src={`${data.site.badgesPath}${code}.gif`} alt={code} loading="lazy" /></span>{:else}<p class="hk-muted">{t()('No badges yet.')}</p>{/each}
				</div>
			</Panel>
		{/if}
		{#if data.canBadges && data.canEdit}
			<Panel title={t()('Badges')} subtitle={t()(':n badges', { n: data.badges.length })}>
				<div class="mb-4 flex flex-wrap gap-2">
					{#each data.badges as code (code)}
						<form method="POST" action="?/takeBadge" {@attach enhance(({ cancel }) => { if (!confirm(t()('Take :code away?').replace(':code', code))) cancel(); })} class="hk-badge-chip" title={code}>
							<input type="hidden" name="code" value={code} />
							<img src={`${data.site.badgesPath}${code}.gif`} alt={code} loading="lazy" />
							<button class="hk-badge-chip-remove" aria-label={`${t()('Take away')} ${code}`}>&times;</button>
						</form>
					{:else}
						<p class="hk-muted">{t()('No badges yet.')}</p>
					{/each}
				</div>
				<form method="POST" action="?/giveBadge" {@attach enhance()} class="hk-toolbar">
					<input name="code" required maxlength="32" pattern="[A-Za-z0-9_\-]+" placeholder={t()('Badge code')} aria-label={t()('Badge code')} class="hk-input hk-mono max-w-48" />
					<button class="hk-btn hk-btn-primary">{t()('Give badge')}</button>
				</form>
			</Panel>
		{/if}
	</div>
	<div>
		{#if data.canShop && data.mayMoney}
			<Panel title={t()('Shop balance')} subtitle={t()('Add with a positive amount, take with a negative one.')}>
				{#if !data.mayMoney}<p class="text-lg font-semibold">{data.balance}</p>{:else}
					<form method="POST" action="?/balance" {@attach enhance()} class="hk-toolbar">
						<input name="amount" inputmode="decimal" placeholder="5.00 / -2.50" aria-label={t()('Change')} class="hk-input max-w-48" />
						<button class="hk-btn hk-btn-primary">{t()('Add / take')}</button>
					</form>
				{/if}
			</Panel>
		{/if}
		{#if data.wallet && data.mayMoney}
			<Panel title={t()('Hotel currencies')} subtitle={!data.mayMoney ? '' : data.wallet.online ? t()('The player is in the hotel: changes go through the emulator and show at once.') : t()('Give with a whole number; take never goes below zero.')} flush>
				<div class="hk-table-wrap">
					<table class="hk-table">
						<thead><tr><th>{t()('Currency')}</th><th class="hk-num">{t()('Balance')}</th>{#if data.mayMoney}<th class="hk-actions">{t()('Change')}</th>{/if}</tr></thead>
						<tbody>
							{#each data.wallet.currencies as currency (currency.type)}
								<tr>
									<td>{t()(currency.name)}<span class="hk-muted hk-mono ml-2 text-xs">{currency.type === -1 ? '' : `#${currency.type}`}</span></td>
									<td class="hk-num font-semibold">{currency.amount.toLocaleString(data.locale)}</td>
									{#if data.mayMoney}<td class="hk-actions">
										<form method="POST" action="?/currency" {@attach enhance()} class="flex justify-end gap-1">
											<input type="hidden" name="type" value={currency.type} />
											<input name="amount" type="number" min="1" max={data.maxChange} step="1" required placeholder="0" aria-label={`${t()('Amount')} ${t()(currency.name)}`} class="hk-input w-28" />
											<button name="direction" value="give" class="hk-btn hk-btn-sm hk-btn-success">{t()('Give')}</button>
											<button name="direction" value="take" class="hk-btn hk-btn-sm">{t()('Take')}</button>
										</form>
									</td>{/if}
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			</Panel>
		{/if}
		{#if player.ban && !(data.canBan && data.canEdit && player.id !== data.user?.id)}
			<div class="hk-alert hk-alert-error mb-5"><Icon name="alert" /><span>{t()('Banned until')} {when(player.ban.expires)} ({player.ban.type}): <p class="inline">{player.ban.reason}</p></span></div>
		{/if}
		{#if data.canBan && data.canEdit && player.id !== data.user?.id}
			<Panel title={t()('Ban')}>
				{#if player.ban}
					<div class="hk-alert hk-alert-error"><Icon name="alert" /><span>{t()('Banned until')} {when(player.ban.expires)} ({player.ban.type}): <p class="inline">{player.ban.reason}</p></span></div>
					<form method="POST" action="?/unban" {@attach enhance()}><button class="hk-btn hk-btn-success">{t()('Lift the ban')}</button></form>
				{:else}
					<form method="POST" action="?/ban" {@attach enhance()} class="hk-form-grid md:grid-cols-4 md:items-end">
						<label class="hk-field"><span class="hk-label">{t()('Type')}</span><select name="type" class="hk-input">{#each data.banTypes as type (type)}<option value={type}>{type}</option>{/each}</select></label>
						<label class="hk-field"><span class="hk-label">{t()('Hours')}</span><input name="hours" type="number" min="1" value="24" class="hk-input" /></label>
						<label class="hk-field md:col-span-2"><span class="hk-label">{t()('Reason')}</span><input name="reason" maxlength="255" required class="hk-input" /></label>
						<div class="md:col-span-4 md:justify-self-end"><button class="hk-btn hk-btn-danger">{t()('Ban player')}</button></div>
					</form>
				{/if}
			</Panel>
		{/if}
		{#if data.live !== null}
			<Panel title={t()('In the hotel now')} subtitle={data.live ? t()('Acts on the player in the game at once, through the emulator.') : t()('The emulator cannot be reached right now.')}>
				<div class="flex flex-col gap-4">
					<form method="POST" action="?/kick" {@attach enhance(({ cancel }) => { if (!confirm(t()('Send :name out of the hotel?', { name: player.username }))) cancel(); })}>
						<button class="hk-btn" disabled={!data.live}>{t()('Kick out of the hotel')}</button>
					</form>
					<form method="POST" action="?/alert" {@attach enhance(keep)} class="flex flex-col gap-2">
						<label class="hk-field"><span class="hk-label">{t()('Alert')}</span><textarea name="message" required maxlength="500" class="hk-input" placeholder={t()('Shown to the player in a pop-up')}></textarea></label>
						<button class="hk-btn self-start" disabled={!data.live}>{t()('Send the alert')}</button>
					</form>
					<form method="POST" action="?/mute" {@attach enhance()} class="flex flex-wrap items-end gap-2">
						<label class="hk-field"><span class="hk-label">{t()('Mute for (minutes)')}</span><input name="minutes" type="number" min="1" max={data.muteMax} value="10" class="hk-input w-32" /></label>
						<button class="hk-btn" disabled={!data.live}>{t()('Mute')}</button>
					</form>
				</div>
			</Panel>
		{/if}
		<Panel title={t()('Accounts on the same addresses')} subtitle={t()('Sharing an address is not proof: families, schools and mobile networks share one too.')} flush>
			{#if data.shared.length === 0}
				<p class="hk-muted p-4 text-sm">{t()('No other account on these addresses.')}</p>
			{:else}
				<ul class="hk-feed">
					{#each data.shared as other (other.id)}
						<li>
							<a href={`/housekeeping/users/${other.id}`} class="font-semibold">{other.username}</a>
							<span class="flex flex-wrap gap-1">{#each other.via as via (via)}<span class="hk-badge">{t()(VIA[via] ?? via)}</span>{/each}{#if other.online}<span class="hk-badge hk-badge-green">{t()('Online')}</span>{/if}</span>
						</li>
					{/each}
				</ul>
			{/if}
		</Panel>
	</div>
</div>

{#if data.notes}<StaffNotes notes={data.notes} locale={data.locale} />{/if}

{#if data.tabs.length > 0}
	<div class="mt-5">
		<Panel title={t()('Activity')} flush>
			{#snippet actions()}
				<nav class="hk-tabs" aria-label={t()('Activity')}>
					{#each data.tabs as tab (tab)}
						<a href={`?tab=${tab}`} class="hk-tab" aria-current={data.activity?.tab === tab ? 'page' : undefined} data-sveltekit-noscroll>{t()(TAB_LABEL[tab])}</a>
					{/each}
				</nav>
			{/snippet}
			{#if !data.activity}
				<p class="hk-muted p-4 text-sm">{t()('Choose what to look at.')}</p>
			{:else if data.activity.tab === 'rooms'}
				{#if data.activity.rooms.length === 0}<p class="hk-muted p-4 text-sm">{t()('No rooms.')}</p>{:else}
					<div class="hk-table-wrap"><table class="hk-table">
						<thead><tr><th>{t()('Room')}</th><th>{t()('Door')}</th><th class="hk-num">{t()('Score')}</th><th class="hk-num">{t()('Players')}</th></tr></thead>
						<tbody>{#each data.activity.rooms as room (room.id)}<tr>
							<td>{room.name} <span class="hk-muted text-xs">#{room.id}</span></td>
							<td>{room.state}</td><td class="hk-num">{room.score}</td><td class="hk-num">{room.users} / {room.usersMax}</td>
						</tr>{/each}</tbody>
					</table></div>
				{/if}
			{:else if data.activity.tab === 'tickets'}
				{#if data.activity.tickets.length === 0}<p class="hk-muted p-4 text-sm">{t()('No help tickets.')}</p>{:else}
					<ul class="hk-feed">{#each data.activity.tickets as ticket (ticket.id)}<li>
						<a href={`/housekeeping/tickets/${ticket.id}`} class="font-semibold">{ticket.title}</a>
						<span class="flex flex-wrap items-center gap-1"><span class={['hk-badge', ticket.open && 'hk-badge-amber']}>{ticket.open ? t()('Open') : t()('Closed')}</span><span class="hk-muted text-xs">{t()(':n replies', { n: ticket.replies })} · {date(ticket.at)}</span></span>
					</li>{/each}</ul>
				{/if}
			{:else if data.activity.tab === 'reports'}
				{#if data.activity.reports.length === 0}<p class="hk-muted p-4 text-sm">{t()('No reports.')}</p>{:else}
					<ul class="hk-feed">{#each data.activity.reports as report (report.id)}<li>
						<a href={`/housekeeping/reports/${report.id}`} class="font-semibold">#{report.id} {report.topic ?? report.kind}</a>
						<span class="flex flex-wrap items-center gap-1">
							<span class={['hk-badge', report.role === 'against' && 'hk-badge-red']}>{report.role === 'filed' ? t()('Filed by this player') : t()('About this player')}</span>
							<span class="hk-badge">{t()(report.state)}</span>
							<span class="hk-muted text-xs">{report.role === 'filed' ? (report.reported?.name ?? '–') : (report.sender.name ?? '–')} · {date(report.at)}</span>
						</span>
					</li>{/each}</ul>
				{/if}
			{:else if data.activity.tab === 'shop'}
				{#if data.activity.shop.length === 0}<p class="hk-muted p-4 text-sm">{t()('Nothing bought or topped up.')}</p>{:else}
					<div class="hk-table-wrap"><table class="hk-table">
						<thead><tr><th>{t()('What')}</th><th class="hk-num">{t()('Amount')}</th><th>{t()('Status')}</th><th>{t()('When')}</th></tr></thead>
						<tbody>{#each data.activity.shop as entry, i (i)}<tr>
							<td>{t()(KIND[entry.kind] ?? entry.kind)}{entry.provider ? ` · ${entry.provider}` : ''}{entry.name ? ` · ${entry.name}` : ''}{entry.other ? ` · ${entry.other}` : ''}</td>
							<td class="hk-num">{cents(entry.amount)}{entry.bonus ? ` + ${cents(entry.bonus)}` : ''}</td>
							<td>{entry.status ?? ''}</td><td class="text-xs whitespace-nowrap">{date(entry.at)}</td>
						</tr>{/each}</tbody>
					</table></div>
				{/if}
			{:else if data.activity.tab === 'sessions'}
				{#if data.activity.sessions.length === 0}<p class="hk-muted p-4 text-sm">{t()('Not signed in to the website anywhere.')}</p>{:else}
					<div class="hk-table-wrap"><table class="hk-table">
						<thead><tr><th>{t()('Device')}</th><th>{t()('IP address')}</th><th>{t()('Signed in')}</th><th>{t()('Last seen')}</th></tr></thead>
						<tbody>{#each data.activity.sessions as session, i (i)}<tr>
							<td>{session.device}{session.twoFactor ? ' · 2FA' : ''}</td><td class="hk-mono">{session.ip}</td><td class="text-xs whitespace-nowrap">{when(session.since)}</td><td class="text-xs whitespace-nowrap">{when(session.seen)}</td>
						</tr>{/each}</tbody>
					</table></div>
				{/if}
				{#if data.activity.sessions.length > 0 && data.canEdit && player.id !== data.user?.id}
					<form method="POST" action="?/endSessions" {@attach enhance(({ cancel }) => { if (!confirm(t()('Sign this player out of the website everywhere?'))) cancel(); })} class="p-4">
						<button class="hk-btn hk-btn-danger hk-btn-sm">{t()('Sign out everywhere')}</button>
					</form>
				{/if}
			{:else if data.activity.tab === 'ranks'}
				{#if data.activity.ranks.length === 0}<p class="hk-muted p-4 text-sm">{t()('No rank changes made in the housekeeping.')}</p>{:else}
					<div class="hk-table-wrap"><table class="hk-table">
						<thead><tr><th>{t()('Change')}</th><th>{t()('By')}</th><th>{t()('Reason')}</th><th>{t()('When')}</th></tr></thead>
						<tbody>{#each data.activity.ranks as change (change.id)}<tr>
							<td><span class={['hk-badge', change.promotion ? 'hk-badge-green' : 'hk-badge-red']}>{change.promotion ? t()('Promoted') : t()('Demoted')}</span> {change.from.name ?? change.from.id} → <strong>{change.to.name ?? change.to.id}</strong></td>
							<td>{#if change.actor}<a href={`/housekeeping/users/${change.actor.id}`}>{change.actor.username}</a>{:else}<span class="hk-muted">{t()('Automatic')}</span>{/if}</td>
							<td class="text-sm">{change.reason ? t()(change.reason) : '–'}{#if change.until}<span class="hk-muted block text-xs">{t()('until')} {date(change.until)}</span>{/if}</td>
							<td class="text-xs whitespace-nowrap">{date(change.at)}</td>
						</tr>{/each}</tbody>
					</table></div>
				{/if}
				<p class="hk-muted px-4 pb-4 text-xs">{t()('Rank changes made in the hotel itself are not listed here.')}</p>
			{:else if data.activity.tab === 'sanctions'}
				{#if data.activity.sanctions.length === 0}<p class="hk-muted p-4 text-sm">{t()('No sanctions.')}</p>{:else}
					<div class="hk-table-wrap"><table class="hk-table">
						<thead><tr><th>{t()('What')}</th><th>{t()('Details')}</th><th>{t()('By')}</th><th>{t()('When')}</th></tr></thead>
						<tbody>{#each data.activity.sanctions as entry, index (index)}<tr>
							<td><span class={['hk-badge', SANCTION_TONE[entry.kind]]}>{t()(SANCTION_LABEL[entry.kind])}</span></td>
							<td class="text-sm">
								{#if entry.kind === 'ban'}
									{entry.type} · {entry.reason || '–'}
									<span class="hk-muted block text-xs">{entry.running ? t()('until') : t()('ended')} {when(entry.until)}</span>
								{:else if entry.kind === 'alert'}
									<span class="whitespace-pre-line">{entry.message}</span>
								{:else if entry.kind === 'mute'}
									{t()(':n minutes', { n: entry.minutes })}
								{:else if entry.kind === 'appeal'}
									<span class="whitespace-pre-line">{entry.message}</span>
								{:else if entry.kind === 'appeal-accepted' || entry.kind === 'appeal-rejected'}
									<span class="whitespace-pre-line">{entry.reply || '–'}</span>
									{#if entry.retryAfter}<span class="hk-muted block text-xs">{t()('New appeal possible from')} {when(entry.retryAfter)}</span>{/if}
								{:else if entry.kind === 'note'}
									<span class="whitespace-pre-line">{entry.text}</span>{#if entry.pinned}<span class="hk-badge ml-1">{t()('Pinned')}</span>{/if}
								{:else if entry.kind === 'demotion'}
									{entry.from} → <strong>{entry.to}</strong>{#if entry.reason}<span class="hk-muted block text-xs">{t()(entry.reason)}</span>{/if}
								{:else}–{/if}
							</td>
							<td>{entry.kind === 'appeal' ? t()('The player') : (entry.by ?? '–')}</td>
							<td class="text-xs whitespace-nowrap">{when(entry.at)}</td>
						</tr>{/each}</tbody>
					</table></div>
				{/if}
				<p class="hk-muted px-4 pb-4 text-xs">{t()('Every ban, from the housekeeping or the game, and the player\'s ban appeals. Kicks, alerts and mutes only when given from the housekeeping.')}</p>
			{/if}
		</Panel>
	</div>
{/if}
