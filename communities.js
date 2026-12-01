/* LAVORA — Communities
   Depends on globals from script.js: db, currentUser, currentProfile, GAMES, gameImg,
   fetchProfiles, nameFor, toast, openSheet, closeSheet, navigateToPage.
   Detail pages have their own URL (#communities/<slug>) so the browser/phone back button works. */
(() => {
  const $ = id => document.getElementById(id);
  const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const icon = (name, cls = "ic") => `<svg class="${cls}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
  const userId = () => (typeof currentUser !== "undefined" && currentUser ? currentUser.id : null);
  const online = () => typeof db !== "undefined" && !!db && !!userId() && !(typeof localMode !== "undefined" && localMode);
  const notify = msg => (typeof toast === "function" ? toast(msg) : console.error(msg));
  const shortDate = d => new Date(d).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  const initial = s => String(s || "L").trim().slice(0, 1).toUpperCase() || "L";
  const gameFor = c => (c.is_official && typeof GAMES !== "undefined" ? GAMES.find(g => g.id === c.game_slug) : null);

  const state = {
    list: [], joined: new Set(), loadedAt: 0,
    filter: "all", query: "",
    active: null, isMember: false, sort: "hot", token: 0, voting: false,
    chan: null, poll: null
  };
  let refreshTimer = null;

  /* ---------- directory ---------- */
  async function open(slug) {
    const directory = $("community-directory"), detail = $("community-detail");
    if (!directory || !detail) return;
    slug = slug || api.pending; api.pending = null;
    if (!online()) { showDirectory(); $("community-list").innerHTML = '<p class="cm-note">Sign in with an online LAVORA account to explore communities.</p>'; return; }
    if (!slug) showDirectory();
    if (!state.list.length || Date.now() - state.loadedAt > 60000) {
      if (!state.list.length) $("community-list").innerHTML = '<div class="cm-skeleton"></div><div class="cm-skeleton"></div><div class="cm-skeleton"></div>';
      const ok = await loadDirectory();
      if (!ok) return;
    }
    if (slug) {
      const found = state.list.find(c => c.slug === slug);
      if (found) return showCommunity(found, { push: false });
      showDirectory(); notify("That community could not be found");
    }
    renderDirectory();
  }

  async function loadDirectory() {
    const list = $("community-list");
    const [communities, memberships] = await Promise.all([
      db.from("communities").select("*").order("is_official", { ascending: false }).order("name"),
      db.from("community_members").select("community_id").eq("user_id", userId())
    ]);
    if (communities.error) {
      list.innerHTML = '<p class="cm-note">Communities are not set up yet. Run <b>supabase/migrations/20261201_communities.sql</b> in the Supabase SQL Editor.</p>';
      return false;
    }
    state.list = communities.data || [];
    state.joined = new Set((memberships.data || []).map(m => m.community_id));
    state.loadedAt = Date.now();
    return true;
  }

  function showDirectory() {
    $("community-directory").hidden = false;
    $("community-detail").hidden = true;
    state.token++; state.active = null; pause();
  }

  function renderDirectory() {
    const list = $("community-list"), q = state.query.trim().toLowerCase();
    const rows = state.list.filter(c => {
      if (state.filter === "joined" && !state.joined.has(c.id)) return false;
      if (state.filter === "official" && !c.is_official) return false;
      if (state.filter === "member" && c.is_official) return false;
      return !q || `${c.name} ${c.description || ""} ${c.game_slug || ""}`.toLowerCase().includes(q);
    });
    list.replaceChildren();
    if (!rows.length) {
      const joinedEmpty = state.filter === "joined" && !q;
      list.innerHTML = `<div class="cm-empty">${icon("users", "ic xl")}<h3>${joinedEmpty ? "You haven't joined any communities" : "No communities found"}</h3><p>${joinedEmpty ? "Join a game hub to see its discussions here." : "Try another search, or create the space you are looking for."}</p>${joinedEmpty ? "" : '<button type="button" class="btn btn-primary btn-sm" data-cm-create>Create a community</button>'}</div>`;
      return;
    }
    const frag = document.createDocumentFragment();
    rows.forEach(c => {
      const card = document.createElement("button");
      card.type = "button"; card.className = "cm-card";
      const joined = state.joined.has(c.id);
      card.innerHTML = `<span class="cm-art ${c.is_official ? "official" : "member"}"><span class="cm-letter">${esc(initial(c.name))}</span></span>
        <span class="cm-copy"><span class="cm-badge ${joined ? "joined" : ""}">${joined ? icon("check", "ic cm-tick") + "Joined" : c.is_official ? "Game hub" : "Player made"}</span><h3>${esc(c.name)}</h3><p>${esc(c.description || "A place for players to connect.")}</p></span>`;
      const game = gameFor(c);
      if (game) {
        const art = card.querySelector(".cm-art"), img = gameImg(game);
        img.alt = ""; img.addEventListener("load", () => art.classList.add("has-art"), { once: true });
        art.append(img);
      }
      card.addEventListener("click", () => showCommunity(c, { push: true }));
      frag.append(card);
    });
    list.append(frag);
  }

  /* ---------- detail ---------- */
  async function showCommunity(community, { push = true } = {}) {
    const token = ++state.token;
    state.active = community; state.isMember = state.joined.has(community.id);
    const directory = $("community-directory"), detail = $("community-detail");
    directory.hidden = true; detail.hidden = false;
    window.scrollTo({ top: 0 });
    if (push && location.hash !== "#communities/" + community.slug) history.pushState({ page: "communities", inApp: true }, "", "#communities/" + community.slug);
    document.title = "LAVORA | " + community.name;

    const kind = community.is_official ? "Official game hub" : "Player community";
    const desc = community.description || "A place for players to connect and share.";
    detail.innerHTML = `
      <div class="cm-topbar"><button class="cm-back" id="community-back" type="button">${icon("back")}<span>Communities</span></button><span class="cm-badge">${kind}</span></div>
      <div class="cm-cover ${community.is_official ? "official" : "member"}">
        <div class="cm-mark" aria-hidden="true">${esc(initial(community.name))}</div>
        <div class="cm-cover-copy"><span class="eyebrow">${community.game_slug ? "Game community" : "LAVORA community"}</span><h2>${esc(community.name)}</h2><p>${esc(desc)}</p></div>
        <button class="btn cm-join" id="community-join" type="button"></button>
      </div>
      <div class="cm-layout">
        <div class="cm-main">
          <div class="cm-feed-head"><div><span class="eyebrow">Community feed</span><h3>Posts &amp; discussions</h3></div>
            <div class="cm-sort" role="group" aria-label="Sort posts"><button type="button" data-sort="hot">Hot</button><button type="button" data-sort="new">New</button></div></div>
          <div id="community-compose"></div>
          <div id="community-posts" class="cm-posts" aria-live="polite"><div class="cm-skeleton"></div><div class="cm-skeleton"></div></div>
        </div>
        <aside class="cm-about"><span class="eyebrow">About</span><h3>${esc(community.name)}</h3><p>${esc(desc)}</p>
          <dl><div><dt>Type</dt><dd>${community.is_official ? "LAVORA verified" : "Member created"}</dd></div><div><dt>Game</dt><dd>${esc(gameFor(community)?.name || "All games")}</dd></div></dl></aside>
      </div>`;

    const game = gameFor(community);
    if (game) {
      const cover = detail.querySelector(".cm-cover"), img = gameImg(game, "banner");
      img.alt = ""; img.addEventListener("load", () => cover.classList.add("has-art"), { once: true });
      cover.prepend(img);
    }
    $("community-back").addEventListener("click", goToDirectory);
    $("community-join").addEventListener("click", toggleMembership);
    detail.querySelectorAll("[data-sort]").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.sort === state.sort);
      btn.addEventListener("click", () => {
        state.sort = btn.dataset.sort;
        detail.querySelectorAll("[data-sort]").forEach(b => b.classList.toggle("active", b === btn));
        loadPosts();
      });
    });
    renderMembership();
    resume();
    await loadPosts(token);
  }

  function goToDirectory() {
    // Came from the directory inside the app? Use real history so the stack stays clean.
    if (history.state && history.state.inApp && /^#communities\//.test(location.hash)) history.back();
    else { history.replaceState({ page: "communities", inApp: true }, "", "#communities"); showDirectory(); document.title = "LAVORA | Communities"; renderDirectory(); }
  }

  function renderMembership() {
    const join = $("community-join"), compose = $("community-compose");
    if (!join || !state.active) return;
    join.className = "btn cm-join" + (state.isMember ? " joined" : "");
    join.disabled = false;
    join.innerHTML = state.isMember ? icon("check") + "Joined" : icon("plus") + "Join";
    join.setAttribute("aria-pressed", String(state.isMember));
    if (!state.isMember) {
      compose.innerHTML = '<p class="cm-join-hint">Join this community to post, comment and vote.</p>';
      return;
    }
    compose.innerHTML = `<form id="community-post-form" class="cm-compose"><div class="cm-avatar" aria-hidden="true">${esc(initial((typeof currentProfile !== "undefined" && currentProfile?.display_name) || "You"))}</div>
      <div><input name="title" placeholder="Give your post a title" maxlength="160" required aria-label="Post title"><textarea name="content" placeholder="Share a tip, ask a question, or start a discussion..." maxlength="5000" required aria-label="Post text"></textarea>
      <div class="cm-compose-foot"><small>Keep it friendly.</small><button class="btn btn-primary btn-sm" type="submit">Post</button></div></div></form>`;
    $("community-post-form").addEventListener("submit", submitPost);
  }

  async function toggleMembership() {
    const c = state.active, join = $("community-join");
    if (!c || !join) return;
    if (state.isMember && !confirm(`Leave ${c.name}?`)) return;
    join.disabled = true;
    const res = state.isMember
      ? await db.from("community_members").delete().eq("community_id", c.id).eq("user_id", userId())
      : await db.from("community_members").insert({ community_id: c.id, user_id: userId() });
    if (res.error) { join.disabled = false; notify(res.error.message); return; }
    state.isMember = !state.isMember;
    state.isMember ? state.joined.add(c.id) : state.joined.delete(c.id);
    renderMembership();
    await loadPosts();                       // comment forms depend on membership
  }

  async function submitPost(event) {
    event.preventDefault();
    const form = event.currentTarget, btn = form.querySelector('[type="submit"]'), c = state.active;
    if (!c || !state.isMember) return;
    btn.disabled = true;
    const { error } = await db.from("community_posts").insert({
      community_id: c.id, author_id: userId(),
      title: form.elements.title.value.trim(), content: form.elements.content.value.trim()
    });
    btn.disabled = false;
    if (error) { notify(error.message); return; }
    form.reset(); state.sort = "new";
    document.querySelectorAll("[data-sort]").forEach(b => b.classList.toggle("active", b.dataset.sort === "new"));
    await loadPosts();
  }

  /* ---------- posts ---------- */
  function hotScore(post, score) {
    const hours = (Date.now() - new Date(post.created_at).getTime()) / 3600000;
    return score - Math.log10(hours + 2);
  }

  async function loadPosts(token = state.token) {
    const box = $("community-posts"), c = state.active;
    if (!box || !c) return;
    const { data, error } = await db.from("community_posts").select("id,title,content,created_at,author_id").eq("community_id", c.id).order("created_at", { ascending: false }).limit(50);
    if (token !== state.token) return;
    if (error) { box.innerHTML = `<p class="cm-note">${esc(error.message)}</p>`; return; }
    if (!data?.length) {
      box.innerHTML = `<div class="cm-empty">${icon("comment", "ic xl")}<h3>It is quiet in here</h3><p>${state.isMember ? "Be the first to start a discussion." : "Join the community to start the first discussion."}</p></div>`;
      return;
    }
    const ids = data.map(p => p.id);
    const [votes, comments] = await Promise.all([
      db.from("community_post_votes").select("post_id,user_id,value").in("post_id", ids),
      db.from("community_comments").select("post_id").in("post_id", ids),
      typeof fetchProfiles === "function" ? fetchProfiles(data.map(p => p.author_id)) : null
    ]).then(r => [r[0], r[1]]);
    if (token !== state.token) return;
    if (votes.error || comments.error) { box.innerHTML = `<p class="cm-note">${esc((votes.error || comments.error).message)}</p>`; return; }
    const scores = Object.create(null), mine = Object.create(null), counts = Object.create(null);
    (votes.data || []).forEach(v => { scores[v.post_id] = (scores[v.post_id] || 0) + v.value; if (v.user_id === userId()) mine[v.post_id] = v.value; });
    (comments.data || []).forEach(m => { counts[m.post_id] = (counts[m.post_id] || 0) + 1; });
    if (state.sort === "hot") data.sort((a, b) => hotScore(b, scores[b.id] || 0) - hotScore(a, scores[a.id] || 0));
    const frag = document.createDocumentFragment();
    data.forEach(post => frag.append(buildPost(post, scores[post.id] || 0, mine[post.id] || 0, counts[post.id] || 0)));
    box.replaceChildren(frag);
  }

  function buildPost(post, score, myVote, commentCount) {
    const el = document.createElement("article");
    el.className = "cm-post"; el.dataset.postId = post.id; el.dataset.score = score; el.dataset.mine = myVote; el.dataset.comments = commentCount;
    const author = typeof nameFor === "function" ? nameFor(post.author_id) : "LAVORA player";
    el.innerHTML = `<div class="cm-votes">
        <button type="button" class="cm-vote up" data-vote="1" aria-label="Upvote" aria-pressed="false">${icon("up")}</button>
        <span class="cm-score" aria-live="polite"></span>
        <button type="button" class="cm-vote down" data-vote="-1" aria-label="Downvote" aria-pressed="false">${icon("down")}</button></div>
      <div class="cm-body">
        <div class="cm-meta"><span class="cm-avatar sm" aria-hidden="true">${esc(initial(author))}</span><b>${esc(author)}</b><span aria-hidden="true">·</span><time>${esc(shortDate(post.created_at))}</time></div>
        <h3>${esc(post.title)}</h3><p>${esc(post.content)}</p>
        <div class="cm-actions"><button type="button" class="cm-act" data-comments aria-expanded="false">${icon("comment")}<span class="cm-count"></span></button></div>
        <div class="cm-comments" hidden><div class="cm-comment-list"></div></div>
      </div>`;
    paintPost(el);
    el.querySelectorAll("[data-vote]").forEach(b => b.addEventListener("click", () => castVote(el, Number(b.dataset.vote))));
    el.querySelector("[data-comments]").addEventListener("click", () => toggleComments(el));
    return el;
  }

  function paintPost(el) {
    const mine = Number(el.dataset.mine), n = Number(el.dataset.comments);
    el.querySelector(".cm-score").textContent = el.dataset.score;
    el.querySelectorAll("[data-vote]").forEach(b => { const on = Number(b.dataset.vote) === mine; b.classList.toggle("active", on); b.setAttribute("aria-pressed", String(on)); });
    el.querySelector(".cm-count").textContent = n === 1 ? "1 comment" : `${n} comments`;
  }

  async function castVote(el, value) {
    if (state.voting) return;
    state.voting = true;
    const postId = el.dataset.postId, prev = Number(el.dataset.mine), uid = userId();
    let res;
    if (prev === value) res = await db.from("community_post_votes").delete().eq("post_id", postId).eq("user_id", uid);
    else if (prev) res = await db.from("community_post_votes").update({ value }).eq("post_id", postId).eq("user_id", uid);
    else res = await db.from("community_post_votes").insert({ post_id: postId, user_id: uid, value });
    state.voting = false;
    if (res.error) { notify(res.error.message); return; }
    const next = prev === value ? 0 : value;
    el.dataset.score = Number(el.dataset.score) - prev + next;   // update in place: no reload, open comments stay open
    el.dataset.mine = next;
    paintPost(el);
  }

  async function toggleComments(el) {
    const panel = el.querySelector(".cm-comments"), btn = el.querySelector("[data-comments]");
    panel.hidden = !panel.hidden;
    btn.setAttribute("aria-expanded", String(!panel.hidden));
    if (panel.hidden) return;
    if (state.isMember && !panel.querySelector("form")) {
      const form = document.createElement("form");
      form.className = "cm-comment-form";
      form.innerHTML = `<input name="content" maxlength="2000" placeholder="Add a comment..." aria-label="Add a comment" required><button class="cm-send" type="submit" aria-label="Send comment">${icon("send")}</button>`;
      form.addEventListener("submit", e => sendComment(e, el));
      panel.append(form);
    } else if (!state.isMember && !panel.querySelector(".cm-join-hint")) {
      panel.insertAdjacentHTML("beforeend", '<p class="cm-join-hint" style="margin:0">Join this community to comment.</p>');
    }
    await loadComments(el);
  }

  async function loadComments(el, quiet = false) {
    const list = el.querySelector(".cm-comment-list");
    if (!quiet) list.innerHTML = '<p class="muted small" style="margin:0">Loading comments...</p>';
    const { data, error } = await db.from("community_comments").select("id,author_id,content,created_at").eq("post_id", el.dataset.postId).order("created_at", { ascending: true }).limit(100);
    if (error) { list.innerHTML = `<p class="muted small">${esc(error.message)}</p>`; return; }
    if (typeof fetchProfiles === "function") await fetchProfiles((data || []).map(c => c.author_id));
    list.replaceChildren();
    if (!data?.length) { list.innerHTML = '<p class="muted small" style="margin:0">No comments yet. Start the discussion.</p>'; return; }
    data.forEach(cm => {
      const item = document.createElement("div"); item.className = "cm-comment";
      item.innerHTML = `<b>${esc(typeof nameFor === "function" ? nameFor(cm.author_id) : "LAVORA player")}</b><time>${esc(shortDate(cm.created_at))}</time><p>${esc(cm.content)}</p>`;
      list.append(item);
    });
  }

  async function sendComment(event, el) {
    event.preventDefault();
    const form = event.currentTarget, input = form.elements.content, btn = form.querySelector("button"), content = input.value.trim();
    if (!content) return;
    btn.disabled = true;
    const { error } = await db.from("community_comments").insert({ post_id: el.dataset.postId, author_id: userId(), content });
    btn.disabled = false;
    if (error) { notify(error.message); return; }
    input.value = "";
    el.dataset.comments = Number(el.dataset.comments) + 1;
    paintPost(el);
    await loadComments(el);
  }

  /* ---------- live updates: votes, comments and new posts show up without reloading ---------- */
  async function refreshDisplayed() {   // updates numbers in place so open comment boxes and typed text stay untouched
    const box = $("community-posts"), c = state.active;
    if (!box || !c || state.voting || document.hidden || !online()) return;
    const els = [...box.querySelectorAll(".cm-post")]; if (!els.length) return;
    const ids = els.map(el => el.dataset.postId), token = state.token;
    const [votes, comments] = await Promise.all([
      db.from("community_post_votes").select("post_id,user_id,value").in("post_id", ids),
      db.from("community_comments").select("post_id").in("post_id", ids)
    ]);
    if (token !== state.token || state.voting || votes.error || comments.error) return;
    const scores = Object.create(null), mine = Object.create(null), counts = Object.create(null);
    (votes.data || []).forEach(v => { scores[v.post_id] = (scores[v.post_id] || 0) + v.value; if (v.user_id === userId()) mine[v.post_id] = v.value; });
    (comments.data || []).forEach(m => { counts[m.post_id] = (counts[m.post_id] || 0) + 1; });
    els.forEach(el => {
      const id = el.dataset.postId, n = counts[id] || 0, grew = n !== Number(el.dataset.comments);
      el.dataset.score = scores[id] || 0; el.dataset.mine = mine[id] || 0; el.dataset.comments = n; paintPost(el);
      if (grew && !el.querySelector(".cm-comments").hidden) loadComments(el, true);
    });
  }
  const schedule = () => { clearTimeout(refreshTimer); refreshTimer = setTimeout(refreshDisplayed, 250); };
  function onNewPost(p) {
    const r = p.new; if (!r || !state.active || r.community_id !== state.active.id || r.author_id === userId()) return;
    const box = $("community-posts"); if (!box || box.querySelector(".cm-new-pill")) return;
    const b = document.createElement("button"); b.type = "button"; b.className = "cm-new-pill"; b.textContent = "New posts \u00b7 tap to load";
    b.addEventListener("click", () => loadPosts()); box.prepend(b);
  }
  function resume() {
    if (!online()) return;
    if (!state.chan) {
      state.chan = db.channel("lavora-communities")
        .on("postgres_changes", { event: "*", schema: "public", table: "community_post_votes" }, schedule)
        .on("postgres_changes", { event: "INSERT", schema: "public", table: "community_comments" }, schedule)
        .on("postgres_changes", { event: "INSERT", schema: "public", table: "community_posts" }, onNewPost)
        .subscribe(status => { if (status === "SUBSCRIBED") schedule(); });
    }
    clearInterval(state.poll); state.poll = setInterval(() => { if (!document.hidden) refreshDisplayed(); }, 20000);   // safety net if the socket drops
  }
  function pause() {
    clearInterval(state.poll); state.poll = null; clearTimeout(refreshTimer);
    if (state.chan) { try { db.removeChannel(state.chan); } catch (_) {} state.chan = null; }
  }
  function wake() {   // phone woke up / came back online
    if (!state.active || $("community-detail").hidden) return;
    if (state.chan && state.chan.state !== "joined" && state.chan.state !== "joining") { pause(); resume(); }
    refreshDisplayed();
  }

  /* ---------- create (modal sheet, only opened by the Create button) ---------- */
  function openCreate() {
    if (!online()) { notify("Sign in with an online account to create a community."); return; }
    const form = $("community-create-form");
    form.reset(); setStatus("");
    openSheet("community-create-sheet");
    setTimeout(() => form.elements.name.focus(), 60);
  }

  function setStatus(msg, isError) {
    const s = $("community-create-status");
    s.textContent = msg; s.classList.toggle("error", !!isError);
  }

  async function submitCreate(event) {
    event.preventDefault();
    const form = event.currentTarget, btn = form.querySelector('[type="submit"]');
    const name = form.elements.name.value.trim(), description = form.elements.description.value.trim();
    if (name.length < 3) { setStatus("Give your community a name of at least 3 characters.", true); return; }
    const slug = (name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "community") + "-" + Math.random().toString(36).slice(2, 6);
    btn.disabled = true; setStatus("Creating your community...");
    const { data, error } = await db.from("communities").insert({ name, slug, description, creator_id: userId() }).select("*").single();
    if (error) { btn.disabled = false; setStatus(error.message, true); return; }
    const { error: joinError } = await db.from("community_members").insert({ community_id: data.id, user_id: userId() });
    btn.disabled = false;
    if (joinError) { setStatus(joinError.message, true); return; }
    state.list.push(data); state.joined.add(data.id);
    closeSheet("community-create-sheet");
    await showCommunity(data, { push: true });
  }

  /* ---------- wiring ---------- */
  $("community-search")?.addEventListener("input", e => { state.query = e.target.value; renderDirectory(); });
  $("community-filters")?.addEventListener("click", e => {
    const chip = e.target.closest("[data-filter]"); if (!chip) return;
    state.filter = chip.dataset.filter;
    $("community-filters").querySelectorAll("[data-filter]").forEach(b => { const on = b === chip; b.classList.toggle("active", on); b.setAttribute("aria-selected", String(on)); });
    renderDirectory();
  });
  $("community-create-open")?.addEventListener("click", openCreate);
  $("community-list")?.addEventListener("click", e => { if (e.target.closest("[data-cm-create]")) openCreate(); });
  $("community-create-form")?.addEventListener("submit", submitCreate);

  const api = { open, pending: null, create: openCreate, pause, refresh: wake };
  window.lavoraCommunities = api;
})();
