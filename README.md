# Octane CMS

The hotel website in **SvelteKit** (Svelte 5, Node), a port of AtomCMS without PHP. It stands on its own: it
brings its own images and sets up its own tables in the hotel database (the one Polaris uses) on first start.
Table names match AtomCMS', so a hotel moving from AtomCMS keeps its players, articles and settings.

## Run

```sh
cp .env.example .env        # fill in DB_*, ORIGIN and APP_KEY (see the comments in the file)
npm install
npm run build
node --env-file=.env build  # listens on PORT (default 3000)
```

Development: `npm run dev` (reads the same variables from the environment).

| Command | What |
|---|---|
| `npm run dev` | dev server with hot reload |
| `npm run build` | production build into `build/` |
| `npm run check` | type check (svelte-check) |
| `npm test` | unit tests (Vitest) |
| `npm run theme:new -- My-Theme` | start a theme (see [docs/THEMES.md](docs/THEMES.md)) |
| `npm run theme:prune-css -- <theme> <file.css>` | leave out CSS rules no page uses (see [docs/THEMES.md](docs/THEMES.md)) |

### Caching pictures behind a proxy

Pictures and fonts in `static/` (`/assets/...`, `/images/...`, `/themes/...`) are served by the Node server with an
ETag but no cache time, so browsers ask for them again on every page (a quick "not modified", but still a round trip
each). The server cannot add one for these files, so set it in the proxy in front of it. Only pictures and fonts:
`/octane/*.js` and the theme CSS keep their names between versions, and a cached old copy would outlive an update.

Traefik v3 (file provider; with Docker labels use the same rule and header on the router and middleware):

```yaml
http:
  routers:
    octane-pictures:
      rule: Host(`hotel.example.com`) && PathRegexp(`^/(assets|images|themes)/.+\.(png|gif|jpe?g|webp|svg|ico|woff2?)$`)
      service: octane            # the service of your main Octane CMS router
      middlewares: [octane-cache-pictures]
      priority: 100              # before the main router
      tls: {}                    # as on your main router
  middlewares:
    octane-cache-pictures:
      headers:
        customResponseHeaders:
          Cache-Control: public, max-age=86400
```

Behind Cloudflare most of this is already done: without a cache time Cloudflare gives browsers its Browser Cache TTL
(4 hours by default, Caching > Configuration).

**A cache number per build.** Every `npm run build` gets a new cache number, and the site asks for its own static
files with it: `/assets/games/lostmonkey/lm-logo.png?v=<number>`, in pages, scripts and the theme CSS alike. Cloudflare
keeps a copy per address (query string included, the default "Standard" caching level), so after a deploy every
picture and style sheet is fetched afresh, with no cache purge. The number is the build time; set `BUILD_ID` (in
`.env` or the environment, e.g. `BUILD_ID=$(git rev-parse --short HEAD) npm run build`) to choose it. A file this
server sends itself with a `?v=` is marked `max-age=31536000, immutable`. Not numbered: uploads (`/storage`), the
game client's files and addresses a page puts together from the database.

## How it fits the hotel

- **Database**: on start Octane CMS runs its migrations (`src/lib/server/migrations.ts`, recorded in
  `octane_cms_migrations`): its `website_*` tables, its sessions table, the default website settings and
  permissions, and a few columns on the emulator's `users`, `permissions` and `camera_web`. The emulator's own tables
  (`users`, `bans`, `users_currency`, ...) are read and written as they are. A change to the database is a new
  numbered migration.
- **Passwords**: bcrypt in PHP's `$2y$` form (what Polaris / AtomCMS databases hold). An old plain-text password is
  upgraded to a hash at the next login.
- **Two-factor**: secrets are stored encrypted with `APP_KEY` (Laravel's format, so AtomCMS setups carry over when
  its `APP_KEY` is reused); codes are accepted once.
- **Sessions**: a random token in an HttpOnly, SameSite=Lax cookie; only its SHA-256 is stored.
- **Settings**: `website_settings` (hotel name, logo, header, RCON address, ...), read every 30 seconds.
- **Files**: images, icons and the game page scripts are bundled (`static/assets`). Uploads live in `STORAGE_DIR`
  (`storage/`, served as `/storage/...`).
- **Games** (Theme settings → Games): *Fast Food*, ported from the hotel's own game (Polaris `FastFoodMatch`, Octane
  `FastFoodView`). It runs on this server (`src/lib/server/games/`); its pictures and sounds are in
  `static/assets/games/fastfood/` (`sprites.png` with its atlas `sprites.json`: `{ "image"?, "width", "height",
  "frames": { "name": [x, y, w, h, regX, regY] } }`). *Lost Monkey*, ported the same way (Polaris `LostMonkeyIsland`,
  `CopyWriter`; Octane `LostMonkeyView`, `JungleJamGame`, `BananaDramaGame`, `CopyWriterView`): each player's island is
  kept in `octane_cms_lostmonkey_islands`, its pictures are in `static/assets/games/lostmonkey/`. Scores:
  `octane_cms_game_scores`; the best dives of Lido Diving, of today and ever: `octane_cms_game_bests`.
- **Livecam** (Theme settings → Livecam, off by default): `/community/livecam` lets signed-in players watch the rooms of
  the emulator's `livecam_rooms` list. Each start asks Polaris over RCON (`livecamticket`) for a one-time, watch-only
  ticket and opens the client at `nitro_path` with `?livecam=<ticket>`; needs `hotel.livecam.enabled` and an Octane and
  Polaris with the livecam. A theme can show it elsewhere with `<iframe src="/game/livecam">`.
- **Hotel radio**: the player over the game client (`static/octane/client-radio.js`), ported from Octane. Stations:
  Housekeeping → Community → Radio stations (`https://` streams only); none switched on: no radio. A station is **24/7 radio** (always in the player) or a **DJ / live
  stream**: only there while a show on it is running (Radio shows) or a DJ is live on it. Turn the client's own
  one off (`"radio_ui.enabled": false`), or both play.
  On the website it starts when a player logs in (every theme but simple-theme: Theme settings → Radio) and plays on
  from page to page (`src/lib/radio.svelte.ts`); only one window plays at a time.
- **Radio shows and DJs**: the week's schedule (Housekeeping → Community → Radio shows; a show can go live by itself),
  `/community/radio`, and the DJ desk `/community/radio/desk` with Go live and the listeners' requests. A DJ is a player
  with the permission `radio_dj` (Housekeeping → Website roles). The sound goes from the DJ's own program to the
  station's stream server (Icecast, Shoutcast, AzuraCast), not through this website.
- **Achievements of the games**: Battle Ball counts for the hotel's Battle Banzai achievements by itself. SnowStorm
  counts for the three official SnowStorm achievements, Lido Diving has three of its own: see `docs/snowstorm-achievements/README.md` and
  `docs/lidodiving-achievements/README.md`.
- **ads.txt** (Google AdSense): put your publisher ID (`pub-` and 16 digits) in Housekeeping → Website settings →
  `google_adsense_publisher_id`, and this site makes `/ads.txt` from it. More ad networks? Put your own `ads.txt` in
  `PUBLIC_DIR`: that one goes first.
- **Google ads** (AdSense): the website settings `google_adsense_*`: switch, an ad unit over and/or under the page, who
  your visitors are (children, teenagers, everybody) and whether ads follow their interests. They show on the public
  pages only (`AD_PAGES` in `src/lib/ads.ts`: news, events, staff, leaderboard, values, ...), to visitors who allow
  targeting cookies. Only those pages get the looser script rules Google asks for; going from one to another page is a
  full page load, so Google's scripts are never there where a password is typed or something is paid.
- **Badge drawer**: drawn badges are written as GIFs into `DRAWN_BADGES_DIR` (the hotel's badge folder) and wait in the
  housekeeping (Drawn badges) until staff publish them; publishing gives the badge and, with
  `NITRO_EXTERNAL_TEXTS_FILE`, writes its name into the client's texts. The price is the website settings
  `drawbadge_currency_value` / `drawbadge_currency_type`; players pay while offline.
- **PayPal top-ups**: the shop's "Top up account" card creates a PayPal order (`PAYPAL_*` in `.env`); the balance is
  credited when the player returns or when PayPal's webhook (`/api/paypal/webhook`, signature checked with PayPal)
  reports the capture, exactly once and only for the ordered amount. Housekeeping > Shop > PayPal top-ups lists them
  and checks open ones at PayPal again.
- **Pictures in the shop**: upload them in the housekeeping or fill in an address. Without one (or when it is not found)
  the shop shows the currency, the badge or the furni. Furni icons need the website setting `furniture_icons_path`: the
  `furni.asset.icon.url` of the game client, as a full address.
- **Bonus rare**: with Polaris' setting `hotelview.promotional.bought_credits.enabled` on, credits in a paid shop package
  are also written to `users_credit_purchases`, so the hotel view's bonus rare counts them and the game server gives the
  rare. The account that receives the credits gets it, also for a gift.
- **Log in with Google, Facebook or Apple** (`GOOGLE_*`, `FACEBOOK_*`, `APPLE_*` in `.env`; each button appears once
  its keys are set). A known sign-in logs straight in (two-factor still asked); a new one picks a hotel name and look
  under the normal registration rules. An existing account is never taken over because the mail matches: its owner
  connects the sign-in under Account settings > Connected accounts.
- **Translations**: `src/lib/server/i18n/lang/*.json`, keyed by the English text (`?lang=nl` switches).

## Avatar imager

`/habbo-imaging/avatarimage` answers Habbo's avatar image address with this site's own drawing (`src/lib/server/imager`),
from the hotel's `FigureData.json`, `FigureMap.json` and clothes `.hab` files (`AVATAR_*` in `.env`). It follows the
renderer's rules (AIR's): body part order per direction, left/right swap and mirroring for directions 4-6, hidden layers,
palette colours, actions (`std`, `wlk`, `sit`, `lay`, `wav`, `crr=N`, `drk=N`, `sig=N`, `respect`, `blw`) and gestures
(`sml`, `sad`, `agr`, `srp`, `spk`, `eyb`), `size` (`s`, `n`, `l`), `headonly`, `head_direction`, `frame`, and `user=<name>`
for a player's current look. An empty or unknown figure is drawn as a placeholder, as on Habbo.

- **Animated**: without `frame`, a moving action (`wav`, `wlk`, `spk`, an effect, a dance) is an animated PNG that loops,
  as on Habbo; `frame=N` gives one still picture.
- **Effects and dances**: `effect=<id>` and `dance=1-4`, drawn from the client's `effectmap.json` (`AVATAR_EFFECTMAP`)
  and effect `.hab` files (`AVATAR_EFFECTS`, else `AVATAR_CLOTHES`): the effect's body animation, its sprites behind or
  in front of the avatar (ink 33 as a glow), its turn and its colour for the avatar. The picture grows when an effect
  reaches past Habbo's canvas. Without an effect map, or for an unknown effect, the avatar is drawn without it.

- **Cached**: a look is drawn once, then served from memory or `STORAGE_DIR/avatars`; browsers may keep it for a day.
  Changed figure data or library revisions draw it again.
- **Safe**: every parameter is checked against fixed lists and limits; nothing in an address becomes a file name or URL
  (library names come from FigureMap only); downloads have a size and time limit and follow no redirects; `.hab` and PNG
  files are read with every length checked; at most two avatars are drawn at a time, and a visitor may have
  `AVATAR_RENDERS_PER_MINUTE` new ones drawn per minute (cached ones are always served).
- **No extra packages**: PNG reading and writing use Node's own zlib.

While the `avatar_imager` website setting still holds habbo.com's address, the site uses its own imager once it is
configured; any other address you set there is used as it is.

## Clean install on a database AtomCMS used

AtomCMS leaves its tables (and two-factor secrets encrypted with its own key) in the hotel database. To start
clean, back up the database, then:

```sh
npm run db:clean-atomcms            # lists what would be removed, changes nothing
npm run db:clean-atomcms -- --yes   # removes it
sudo systemctl restart octane-cms   # Octane CMS sets up its tables fresh
```

Only tables AtomCMS creates are removed (never the emulator's), and two-factor is switched off for players who
had it in AtomCMS.

## Housekeeping

`/housekeeping`, for ranks that have the website permission `housekeeping_access` (7 by default; staff see a link
in the top bar). Each section has its own permission (`housekeeping_settings`, `housekeeping_articles`,
`housekeeping_users`, `housekeeping_bans`, `housekeeping_community`, `housekeeping_applications`,
`housekeeping_security`, `housekeeping_payments`, `housekeeping_audit`, `housekeeping_achievements`,
`housekeeping_wordfilter`, `housekeeping_ads`, `housekeeping_currencies`, ...), editable under Website settings. Everyone else
gets "not found". Staff only change players below their own rank and never give a rank above their own; every
change is kept in the housekeeping log. Simple tables are described once in `src/lib/server/housekeeping/resources.ts` (fields, checks, section) and
share one editor; adding a table there adds its list, form and log entries. Uploaded images are checked by content (PNG, JPEG, GIF, WebP, 5 MB) and
stored under random names; set `BODY_SIZE_LIMIT=6M`.

Hotel tools change the emulator's own tables and then ask it to reload that part over RCON (`reloadcontent`), so a
change works without a restart: ranks, emulator settings and texts, achievements (levels, rewards, points), the
hotel chat word filter. Room ad pictures go into `ROOM_ADS_DIR`. The catalogue is not edited here: Polaris keeps it
in versioned drafts that its in-hotel Catalog Studio publishes.

## Themes

The look lives in `themes/`; the default is **habbo-template** (a classic hotel front page), built on
**Atom-Theme** (`THEME=Atom-Theme` for the atom look); **simple-theme** (`THEME=simple-theme`) is the Octane
client's own login screen as the front page; **habbo-origins** (`THEME=habbo-origins`) a classic hotel website in
the Origins style. A theme only holds the files it changes and is picked at build
time with `THEME=<name>`. See [docs/THEMES.md](docs/THEMES.md).

## Status

See [docs/PORT_PLAN.md](docs/PORT_PLAN.md).

## Community

[![Discord](https://img.shields.io/badge/Discord-Join%20our%20community-5865F2?logo=discord&logoColor=white)](https://discord.gg/ErmjWMjZYG)

Need help, want to contribute, or just want to chat?