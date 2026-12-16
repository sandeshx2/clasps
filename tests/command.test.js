const assert = require("node:assert/strict");
const { classifyUrl, buildCommand, defaultDownloadPath } = require("../command.js");

assert.equal(classifyUrl("chrome://extensions").supported, false);
assert.equal(classifyUrl("https://open.spotify.com/").supported, false);
assert.equal(classifyUrl("https://open.spotify.com/track/abc").tool, "spotdl");
assert.equal(classifyUrl("https://www.youtube.com/watch?v=abc").tool, "yt-dlp");
assert.equal(defaultDownloadPath("win"), "%USERPROFILE%\\Downloads");
assert.equal(defaultDownloadPath("mac"), "~/Downloads");

const base = { videoQuality: "1080", audioFormat: "m4a", downloadPath: "", filenameTemplate: "%(title)s.%(ext)s" };
const ytUrl = classifyUrl("https://www.youtube.com/watch?v=abc");

const yt = buildCommand(ytUrl, base, "linux");
assert.match(yt, /height<=1080/);
assert.match(yt, /ba\[ext=m4a\]/);
assert.ok(yt.includes("-P ~'/Downloads'"));
assert.ok(yt.includes("--js-runtimes deno"));
assert.ok(!yt.includes("--cookies-from-browser"));
const customCommand = buildCommand(
  ytUrl,
  { ...base, useCustomCommand: true, customCommand: "yt-dlp --proxy socks5://127.0.0.1:1080" },
  "linux"
);
assert.equal(customCommand, "yt-dlp --proxy socks5://127.0.0.1:1080 'https://www.youtube.com/watch?v=abc'");

const customCommandPlaceholders = buildCommand(
  ytUrl,
  {
    ...base,
    useCustomCommand: true,
    customCommand: "my-yt-dlp -P {output} -o {filename} {url}"
  },
  "linux"
);
assert.equal(
  customCommandPlaceholders,
  "my-yt-dlp -P ~'/Downloads' -o '%(title)s.%(ext)s' 'https://www.youtube.com/watch?v=abc'"
);

// Runtime selection: non-Deno runtimes clear the default first.
const nodeRuntime = buildCommand(ytUrl, { ...base, jsRuntime: "node" }, "linux");
assert.ok(nodeRuntime.includes("--no-js-runtimes --js-runtimes node"));
assert.ok(!nodeRuntime.includes("--js-runtimes deno"));

const bunRuntime = buildCommand(ytUrl, { ...base, jsRuntime: "bun" }, "linux");
assert.ok(bunRuntime.includes("--no-js-runtimes --js-runtimes bun"));

const customWithOwnRuntime = buildCommand(
  ytUrl,
  { ...base, useCustomCommand: true, jsRuntime: "node", customCommand: "yt-dlp --js-runtimes node {url}" },
  "linux"
);
assert.equal((customWithOwnRuntime.match(/--js-runtimes/g) || []).length, 1);
assert.ok(!customWithOwnRuntime.includes("--no-js-runtimes"));

// Custom commands ignore runtime/quality/folder settings altogether.
const customIgnoresSettings = buildCommand(
  ytUrl,
  {
    ...base,
    jsRuntime: "node",
    videoQuality: "720",
    audioFormat: "mp3",
    useCustomCommand: true,
    customCommand: "my-yt-dlp {url}"
  },
  "linux"
);
assert.equal(customIgnoresSettings, "my-yt-dlp 'https://www.youtube.com/watch?v=abc'");

// Browser cookies are merged into a custom command, unless it already sets cookies.
const customWithCookies = buildCommand(
  ytUrl,
  {
    ...base,
    useCustomCommand: true,
    customCommand: "yt-dlp --proxy socks5://127.0.0.1:1080 {url}",
    useBrowserCookies: true,
    cookiesBrowser: "chrome"
  },
  "linux"
);
assert.equal(
  customWithCookies,
  "yt-dlp --proxy socks5://127.0.0.1:1080 --cookies-from-browser 'chrome' 'https://www.youtube.com/watch?v=abc'"
);

const customWithOwnCookies = buildCommand(
  ytUrl,
  {
    ...base,
    useCustomCommand: true,
    customCommand: "yt-dlp --cookies-from-browser brave {url}",
    useBrowserCookies: true,
    cookiesBrowser: "chrome"
  },
  "linux"
);
assert.equal((customWithOwnCookies.match(/--cookies-from-browser/g) || []).length, 1);
assert.ok(!customWithOwnCookies.includes("--cookies-from-browser 'chrome'"));
assert.ok(!customWithOwnCookies.includes("--js-runtimes"));

const customWithCookieFile = buildCommand(
  ytUrl,
  {
    ...base,
    useCustomCommand: true,
    customCommand: "yt-dlp --cookies cookies.txt {url}",
    useBrowserCookies: true,
    cookiesBrowser: "chrome"
  },
  "linux"
);
assert.ok(!customWithCookieFile.includes("--cookies-from-browser"));

const customWithoutUrl = buildCommand(
  ytUrl,
  {
    ...base,
    useCustomCommand: true,
    customCommand: "yt-dlp --proxy socks5://127.0.0.1:1080",
    useBrowserCookies: true,
    cookiesBrowser: "chrome"
  },
  "linux"
);
assert.equal(
  customWithoutUrl,
  "yt-dlp --proxy socks5://127.0.0.1:1080 --cookies-from-browser 'chrome' 'https://www.youtube.com/watch?v=abc'"
);

const spot = buildCommand(
  classifyUrl("https://open.spotify.com/track/abc"),
  { audioFormat: "m4a", downloadPath: "" },
  "win"
);
assert.match(spot, /^spotdl download/);
assert.match(spot, /--format m4a/);
assert.match(spot, /%USERPROFILE%\\Downloads/);
assert.ok(!spot.includes("--js-runtimes"));
assert.ok(!spot.includes("--no-js-runtimes"));

// Browser cookies: built-in engines let yt-dlp find the default profile.
const chromeCookies = buildCommand(
  ytUrl,
  { ...base, useBrowserCookies: true, cookiesBrowser: "chrome" },
  "linux"
);
assert.ok(chromeCookies.includes("--cookies-from-browser 'chrome'"));

// Forked browsers point yt-dlp at their own profile folder.
const zenCookies = buildCommand(
  ytUrl,
  { ...base, useBrowserCookies: true, cookiesBrowser: "zen" },
  "linux"
);
assert.ok(zenCookies.includes("--cookies-from-browser 'firefox:~/.config/zen'"));

const heliumCookies = buildCommand(
  ytUrl,
  { ...base, useBrowserCookies: true, cookiesBrowser: "helium", cookiesProfile: "D:\\Helium" },
  "win"
);
assert.ok(heliumCookies.includes('--cookies-from-browser "chrome:D:\\Helium"'));

// Spotify commands ignore yt-dlp-only options.
const spotWithExtras = buildCommand(
  classifyUrl("https://open.spotify.com/track/abc"),
  { ...base, useBrowserCookies: true, useCustomCommand: true, customCommand: "echo {url}" },
  "linux"
);
assert.ok(!spotWithExtras.includes("--cookies-from-browser"));
assert.ok(spotWithExtras.startsWith("spotdl download"));

console.log("command tests passed");
