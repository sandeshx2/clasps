# Clasps

Click the toolbar icon to copy a ready-to-run download command for the current tab.

- Normal pages → `yt-dlp` command (1080p default)
- Spotify tracks/albums/playlists → `spotdl` command (M4A default)
- Right-click a link → **Copy yt-dlp/spotdl command for this link** (works without opening it)

![Clasps icon](icons/icon-128.png)

## What you need

**Required**

- [`yt-dlp`](https://github.com/yt-dlp/yt-dlp#installation) — install with `pip install -U "yt-dlp[default]"` or `pipx install "yt-dlp[default]"` (the `default` extra includes the `yt-dlp-ejs` YouTube challenge solver).
- [`FFmpeg`](https://ffmpeg.org) — merges video/audio streams and converts audio.
- A JavaScript runtime — **Deno 2.3+ or Node.js 22+**; pick your runtime in settings.

**Optional**

- [`spotDL`](https://github.com/spotDL/spotify-downloader/blob/master/docs/installation.md) — only needed for Spotify links.
- `secretstorage` — only needed for browser cookies on Linux (`python3 -m pip install secretstorage`); KDE also needs `kwallet-query`.

Note: if YouTube only offers low quality, you're missing a JavaScript runtime (Deno or Node.js 22+) — see the [EJS guide](https://github.com/yt-dlp/yt-dlp/wiki/EJS).

## Install

1. Open `chrome://extensions`, enable **Developer mode**
2. Click **Load unpacked** and select this folder
3. Pin Clasps, click it on any media page, paste the command in a terminal

Right-click the icon → **Clasps settings** to change quality, format, filename, folder, custom yt-dlp command, and browser cookies.

## Settings

- **Media quality** caps video height; **audio format** picks the audio codec.
- **Download folder** is optional; blank uses your OS Downloads folder.
- **Filename template** uses yt-dlp fields like `%(title)s.%(ext)s`.
- **JavaScript runtime** picks Deno (default), Node 22+, QuickJS, or Bun for yt-dlp's YouTube challenge solver.
- **Custom yt-dlp command** replaces the generated command and its settings; placeholders: `{url}`, `{output}`, `{filename}`. Browser cookies are still added unless already set.
- **Browser cookies** adds `--cookies-from-browser` for Chrome, Brave, Zen, Helium, or Firefox.
- **Profile folder** is optional for Chrome/Brave/Firefox; Zen and Helium use their default profile folder per OS unless you override it.

Only download media you have permission to access.
