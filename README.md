# World Conflicts Map

Two maps in one app: recent events in the **Russia-Ukraine war** and in the **Middle East wars** (Gaza and the West Bank, Lebanon and Syria, the Iran war with the Gulf, Hormuz and Yemen, Iraq). Switch between them with the **UKRAINE / MIDDLE EAST** bar at the top. Every event is sourced and labelled **Confirmed**, **One party's claim**, **Disputed** or **Unverified**. It runs as an Android app and as a web page. Both maps' data are updated automatically every morning.

- **App download (latest APK):** https://github.com/romanturtle3126/world-conflicts-map/releases/latest
- **Web version:** https://romanturtle3126.github.io/world-conflicts-map/
- **Live data files:** https://romanturtle3126.github.io/world-conflicts-map/data/ukraine.json and `.../data/middle-east.json`
- **What changed each day:** [`UPDATE_LOG.md`](UPDATE_LOG.md)

## Install the Android app

The app is distributed as an APK through GitHub Releases rather than the Play Store.

1. On an Android phone, open a browser and go to `github.com/romanturtle3126/world-conflicts-map/releases/latest`.
2. Under **Assets**, tap the file named `WorldConflicts-1.<number>.apk`. If the browser warns that the file may be harmful, tap **Download anyway**.
3. When the download finishes, tap **Open** (or open the file from the Downloads folder).
4. The first time, Android may say *"For your security, your phone is not allowed to install unknown apps from this source."* Tap **Settings**, turn on **Allow from this source** for the browser or file manager, then press Back.
5. Tap **Install**. If **Google Play Protect** shows *"Unsafe app blocked"* or *"Scan app?"*, tap **More details → Install anyway** (or **Install without scanning**). The warning appears because the app is not distributed through the Play Store.
6. Tap **Open**. The "World Conflicts" icon (dark radar) appears in the app drawer.

**Updating the app:** a new APK is only needed when the app itself changes, not for daily data updates. Repeat the steps above and tap **Update**; it installs over the old version and keeps existing settings. Afterwards, **Install unknown apps** can be turned back off (Settings → Apps → ⋮ → Special access → Install unknown apps).

## Using it

- **UKRAINE / MIDDLE EAST** at the top switches maps. The app remembers the last one.
- An **amber banner** under the title means the data is more than 36 hours old or the app couldn't refresh. It says which.
- **Chips** filter the map and the Feed by front (Ukraine: North & East, South & Dnipro, Kyiv & rear, Russia/Crimea & sea; Middle East: Gaza & West Bank, Lebanon & Syria, Iran war / Gulf / Yemen, Iraq & Iran internal). Tap several to combine; **All** resets.
- **Markers:** colour = front. A **dashed red ring** = disputed. **Expanding rings** = events on the day shown in the replay card. A **cyan glow** and **NEW** tag = added since the app was last opened. **Labels ⓘ** explains it all.
- **Numbered badges** are clusters: several events close together at this zoom. Tap one to zoom in; the badges split into individual dots as you get closer. Zoom goes deep (128× the full view) and the grouping distance shrinks as you go, so even the densest cluster, like Gaza City's, eventually separates into individual dots — and every dot always sits at its event's true location. If a badge is still there at maximum zoom (events recorded within a few hundred metres of each other), tapping it lists those events so one can be picked — a badge tap never does nothing.
- **Search** (top of the screen) finds events on the current map by title, place, oblast, front or type — tap a result to fly straight to it.
- **Tap a dot** for its card: what happened, **who says what** (each side's version side by side), sources, and source-quality tags (**READ IN FULL**, **SNIPPET ONLY**, **ONLY ON X / TELEGRAM**). **Share** copies or shares a link that opens straight on that event. Swipe the card down, tap ×, or press Back to close.
- **Middle East shipping lanes** (Hormuz, Red Sea, Suez) are moving dashed lines coloured by status; tap one for its card.
- **▶** replays day by day; markers pop in as each day arrives. Drag the slider to jump to a day. **ONLY THIS DAY** (under the slider) shows just that day's events instead of everything up to it; the app remembers the setting.
- **+ / − / FIT / EAST** glide the map; **FIT** shows all of Ukraine, **EAST** zooms to the eastern front. **+N off-map** appears when events (e.g. deep in Russia) are outside the view; tap it to include them.
- **Feed** starts with **Since your last visit** (new and corrected events), then every event newest first (tap one to fly to it), then the latest **auto-pulled headlines** (unchecked news-feed items). **Stats** shows each side's figures side by side; the Middle East also has a diplomacy timeline, displacement figures and a Brent oil chart.
- **Refresh:** tap ⟳, or pull down on Feed or Stats. The app also refreshes itself when reopened. The header shows **Data updated <date>**; **OFFLINE** means the last saved copy is being shown.
- If a phone has *Settings → Accessibility → Visibility enhancements → Remove animations* turned on, the app respects it and stays still.

## How the daily data updates work

Both maps are maintained by an automated daily update pipeline. Two scheduled research routines — one per map — run each morning, and a GitHub workflow validates and merges their output. No update reaches the published data without passing the validation and merge safety checks described below.

| When (Eastern Time) | What | Where |
|---|---|---|
| ~5:30 AM | The **Publish data and website** workflow pulls ~100 free news headlines; the research routines use them as leads. | GitHub → Actions |
| ~6:00 AM | The Ukraine research routine reviews the past ~24 hours — the headline leads, ISW, Kyiv Independent, wire services, and both sides' official statements on X and Telegram — writes new and corrected events, and runs `scripts/merge-update.mjs`, which validates everything locally before anything is submitted. | Scheduled routine |
| ~6:30 AM | The Middle East research routine runs with the same method, following [`UPDATE_PROMPT_MIDDLE_EAST.md`](UPDATE_PROMPT_MIDDLE_EAST.md): the headline leads, each party's official X and Telegram posts, UKMTO, UN OCHA and ISW, and a required checklist. | Scheduled routine |
| Right after each run | The **Accept daily data update** workflow checks that only data files changed, re-validates the data, merges it into `main` and publishes it. A failed run leaves the previous data untouched and is recorded in [`UPDATE_LOG.md`](UPDATE_LOG.md). | GitHub → Actions |

Safety rules built into the merge: events are merged by id and **never deleted**; at most 40 new and 30 changed events per day; new events must be dated within the last 10 days; every new marker must be within 15 km of a real town from a 48,000-place list (GeoNames), 40 km if approximate; every event needs a source; "Confirmed" needs an independent (non-government, non-social) source; dead links are rejected. The merge is partial: each item is checked as it is applied, and a bad item (a title that's too long, an unknown place, a dead link) is quarantined — skipped and listed in `UPDATE_LOG.md` — while the day's valid items still merge. Only a structural failure, or a run where every item is quarantined, leaves the old data untouched.

The research instructions live in [`UPDATE_PROMPT.md`](UPDATE_PROMPT.md) and [`UPDATE_PROMPT_MIDDLE_EAST.md`](UPDATE_PROMPT_MIDDLE_EAST.md). Edit those files to change what the routines look for.

### How to tell the daily update ran

- **In the app:** the header's *Data updated* date should be today, after about 6:15 AM Eastern Time.
- **On GitHub:** open [`UPDATE_LOG.md`](UPDATE_LOG.md). Each morning adds a section at the top: **OK** (with the events it added) or **FAILED** (with the reason; the data was left unchanged).
- **In GitHub Actions:** the *Accept daily data update* and *Publish data and website* workflows show each morning's runs and their outcomes.

### Alerts when something goes wrong

- **Failed runs** are recorded as **FAILED** sections in [`UPDATE_LOG.md`](UPDATE_LOG.md) with the reason (for example a rejected merge or unreachable sources), and the maintainer is notified. Successful runs stay quiet.
- **Stale-data check:** every day at 10 AM Eastern Time, the **Stale data check** workflow looks at the data's age. If it hasn't changed in 30+ hours, it opens an issue titled *"Map data is stale…"* and closes it again once the data is fresh.

### How to pause it

- **Pause the research:** switch the scheduled routines off in their scheduler (switch back on to resume).
- **Pause the headline feed:** GitHub → repo → **Actions** → *Publish data and website* → **⋯ → Disable workflow**.
- The app keeps working either way; it just shows the last data.

## What it costs

| Item | Cost |
|---|---|
| GitHub repo, Actions (APK builds, headlines), Pages hosting | **$0** (public repo) |
| Daily research (scheduled routines) | **$0 extra**. The routines run within a subscription plan's usage allowance, at about one run per map per day. |
| Android app | $0 (sideloaded, no Play Store fee) |

No paid API keys are used. Running the same research through the Anthropic API instead of the routines would cost roughly $20–30/month (Sonnet-class model plus ~20 web searches a day).

## Signing key

The APK is signed with a private key. **Android only installs an update if it's signed with the same key.** If the key is lost, the app would have to be uninstalled and installed fresh.

- The key and its password are held privately by the maintainer, with backups kept outside this repository. The key must never be committed to this repository.
- GitHub holds a copy as four Actions secrets (repo → Settings → Secrets and variables → Actions): `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`. GitHub never lets anyone read them back, which is why the private backup matters.

## For developers

```
web/                 the app (index.html, css, js, maps.json = per-map settings, geo/ = borders)
data/ukraine.json, data/middle-east.json   events + stats + sources (+ lanes) (format: data/SCHEMA.md)
data/<map>-feed.json  auto-pulled headlines
scripts/import-grok-middle-east.mjs  one-time import of the original Grok Middle East tracker
scripts/validate.mjs     node scripts/validate.mjs [file] [--links]
scripts/merge-update.mjs merges data/incoming/<map>.json safely (used by the routines)
scripts/fetch-feeds.mjs  pulls RSS headlines: node scripts/fetch-feeds.mjs ukraine|middle-east
scripts/place.mjs        town lookup: node scripts/place.mjs [--map=middle-east] "Name"
scripts/build-web.mjs    assembles www/ (app + bundled data) for Pages and Android
scripts/serve.mjs        local preview at http://127.0.0.1:8765
android/             Capacitor Android project
.github/workflows/   build-apk.yml, site.yml, accept-update.yml
```

The app always tries the live data on GitHub Pages first, then the last copy saved on the device, then the copy built into the APK, so it works offline.
Adding a third map: see the end of `data/SCHEMA.md`.

Place coordinates: GeoNames (CC BY 4.0), rebuilt with `scripts/build-places.mjs`. Map borders: Natural Earth (public domain), internationally recognised borders: Crimea shown as part of Ukraine (hatched, occupied), the Golan Heights as Syrian territory occupied by Israel (hatched). The red dashed front line is illustrative only.
