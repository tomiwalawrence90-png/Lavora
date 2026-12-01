(() => {
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const user = () => typeof currentUser !== "undefined" ? currentUser?.id || null : null;
  let rows = [], current = null, sortMode = "hot", busy = false;

  async function open() {
    const list = $("community-list"), detail = $("community-detail");
    if (!list) return;
    detail.hidden = true; list.hidden = false;
    list.innerHTML = '<p class="muted">Loading communities…</p>';
    if (typeof db === "undefined" || !db || !user()) {
      list.innerHTML = '<p class="muted">Sign in with an online LAVORA account to explore communities.</p>'; return;
    }
    const {data,error} = await db.from("communities").select("*").order("is_official",{ascending:false}).order("name");
    if (error) { list.textContent = "Communities are not set up yet. Copy the contents of supabase/migrations/20261201_communities.sql into Supabase SQL Editor."; return; }
    rows = data || []; render();
  }

  function render() {
    const q = $("community-search").value.trim().toLowerCase(), box = $("community-list");
    box.replaceChildren();
    rows.filter(c => (c.name+" "+c.description+" "+(c.game_slug||"")).toLowerCase().includes(q)).forEach(c => {
      const b = document.createElement("button"); b.className = "community-card";
      const letter = (c.name||"L").trim().slice(0,1).toUpperCase();
      b.innerHTML = `<span class="community-card-art ${c.is_official?"official":"member"}"><span class="community-card-letter">${esc(letter)}</span><i>${c.is_official?"✦":"#"}</i></span><span class="community-card-copy"><span class="community-badge">${c.is_official?"OFFICIAL GAME HUB":"PLAYER COMMUNITY"}</span><h3>${esc(c.name)}</h3><p>${esc(c.description||"A place for players to connect.")}</p><small>${c.game_slug?"🎮 "+esc(c.game_slug):"Created by a LAVORA player"}</small></span><span class="community-card-arrow" aria-hidden="true">↗</span>`;
      const game = c.is_official && typeof GAMES !== "undefined" ? GAMES.find(g=>g.id===c.game_slug) : null;
      if(game) { const art=b.querySelector(".community-card-art"); const img=gameImg(game); img.className="community-game-art-img"; img.alt=`${game.name} artwork`; img.addEventListener("load",()=>art.classList.add("has-game-art"),{once:true}); art.append(img); }
      b.onclick = () => show(c); box.append(b);
    });
    if (!box.children.length) box.innerHTML = '<div class="community-no-results"><span>⌕</span><h3>No communities found</h3><p>Try another search, or create the space you’re looking for.</p></div>';
  }

  async function show(c) {
    current = c; const list = $("community-list"), d = $("community-detail");
    list.hidden = true; d.hidden = false;
    d.innerHTML = `<div class="community-detail-top"><button class="community-back" id="community-back" type="button">← <span>All communities</span></button><span class="community-badge">${c.is_official?"✦ OFFICIAL GAME HUB":"# PLAYER COMMUNITY"}</span></div><div class="community-cover ${c.is_official?"official":"member"}"><div class="community-cover-mark">${esc((c.name||"L").trim().slice(0,1).toUpperCase())}</div><div><span>${c.game_slug?"GAME COMMUNITY":"LAVORA COMMUNITY"}</span><h2>${esc(c.name)}</h2><p>${esc(c.description||"A place for players to connect and share.")}</p></div><button class="btn btn-outline community-join" id="community-join">Join community</button></div><div class="community-feed-layout"><div class="community-feed-main"><div class="community-feed-title"><div><span class="eyebrow">COMMUNITY FEED</span><h3>Posts & discussions</h3></div><div class="community-sort"><button type="button" data-sort="hot" class="${sortMode==="hot"?"active":""}">🔥 Hot</button><button type="button" data-sort="new" class="${sortMode==="new"?"active":""}">New</button></div></div><form id="community-post-form" class="community-post-form"><div class="community-compose-avatar">${esc((typeof currentProfile!=="undefined"&&currentProfile?.display_name||"Y").slice(0,1).toUpperCase())}</div><div class="community-compose-fields"><input name="title" placeholder="Give your post a title" maxlength="160" required><textarea name="content" placeholder="Share a tip, ask a question, or start a discussion…" maxlength="5000" required><\/textarea><div class="community-compose-footer"><small>Keep it friendly. This is your community.</small><button class="btn btn-primary" type="submit">Post <span>↗</span></button></div></div></form><div id="community-posts" class="community-posts">Loading posts…</div></div><aside class="community-about"><span class="eyebrow">ABOUT THIS COMMUNITY</span><h3>${esc(c.name)}</h3><p>${esc(c.description||"A place for players to connect and share.")}</p><div class="community-about-rule"></div><div class="community-about-meta"><span>${c.is_official?"✦ LAVORA verified":"♧ Member created"}</span><span>🎮 ${esc(c.game_slug||"All games")}</span></div></aside></div>`;
    const coverGame=c.is_official&&typeof GAMES!=="undefined"?GAMES.find(g=>g.id===c.game_slug):null;
    if(coverGame){const cover=d.querySelector(".community-cover"),image=gameImg(coverGame,"banner");image.className="community-game-banner-img";image.alt=`${coverGame.name} banner artwork`;cover.prepend(image);image.addEventListener("load",()=>cover.classList.add("has-game-art"),{once:true});}
    $("community-back").onclick = () => { d.hidden=true; list.hidden=false; };
    const {data:membership} = await db.from("community_members").select("user_id").eq("community_id",c.id).eq("user_id",user()).maybeSingle();
    const join = $("community-join"); join.textContent = membership ? "Joined · Leave" : "＋ Join community"; join.classList.toggle("joined",!!membership);
    join.onclick = async () => { join.disabled=true; const res = membership ? await db.from("community_members").delete().eq("community_id",c.id).eq("user_id",user()) : await db.from("community_members").insert({community_id:c.id,user_id:user()}); if(res.error){join.disabled=false;alert(res.error.message);}else show(c); };
    const postForm = $("community-post-form"); postForm.hidden = !membership;
    postForm.onsubmit = async e => { e.preventDefault(); if(!membership)return; const f=e.currentTarget; const res=await db.from("community_posts").insert({community_id:c.id,author_id:user(),title:f.querySelector('[name="title"]').value.trim(),content:f.querySelector('[name="content"]').value.trim()}); if(res.error)alert(res.error.message);else show(c); };
    d.querySelectorAll("[data-sort]").forEach(b=>b.onclick=()=>{sortMode=b.dataset.sort;d.querySelectorAll("[data-sort]").forEach(x=>x.classList.toggle("active",x===b));loadPosts(c.id);});
    await loadPosts(c.id);
  }

  function authorName(id) { try { return typeof nameFor === "function" ? nameFor(id) : "LAVORA player"; } catch (_) { return "LAVORA player"; } }
  async function loadPosts(communityId) {
    const box=$("community-posts"); if(!box)return; box.innerHTML='<p class="muted">Loading discussions…</p>';
    const {data,error}=await db.from("community_posts").select("id,title,content,created_at,author_id").eq("community_id",communityId).order("created_at",{ascending:false}).limit(50);
    if(error){box.textContent=error.message;return;} if(!data?.length){box.innerHTML='<div class="community-zero-posts"><span>✦</span><h3>It’s quiet in here.</h3><p>Be the first to start a discussion.</p></div>';return;}
    const ids=data.map(p=>p.id);
    const [voteRes, commentRes] = await Promise.all([
      db.from("community_post_votes").select("post_id,user_id,value").in("post_id",ids),
      db.from("community_comments").select("post_id").in("post_id",ids)
    ]);
    if(voteRes.error||commentRes.error){box.textContent=(voteRes.error||commentRes.error).message;return;}
    const votes=voteRes.data||[], comments=commentRes.data||[], score=Object.create(null),mine=Object.create(null),commentCounts=Object.create(null);
    votes.forEach(v=>{score[v.post_id]=(score[v.post_id]||0)+v.value;if(v.user_id===user())mine[v.post_id]=v.value;});
    comments.forEach(c=>commentCounts[c.post_id]=(commentCounts[c.post_id]||0)+1);
    if(sortMode==="hot") data.sort((a,b)=>{const sa=score[a.id]||0,sb=score[b.id]||0;return (sb-Math.log10((Date.now()-new Date(b.created_at).getTime())/3600000+2))-(sa-Math.log10((Date.now()-new Date(a.created_at).getTime())/3600000+2));});
    box.replaceChildren();
    data.forEach(p=>{
      const article=document.createElement("article");article.className="community-post";article.dataset.postId=p.id;
      const date=new Date(p.created_at).toLocaleDateString(undefined,{month:"short",day:"numeric"}),name=authorName(p.author_id),vote=mine[p.id]||0;
      article.innerHTML=`<div class="reddit-vote-rail"><button type="button" class="reddit-vote up ${vote===1?"active":""}" data-vote="1" aria-label="Upvote">▲</button><b>${score[p.id]||0}</b><button type="button" class="reddit-vote down ${vote===-1?"active":""}" data-vote="-1" aria-label="Downvote">▼</button></div><div class="reddit-post-body"><div class="reddit-post-meta"><span class="reddit-author-avatar">${esc(name.slice(0,1).toUpperCase())}</span><b>${esc(name)}</b><span>·</span><time>${esc(date)}</time></div><h3>${esc(p.title)}</h3><p>${esc(p.content)}</p><div class="reddit-post-actions"><button type="button" class="reddit-comment-toggle">▤ <span>${commentCounts[p.id]||0} comments</span></button><span>◉ Community post</span></div><div class="reddit-comments" hidden><div class="reddit-comment-list"></div><form class="reddit-comment-form"><input name="content" maxlength="2000" placeholder="Add a comment…" required><button type="submit" aria-label="Send comment">↗</button></form></div></div>`;
      article.querySelectorAll("[data-vote]").forEach(btn=>btn.onclick=()=>castVote(p.id,Number(btn.dataset.vote),btn));
      article.querySelector(".reddit-comment-toggle").onclick=()=>toggleComments(article,p.id);
      article.querySelector(".reddit-comment-form").onsubmit=e=>sendComment(e,p.id,article);
      box.append(article);
    });
  }

  async function castVote(postId,value,button) {
    if(busy)return;busy=true;const row=button.closest(".community-post"),{data:mine}=await db.from("community_post_votes").select("value").eq("post_id",postId).eq("user_id",user()).maybeSingle();let result;
    if(mine?.value===value)result=await db.from("community_post_votes").delete().eq("post_id",postId).eq("user_id",user());
    else if(mine)result=await db.from("community_post_votes").update({value}).eq("post_id",postId).eq("user_id",user());
    else result=await db.from("community_post_votes").insert({post_id:postId,user_id:user(),value});
    busy=false;if(result.error){alert(result.error.message);return;}await loadPosts(current.id);
  }

  async function toggleComments(article,postId) {
    const panel=article.querySelector(".reddit-comments");panel.hidden=!panel.hidden;if(panel.hidden)return;
    const list=panel.querySelector(".reddit-comment-list");list.innerHTML='<p class="muted">Loading comments…</p>';
    const {data,error}=await db.from("community_comments").select("id,author_id,content,created_at").eq("post_id",postId).order("created_at",{ascending:true}).limit(100);
    if(error){list.textContent=error.message;return;}list.replaceChildren();if(!data?.length){list.innerHTML='<p class="reddit-no-comments">No comments yet. Start the discussion.</p>';return;}
    data.forEach(c=>{const item=document.createElement("div");item.className="reddit-comment";item.innerHTML=`<b>${esc(authorName(c.author_id))}</b><p>${esc(c.content)}</p><time>${esc(new Date(c.created_at).toLocaleDateString(undefined,{month:"short",day:"numeric"}))}</time>`;list.append(item);});
  }

  async function sendComment(e,postId,article) {
    e.preventDefault();const form=e.currentTarget,input=form.querySelector('[name="content"]'),content=input.value.trim();if(!content)return;
    const btn=form.querySelector("button");btn.disabled=true;const {error}=await db.from("community_comments").insert({post_id:postId,author_id:user(),content});btn.disabled=false;
    if(error){alert(error.message);return;}input.value="";await loadPosts(current.id);const refreshed=$(`[data-post-id="${CSS.escape(postId)}"]`);if(refreshed)await toggleComments(refreshed,postId);
  }

  $("community-search")?.addEventListener("input",render);
  const createForm=$("community-create-form");
  $("community-create-open")?.addEventListener("click",()=>{if(!user())return alert("Sign in first.");createForm.hidden=!createForm.hidden;if(!createForm.hidden)createForm.querySelector('[name="name"]').focus();});
  $("community-create-cancel")?.addEventListener("click",()=>{createForm.hidden=true;createForm.reset();});
  createForm?.addEventListener("submit",async e=>{e.preventDefault();const f=e.currentTarget,name=f.querySelector('[name="name"]').value.trim(),description=f.querySelector('[name="description"]').value.trim(),slug=name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"")+"-"+Math.random().toString(36).slice(2,6),submit=f.querySelector('[type="submit"]'),status=$("community-create-status");submit.disabled=true;status.textContent="Creating your community…";const {data,error}=await db.from("communities").insert({name,slug,description,creator_id:user()}).select("*").single();submit.disabled=false;if(error){status.textContent=error.message;status.classList.add("error");return;}await db.from("community_members").insert({community_id:data.id,user_id:user()});status.textContent="";createForm.hidden=true;createForm.reset();rows.push(data);render();show(data);});
  window.lavoraCommunities={open};
})();
