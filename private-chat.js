/* LAVORA Private Chat — one-to-one messaging, separate from Public Chat.
   Requires the SQL migration in supabase/migrations/20261130_private_chat.sql. */
(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  let activeConversation = null, activePeer = null, channel = null, searchTimer = null, opening = false;
  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const initials = p => (p?.display_name || p?.username || "L").trim().slice(0,1).toUpperCase();
  const label = p => p?.display_name || p?.username || "LAVORA Member";
  const handle = p => p?.username ? "@" + p.username : "";
  const status = (message, type="") => { const n=$("private-status"); if(n){n.textContent=message;n.className="form-message "+type;} };
  const time = value => { try { return new Date(value).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"}); } catch(_){return "";} };
  const me = () => currentUser?.id || null;
  function requireOnline() {
    if (!me()) throw new Error("Please sign in to use private messages.");
    if (!db || localMode) throw new Error("Private messages need an internet connection and your LAVORA Supabase account. Local/offline mode cannot deliver private messages.");
  }
  function avatarMarkup(profile) {
    const url = profile?.avatar_url;
    return url ? `<img src="${esc(url)}" alt="" loading="lazy">` : esc(initials(profile));
  }
  function peerFromConversation(c) { return c.user_one === me() ? c.user_two : c.user_one; }
  async function loadPeerProfiles(ids) {
    const unique=[...new Set(ids.filter(Boolean))];
    if(!unique.length) return {};
    const {data,error}=await db.from("profiles").select("id,username,display_name,avatar_url").in("id",unique);
    if(error) throw error;
    return Object.fromEntries((data||[]).map(p=>[p.id,p]));
  }
  function renderPerson(p, target) {
    const b=document.createElement("button"); b.type="button"; b.className="private-person";
    b.innerHTML=`<span class="private-avatar">${avatarMarkup(p)}</span><span class="private-person-copy"><b>${esc(label(p))}</b><small>${esc(handle(p))}</small></span><span class="private-start">Message</span>`;
    b.addEventListener("click",()=>startWith(p)); target.appendChild(b);
  }
  async function searchMembers(q) {
    const target=$("private-search-results"); if(!target) return;
    target.replaceChildren();
    if(q.trim().length<2){target.innerHTML='<p class="muted private-empty">Enter at least 2 characters to search.</p>';return;}
    try {
      requireOnline();
      const term=q.trim().replace(/[,%()]/g," ");
      const {data,error}=await db.from("profiles").select("id,username,display_name,avatar_url")
        .or(`username.ilike.%${term}%,display_name.ilike.%${term}%`).neq("id",me()).limit(20);
      if(error) throw error;
      if(!data?.length){target.innerHTML='<p class="muted private-empty">No members found.</p>';return;}
      data.forEach(p=>renderPerson(p,target));
    } catch(e){target.innerHTML=`<p class="muted private-empty">${esc(e.message)}</p>`;}
  }
  async function loadConversations() {
    const target=$("private-conversations"); if(!target||!me()) return;
    target.replaceChildren();
    try {
      requireOnline();
      const {data,error}=await db.from("private_conversations").select("id,user_one,user_two,updated_at")
        .or(`user_one.eq.${me()},user_two.eq.${me()}`).order("updated_at",{ascending:false}).limit(100);
      if(error) throw error;
      if(!data?.length){target.innerHTML='<p class="muted private-empty">No private conversations yet. Search for any member above.</p>';return;}
      const peers=await loadPeerProfiles(data.map(peerFromConversation));
      data.forEach(c=>{
        const p=peers[peerFromConversation(c)]||{username:"LAVORA Member"};
        const b=document.createElement("button");b.type="button";b.className="private-person"+(activeConversation?.id===c.id?" selected":"");
        b.innerHTML=`<span class="private-avatar">${avatarMarkup(p)}</span><span class="private-person-copy"><b>${esc(label(p))}</b><small>${esc(handle(p))}</small></span>`;
        b.addEventListener("click",()=>openConversation(c,p));target.appendChild(b);
      });
    }catch(e){target.innerHTML=`<p class="muted private-empty">${esc(e.message)}</p>`;}
  }
  async function startWith(p) {
    try {
      requireOnline();
      const a=me(), b=p.id, user_one=a.localeCompare(b)<0?a:b, user_two=a.localeCompare(b)<0?b:a;
      const {data,error}=await db.from("private_conversations").upsert({user_one,user_two},{onConflict:"user_one,user_two"}).select("id,user_one,user_two,updated_at").single();
      if(error) throw error;
      await loadConversations(); await openConversation(data,p);
    }catch(e){status(e.message,"error");}
  }
  function paintMessage(m) {
    const mine=m.sender_id===me(), row=document.createElement("article");
    row.className="private-bubble-row"+(mine?" mine":""); row.dataset.id=m.id;
    row.innerHTML=`<div class="private-bubble">${esc(m.content).replace(/\n/g,"<br>")}<time>${esc(time(m.created_at))}</time></div>`;
    $("private-messages").appendChild(row);
  }
  async function loadThread() {
    const box=$("private-messages"); if(!box||!activeConversation)return;
    const {data,error}=await db.from("private_messages").select("id,conversation_id,sender_id,content,created_at")
      .eq("conversation_id",activeConversation.id).order("created_at",{ascending:true}).limit(200);
    if(error) throw error;
    box.replaceChildren(); (data||[]).forEach(paintMessage); box.scrollTop=box.scrollHeight;
  }
  async function openConversation(c,p) {
    try {
      requireOnline();
      if(channel){await db.removeChannel(channel);channel=null;}
      activeConversation=c;activePeer=p;
      $("private-shell")?.classList.add("thread-open");
      $("private-thread-empty").hidden=true;$("private-thread-active").hidden=false;
      $("private-peer-avatar").innerHTML=avatarMarkup(p);$("private-peer-name").textContent=label(p);
      $("private-peer-handle").textContent=handle(p);
      status(""); await loadThread();
      channel=db.channel("lavora-private-"+c.id)
        .on("postgres_changes",{event:"INSERT",schema:"public",table:"private_messages",filter:"conversation_id=eq."+c.id},payload=>{
          if(payload.new.sender_id!==me()) paintMessage(payload.new);
          const box=$("private-messages");box.scrollTop=box.scrollHeight;
          loadConversations();
        }).subscribe();
      document.querySelectorAll("#private-conversations .private-person").forEach(x=>x.classList.remove("selected"));
      if(location.hash!=="#private") history.replaceState({page:"private",inApp:true},"","#private");
    }catch(e){status(e.message,"error");}
  }
  async function sendMessage(text) {
    requireOnline();
    if(!activeConversation) throw new Error("Choose a conversation first.");
    const content=text.trim();if(!content)return;
    const {data,error}=await db.from("private_messages").insert({conversation_id:activeConversation.id,sender_id:me(),content})
      .select("id,conversation_id,sender_id,content,created_at").single();
    if(error) throw error;
    paintMessage(data);const box=$("private-messages");box.scrollTop=box.scrollHeight;
    $("private-message-input").value="";loadConversations();
  }
  function open() {
    if(opening)return;opening=true;
    if(!me()){status("Sign in to use private messages.","error");opening=false;return;}
    if(!activeConversation) $("private-shell")?.classList.remove("thread-open");
    loadConversations();
    const q=$("private-user-search");if(q)q.focus();
    if(activeConversation) openConversation(activeConversation,activePeer).finally(()=>opening=false);
    else opening=false;
  }
  function init() {
    $("open-private-chat")?.addEventListener("click",()=>navigateToPage("private"));
    $("private-back-public")?.addEventListener("click",()=>navigateToPage("messages"));
    $("private-thread-back")?.addEventListener("click",()=>{$("private-shell")?.classList.remove("thread-open");if(location.hash!=="#private")history.replaceState({page:"private",inApp:true},"","#private");});
    $("private-user-search")?.addEventListener("input",e=>{clearTimeout(searchTimer);const q=e.target.value;searchTimer=setTimeout(()=>searchMembers(q),250);});
    $("private-message-form")?.addEventListener("submit",async e=>{e.preventDefault();const value=$("private-message-input").value;try{status("Sending…");await sendMessage(value);status("");}catch(err){status(err.message,"error");}});
  }
  init();
  window.lavoraPrivateChat={
    onEnter(){if(me())loadConversations();},
    open,
    onLeave(){if(channel&&db){db.removeChannel(channel);channel=null;}}
  };
})();
