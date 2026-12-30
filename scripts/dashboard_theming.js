// USE AT YOUR OWN RISK!!

// This is an extremely "hacky" way to inject theming in to Jellyfin Dashboard.
// Jellyfin for good reason removed the ability to add custom CSS in the dashboard in version 10.11. -- https://github.com/jellyfin/jellyfin-web/issues/7220#issuecomment-3427290912

// PREREQUISITES:
// ============
// - File Transformation Plugin - https://github.com/IAmParadox27/jellyfin-plugin-file-transformation/ (Not a must if you have the right permissions on index.html, but recommended)
// - JavaScript Injector plugin https://github.com/n00bcodr/Jellyfin-JavaScript-Injector (this is to inject this script, you can use any other method you want)

// What it does:
// - Loads theme.css (and anything else in DEFAULT_THEME_URLS) when you open the dashboard.
// - Adds the color palette the signed-in user has from theme_selector.js or the Jellyfin Enhanced
//   theme selector, including the random daily one.
// - Adds a "Refresh Theme" button to the dashboard that clears every cache it can reach: it purges the theme's
//   files on jsDelivr, follows their @imports (and the server's Custom CSS), and re-downloads them uncached.
// - Adds an editable "Dashboard Theme CSS URLs" box on Dashboard > Branding (saved per browser).

(() => {
  const STYLE_ID = 'data-jellyfish-theme';
  const BUTTON_ID = 'theme-refresh-button';
  const PANEL_ID = 'jellyfish-theme-list';
  const STORAGE_KEY = 'jellyfish-custom-theme-urls';
  const VERSION_KEY = 'jellyfish-theme-version';

  // Where the theme files are loaded from. Use a branch or tag ref (e.g. "jellyfish@some-branch")
  // to try a development version; this is the only line to change.
  const THEME_BASE = "https://cdn.jsdelivr.net/gh/n00bcodr/Jellyfish/";

  // Default theme URLs. You can also edit this list from Dashboard > Branding (see below).
  const DEFAULT_THEME_URLS = [
    THEME_BASE + "theme.css"
    // Optional: a color palette (the default Jelly Blue is built into theme.css), e.g.
    // , THEME_BASE + "colors/liquidglass.css"
    // Optional: only if you use the Jellyfin Enhanced plugin (its header icons / "More" menu
    // also show on the dashboard)
    // , THEME_BASE + "jellyfin-enhanced.css"
  ];

  // Whether the dashboard also uses the color palette the user picked in the theme selector. This is the default;
  // each browser can change it with the checkbox in Dashboard > Branding.
  const FOLLOW_USER_PALETTE = true;
  const FOLLOW_KEY = 'jellyfish-dashboard-follow-palette';

  // Where to send people who want the theme on the rest of Jellyfin (this script only themes the dashboard).
  const THEME_BUILDER_URL = "https://n00bcodr.github.io/Jellyfish/";
  const INSTALL_GUIDE_URL = "https://github.com/n00bcodr/Jellyfish#installation";

  // Extra CSS injected alongside the imported theme(s).
  // (The old `.MuiStack-root.css-1kuiulr { align-self: center }` rule moved into theme.css,
  //  where it is matched by structure instead of a generated class name that breaks on
  //  every Jellyfin rebuild. Put any personal overrides here.)
  const EXTRA_CSS = ``;

  // Jellyfin's own toast: Dashboard.alert shows one when it is given plain text.
  function showToast(message) {
    try {
      window.Dashboard.alert(message);
    } catch (e) {
      console.log(`[Jellyfish Theme] ${message}`);
    }
  }

  // The Branding panel also keeps the message in a line of its own, as the toast is gone after a few seconds.
  function showNotification(message) {
    const status = document.getElementById('jellyfish-theme-status');
    if (status) status.textContent = message;
    showToast(message);
  }

  // Get theme URLs from localStorage or defaults
  function getThemeUrls() {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      try {
        const urls = JSON.parse(stored);
        return Array.isArray(urls) && urls.length > 0 ? urls : DEFAULT_THEME_URLS;
      } catch (e) {
        console.error('Failed to parse stored theme URLs:', e);
      }
    }
    return DEFAULT_THEME_URLS;
  }

  // The signed-in user's ID. ApiClient may not exist yet when this script first runs, so fall back to the
  // sign-in Jellyfin keeps in localStorage.
  function currentUserId() {
    try {
      const id = window.ApiClient?.getCurrentUserId?.();
      if (id) return id;
    } catch (e) { /* not ready: use the stored sign-in */ }
    try {
      const servers = JSON.parse(localStorage.getItem('jellyfin_credentials'))?.Servers || [];
      return servers.filter(s => s.UserId && s.AccessToken)
        .sort((a, b) => (b.DateLastAccessed || 0) - (a.DateLastAccessed || 0))[0]?.UserId || null;
    } catch (e) { return null; }
  }

  function followsUserPalette() {
    try {
      const saved = localStorage.getItem(FOLLOW_KEY);
      return saved === null ? FOLLOW_USER_PALETTE : saved === 'true';
    } catch (e) { return FOLLOW_USER_PALETTE; }
  }

  // The color palette this user has on the rest of Jellyfin. theme_selector.js and Jellyfin Enhanced's theme
  // selector both store a picked palette, and the random daily one, as an @import in the user's own Custom CSS.
  // Only Jellyfish palettes are taken from it:
  // anything else in there was not written for the dashboard.
  function userPaletteUrls() {
    if (!followsUserPalette()) return [];
    const userId = currentUserId();
    const css = (userId && localStorage.getItem(`${userId}-customCss`)) || '';
    return importsIn(css, location.href).filter(url => PALETTE_FILES.test(url));
  }

  // Is there a theme selector to follow? Jellyfin Enhanced's (when turned on), theme_selector.js, or a palette
  // one of them already stored for this user.
  function hasThemeSelector() {
    if (window.JellyfinEnhanced?.pluginConfig?.ThemeSelectorEnabled || window.JellyfishThemeSelector) return true;
    const userId = currentUserId();
    if (!userId) return false;
    try {
      const css = localStorage.getItem(`${userId}-customCss`) || '';
      return localStorage.getItem(`${userId}-randomThemeEnabled`) === 'true' ||
        importsIn(css, location.href).some(url => PALETTE_FILES.test(url));
    } catch (e) { return false; }
  }

  // The checkbox only shows when there is a selector. Checked again on later page changes, as a selector can
  // load after the panel was added.
  function updateFollowOption() {
    const option = document.getElementById('jellyfish-theme-follow-option');
    if (option && option.hidden === hasThemeSelector()) option.hidden = !option.hidden;
  }

  // Everything the dashboard loads. The user's palette goes last so it wins over one in the list.
  function activeThemeUrls() {
    const palette = userPaletteUrls();
    return [...getThemeUrls().filter(url => !palette.includes(url)), ...palette];
  }

  // Save theme URLs to localStorage. A list identical to the defaults is NOT stored:
  // a stored list always wins over DEFAULT_THEME_URLS, so storing the defaults would pin
  // this browser to today's URLs and later changes to THEME_BASE would never apply.
  function saveThemeUrls(urls) {
    try {
      if (JSON.stringify(urls) === JSON.stringify(DEFAULT_THEME_URLS)) {
        localStorage.removeItem(STORAGE_KEY);
      } else {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(urls));
      }
      console.log('Theme URLs saved:', urls);
    } catch (e) {
      console.error('Failed to save theme URLs:', e);
    }
  }

  function bumpThemeVersion() {
    try { localStorage.setItem(VERSION_KEY, String(Date.now())); } catch (e) { /* storage unavailable: the old version stays */ }
  }

  function removeOldTheme() {
    document.querySelector(`style[${STYLE_ID}]`)?.remove();
  }

  function applyNewTheme() {
    removeOldTheme();

    const style = document.createElement('style');
    style.setAttribute(STYLE_ID, 'true');

    // A stable version, so the browser keeps the theme cached between visits. It only changes when
    // you press "Refresh Theme" or "Save & Apply" (bumpThemeVersion), not on every page load.
    const cacheBuster = localStorage.getItem(VERSION_KEY) || '1';
    const themeUrls = activeThemeUrls();
    style.dataset.palette = userPaletteUrls().join(' ');

    const importRules = themeUrls
      .map(url => `${url}${url.includes('?') ? '&' : '?'}v=${cacheBuster}`)
      .map(url => `@import url("${url}");`)
      .join("\n");

    style.textContent = `${importRules}\n${EXTRA_CSS}`;

    document.head.appendChild(style);
  }

  const OWN_FILES = /^https:\/\/cdn\.jsdelivr\.net\/gh\/n00bcodr\//i;
  // A Jellyfish palette, from jsDelivr (theme_selector.js) or from the Jellyfin Enhanced plugin's own copy.
  const PALETTE_FILES = /^https?:\/\/(?:cdn\.jsdelivr\.net\/gh\/n00bcodr\/jellyfish(?:@[^/]+)?|[^?#]+\/JellyfinEnhanced\/cdn\/jellyfish)\/colors\/[\w-]+\.css(?:\?|$)/i;
  const MAX_FILES = 80;   // safety cap for the import crawl
  const MAX_DEPTH = 5;

  // Every @import target in a piece of CSS (comments are ignored: "@import" in a comment is not a file).
  function importsIn(css, baseUrl) {
    const urls = [];
    const clean = css.replace(/\/\*[\s\S]*?\*\//g, '');
    for (const m of clean.matchAll(/@import\s+(?:url\(\s*)?(["']?)([^"')\s;]+)\1\s*\)?/gi)) {
      if (/[()]/.test(m[2])) continue; // a malformed or nested url( is not a file name
      try { urls.push(new URL(m[2], baseUrl).href); } catch (e) { /* not a usable URL */ }
    }
    return urls;
  }

  // The stylesheets to start from: this script's own list and the user's palette, the server's Custom CSS (what Branding saved,
  // which is what every other page of Jellyfin loads), and the sheets already on the page.
  async function rootThemeUrls() {
    const roots = new Set(activeThemeUrls());
    try {
      const client = window.ApiClient;
      const config = await client.getJSON(client.getUrl('System/Configuration/branding'));
      importsIn(config?.CustomCss || '', location.href).forEach(u => roots.add(u));
    } catch (e) { console.warn('[Jellyfish Theme] Could not read the server Custom CSS:', e); }
    for (const sheet of document.styleSheets) if (sheet.href) roots.add(sheet.href);
    return [...roots].map(u => u.split('?')[0]).filter(u => /^https?:/i.test(u) && !u.startsWith(location.origin));
  }

  // Follows @import lines through the files themselves (the browser cannot read the rules of a cross-origin
  // sheet), one level at a time so each level downloads in parallel.
  async function crawlThemeFiles(roots) {
    const seen = new Set(roots);
    let level = [...roots];
    for (let depth = 0; level.length && depth < MAX_DEPTH && seen.size < MAX_FILES; depth++) {
      const found = await Promise.all(level.map(async url => {
        try {
          const res = await fetch(url, { mode: 'cors' });
          return res.ok ? importsIn(await res.text(), url) : [];
        } catch (e) { return []; }
      }));
      level = [];
      for (const url of found.flat().map(u => u.split('?')[0])) {
        if (!seen.has(url) && seen.size < MAX_FILES) { seen.add(url); level.push(url); }
      }
    }
    return [...seen];
  }

  // The same file straight from GitHub, which is what jsDelivr should be serving. jsDelivr URLs look like
  // /gh/<owner>/<repo>[@ref]/<path>; without a ref it serves the default branch, so HEAD is the match.
  function githubRawUrl(cdnUrl) {
    const m = new URL(cdnUrl).pathname.match(/^\/gh\/([^/]+)\/([^/@]+)(?:@([^/]+))?\/(.+)$/);
    return m ? `https://raw.githubusercontent.com/${m[1]}/${m[2]}/${m[3] || 'HEAD'}/${m[4]}` : null;
  }

  async function fetchText(url, init) {
    const res = await fetch(url, init);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.text();
  }

  // jsDelivr keeps a file at its edge for up to 12 hours, and allows only a few purges per file, so purging
  // everything wastes that allowance. Instead each of this theme's own files is compared with GitHub and only
  // the ones that differ are purged. Every file is then downloaded again bypassing the browser cache.
  // Per file the outcome is one of: current (already up to date), purged, throttled (stale, but jsDelivr
  // refused the purge), stale (purged, but the CDN still serves the old copy), failed.
  async function refreshFile(url) {
    const own = OWN_FILES.test(url);
    const rawUrl = own ? githubRawUrl(url) : null;
    const get = () => fetchText(url, { cache: 'reload', mode: 'cors' });
    const raw = async () => fetchText(rawUrl, { cache: 'reload', mode: 'cors' });
    let outcome = 'current';
    try {
      if (own) {
        let stale = true; // if GitHub cannot be read, purge to be safe
        if (rawUrl) {
          try { stale = (await Promise.all([get(), raw()])).reduce((a, b) => a !== b); } catch (e) { stale = true; }
        }
        if (stale) {
          const purge = await fetch('https://purge.jsdelivr.net/' + new URL(url).pathname.slice(1), { mode: 'cors' }).then(r => r.json());
          const throttled = Object.values(purge.paths || {}).some(p => p.throttled);
          outcome = throttled ? 'throttled' : 'purged';
        }
      }
      const fresh = await get(); // downloads it again, bypassing the browser cache
      if (outcome === 'purged' && rawUrl) {
        try { if (fresh !== await raw()) outcome = 'stale'; } catch (e) { /* GitHub unreadable: keep "purged" */ }
      }
    } catch (e) {
      outcome = 'failed';
    }
    return { url, outcome };
  }

  async function purgeAndRefetch(files) {
    const results = await Promise.all(files.map(refreshFile));
    // File names for the message; the same file under two spellings of the repo name counts once.
    const by = o => [...new Map(results.filter(r => r.outcome === o)
      .map(r => { const n = r.url.replace(/^.*\/gh\/[^/]+\/[^/]+\//, ''); return [n.toLowerCase(), n]; })).values()];
    return {
      files: files.length,
      current: files.length - ['purged', 'throttled', 'stale', 'failed'].reduce((n, o) => n + by(o).length, 0),
      purged: by('purged').length,
      throttled: by('throttled'),
      stale: by('stale'),
      failed: by('failed')
    };
  }

  // Everything above, within a time limit so a slow network cannot leave the button hanging.
  async function refreshAllThemeCaches() {
    const work = (async () => purgeAndRefetch(await crawlThemeFiles(await rootThemeUrls())))();
    const timeout = new Promise(r => setTimeout(() => r(null), 8000));
    return (await Promise.race([work, timeout])) || { files: 0, current: 0, purged: 0, throttled: [], stale: [], failed: [], timedOut: true };
  }

  function describeRefresh(r) {
    if (r.timedOut) return 'Refresh timed out; reloading anyway.';
    const parts = [`${r.files} theme file${r.files === 1 ? '' : 's'}: ${r.current} already current, ${r.purged} purged`];
    if (r.throttled.length) parts.push(`${r.throttled.join(', ')} still old on jsDelivr, its purge limit is reached (try again later)`);
    if (r.stale.length) parts.push(`${r.stale.join(', ')} purged but jsDelivr still serves the old copy for now`);
    if (r.failed.length) parts.push(`${r.failed.length} failed`);
    return parts.join('; ') + '.';
  }

  function isDashboardDocument() {
    return document.body.classList.contains('dashboardDocument');
  }

  function isBrandingPage() {
    return window.location.hash === "#/dashboard/branding";
  }

  function isMainDashboardPage() {
    return window.location.hash === "#/dashboard";
  }

  // Creates a theme refresh button on the dashboard page.
  // It copies the class names of the native "Scan All Libraries" button (and its icon), so it
  // always looks like its neighbours even after Jellyfin regenerates its MUI class names.
  // The hard-coded classes are only a fallback if that button can't be found.
  function createRefreshButton(scanBtn) {
    const btn = document.createElement('button');
    btn.id = BUTTON_ID;
    btn.type = 'button';
    // State classes are dropped: while a scan runs the native button is Mui-disabled
    // (pointer-events: none) and Mui-loading / MuiButton-loading* (which hides its start icon), and a
    // copy would stay unclickable and iconless for good.
    btn.className = (scanBtn?.className || '').split(/\s+/)
      .filter(c => c && !/^Mui-(disabled|focusVisible|focused|active|selected)$/.test(c) && !/loading/i.test(c)).join(' ') ||
      "MuiButtonBase-root MuiButton-root MuiButton-contained MuiButton-containedPrimary MuiButton-sizeMedium MuiButton-containedSizeMedium MuiButton-colorPrimary";
    // The icon is the native one's only when that is a plain MUI icon: during a scan it can hold a spinner instead.
    const nativeSvg = scanBtn?.querySelector('.MuiButton-startIcon > svg.MuiSvgIcon-root');
    const iconClass = (nativeSvg && nativeSvg.parentElement.className) ||
      "MuiButton-icon MuiButton-startIcon MuiButton-iconSizeMedium";
    const svgClass = (nativeSvg && nativeSvg.getAttribute('class')) ||
      "MuiSvgIcon-root MuiSvgIcon-fontSizeMedium";
    // When the native icon is not rendered yet (right after a reload its button is still loading), the
    // fallback classes have no styles of their own and the svg would collapse to 0x0. theme.css sizes it
    // through data-fallback-icon; a later pass swaps in the native classes once they exist.
    const fallbackIcon = !nativeSvg;
    btn.innerHTML = `
      <span class="${iconClass}">
        <svg class="${svgClass}" focusable="false" aria-hidden="true" viewBox="0 0 24 24">
          <path d="M12 6v3l4-4-4-4v3c-4.42 0-8 3.58-8 8 0 1.57.46 3.03 1.24 4.26L6.7 14.8c-.45-.83-.7-1.79-.7-2.8 0-3.31 2.69-6 6-6m6.76 1.74L17.3 9.2c.44.84.7 1.79.7 2.8 0 3.31-2.69 6-6 6v-3l-4 4 4 4v-3c4.42 0 8-3.58 8-8 0-1.57-.46-3.03-1.24-4.26"></path>
        </svg>
      </span>
      Refresh Theme`;
    if (fallbackIcon) btn.dataset.fallbackIcon = '1';
    let refreshing = false;
    btn.onclick = async () => {
      if (refreshing) return; // a second press while it is working does nothing
      refreshing = true;
      console.log("Jellyfin Theme Refreshed");
      const label = btn.lastChild;
      const labelText = label.textContent;
      label.textContent = ' Refreshing\u2026';
      try {
        bumpThemeVersion();
        // Purge jsDelivr and re-download every theme file (and what they import) before reloading, so the
        // reload finds fresh copies in the browser cache.
        const result = await refreshAllThemeCaches();
        const message = describeRefresh(result);
        console.log('[Jellyfish Theme]', message, result);
        label.textContent = ' ' + (result.timedOut ? 'Timed out' : `${result.purged} purged, ${result.current} current`);
        showToast(message);
        await new Promise(r => setTimeout(r, 3500)); // as long as the toast stays, then reload
      } catch (e) {
        console.warn('[Jellyfish Theme] Refresh failed, reloading anyway:', e);
      } finally {
        // Always reload, and never leave the button stuck if the reload does not happen.
        window.location.reload();
        setTimeout(() => { refreshing = false; label.textContent = labelText; }, 3000);
      }
    };
    return btn;
  }

  function handleButtonVisibility() {
    const isMainDashboard = isMainDashboardPage();
    const buttonExists = document.getElementById(BUTTON_ID);
    const scanBtn = [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Scan All Libraries');
    const container = scanBtn ? scanBtn.parentElement : null;

    if (isMainDashboard && buttonExists && buttonExists.dataset.fallbackIcon && scanBtn) {
      // The native icon is rendered now: rebuild so the button matches its neighbours exactly.
      const fresh = createRefreshButton(scanBtn);
      if (!fresh.dataset.fallbackIcon) buttonExists.replaceWith(fresh);
    } else if (isMainDashboard && container && !buttonExists) {
      container.appendChild(createRefreshButton(scanBtn));
    } else if (!isMainDashboard && buttonExists) {
      buttonExists.remove();
    }
  }

  // Create a styled Jellyfin button
  function createJellyfinButton(text, isPrimary = true, iconPath = null) {
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('is', 'emby-button');

    if (isPrimary) {
      button.className = 'raised button-submit emby-button';
    } else {
      button.className = 'raised emby-button';
    }

    if (iconPath) {
      button.innerHTML = `
        <span class="material-icons button-icon button-icon-left" aria-hidden="true">${iconPath}</span>
        <span>${text}</span>
      `;
    } else {
      button.textContent = text;
    }

    return button;
  }

  // Accepts one entry per line, either a plain URL or a CSS import such as
  //   @import url("https://example.com/theme.css");   @import "https://example.com/theme.css";
  // so lines can be pasted straight from the Custom CSS box. Blank lines and comments are skipped.
  function parseThemeUrls(text) {
    const urls = [];
    for (const raw of text.split('\n')) {
      const line = raw.trim();
      if (!line || line.startsWith('/*') || line.startsWith('//')) continue;
      const imports = [...line.matchAll(/@import\s+(?:url\(\s*)?(["']?)([^"')\s;]+)\1\s*\)?/gi)];
      if (imports.length) imports.forEach(m => urls.push(m[2]));
      else urls.push(line.replace(/;$/, ''));
    }
    return urls;
  }

  // Jellyfin 12 can show the Custom CSS box empty after a full reload of the Branding page (it fills again after
  // navigating away and back), while the server still has the CSS. Pressing Jellyfin's Save then would store the
  // blank box and wipe it. Once per visit, if the box is empty, put the server's CSS back in it (through the native
  // setter and an input event, so the form's state follows) and leave it alone after that.
  let restoredBrandingVisit = false;
  let customCssReady = Promise.resolve(); // settles once the box above holds the saved CSS
  async function restoreBlankCustomCss() {
    if (restoredBrandingVisit) return;
    const box = document.querySelector('textarea[name="CustomCss"]');
    if (!box) return;
    restoredBrandingVisit = true;
    if (box.value || document.activeElement === box) return;
    try {
      const client = window.ApiClient;
      const config = await client.getJSON(client.getUrl('System/Configuration/branding'));
      const current = document.querySelector('textarea[name="CustomCss"]');
      if (!config?.CustomCss || !current || current.value || document.activeElement === current) return;
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
      setter.call(current, config.CustomCss);
      current.dispatchEvent(new Event('input', { bubbles: true }));
      console.log('[Jellyfish Theme] Restored the Custom CSS box, which Jellyfin showed empty.');
    } catch (e) {
      console.warn('[Jellyfish Theme] Could not check the Custom CSS box:', e);
    }
  }

  function customCssHasJellyfish() {
    return /jellyfish[^"')]*\/theme\.css/i.test(document.querySelector('textarea[name="CustomCss"]')?.value || '');
  }

  // Puts the basic Jellyfish import into the server's Custom CSS code box (through the native setter and an input
  // event so the form's state follows). It does not save: Jellyfin's own Save button stores it.
  function addBasicThemeToCustomCss(btn) {
    const box = document.querySelector('textarea[name="CustomCss"]');
    const line = `@import url("${THEME_BASE}theme.css");`;
    const label = btn.querySelector('span:last-child') || btn;
    const icon = btn.querySelector('.material-icons');
    // Shows a result on the button for a few seconds: its own icon, and dimmed when nothing was changed.
    const say = (text, iconName, dim) => {
      label.textContent = text;
      if (icon) icon.textContent = iconName;
      btn.classList.toggle('jellyfish-theme-dim', dim);
      clearTimeout(btn._reset);
      btn._reset = setTimeout(() => { label.textContent = 'Add basic Jellyfish theme'; if (icon) icon.textContent = 'add'; btn.classList.remove('jellyfish-theme-dim'); }, 4000);
    };
    if (!box) return say('Custom CSS box not found', 'error_outline', true);
    if (customCssHasJellyfish()) return say('Already in Custom CSS code', 'check_circle', true);
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
    setter.call(box, box.value ? `${line}\n${box.value}` : line);
    box.dispatchEvent(new Event('input', { bubbles: true }));
    box.scrollIntoView({ block: 'center', behavior: 'smooth' });
    say('Added - now press Save below', 'check', false);
  }

  // Add editable theme list panel to branding page
  function injectThemeListPanel() {
    if (!isBrandingPage()) { restoredBrandingVisit = false; return; }
    if (!restoredBrandingVisit) customCssReady = restoreBlankCustomCss();
    if (document.getElementById(PANEL_ID)) { updateFollowOption(); return; }

    const loginDisclaimer = document.querySelector('textarea[name="LoginDisclaimer"]');
    const parentBlock = loginDisclaimer?.closest(".MuiFormControl-root");
    if (!parentBlock) return;

    const themeUrls = getThemeUrls();

    // Reuse the classes of the existing Login Disclaimer field (label, input box, textarea,
    // helper text) so the panel matches it without hard-coding generated class names.
    // The panel always has text in it, so its label must be the small "shrunk" one even if the
    // Login Disclaimer field it is copied from is empty (otherwise the label overlaps the text).
    const labelClass = (parentBlock.querySelector('label')?.className ||
      "MuiFormLabel-root MuiInputLabel-root MuiInputLabel-shrink MuiInputLabel-sizeMedium MuiInputLabel-filled MuiFormLabel-colorPrimary MuiFormLabel-filled") + " MuiInputLabel-shrink MuiFormLabel-filled";
    const boxClass = loginDisclaimer.closest('.MuiInputBase-root')?.className ||
      "MuiInputBase-root MuiFilledInput-root MuiFilledInput-underline MuiFilledInput-multiline MuiInputBase-colorPrimary MuiInputBase-fullWidth MuiInputBase-formControl MuiInputBase-multiline";
    const textareaClass = loginDisclaimer.className;
    const helperClass = parentBlock.querySelector('.MuiFormHelperText-root')?.className ||
      "MuiFormHelperText-root MuiFormHelperText-sizeMedium MuiFormHelperText-contained";

    const panel = document.createElement("div");
    panel.id = PANEL_ID;
    panel.className = parentBlock.className;
    panel.innerHTML = `
      <label class="${labelClass}" data-shrink="true">
        Dashboard Theme CSS (one URL or @import per line)
      </label>
      <div class="${boxClass}">
        <textarea id="theme-urls-textarea" class="${textareaClass}">${themeUrls.join("\n")}</textarea>
      </div>
      <p class="${helperClass}">
        Only themes the dashboard, in this browser.
      </p>
      <div id="jellyfish-theme-follow-option" ${hasThemeSelector() ? '' : 'hidden'}>
      <label class="jellyfish-theme-follow" title="Uses the palette you picked in the theme selector, or its random daily theme, on top of the list above">
        <input type="checkbox" id="jellyfish-theme-follow" ${followsUserPalette() ? 'checked' : ''}>
        <span>Match my theme selector palette</span>
      </label>
      </div>
    `;

    const followBox = panel.querySelector('#jellyfish-theme-follow');
    [2000, 6000].forEach(ms => setTimeout(updateFollowOption, ms)); // a selector may still be loading
    followBox.onchange = () => {
      try { localStorage.setItem(FOLLOW_KEY, String(followBox.checked)); } catch (e) { /* storage unavailable */ }
      applyNewTheme();
      showNotification(followBox.checked ? 'The dashboard now matches your theme selector palette.' : 'The dashboard now uses only the list above.');
    };

    // Create button container
    const buttonContainer = document.createElement('div');
    buttonContainer.className = 'jellyfish-theme-buttons';

    // Create save button with icon
    const saveButton = createJellyfinButton('Save & Apply', true, 'save');
    saveButton.onclick = () => {
      const textarea = document.getElementById('theme-urls-textarea');
      const urls = parseThemeUrls(textarea.value);

      if (urls.length === 0) {
        showNotification('Please enter at least one theme URL.');
        return;
      }

      // Apply in place instead of reloading: after a full reload of this page Jellyfin 12 shows
      // the Custom CSS box empty until you navigate away and back, and saving it blank would
      // wipe the branding CSS.
      saveThemeUrls(urls);
      bumpThemeVersion();
      applyNewTheme();
      showNotification('Themes saved and applied.');
    };

    // Create reset button with icon
    const resetButton = createJellyfinButton('Reset', false, 'refresh');
    resetButton.title = 'Go back to the default list';
    resetButton.onclick = () => {
      if (window.confirm('Reset to default theme URLs?')) {
        localStorage.removeItem(STORAGE_KEY); // forget the saved list so the defaults apply again
        localStorage.removeItem(FOLLOW_KEY);
        followBox.checked = followsUserPalette();
        bumpThemeVersion();
        document.getElementById('theme-urls-textarea').value = DEFAULT_THEME_URLS.join('\n');
        applyNewTheme();
        showNotification('Reset to defaults and applied.');
      }
    };

    // Same cache clearing as the dashboard's Refresh Theme button, but applied in place: reloading this page
    // would show the Custom CSS box empty (see restoreBlankCustomCss).
    const refreshButton = createJellyfinButton('Refresh Theme', false, 'sync');
    refreshButton.title = 'Clear the caches and load the latest theme files';
    refreshButton.onclick = async () => {
      refreshButton.disabled = true;
      bumpThemeVersion();
      const result = await refreshAllThemeCaches();
      applyNewTheme();
      refreshButton.disabled = false;
      showNotification(describeRefresh(result));
    };

    buttonContainer.appendChild(saveButton);
    buttonContainer.appendChild(resetButton);
    buttonContainer.appendChild(refreshButton);
    panel.appendChild(buttonContainer);

    const status = document.createElement('p');
    status.id = 'jellyfish-theme-status';
    status.className = helperClass;
    status.setAttribute('role', 'status');
    panel.appendChild(status);

    // The way to theme everything else is the server's own "Custom CSS code" box (below). When Jellyfish is not in
    // there yet, offer a button that adds the basic import. Hidden until that box is known to be loaded.
    const note = document.createElement('div');
    note.id = 'jellyfish-theme-note';
    note.hidden = true;
    customCssReady.then(() => { note.hidden = customCssHasJellyfish(); });
    const noteText = document.createElement('p');
    noteText.className = helperClass; // same inset as the helper text above, so the words line up
    noteText.append('To use Jellyfish on the rest of Jellyfin, add it to ');
    const strong = document.createElement('strong');
    strong.textContent = 'Custom CSS code';
    noteText.append(strong, ' below, then press Save. ');
    for (const [label, href] of [['Theme Builder', THEME_BUILDER_URL], ['Installation guide', INSTALL_GUIDE_URL]]) {
      const a = document.createElement('a');
      a.href = href; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.textContent = label;
      noteText.appendChild(a);
    }
    // Same row style as the Save & Apply buttons above, so the two line up.
    const noteButtons = document.createElement('div');
    noteButtons.className = 'jellyfish-theme-buttons';
    const addBtn = createJellyfinButton('Add basic Jellyfish theme', false, 'add');
    addBtn.onclick = () => addBasicThemeToCustomCss(addBtn);
    noteButtons.appendChild(addBtn);
    note.append(noteText, noteButtons);
    panel.appendChild(note);

    parentBlock.after(panel);
  }

  // Jellyfin shows "Settings saved." (or an error) at the top of the Branding page, but Save is at the bottom, so
  // the message is out of sight when you press it. Repeat it as a toast, in Jellyfin's own words, only when it
  // cannot be seen. Jellyfin builds a new message for each save, so each one is repeated once.
  const seenAlerts = new WeakSet();
  function repeatHiddenAlert() {
    if (!isBrandingPage()) return;
    for (const alert of document.querySelectorAll('.MuiAlert-root')) {
      if (seenAlerts.has(alert)) continue;
      seenAlerts.add(alert);
      const box = alert.getBoundingClientRect();
      const barBottom = document.querySelector('.MuiAppBar-root')?.getBoundingClientRect().bottom || 0;
      if (box.top < barBottom || box.bottom > window.innerHeight) showToast(alert.textContent.trim());
    }
  }

  // Handle theme application based on dashboardDocument class.
  // The style tag is created the first time the dashboard opens (not re-fetched on later visits) and is
  // switched off with media="not all" everywhere else, so the theme CSS never applies to the rest of Jellyfin
  // (where the server's Custom CSS already provides it).
  function handleThemeVisibility() {
    const style = document.querySelector(`style[${STYLE_ID}]`);
    if (isDashboardDocument()) {
      // Also rebuilt when the user's palette is no longer the one it was made with (another user signed in).
      if (!style || style.dataset.palette !== userPaletteUrls().join(' ')) applyNewTheme();
      else if (style.media) style.removeAttribute('media');
    } else if (style && style.media !== 'not all') {
      style.media = 'not all';
    }
  }

  function setupObserver() {
    let lastDashboardState = isDashboardDocument();
    let debounceTimer;

    // Debounced handler for DOM changes
    const debouncedDOMHandler = () => {
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        // Jellyfin changes the DOM constantly on other pages (cards, carousels); nothing here applies there.
        if (!isDashboardDocument()) return;
        handleThemeVisibility();
        handleButtonVisibility();
        injectThemeListPanel();
        repeatHiddenAlert();
      }, 100);
    };

    // Handle hash changes
    window.addEventListener("hashchange", () => {
      const currentState = isDashboardDocument();
      if (currentState !== lastDashboardState) {
        handleThemeVisibility();
        lastDashboardState = currentState;
      }
      if (!isDashboardDocument()) return;
      handleButtonVisibility();
      injectThemeListPanel();
    });

    // Observe body class changes
    const bodyObserver = new MutationObserver(() => {
      const currentState = isDashboardDocument();
      if (currentState !== lastDashboardState) {
        handleThemeVisibility();
        lastDashboardState = currentState;
      }
      handleButtonVisibility();
    });

    bodyObserver.observe(document.body, {
      attributes: true,
      attributeFilter: ['class']
    });

    // Observe DOM changes with debouncing
    const domObserver = new MutationObserver(debouncedDOMHandler);
    domObserver.observe(document.body, { childList: true, subtree: true });
  }

  // Execute
  handleThemeVisibility();
  setupObserver();
  handleButtonVisibility();
  injectThemeListPanel();
})();
