/* LAVORA — video player
   window.lavoraPlayer(video, { full }) wraps a <video> in a custom player and returns the element to put on the page.
   Touch: tap = show controls / resume, double-tap left or right = skip 10 s, drag the bar to scrub.
   Mouse: click = play/pause, double-click = fullscreen, hover the bar for a time preview, hover the speaker for volume.
   Keyboard (focus the player): Space/K play, Left/Right 5 s, Up/Down volume, M mute, F fullscreen. */
(() => {
  "use strict";
  const G = 'fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"';
  const svg = body => `<svg viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
  const I = {
    play: svg('<path d="M8.2 5.2v13.6a1 1 0 0 0 1.52.85l10.7-6.8a1 1 0 0 0 0-1.7L9.72 4.35A1 1 0 0 0 8.2 5.2z" fill="currentColor"/>'),
    pause: svg('<rect x="6.2" y="5" width="4" height="14" rx="1.4" fill="currentColor"/><rect x="13.8" y="5" width="4" height="14" rx="1.4" fill="currentColor"/>'),
    replay: svg(`<g ${G}><path d="M4.5 12a7.5 7.5 0 1 0 2.4-5.5"/><path d="M4.2 4.2v4.4h4.4"/></g>`),
    vol: svg(`<path d="M4 9.6v4.8h3.5l4.7 4V5.6l-4.7 4z" fill="currentColor"/><g ${G}><path d="M15.6 9a4.2 4.2 0 0 1 0 6"/><path d="M18.3 6.4a8 8 0 0 1 0 11.2"/></g>`),
    mute: svg(`<path d="M4 9.6v4.8h3.5l4.7 4V5.6l-4.7 4z" fill="currentColor"/><g ${G}><path d="M16 9.5l5 5M21 9.5l-5 5"/></g>`),
    fs: svg(`<g ${G}><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></g>`),
    fsx: svg(`<g ${G}><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/></g>`)
  };
  const RATES = [1, 1.25, 1.5, 2, 0.5];
  const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
  const fmt = t => {
    if (!isFinite(t) || t < 0) t = 0; t = Math.floor(t);
    const h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), s = t % 60;
    return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + String(s).padStart(2, "0");
  };
  const prefs = () => { try { return JSON.parse(localStorage.getItem("lavora_player") || "{}") || {}; } catch (_) { return {}; } };
  const savePrefs = p => { try { localStorage.setItem("lavora_player", JSON.stringify(Object.assign(prefs(), p))); } catch (_) {} };
  const fsElement = () => document.fullscreenElement || document.webkitFullscreenElement || null;
  let current = null;   // the video that is playing now: starting another one pauses it

  const onFullscreenChange = () => document.querySelectorAll(".lp").forEach(el => el._lpFs && el._lpFs());
  document.addEventListener("fullscreenchange", onFullscreenChange);
  document.addEventListener("webkitfullscreenchange", onFullscreenChange);

  function build(v, { full = false } = {}) {
    const wrap = document.createElement("div");
    wrap.className = "lp is-idle is-paused" + (full ? " full" : "");
    wrap.tabIndex = 0; wrap.setAttribute("role", "group"); wrap.setAttribute("aria-label", "Video player");
    wrap.innerHTML = `
      <div class="lp-hit"></div>
      <div class="lp-seek left"><span></span></div><div class="lp-seek right"><span></span></div>
      <span class="lp-dur"></span>
      <div class="lp-spin" aria-hidden="true"></div>
      <button type="button" class="lp-big" aria-label="Play video"></button>
      <div class="lp-err" hidden>This video couldn\u2019t be played.</div>
      <div class="lp-mini" aria-hidden="true"><i></i></div>
      <div class="lp-bar">
        <div class="lp-track" role="slider" aria-label="Seek" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
          <div class="lp-rail"><i class="lp-buf"></i><i class="lp-fill"></i><b class="lp-thumb"></b></div><span class="lp-tip">0:00</span>
        </div>
        <div class="lp-row">
          <button type="button" class="lp-btn lp-pp" aria-label="Play"></button>
          <span class="lp-time"><b>0:00</b> / <span>0:00</span></span>
          <span class="lp-gap"></span>
          <button type="button" class="lp-btn lp-rate" aria-label="Playback speed">1\u00d7</button>
          <span class="lp-vol"><button type="button" class="lp-btn lp-mute" aria-label="Mute"></button><input class="lp-range" type="range" min="0" max="1" step="0.02" value="1" aria-label="Volume"></span>
          <button type="button" class="lp-btn lp-fsb" aria-label="Fullscreen"></button>
        </div>
      </div>
      `;
    const q = s => wrap.querySelector(s);
    const hit = q(".lp-hit"), big = q(".lp-big"), pp = q(".lp-pp"), track = q(".lp-track"), rail = q(".lp-rail"), tip = q(".lp-tip"),
      nowEl = q(".lp-time b"), totEl = q(".lp-time span"), durEl = q(".lp-dur"), errEl = q(".lp-err"), rate = q(".lp-rate"),
      mute = q(".lp-mute"), range = q(".lp-range"), fsb = q(".lp-fsb"), bar = q(".lp-bar");

    // prepare the <video>: our controls replace the browser's
    v.controls = false; v.removeAttribute("controls"); v.playsInline = true;
    v.classList.remove("post-media", "full"); v.classList.add("lp-video");
    const src = v.getAttribute("src");
    if (src && /^https?:/i.test(src) && !src.includes("#")) v.src = src + "#t=0.001";   // makes phones show the first frame as the poster
    const p = prefs();
    if (!v.muted) v.muted = !!p.muted;                                                    // respect "autoplay muted" set by the feed
    if (typeof p.volume === "number") { try { v.volume = clamp(p.volume, 0, 1); } catch (_) {} }
    wrap.prepend(v);

    const dur = () => (isFinite(v.duration) ? v.duration : 0);
    const playing = () => !v.paused && !v.ended;
    const toggle = () => { if (playing()) v.pause(); else { if (v.ended) v.currentTime = 0; const r = v.play(); if (r && r.catch) r.catch(() => {}); } };

    /* ---- painting ---- */
    let raf = 0, scrub = false, wasPlaying = false, scrubRatio = 0, seekRaf = 0;
    function paint(ratio) {
      const d = dur(), r = clamp(ratio != null ? ratio : (d ? v.currentTime / d : 0), 0, 1);
      wrap.style.setProperty("--p", (r * 100).toFixed(2) + "%");
      nowEl.textContent = fmt(ratio != null ? ratio * d : v.currentTime);
    }
    const paintAria = () => { const d = dur(); track.setAttribute("aria-valuenow", d ? Math.round(v.currentTime / d * 100) : 0); track.setAttribute("aria-valuetext", fmt(v.currentTime) + " of " + fmt(d)); };
    const loop = () => { raf = 0; if (!wrap.isConnected) return; if (!scrub) paint(); if (playing()) raf = requestAnimationFrame(loop); };
    const startLoop = () => { if (!raf) raf = requestAnimationFrame(loop); };
    function paintBuffered() {
      let end = 0; const b = v.buffered, t = v.currentTime;
      for (let i = 0; i < b.length; i++) if (b.start(i) <= t + 0.25 && b.end(i) >= t) end = b.end(i);
      wrap.style.setProperty("--b", (dur() ? Math.min(100, end / dur() * 100) : 0).toFixed(2) + "%");
    }
    function paintState() {
      const on = playing();
      wrap.classList.toggle("is-playing", on); wrap.classList.toggle("is-paused", !on); wrap.classList.toggle("is-ended", v.ended);
      const label = v.ended ? "Replay" : on ? "Pause" : "Play";
      pp.innerHTML = v.ended ? I.replay : on ? I.pause : I.play; pp.setAttribute("aria-label", label);
      big.innerHTML = v.ended ? I.replay : I.play; big.setAttribute("aria-label", label + " video");
    }
    function paintVolume() {
      const m = v.muted || v.volume === 0;
      mute.innerHTML = m ? I.mute : I.vol; mute.setAttribute("aria-label", m ? "Unmute" : "Mute");
      range.value = m ? 0 : v.volume; range.style.setProperty("--v", (m ? 0 : v.volume * 100) + "%");
    }
    function paintMeta() {
      if (v.videoWidth && v.videoHeight) v.style.aspectRatio = v.videoWidth + " / " + v.videoHeight;   // no layout jump, no cropping
      const d = dur(); durEl.textContent = d ? fmt(d) : ""; totEl.textContent = fmt(d); paintAria();
    }

    /* ---- controls show / hide ---- */
    let hideT = 0, overBar = false;
    const hideNow = () => { clearTimeout(hideT); if (playing() && !scrub) wrap.classList.remove("lp-ui"); };
    function show() {
      wrap.classList.add("lp-ui"); clearTimeout(hideT);
      if (playing() && !scrub) hideT = setTimeout(() => { if (!overBar) hideNow(); }, 2600);
    }
    bar.addEventListener("pointerenter", e => { if (e.pointerType === "mouse") overBar = true; });
    bar.addEventListener("pointerleave", () => { overBar = false; if (playing()) show(); });
    wrap.addEventListener("pointermove", e => { if (e.pointerType === "mouse") show(); });
    wrap.addEventListener("pointerleave", e => { if (e.pointerType === "mouse" && playing()) { clearTimeout(hideT); hideT = setTimeout(hideNow, 700); } });
    wrap.addEventListener("focusin", e => { if (e.target.matches(":focus-visible")) show(); });

    /* ---- media events ---- */
    v.addEventListener("loadedmetadata", () => { paintMeta(); paintBuffered(); });
    v.addEventListener("durationchange", paintMeta);
    v.addEventListener("play", () => {
      wrap.classList.remove("is-idle", "is-error"); errEl.hidden = true;
      if (current && current !== v) current.pause();
      current = v; startLoop(); paintState(); if (!v.loop) show();   // looping/autoplay videos stay clean
    });
    v.addEventListener("playing", () => wrap.classList.remove("is-waiting"));
    v.addEventListener("pause", () => { if (scrub) return; paintState(); if (!v.loop) show(); });
    v.addEventListener("ended", () => { paintState(); paint(1); show(); });
    v.addEventListener("waiting", () => wrap.classList.add("is-waiting"));
    ["canplay", "seeked"].forEach(ev => v.addEventListener(ev, () => wrap.classList.remove("is-waiting")));
    v.addEventListener("timeupdate", () => { paintAria(); if (!raf) paint(); });
    v.addEventListener("progress", paintBuffered); v.addEventListener("loadeddata", paintBuffered);
    v.addEventListener("volumechange", paintVolume);
    v.addEventListener("ratechange", () => { rate.textContent = v.playbackRate + "\u00d7"; rate.classList.toggle("on", v.playbackRate !== 1); });
    v.addEventListener("error", () => { wrap.classList.add("is-error"); wrap.classList.remove("is-waiting"); errEl.hidden = false; });

    /* ---- buttons ---- */
    big.addEventListener("click", () => { toggle(); show(); });
    pp.addEventListener("click", () => { toggle(); show(); });
    rate.addEventListener("click", () => { v.playbackRate = RATES[(RATES.indexOf(v.playbackRate) + 1) % RATES.length]; show(); });
    mute.addEventListener("click", () => { v.muted = !v.muted; if (!v.muted && v.volume === 0) v.volume = 0.6; savePrefs({ muted: v.muted, volume: v.volume }); show(); });
    range.addEventListener("input", () => { v.volume = +range.value; v.muted = v.volume === 0; savePrefs({ muted: v.muted, volume: v.volume }); });
    fsb.addEventListener("click", () => { fullscreen(); show(); });
    function fullscreen() {
      if (fsElement() === wrap) { (document.exitFullscreen || document.webkitExitFullscreen).call(document); return; }
      const req = wrap.requestFullscreen || wrap.webkitRequestFullscreen;
      if (req) { try { const r = req.call(wrap); if (r && r.catch) r.catch(() => {}); } catch (_) {} }
      else if (v.webkitEnterFullscreen) v.webkitEnterFullscreen();   // iPhone Safari: the system player
    }
    wrap._lpFs = () => {
      const on = fsElement() === wrap;
      wrap.classList.toggle("is-fs", on); fsb.innerHTML = on ? I.fsx : I.fs; fsb.setAttribute("aria-label", on ? "Exit fullscreen" : "Fullscreen");
    };

    /* ---- tap / click on the picture ---- */
    const jump = s => { if (dur()) { v.currentTime = clamp(v.currentTime + s, 0, dur()); paint(); } };
    function skip(s, side) {
      jump(s);
      const el = q(".lp-seek." + side); el.firstElementChild.textContent = (s > 0 ? "+" : "\u2212") + Math.abs(s) + " s";
      el.classList.remove("go"); void el.offsetWidth; el.classList.add("go");
    }
    let lastTap = 0, lastX = 0;
    hit.addEventListener("pointerup", e => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      const now = Date.now(), box = wrap.getBoundingClientRect(), x = (e.clientX - box.left) / (box.width || 1);
      const dbl = now - lastTap < 300 && Math.abs(e.clientX - lastX) < 90;
      lastTap = dbl ? 0 : now; lastX = e.clientX;
      if (e.pointerType === "mouse") { if (dbl) { toggle(); fullscreen(); } else toggle(); show(); return; }
      if (dbl) { if (x < 0.36 || x > 0.64) { skip(x < 0.5 ? -10 : 10, x < 0.5 ? "left" : "right"); show(); } return; }
      if (!playing()) { toggle(); show(); } else if (wrap.classList.contains("lp-ui")) hideNow(); else show();
    });

    /* ---- scrubbing ---- */
    const ratioAt = e => { const r = rail.getBoundingClientRect(); return clamp((e.clientX - r.left) / (r.width || 1), 0, 1); };
    const tipAt = r => { tip.textContent = fmt(r * dur()); track.style.setProperty("--tp", (r * 100).toFixed(2) + "%"); };
    const applySeek = () => { seekRaf = 0; if (dur()) v.currentTime = scrubRatio * dur(); };
    function scrubTo(e) { scrubRatio = ratioAt(e); paint(scrubRatio); tipAt(scrubRatio); if (!seekRaf) seekRaf = requestAnimationFrame(applySeek); }
    track.addEventListener("pointerdown", e => {
      if (!dur() || (e.pointerType === "mouse" && e.button !== 0)) return;
      e.preventDefault(); try { track.setPointerCapture(e.pointerId); } catch (_) {}
      scrub = true; wasPlaying = playing(); if (wasPlaying) v.pause();
      wrap.classList.add("is-scrub", "lp-ui"); clearTimeout(hideT); scrubTo(e);
    });
    track.addEventListener("pointermove", e => { if (scrub) scrubTo(e); else if (e.pointerType === "mouse" && dur()) tipAt(ratioAt(e)); });
    const endScrub = () => {
      if (!scrub) return; scrub = false; wrap.classList.remove("is-scrub");
      if (seekRaf) { cancelAnimationFrame(seekRaf); seekRaf = 0; }
      if (dur()) v.currentTime = scrubRatio * dur();
      if (wasPlaying) { const r = v.play(); if (r && r.catch) r.catch(() => {}); }
      paintState(); show();
    };
    track.addEventListener("pointerup", endScrub); track.addEventListener("pointercancel", endScrub);

    /* ---- keyboard ---- */
    wrap.addEventListener("keydown", e => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.target.closest(".lp-range")) return;
      const k = e.key;
      if ((k === " " || k === "Enter") && e.target.closest("button")) return;   // let buttons do their own thing
      let used = true;
      if (k === " " || k === "k" || k === "K") toggle();
      else if (k === "ArrowRight") jump(5); else if (k === "ArrowLeft") jump(-5);
      else if (k === "ArrowUp") { v.muted = false; v.volume = clamp(v.volume + 0.1, 0, 1); savePrefs({ muted: false, volume: v.volume }); }
      else if (k === "ArrowDown") { v.volume = clamp(v.volume - 0.1, 0, 1); savePrefs({ volume: v.volume }); }
      else if (k === "m" || k === "M") mute.click();
      else if (k === "f" || k === "F") fullscreen();
      else used = false;
      if (used) { e.preventDefault(); show(); }
    });

    paintState(); paintVolume(); paint(0); wrap._lpFs();
    wrap.video = v;
    return wrap;
  }
  window.lavoraPlayer = build;
})();
