(function (root) {
  "use strict";

  const DEFAULTS = Object.freeze({
    videoQuality: "1080",
    audioFormat: "m4a",
    downloadPath: "",
    filenameTemplate: "%(title)s.%(ext)s",
    useCustomCommand: false,
    customCommand: "",
    jsRuntime: "deno",
    useBrowserCookies: false,
    cookiesBrowser: "chrome",
    cookiesProfile: ""
  });

  const BLOCKED_HOSTS = new Set([
    "chrome.google.com",
    "chromewebstore.google.com",
    "addons.mozilla.org",
    "microsoftedge.microsoft.com"
  ]);

  // yt-dlp only knows the engines below. Zen (Firefox-based) and Helium
  // (Chromium-based) reuse the closest engine and point it at their own
  // profile folder, which yt-dlp searches for the newest cookies database.
  const BROWSERS = Object.freeze({
    chrome: {
      label: "Chrome",
      engine: "chrome",
      requiresProfile: false,
      profiles: {
        win: "%LOCALAPPDATA%\\Google\\Chrome\\User Data",
        mac: "~/Library/Application Support/Google/Chrome",
        linux: "~/.config/google-chrome"
      }
    },
    brave: {
      label: "Brave",
      engine: "brave",
      requiresProfile: false,
      profiles: {
        win: "%LOCALAPPDATA%\\BraveSoftware\\Brave-Browser\\User Data",
        mac: "~/Library/Application Support/BraveSoftware/Brave-Browser",
        linux: "~/.config/BraveSoftware/Brave-Browser"
      }
    },
    zen: {
      label: "Zen",
      engine: "firefox",
      requiresProfile: true,
      profiles: {
        win: "%APPDATA%\\zen",
        mac: "~/Library/Application Support/zen",
        linux: "~/.config/zen"
      }
    },
    helium: {
      label: "Helium",
      engine: "chrome",
      requiresProfile: true,
      profiles: {
        win: "%LOCALAPPDATA%\\imput\\Helium\\User Data",
        mac: "~/Library/Application Support/net.imput.helium",
        linux: "~/.config/net.imput.helium"
      }
    },
    firefox: {
      label: "Firefox",
      engine: "firefox",
      requiresProfile: false,
      profiles: {
        win: "%APPDATA%\\Mozilla\\Firefox",
        mac: "~/Library/Application Support/Firefox",
        linux: "~/.mozilla/firefox"
      }
    }
  });

  const OS_LABELS = Object.freeze({ win: "Windows", mac: "macOS", linux: "Linux" });
  const JS_RUNTIMES = new Set(["deno", "node", "quickjs", "bun"]);

  function classifyUrl(rawUrl) {
    let url;
    try {
      url = new URL(rawUrl);
    } catch {
      return { supported: false, reason: "This tab does not contain a valid web address." };
    }

    if (!["http:", "https:"].includes(url.protocol)) {
      return { supported: false, reason: "Browser and local pages cannot be downloaded." };
    }

    const host = url.hostname.toLowerCase();
    if (!host || BLOCKED_HOSTS.has(host)) {
      return { supported: false, reason: "This website does not expose downloadable media." };
    }

    if (host === "open.spotify.com" || host.endsWith(".spotify.com")) {
      const spotifyType = url.pathname.split("/").filter(Boolean)[0];
      const validTypes = new Set(["track", "album", "playlist", "artist", "show", "episode"]);
      if (!validTypes.has(spotifyType)) {
        return { supported: false, reason: "Open a Spotify track, album, playlist, artist, show, or episode." };
      }
      return { supported: true, tool: "spotdl", url: url.href };
    }

    return { supported: true, tool: "yt-dlp", url: url.href };
  }

  function quote(value, platform) {
    const text = String(value);
    if (platform === "win") {
      return `"${text.replace(/"/g, '""')}"`;
    }
    return `'${text.replace(/'/g, `'\\''`)}'`;
  }

  function defaultDownloadPath(platform) {
    return platform === "win" ? "%USERPROFILE%\\Downloads" : "~/Downloads";
  }

  function quotePath(value, platform) {
    const text = String(value);
    if (platform !== "win" && text.startsWith("~/")) {
      return `~${quote(text.slice(1), platform)}`;
    }
    return quote(text, platform);
  }

  function browserProfile(browser, platform) {
    return browser.profiles?.[platform] ?? browser.profiles?.linux ?? "";
  }

  function cookiesFromBrowser(config, platform) {
    if (!config.useBrowserCookies) return "";
    const browser = BROWSERS[config.cookiesBrowser] ?? BROWSERS.chrome;
    const custom = String(config.cookiesProfile ?? "").trim();
    // Built-in engines find their own default profile. Forked browsers need
    // their profile folder because yt-dlp would otherwise read the upstream
    // browser's cookies instead.
    const profile = custom || (browser.requiresProfile ? browserProfile(browser, platform) : "");
    const spec = profile ? `${browser.engine}:${profile}` : browser.engine;
    return `--cookies-from-browser ${quote(spec, platform)}`;
  }

  function buildCustomCommand(template, { url, output, filename }) {
    const hasUrl = /\{url\}/.test(template);
    const command = template
      .replaceAll("{url}", url)
      .replaceAll("{output}", output)
      .replaceAll("{filename}", filename);
    return hasUrl ? command : `${command} ${url}`;
  }

  function hasCookieOption(template) {
    return /(?:^|\s)--cookies(?:-from-browser)?(?=\s|=|$)/.test(template);
  }

  function runtimeArgs(config) {
    const chosen = String(config.jsRuntime ?? "").trim().toLowerCase();
    const runtime = JS_RUNTIMES.has(chosen) ? chosen : "deno";
    // Deno is yt-dlp's default. Other runtimes must clear the default first so
    // yt-dlp does not keep preferring an installed Deno.
    return runtime === "deno" ? "--js-runtimes deno" : `--no-js-runtimes --js-runtimes ${runtime}`;
  }

  function injectBeforeUrl(template, args) {
    if (!args) return template;
    if (/\{url\}/.test(template)) {
      return template.replace("{url}", () => `${args} {url}`);
    }
    return `${template} ${args}`;
  }

  function buildCommand(classification, settings, platform) {
    const config = { ...DEFAULTS, ...settings };
    const outputPath = config.downloadPath.trim() || defaultDownloadPath(platform);
    const url = quote(classification.url, platform);

    if (classification.tool === "spotdl") {
      const file = "{artists} - {title}.{output-ext}";
      const output = outputPath.replace(/[\\/]$/, "") + (platform === "win" ? "\\" : "/") + file;
      return `spotdl download ${url} --format ${config.audioFormat} --output ${quotePath(output, platform)}`;
    }

    if (config.useCustomCommand) {
      let template = String(config.customCommand ?? "").trim();
      if (template) {
        // A custom command replaces the generated flags, so settings like
        // runtime/quality/folder are intentionally not added. Browser cookies
        // are still merged unless the command already sets cookies itself.
        if (config.useBrowserCookies && !hasCookieOption(template)) {
          template = injectBeforeUrl(template, cookiesFromBrowser(config, platform));
        }
        return buildCustomCommand(template, {
          url,
          output: quotePath(outputPath, platform),
          filename: quote(config.filenameTemplate, platform)
        });
      }
    }

    const height = Number.parseInt(config.videoQuality, 10);
    const format = `bv*[height<=${height}]+ba[ext=${config.audioFormat}]/bv*[height<=${height}]+ba/b[height<=${height}]`;
    const extras = [runtimeArgs(config), cookiesFromBrowser(config, platform)].filter(Boolean);
    const base = `yt-dlp -f ${quote(format, platform)} --merge-output-format mp4 -P ${quotePath(outputPath, platform)} -o ${quote(config.filenameTemplate, platform)}`;
    return [base, ...extras, url].join(" ");
  }

  const api = { DEFAULTS, BROWSERS, OS_LABELS, classifyUrl, buildCommand, defaultDownloadPath };
  root.DWX = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
