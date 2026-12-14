// Replaces manhuagui's one-page-at-a-time reader with a continuous strip of
// every page in the chapter. Runs on each chapter page load, so moving to the
// next chapter (a normal page navigation) repeats it automatically.

(function () {
  "use strict";

  if (!/^\/comic\/\d+\/\d+\.html$/.test(location.pathname)) return;
  if (document.getElementById("automanga-strip")) return;

  const FALLBACK_HOSTS = ["i", "us", "eu"];
  const EAGER_PAGES = 3; // load these immediately; the rest lazily as you scroll

  function findChapterData() {
    let lastError = new Error("chapter script not found on this page");
    for (const s of document.querySelectorAll("script:not([src])")) {
      if (!s.textContent.includes("imgData") && !s.textContent.includes("\\x65\\x76\\x61\\x6c")) continue;
      try {
        return MHGDecoder.decodeChapter(s.textContent);
      } catch (e) {
        lastError = e;
      }
    }
    throw lastError;
  }

  // Use whichever image server the site itself picked (it honours the user's
  // "线路" choice), by watching for the site's own first-page <img>.
  function detectImageHost(timeoutMs) {
    const fromImg = () => {
      const img = document.querySelector("#mangaFile, #mangaBox img");
      if (!img || !img.src) return null;
      try {
        const u = new URL(img.src);
        return u.hostname.endsWith(".hamreus.com") ? u.hostname.split(".")[0] : null;
      } catch (_) {
        return null;
      }
    };
    return new Promise((resolve) => {
      const found = fromImg();
      if (found) return resolve(found);
      const box = document.getElementById("mangaBox") || document.body;
      const obs = new MutationObserver(() => {
        const h = fromImg();
        if (h) { obs.disconnect(); clearTimeout(t); resolve(h); }
      });
      obs.observe(box, { childList: true, subtree: true, attributes: true, attributeFilter: ["src"] });
      const t = setTimeout(() => { obs.disconnect(); resolve(FALLBACK_HOSTS[0]); }, timeoutMs);
    });
  }

  function imageUrl(data, host, file) {
    const query = Object.entries(data.sl || {})
      .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
      .join("&");
    return `${location.protocol}//${host}.hamreus.com${encodeURI(data.path)}${encodeURIComponent(file)}` +
      (query ? `?${query}` : "");
  }

  function chapterUrl(bid, cid) {
    return `${location.origin}/comic/${bid}/${cid}.html`;
  }

  function buildStrip(data, host) {
    const strip = document.createElement("div");
    strip.id = "automanga-strip";

    const hostOrder = [host, ...FALLBACK_HOSTS.filter((h) => h !== host)];

    data.files.forEach((file, i) => {
      const page = document.createElement("div");
      page.className = "am-page";
      page.id = `am-p${i + 1}`;

      const img = document.createElement("img");
      img.alt = `${data.cname} - ${i + 1}/${data.files.length}`;
      img.decoding = "async";
      img.loading = i < EAGER_PAGES ? "eager" : "lazy";

      // On a load failure, try the next image server before giving up.
      let attempt = 0;
      img.addEventListener("load", () => { page.style.minHeight = ""; });
      img.addEventListener("error", () => {
        attempt++;
        if (attempt < hostOrder.length) {
          img.src = imageUrl(data, hostOrder[attempt], file);
        } else {
          img.remove();
          const err = document.createElement("div");
          err.className = "am-error";
          err.textContent = `Page ${i + 1} failed to load. `;
          const retry = document.createElement("button");
          retry.textContent = "Retry";
          retry.addEventListener("click", () => {
            attempt = 0;
            err.replaceWith(img);
            img.src = imageUrl(data, hostOrder[0], file) + `&_r=${Date.now()}`;
          });
          err.appendChild(retry);
          page.insertBefore(err, label);
        }
      });
      img.src = imageUrl(data, hostOrder[0], file);

      const label = document.createElement("div");
      label.className = "am-label";
      label.textContent = `${i + 1} / ${data.files.length}`;

      page.append(img, label);
      strip.appendChild(page);
    });

    const nav = document.createElement("div");
    nav.className = "am-nav";
    if (data.prevId) {
      const prev = document.createElement("a");
      prev.href = chapterUrl(data.bid, data.prevId);
      prev.textContent = "← Previous chapter";
      nav.appendChild(prev);
    }
    if (data.nextId) {
      const next = document.createElement("a");
      next.href = chapterUrl(data.bid, data.nextId);
      next.textContent = "Next chapter →";
      nav.appendChild(next);
    } else {
      const end = document.createElement("span");
      end.textContent = "Last chapter";
      nav.appendChild(end);
    }
    strip.appendChild(nav);

    return strip;
  }

  async function main() {
    let data;
    try {
      data = findChapterData();
    } catch (e) {
      console.warn("[AutoManga]", e.message);
      return;
    }
    if (!data.files || data.files.length === 0) return;

    const host = await detectImageHost(4000);
    const strip = buildStrip(data, host);

    // Put the strip where the site's viewer is, then hide the viewer.
    const viewer = document.getElementById("tbBox");
    const anchor = viewer ? viewer.closest(".clearfix") || viewer : null;
    if (anchor && anchor.parentNode) {
      anchor.parentNode.insertBefore(strip, anchor.nextSibling);
    } else {
      document.body.appendChild(strip);
    }
    document.documentElement.classList.add("automanga-on");

    // If the URL points at a specific page (e.g. "#p=10"), jump to it.
    const m = /[#&]p=(\d+)/.exec(location.hash);
    if (m && +m[1] > 1) {
      const target = document.getElementById(`am-p${m[1]}`);
      if (target) target.scrollIntoView();
    }
  }

  main();
})();
