const S = {view:"home", players:[], turn:0, round:1, log:[], sheet:null, uid:1,
  setup:{n:2, seats:[["Player 1","W","crusader"],["Player 2","B","abbot"],["Player 3","R","inquisitor"],["Player 4","G","mendicant"]].map(([name,cols,preset])=>({name,cols,kind:"human",preset,t:null}))},
  browse:{q:"", col:"", type:"", back:"home"},
  online:false, me:0, gid:null, ver:0, user:null, server:null, lobby:null, peek:null, msg:"", sent:"", after:"", busy:false,
  osetup:null};

/* ---------- views ---------- */
function tile(c, o={}){
  const d=DB[c.n||c]; const i=o.inst;
  return `<button class="tile ${frame(d)} ${i&&i.tapped?"tapped":""} ${o.cls||""}" data-act="${o.act||"card"}" data-id="${i?i.id:""}" data-n="${esc(d.n)}" aria-label="${esc(d.n)}">
    <span class="row spread" style="gap:2px;flex-wrap:nowrap;align-items:flex-start"><span class="tn">${esc(d.n)}</span></span>
    <span>${pips(d.c)}</span><span class="tt">${esc(d.t.replace("Legendary ","").replace("Token ",""))}</span>
    <span class="tx">${o.text===false?"":esc(d.x.split("\n")[0]).slice(0,60)}</span>
    ${d.p?`<span class="pt">${i&&i.ctr?ptWith(d.p,i.ctr):d.p}</span>`:""}${i&&i.ctr?`<span class="ctr">${i.ctr>0?"+":""}${i.ctr}/${i.ctr>0?"+":""}${i.ctr}</span>`:""}</button>`;
}
function ptWith(pt,ctr){ const [a,b]=pt.split("/").map(Number); return (a+ctr)+"/"+(b+ctr); }
function fullCard(d){
  const u=artUrl(d);
  return `<div class="card ${frame(d)}"><div class="hd"><span>${esc(d.n)}</span><span>${pips(d.c)}</span></div>
  <div class="art">${u?`<img src="${esc(u)}" alt="" loading="lazy" onerror="this.replaceWith(document.createTextNode('✠'))">`:"✠"}</div>
  <div class="ty"><span>${esc(d.t)}</span><span>${({c:"Common",u:"Uncommon",r:"Rare",m:"Mythic",t:"Token"})[d.r]}</span></div>
  <div class="tx">${rules(d.x)||'<span style="opacity:.6">No rules text.</span>'}</div>
  ${d.p?`<div class="ft"><b>${d.p}</b></div>`:""}</div>`;
}
function vHome(){
  const n=CARDS.filter(c=>!c.tok).length;
  return `<div class="col" style="gap:6px"><h3>A hot-seat card table</h3><h1>Communion of Saints</h1>
  <p class="mute">${n} cards of saints, angels, sacraments and holy places. Two to four seats, each a person or a computer with its own temperament. People share this device and pass it at the end of each turn.</p></div>
  <div class="row"><button class="primary" data-act="go" data-v="setup">New game on this device</button>${S.server?`<button class="primary" data-act="online">Play online</button>`:""}<button data-act="browse">Browse all cards</button></div>
  ${S.server?`<p class="mute">Online, each player uses their own device. Sign in with Google or an emailed link, invite people by email or with a link, and get an email when it is your move.</p>`:""}
  <div class="panel"><h2>How it plays</h2><ul>
  <li>Each player gets a 40-card deck built from the colours they choose, 20 life and seven cards.</li>
  <li>The table moves the cards; the players keep the rules. Tap your lands, play your card, and adjust life yourselves, as at a real table.</li>
  <li>Tap any card to read it and to move, tap or put counters on it.</li>
  <li>Use Attack to fight. The table works out blocks and damage from power, toughness, counters and keywords; all other card text is yours to apply.</li>
  <li>Computer players pay mana, cast what they can, attack and block. They carry out simple effects themselves and leave the subtler text alone.</li>
  <li>Reduce every other player to 0 life to win.</li></ul></div>
  <div class="panel"><h2>The five colours</h2>${Object.keys(COLN).map(k=>`<div class="row" style="flex-wrap:nowrap"><span class="pip ${k}">${k}</span><span><b>${COLN[k]}</b> <span class="mute">${COLTHEME[k]}</span></span></div>`).join("")}</div>`;
}
function vSetup(){
  const st=S.setup;
  return `<div class="row spread"><h1>New game</h1><button data-act="go" data-v="home">Back</button></div>
  <div class="panel"><h2>Players</h2><div class="chips">${[2,3,4].map(n=>`<button class="chip ${st.n===n?"on":""}" data-act="np" data-n="${n}">${n} players</button>`).join("")}</div></div>
  ${st.seats.slice(0,st.n).map((s,i)=>`<div class="panel"><div class="row"><label for="nm${i}" class="mute">Seat ${i+1}</label><input id="nm${i}" data-seat="${i}" value="${esc(s.name)}" maxlength="18" style="flex:1">
  <button class="chip small ${s.kind!=="ai"?"on":""}" data-act="kind" data-seat="${i}" data-k="human">Person</button><button class="chip small ${s.kind==="ai"?"on":""}" data-act="kind" data-seat="${i}" data-k="ai">Computer</button></div>
  ${s.kind==="ai"?`<div class="chips">${Object.entries(PRESETS).map(([k,p])=>`<button class="chip small ${s.preset===k?"on":""}" data-act="preset" data-seat="${i}" data-k="${k}">${p.name}</button>`).join("")}</div>
  <p class="mute">${PRESETS[s.preset].blurb}</p>
  ${TRAITS.map(([k,l,h])=>`<div class="trait"><label for="tr${i}${k}"><b>${l}</b> <span class="mute">${h}</span></label><input type="range" id="tr${i}${k}" min="0" max="100" value="${Math.round((s.t||PRESETS[s.preset].t)[k]*100)}" data-tr="${i}:${k}"></div>`).join("")}`:""}
  <div class="chips">${Object.keys(COLN).map(k=>`<button class="chip ${s.cols.includes(k)?"on":""}" data-act="col" data-seat="${i}" data-k="${k}">${COLN[k]}</button>`).join("")}</div>
  <p class="mute">${[...s.cols].map(k=>COLTHEME[k]).join(" and ")}. Choose one or two colours.</p></div>`).join("")}
  <div class="row"><button class="primary" data-act="start">Deal the cards</button></div>`;
}
function vCurtain(){
  const p=me();
  return `<div class="curtain"><h3>Round ${S.round}</h3><h1>Pass the device to ${esc(p.name)}</h1>
  <p class="mute">Everyone else, look away. ${esc(p.name)}'s hand is shown next.</p>
  <button class="primary" data-act="begin">I am ${esc(p.name)}. Begin my turn</button></div>`;
}
function playerHead(p,pi,mine){
  return `<div class="row spread"><div class="row"><h2>${esc(p.name)}</h2>${p.ai?'<span class="mute">computer</span>':""}${S.online&&!p.ai&&!p.joined?`<span class="mute">${p.open?"open seat":"not joined yet"}</span>`:""}${p.life<=0?'<span class="rub">defeated</span>':""}</div>
  <div class="row" style="flex-wrap:nowrap"><button class="small" data-act="life" data-p="${pi}" data-d="-1" aria-label="Lose 1 life">−</button><span class="life num">${p.life}</span><button class="small" data-act="life" data-p="${pi}" data-d="1" aria-label="Gain 1 life">+</button></div></div>
  <div class="row mute num" style="font-size:16px"><span>Hand ${p.handN??p.hand.length}</span><span>Library ${p.libN??p.lib.length}</span>
  <button class="small" data-act="zone" data-p="${pi}" data-z="gy">Graveyard ${p.gy.length}</button><button class="small" data-act="zone" data-p="${pi}" data-z="ex">Exile ${p.ex.length}</button></div>`;
}
function field(p){
  const lands=p.bf.filter(c=>isType(DB[c.n],"Land")), rest=p.bf.filter(c=>!isType(DB[c.n],"Land"));
  if(!p.bf.length) return `<p class="mute">Nothing on the battlefield.</p>`;
  return (rest.length?`<div class="strip">${rest.map(c=>tile(c,{inst:c})).join("")}</div>`:"")+(lands.length?`<div class="strip">${lands.map(c=>tile(c,{inst:c,text:false})).join("")}</div>`:"");
}
function vGame(){
  const pi=S.online?S.me:S.turn, p=S.players[pi], tp=me(), myTurn=!S.online||S.turn===S.me;
  const others=S.players.map((o,i)=>i===pi?"":`<div class="panel ${o.life<=0?"dead":""}">${playerHead(o,i)}${field(o)}</div>`).join("");
  return `<div class="row spread"><h3>Round ${S.round} · ${myTurn?(S.online?"your":esc(tp.name)+"'s"):esc(tp.name)+"'s"} turn</h3><div class="row"><button class="small" data-act="browse">Cards</button><button class="small" data-act="showlog">Log</button>${S.online?`<button class="small" data-act="share">Invite</button><button class="small" data-act="leave">My games</button>`:`<button class="small danger" data-act="quit">Quit</button>`}</div></div>
  ${S.online&&S.pend&&S.pend.ai===S.me?`<div class="panel"><p>Waiting for ${esc(S.players[S.pend.di].name)} to choose blockers.</p></div>`:""}
  ${S.online&&S.pend&&S.pend.di===S.me&&(!S.sheet||S.sheet.kind!=="block")?`<div class="panel"><p>${esc(S.players[S.pend.ai].name)} is attacking you.</p><button class="primary" data-act="openblock">Choose blockers</button></div>`:""}
  ${S.online?`<div class="panel"><div class="zonehd"><h3>Latest</h3><button class="small" data-act="showlog">Whole log</button></div><div class="log">${S.log.slice(0,5).map(l=>`<span>${esc(l)}</span>`).join("")}</div></div>`:""}
  ${alive().length<=1?`<div class="panel"><h2>${esc((alive()[0]||p).name)} wins</h2><button class="primary" data-act="end">See the result</button></div>`:""}
  ${others}
  <div class="panel you">${playerHead(p,pi,true)}<div class="zonehd"><h3>Your battlefield</h3><button class="small" data-act="untap">Untap all</button></div>${field(p)}</div>
  <div class="col"><div class="zonehd"><h3>Your hand</h3><span class="mute">Tap a card to play it</span></div>
  ${p.hand.length?`<div class="strip">${p.hand.map(c=>tile(c,{inst:c})).join("")}</div>`:`<p class="mute">Your hand is empty.</p>`}</div>
  ${myTurn?`<div class="bar"><button data-act="draw">Draw</button><button data-act="attack">Attack</button><button data-act="tokens">Token</button><button data-act="library">Library</button><button data-act="mull">Mulligan</button><button class="primary" data-act="end">End turn</button></div>`
   :`<div class="bar"><span class="mute waitnote">${S.players[pi].life<=0?"You are out of this game.":`Waiting for ${esc(tp.name)}`}</span><button data-act="tokens">Token</button><button data-act="library">Library</button></div>`}`;
}
function vAi(){
  const p=me(), over=alive().length<=1;
  return `<div class="row spread"><h3>Round ${S.round} · computer's turn</h3><div class="row"><button class="small" data-act="browse">Cards</button><button class="small" data-act="showlog">Log</button><button class="small danger" data-act="quit">Quit</button></div></div>
  <div class="panel you"><h2>${esc(p.name)}</h2><p class="mute">${esc(PRESETS[p.ai.preset].blurb)}</p><div class="log">${S.turnLog.map(l=>`<span>${esc(l)}</span>`).join("")}</div></div>
  ${S.players.map((o,i)=>`<div class="panel ${o.life<=0?"dead":""}">${playerHead(o,i)}${field(o)}</div>`).join("")}
  <div class="bar"><button class="primary" data-act="aicont">${over?"See the result":"Continue"}</button></div>`;
}
function vOver(){
  const w=alive()[0];
  return `<div class="curtain"><h3>After ${S.round} ${S.round===1?"round":"rounds"}</h3><h1>${w?esc(w.name)+" wins":"No one is left standing"}</h1>
  <div class="row">${S.online?`<button class="primary" data-act="leave">Back to my games</button>`:`<button class="primary" data-act="go" data-v="setup">New game</button>`}<button data-act="showlog">Read the log</button></div></div>`;
}
function vBrowse(){
  const b=S.browse; const q=b.q.toLowerCase();
  const list=CARDS.filter(c=>(!q||(c.n+" "+c.t+" "+c.x).toLowerCase().includes(q)) && (!b.col||(b.col==="M"?c.k.length>1:b.col==="N"?c.k==="":c.k===b.col)) && (!b.type||(b.type==="Token"?c.tok:(!c.tok&&isType(c,b.type)))));
  return `<div class="row spread"><h1>All cards</h1><button data-act="go" data-v="${b.back}">Back</button></div>
  <div class="row"><input id="q" type="search" placeholder="Search name, type or rules" value="${esc(b.q)}" style="flex:1" aria-label="Search cards">
  <select id="ty" aria-label="Card type">${["","Creature","Instant","Sorcery","Enchantment","Artifact","Land","Token"].map(t=>`<option value="${t}" ${b.type===t?"selected":""}>${t||"Every type"}</option>`).join("")}</select></div>
  <div class="chips">${[["","All"],["W","White"],["U","Blue"],["B","Black"],["R","Red"],["G","Green"],["M","Gold"],["N","Colourless"]].map(([k,l])=>`<button class="chip small ${b.col===k?"on":""}" data-act="bcol" data-k="${k}">${l}</button>`).join("")}</div>
  <p class="mute num" id="count">${list.length} of ${CARDS.length} shown</p>
  <div class="wrapgrid" id="grid">${list.map(c=>tile(c,{act:"view"})).join("")}</div>`;
}

/* ---------- sheets ---------- */
function sheetCard(id){
  const f=find(id); if(!f) return ""; const d=DB[f.c.n], c=f.c, own=S.players[f.pi], mine=f.pi===(S.online?S.me:S.turn);
  const A=(act,label,cls="",extra="")=>`<button class="${cls}" data-act="${act}" data-id="${id}" ${extra}>${label}</button>`;
  let acts=[];
  if(f.z==="hand"){
    const spell=isType(d,"Instant")||isType(d,"Sorcery");
    acts.push(spell?A("mv","Cast, then to graveyard","primary",'data-z="gy"'):A("mv",isType(d,"Land")?"Play land":"Play to battlefield","primary",'data-z="bf"'));
    if(spell) acts.push(A("mv","Put on battlefield","",'data-z="bf"'));
    acts.push(A("mv","Discard","",'data-z="gy"'),A("mv","Exile","",'data-z="ex"'),A("mv","Top of library","",'data-z="lib"'),A("mv","Bottom of library","",'data-z="lib" data-b="1"'));
  } else if(f.z==="bf"){
    acts.push(A("tap",c.tapped?"Untap":"Tap","primary"),A("ctr","Add +1/+1 counter","",'data-d="1"'),A("ctr","Add −1/−1 counter","",'data-d="-1"'));
    (d.rel||[]).forEach(t=>acts.push(`<button data-act="mk" data-n="${esc(t)}" data-p="${f.pi}">Create ${esc(t)}</button>`));
    acts.push(A("mv","To graveyard","",'data-z="gy"'),A("mv","Exile","",'data-z="ex"'),A("mv","Return to hand","",'data-z="hand"'),A("mv","Top of library","",'data-z="lib"'));
    if(!mine) acts.push(A("ctl","Take control","",`data-p="${S.online?S.me:S.turn}"`));
    else if(c.owner!==f.pi) acts.push(A("ctl","Give back to owner","",`data-p="${c.owner}"`));
  } else {
    acts.push(A("mv","Return to hand","primary",'data-z="hand"'),A("mv","Put on battlefield","",'data-z="bf"'));
    if(f.z!=="gy") acts.push(A("mv","To graveyard","",'data-z="gy"'));
    if(f.z!=="ex") acts.push(A("mv","Exile","",'data-z="ex"'));
    acts.push(A("mv","Top of library","",'data-z="lib"'),A("mv","Bottom of library","",'data-z="lib" data-b="1"'));
  }
  return `<div class="row spread"><h3>${esc(own.name)} · ${ZN[f.z].replace("the ","")}${c.ctr?` · ${c.ctr>0?"+":""}${c.ctr} counters`:""}</h3><button class="small" data-act="close">Close</button></div>${fullCard(d)}<div class="acts">${acts.join("")}</div>`;
}
function sheetView(n){ return `<div class="row spread"><h3>Card</h3><button class="small" data-act="close">Close</button></div>${fullCard(DB[n])}`; }
function sheetZone(pi,z){ const p=S.players[pi]; return `<div class="row spread"><h2>${esc(p.name)}'s ${z==="gy"?"graveyard":"exile"}</h2><button class="small" data-act="close">Close</button></div>${p[z].length?`<div class="wrapgrid">${p[z].map(c=>tile(c,{inst:c})).join("")}</div>`:`<p class="mute">Empty.</p>`}`; }
function sheetTokens(){ return `<div class="row spread"><h2>Create a token</h2><button class="small" data-act="close">Close</button></div><div class="wrapgrid">${CARDS.filter(c=>c.tok).map(c=>tile(c,{act:"mk"})).join("")}</div>`; }
function sheetLibrary(){
  const p=S.online?S.players[S.me]:me(); const L=S.sheet, lib=S.online?(S.peek||[]):p.lib;
  let body="";
  if(L.mode==="top") body=`<h3>Top ${Math.min(3,lib.length)} cards, top first</h3><div class="wrapgrid">${lib.slice(0,3).map(c=>tile(c,{inst:c})).join("")}</div>`;
  if(L.mode==="search") body=`<h3>Whole library. It is shuffled when you close this.</h3><div class="wrapgrid">${[...lib].sort((a,b)=>a.n.localeCompare(b.n)).map(c=>tile(c,{inst:c})).join("")}</div>`;
  return `<div class="row spread"><h2>Your library · ${p.libN??p.lib.length}</h2><button class="small" data-act="closelib">Close</button></div>
  <div class="acts"><button data-act="lib" data-m="top">Look at top three</button><button data-act="lib" data-m="search">Search library</button><button data-act="shuf">Shuffle</button></div>${body}`;
}
function sheetAttack(){
  const sh=S.sheet, p=me(), opp=foes(S.turn); if(!opp.includes(sh.di)) sh.di=opp[0];
  const can=p.bf.filter(canAttack);
  return `<div class="row spread"><h2>Declare attackers</h2><button class="small" data-act="close">Cancel</button></div>
  ${opp.length>1?`<div class="chips">${opp.map(i=>`<button class="chip ${sh.di===i?"on":""}" data-act="atkdef" data-p="${i}">Attack ${esc(S.players[i].name)}</button>`).join("")}</div>`:opp.length?`<p class="mute">Attacking ${esc(S.players[opp[0]].name)}.</p>`:""}
  ${can.length&&opp.length?`<div class="wrapgrid">${can.map(c=>tile(c,{inst:c,act:"atksel",cls:sh.sel.includes(c.id)?"sel":""})).join("")}</div><p class="mute">Tap each creature that attacks. A creature that arrived this turn cannot attack unless it has haste.</p>`:`<p class="mute">You have no creature able to attack.</p>`}
  <div class="acts"><button class="primary" data-act="atkgo" ${sh.sel.length?"":"disabled"}>Attack with ${sh.sel.length}</button></div>`;
}
function sheetBlock(){
  const pd=S.pend; if(!pd) return ""; const A=S.players[pd.ai], D=S.players[pd.di], mine=D.bf.filter(c=>isCre(c)&&!c.tapped);
  return `${!S.online&&S.players.filter(p=>!p.ai).length>1?`<h3>Pass the device to ${esc(D.name)}</h3>`:""}<h2>${esc(A.name)} attacks ${esc(D.name)}</h2>
  <p class="mute">Choose a blocker for each attacker, or let it through. A creature can block one attacker.</p>
  ${pd.att.map(id=>{ const a=find(id).c, opts=mine.filter(b=>canBlock(b,a));
    return `<div class="panel inner"><div class="row spread"><b>${esc(a.n)} ${pw(a)}/${tf(a)}</b><span class="mute">${[...kws(DB[a.n])].join(", ")}</span></div>
    <select data-att="${id}" id="bl${id}" aria-label="Blocker for ${esc(a.n)}"><option value="">No block</option>${opts.map(b=>`<option value="${b.id}" ${pd.blocks[id]==b.id?"selected":""}>${esc(b.n)} ${pw(b)}/${tf(b)}</option>`).join("")}</select></div>`; }).join("")}
  <div class="acts"><button class="primary" data-act="blockgo">Resolve combat</button></div>`;
}
function sheetReport(){ return `<h2>Combat</h2><div class="log">${S.sheet.lines.map(l=>`<span>${esc(l)}</span>`).join("")}</div><div class="acts"><button class="primary" data-act="close">${esc(S.sheet.label||"Close")}</button></div>`; }
function sheetLog(){ return `<div class="row spread"><h2>Game log</h2><button class="small" data-act="close">Close</button></div><div class="log">${S.log.map(l=>`<span>${esc(l)}</span>`).join("")}</div>`; }
function sheetConfirm(){ return `<h2>${esc(S.sheet.title)}</h2><p class="mute">${esc(S.sheet.text)}</p><div class="acts"><button class="danger" data-act="${S.sheet.yes}">${esc(S.sheet.label)}</button><button data-act="close">Cancel</button></div>`; }

/* ---------- online: sign-in, games list, setup, joining ---------- */
function vSignin(){
  return `<div class="row spread"><h1>Sign in to play online</h1><button data-act="go" data-v="home">Back</button></div>
  ${S.server&&S.server.google?`<div class="panel"><h2>With Google</h2><div id="gbtn" style="min-height:44px"></div></div>`:""}
  <div class="panel"><h2>With an emailed link</h2>${S.sent?`<p>A sign-in link is on its way to <b>${esc(S.sent)}</b>. Open it on this device within 15 minutes.</p><button class="small" data-act="resend">Use another address</button>`
   :`<form id="emailform" class="row"><input id="em" type="email" required placeholder="you@example.com" autocomplete="email" style="flex:1" aria-label="Email address"><button class="primary" type="submit">Email me a link</button></form>`}</div>
  <p class="mute">Your email address is your account. It is used to sign you in, to give you the seats you are invited to, and for game notices, which you can switch off.</p>`;
}
const ago=t=>{ const m=Math.round((Date.now()-t)/6e4); return m<1?"just now":m<60?m+" min ago":m<1440?Math.round(m/60)+" h ago":Math.round(m/1440)+" days ago"; };
function vLobby(){
  const L=S.lobby;
  return `<div class="row spread"><h1>My games</h1><button data-act="go" data-v="home">Back</button></div>
  <div class="panel"><div class="row spread"><span>Signed in as <b>${esc(S.user.email)}</b></span><button class="small" data-act="logout">Sign out</button></div>
  <label class="row" for="notify"><input type="checkbox" id="notify" ${S.user.notify?"checked":""}> Email me when it is my turn or I am attacked</label></div>
  <div class="row"><button class="primary" data-act="onew">New online game</button><button data-act="lobbyref">Refresh</button></div>
  ${!L?`<p class="mute">Loading your games…</p>`:L.length?`<div class="col">${L.map(g=>`<button class="panel gamecard" data-act="ogame" data-id="${esc(g.id)}"><span class="row spread"><b>${esc(g.players.join(", "))}</b><span class="pill ${g.mine?"hot":g.over?"done":""}">${esc(g.status)}</span></span><span class="mute">Round ${g.round} · ${ago(g.updated)}</span></button>`).join("")}</div>`
   :`<p class="mute">No games yet. Start one and invite people by email or with its link.</p>`}`;
}
function newOSetup(){
  const nm=S.user.name||S.user.email.split("@")[0];
  return {n:2, seats:[{kind:"you",name:nm,cols:"W",email:"",preset:"crusader",t:null},{kind:"human",name:"",cols:"B",email:"",preset:"abbot",t:null},{kind:"ai",name:PRESETS.inquisitor.name,cols:"R",email:"",preset:"inquisitor",t:null},{kind:"ai",name:PRESETS.mendicant.name,cols:"G",email:"",preset:"mendicant",t:null}]};
}
function vOSetup(){
  const st=S.osetup;
  return `<div class="row spread"><h1>New online game</h1><button data-act="go" data-v="lobby">Back</button></div>
  <div class="panel"><h2>Players</h2><div class="chips">${[2,3,4].map(n=>`<button class="chip ${st.n===n?"on":""}" data-act="onp" data-n="${n}">${n} players</button>`).join("")}</div></div>
  ${st.seats.slice(0,st.n).map((s,i)=>`<div class="panel"><div class="row"><label for="on${i}" class="mute">${i===0?"You":"Seat "+(i+1)}</label><input id="on${i}" data-oname="${i}" value="${esc(s.name)}" maxlength="18" placeholder="${i===0?"Your name":s.kind==="ai"?"Name":"Name (optional)"}" style="flex:1">
  ${i===0?"":`<button class="chip small ${s.kind==="human"?"on":""}" data-act="okind" data-seat="${i}" data-k="human">Person</button><button class="chip small ${s.kind==="ai"?"on":""}" data-act="okind" data-seat="${i}" data-k="ai">Computer</button>`}</div>
  ${s.kind==="human"&&i>0?`<input type="email" id="oe${i}" data-oemail="${i}" value="${esc(s.email)}" placeholder="Their email address, or leave empty for an open seat" aria-label="Email for seat ${i+1}"><p class="mute">${s.email?"They get an email invitation and take the seat by signing in with this address.":"An open seat goes to the first person who opens the game's link and signs in."}</p>`:""}
  ${s.kind==="ai"?`<div class="chips">${Object.entries(PRESETS).map(([k,p])=>`<button class="chip small ${s.preset===k?"on":""}" data-act="opreset" data-seat="${i}" data-k="${k}">${p.name}</button>`).join("")}</div><p class="mute">${PRESETS[s.preset].blurb}</p>
  ${TRAITS.map(([k,l,h])=>`<div class="trait"><label for="otr${i}${k}"><b>${l}</b> <span class="mute">${h}</span></label><input type="range" id="otr${i}${k}" min="0" max="100" value="${Math.round((s.t||PRESETS[s.preset].t)[k]*100)}" data-otr="${i}:${k}"></div>`).join("")}`:""}
  <div class="chips">${Object.keys(COLN).map(k=>`<button class="chip ${s.cols.includes(k)?"on":""}" data-act="ocol" data-seat="${i}" data-k="${k}">${COLN[k]}</button>`).join("")}</div>
  <p class="mute">${[...s.cols].map(k=>COLTHEME[k]).join(" and ")}. Choose one or two colours.</p></div>`).join("")}
  <div class="row"><button class="primary" data-act="ocreate" ${S.busy?"disabled":""}>Deal the cards</button></div>`;
}
function vJoin(){
  const J=S.join;
  return `<div class="row spread"><h1>Join a game</h1><button data-act="leave">My games</button></div>
  <div class="panel"><p>At this table: ${esc(J.players.join(", "))}.</p>
  ${J.over?`<p class="mute">This game is over.</p>`:J.open.length?`<div class="acts">${J.open.map(o=>`<button class="primary" data-act="takeseat" data-seat="${o.seat}">Take the seat of ${esc(o.name)} (${[...o.cols].map(k=>COLN[k]).join(" and ")})</button>`).join("")}</div>`
   :J.invited?`<p class="mute">The free seats are kept for people invited by email. Sign in with the address your invitation went to.</p>`:`<p class="mute">Every seat at this table is taken.</p>`}</div>`;
}
function sheetShare(){ const u=S.link||(location.origin+location.pathname+"#game-"+S.gid);
  return `<div class="row spread"><h2>Invite people</h2><button class="small" data-act="close">Close</button></div>
  <p>Send this link to the people at the table. Invited people sign in with the address you gave; anyone else with the link can take an open seat.</p>
  <input id="sharelink" readonly value="${esc(u)}" aria-label="Game link"><div class="acts"><button class="primary" data-act="copylink">Copy link</button></div>${S.sheet.copied?`<p class="mute">Copied.</p>`:""}`; }
function sheetLeave(){ return `<h2>Leave the table?</h2><p class="mute">The game waits for you. You can come back from My games at any time.</p>
  <div class="acts"><button class="primary" data-act="tolobby">Back to my games</button><button class="danger" data-act="concede">Concede this game</button><button data-act="close">Stay</button></div>`; }

async function api(path, body){
  const o = body===undefined ? {credentials:"same-origin"} : {method:"POST", credentials:"same-origin", headers:{"content-type":"application/json","x-cos":"1"}, body:JSON.stringify(body)};
  const r = await fetch(path, o); let j = {}; try{ j = await r.json(); }catch(_){}
  if(!r.ok) throw Object.assign(new Error(j.err || `The server answered ${r.status}.`), {status:r.status, data:j});
  return j;
}
function flash(m){ S.msg=m; render(); }
function applyView(v){
  const old=S.pend;
  Object.assign(S,{online:true, gid:v.id, me:v.me, ver:v.ver, players:v.players, turn:v.turn, round:v.round, log:v.log, first:v.first, pend:v.pend, link:v.link});
  if(S.pend && old && old.ai===S.pend.ai && old.di===S.pend.di && String(old.att)===String(S.pend.att)) S.pend.blocks=old.blocks||{};
  if(alive().length<=1){ S.view = S.view==="browse"?"browse":"over"; if(S.sheet && !["report","log"].includes(S.sheet.kind)) S.sheet=null; return; }
  if(S.view!=="browse") S.view="game";
  if(S.pend && S.pend.di===S.me){ if(!S.sheet || S.sheet.kind!=="report") S.sheet = S.sheet && S.sheet.kind==="block" ? S.sheet : {kind:"block"}; }
  else if(S.sheet && S.sheet.kind==="block") S.sheet=null;
  if(S.sheet && S.sheet.kind==="card" && !find(S.sheet.id)) S.sheet=null;
}
let ES=null;
function listen(id){ if(ES) ES.close(); ES=new EventSource(`/api/games/${id}/events`); ES.onmessage=e=>{ if(S.gid===id && +e.data!==S.ver) refresh(); }; }
async function refresh(){ if(!S.gid||!S.online) return; try{ const v=await api(`/api/games/${S.gid}`); if(v.join) return; applyView(v); render(); }catch(e){ if(e.status===401){ S.user=null; S.view="signin"; render(); } } }
document.addEventListener("visibilitychange", ()=>{ if(document.visibilityState==="visible") refresh(); });
function leaveGame(){ if(ES){ ES.close(); ES=null; } Object.assign(S,{online:false, gid:null, players:[], pend:null, peek:null, sheet:null, log:[]}); history.replaceState(null,"",location.pathname+location.search); }
async function openGame(id){
  if(!S.user){ S.after="#game-"+id; S.view="signin"; return render(); }
  try{ const v=await api(`/api/games/${id}`);
    if(v.join){ leaveGame(); S.join=v; S.view="join"; return render(); }
    S.sheet=null; S.peek=null; applyView(v); render(); listen(id);
  }catch(e){ leaveGame(); S.view="lobby"; loadLobby(); flash(e.message); }
}
async function loadLobby(){ try{ S.lobby=(await api("/api/games")).games; }catch(e){ if(e.status===401){ S.user=null; S.view="signin"; } else S.msg=e.message; } render(); }
function goOnline(){ if(!S.user){ S.view="signin"; return render(); } S.view="lobby"; S.lobby=null; render(); loadLobby(); }
async function act(body, after){
  if(S.busy) return; S.busy=true;
  try{ const r=await api(`/api/games/${S.gid}/act`, body); applyView(r.view); if(after) after(r); }
  catch(e){ S.msg=e.message; if(e.status===401){ S.user=null; S.view="signin"; } else refresh(); }
  finally{ S.busy=false; render(); }
}
function onlineClick(a,d){
  const ret=S.sheet&&S.sheet.ret;
  switch(a){
    case "life": act({a:"life",p:+d.p,d:+d.d}); return true;
    case "draw": act({a:"draw"}); return true;
    case "untap": act({a:"untap"}); return true;
    case "mullyes": S.sheet=null; act({a:"mull"}); return true;
    case "end": if(alive().length<=1){ S.view="over"; render(); return true; } act({a:"end"}); return true;
    case "mv": { const id=+d.id; act({a:"mv",id,z:d.z,b:d.b?1:0}, ()=>{ if(S.peek) S.peek=S.peek.filter(c=>c.id!==id); S.sheet=ret||null; }); return true; }
    case "tap": S.sheet=null; act({a:"tap",id:+d.id}); return true;
    case "ctr": act({a:"ctr",id:+d.id,d:+d.d}); return true;
    case "ctl": S.sheet=null; act({a:"ctl",id:+d.id}); return true;
    case "mk": S.sheet=null; act({a:"mk",n:d.n,p:d.p!==undefined?+d.p:S.me}); return true;
    case "lib": act({a:"peek",m:d.m}, r=>{ S.peek=r.peek.cards; S.sheet={kind:"library",mode:r.peek.mode}; }); return true;
    case "shuf": S.peek=null; act({a:"shuf"}, ()=>{ S.sheet={kind:"library",mode:""}; }); return true;
    case "closelib": { const srch=S.sheet&&S.sheet.mode==="search"; S.peek=null; S.sheet=null; if(srch) act({a:"shuf"}); else render(); return true; }
    case "atkgo": { const sh=S.sheet; if(!sh.sel.length) return true; act({a:"attack",di:sh.di,ids:sh.sel}, r=>{ S.sheet=r.lines?{kind:"report",lines:r.lines}:null; }); return true; }
    case "blockgo": act({a:"block",blocks:S.pend?S.pend.blocks:{}}, r=>{ S.sheet=r.lines?{kind:"report",lines:r.lines}:null; }); return true;
    case "concede": S.sheet=null; act({a:"concede"}); return true;
    case "openblock": S.sheet={kind:"block"}; render(); return true;
    case "share": S.sheet={kind:"share"}; render(); return true;
    case "copylink": { const u=document.getElementById("sharelink").value; try{ navigator.clipboard.writeText(u).then(()=>{ S.sheet.copied=true; render(); },()=>{ document.getElementById("sharelink").select(); }); }catch(_){ document.getElementById("sharelink").select(); } return true; }
    case "leave": S.sheet={kind:"leave"}; render(); return true;
    case "tolobby": leaveGame(); goOnline(); return true;
    case "begin": case "aicont": case "quit": case "quityes": return true;
  }
  return false;
}
async function lobbyClick(a,d){
  switch(a){
    case "online": goOnline(); return true;
    case "resend": S.sent=""; render(); return true;
    case "logout": try{ await api("/api/auth/logout",{}); }catch(_){} S.user=null; S.lobby=null; S.view="home"; render(); return true;
    case "lobbyref": S.lobby=null; render(); loadLobby(); return true;
    case "ogame": location.hash="game-"+d.id; return true;
    case "onew": S.osetup=newOSetup(); S.view="osetup"; render(); return true;
    case "onp": S.osetup.n=+d.n; render(); return true;
    case "okind": { const s=S.osetup.seats[+d.seat]; s.kind=d.k; if(d.k==="ai"&&!s.name) s.name=PRESETS[s.preset].name; else if(d.k==="human"&&Object.values(PRESETS).some(p=>p.name===s.name)) s.name=""; render(); return true; }
    case "opreset": { const s=S.osetup.seats[+d.seat]; if(!s.name||Object.values(PRESETS).some(p=>p.name===s.name)) s.name=PRESETS[d.k].name; s.preset=d.k; s.t={...PRESETS[d.k].t}; render(); return true; }
    case "ocol": { const s=S.osetup.seats[+d.seat]; if(s.cols.includes(d.k)){ if(s.cols.length>1) s.cols=s.cols.replace(d.k,""); } else s.cols=(s.cols.length>=2?s.cols.slice(1):s.cols)+d.k; s.cols=[..."WUBRG"].filter(k=>s.cols.includes(k)).join(""); render(); return true; }
    case "ocreate": { if(S.busy) return true; S.busy=true; render();
      try{ const st=S.osetup, r=await api("/api/games",{seats:st.seats.slice(0,st.n).map(s=>({kind:s.kind,name:s.name,email:s.kind==="human"?s.email:"",cols:s.cols,preset:s.preset,t:s.t}))});
        S.busy=false; history.replaceState(null,"","#game-"+r.id); applyView(r.view); listen(r.id);
        S.sheet = st.seats.slice(1,st.n).some(s=>s.kind==="human") ? {kind:"share"} : null; render();
      }catch(e){ S.busy=false; flash(e.message); } return true; }
    case "takeseat": try{ const v=await api(`/api/games/${S.join.id}/join`,{seat:+d.seat}); applyView(v); listen(S.join.id); S.join=null; render(); }catch(e){ flash(e.message); } return true;
    case "dismiss": S.msg=""; render(); return true;
  }
  return false;
}
let gsiLoaded=false;
function mountGoogle(){
  const el=document.getElementById("gbtn"); if(!el||el.dataset.done) return; el.dataset.done="1";
  const go=()=>{ try{ google.accounts.id.initialize({client_id:S.server.google, callback:r=>signInGoogle(r.credential)}); google.accounts.id.renderButton(el,{theme:"filled_black",size:"large",text:"signin_with",shape:"pill"}); }catch(e){ el.textContent="Google sign-in could not start."; } };
  if(gsiLoaded) return go();
  const sc=document.createElement("script"); sc.src="https://accounts.google.com/gsi/client"; sc.async=true; sc.onload=()=>{ gsiLoaded=true; go(); }; sc.onerror=()=>{ el.textContent="Google sign-in could not load."; }; document.head.appendChild(sc);
}
async function signInGoogle(cred){ try{ S.user=(await api("/api/auth/google",{credential:cred})).user; afterSignIn(); }catch(e){ flash(e.message); } }
function afterSignIn(){ const nx=S.after; S.after=""; S.sent=""; if(nx){ if(location.hash==="#"+nx.slice(1)) route(); else location.hash=nx.slice(1); } else goOnline(); }
async function route(){
  if(!S.server) return;
  const h=location.hash.slice(1);
  if(h.startsWith("signin-")){ const tok=h.slice(7); history.replaceState(null,"",location.pathname+location.search);
    try{ const r=await api("/api/auth/email/verify",{token:tok}); S.user=r.user; S.after=r.next||""; afterSignIn(); }catch(e){ S.view="signin"; flash(e.message); } return; }
  if(h.startsWith("game-")) return openGame(h.slice(5));
  if(h==="my-games") return goOnline();
}

function render(){
  const v={home:vHome,setup:vSetup,curtain:vCurtain,game:vGame,browse:vBrowse,ai:vAi,over:vOver,signin:vSignin,lobby:vLobby,osetup:vOSetup,join:vJoin}[S.view]||vHome;
  document.getElementById("app").innerHTML=(S.msg?`<div class="panel toast" role="alert"><span>${esc(S.msg)}</span><button class="small" data-act="dismiss">OK</button></div>`:"")+v();
  if(S.view==="signin" && S.server && S.server.google) mountGoogle();
  const sh=S.sheet, el=document.getElementById("sheet");
  if(!sh){ el.innerHTML=""; return; }
  const inner={card:()=>sheetCard(sh.id),view:()=>sheetView(sh.n),zone:()=>sheetZone(sh.p,sh.z),tokens:sheetTokens,library:sheetLibrary,log:sheetLog,confirm:sheetConfirm,attack:sheetAttack,block:sheetBlock,report:sheetReport,share:sheetShare,leave:sheetLeave}[sh.kind]();
  if(!inner){ S.sheet=null; el.innerHTML=""; return; }
  el.innerHTML=`<div class="sheetbg ${sh.solid?"solid":""}" data-act="bg"><div class="sheet" role="dialog" aria-modal="true">${inner}</div></div>`;
}

/* ---------- events ---------- */
document.addEventListener("click", e=>{
  const t=e.target.closest("[data-act]"); if(!t) return;
  const a=t.dataset.act, d=t.dataset;
  if(a!=="bg" && a!=="dismiss" && S.msg){ S.msg=""; }
  if(S.online && a!=="bg" && onlineClick(a,d)) return;
  if(["online","resend","logout","lobbyref","ogame","onew","onp","okind","opreset","ocol","ocreate","takeseat","dismiss"].includes(a)){ lobbyClick(a,d); return; }
  if(a==="bg" && S.online && S.sheet && S.sheet.kind==="library"){ if(e.target!==t) return; onlineClick("closelib",d); return; }
  if(a==="bg"){ if(e.target!==t || S.sheet.kind==="block") return; if(S.sheet&&S.sheet.kind==="library"&&S.sheet.mode==="search"){ shuffle(me().lib); log(`${me().name} shuffles.`);} S.sheet=null; return render(); }
  switch(a){
    case "go": if(d.v==="lobby"){ goOnline(); return; } S.view=d.v; S.sheet=null; break;
    case "browse": S.browse.back = S.view==="browse" ? S.browse.back : S.view; S.view="browse"; S.sheet=null; break;
    case "np": S.setup.n=+d.n; break;
    case "col": { const s=S.setup.seats[+d.seat]; if(s.cols.includes(d.k)){ if(s.cols.length>1) s.cols=s.cols.replace(d.k,""); } else s.cols=(s.cols.length>=2?s.cols.slice(1):s.cols)+d.k; s.cols=[..."WUBRG"].filter(k=>s.cols.includes(k)).join(""); break; }
    case "start": return startGame();
    case "begin": return beginTurn();
    case "end": return endTurn();
    case "life": life(+d.p,+d.d); break;
    case "draw": draw(S.turn,1); break;
    case "untap": me().bf.forEach(c=>c.tapped=false); log(`${me().name} untaps everything.`); break;
    case "mull": S.sheet={kind:"confirm",title:"Mulligan?",text:"Your hand is shuffled into your library and you draw seven new cards.",yes:"mullyes",label:"Shuffle and redraw"}; break;
    case "mullyes": { const p=me(); p.lib.push(...p.hand); p.hand=[]; shuffle(p.lib); draw(S.turn,7,true); log(`${p.name} takes a mulligan.`); S.sheet=null; break; }
    case "quit": S.sheet={kind:"confirm",title:"Quit this game?",text:"The game is not saved.",yes:"quityes",label:"Quit to the title page"}; break;
    case "quityes": S.sheet=null; S.view="home"; break;
    case "card": if(d.id) S.sheet={kind:"card",id:+d.id,ret:S.sheet&&S.sheet.kind!=="card"?S.sheet:null}; break;
    case "view": S.sheet={kind:"view",n:d.n}; break;
    case "zone": S.sheet={kind:"zone",p:+d.p,z:d.z}; break;
    case "tokens": S.sheet={kind:"tokens"}; break;
    case "mk": token(d.n, d.p!==undefined?+d.p:S.turn); S.sheet=null; break;
    case "library": S.sheet={kind:"library",mode:""}; break;
    case "lib": S.sheet={kind:"library",mode:d.m}; if(d.m==="top") log(`${me().name} looks at the top of the library.`); else log(`${me().name} searches the library.`); break;
    case "shuf": shuffle(me().lib); log(`${me().name} shuffles.`); S.sheet={kind:"library",mode:""}; break;
    case "closelib": if(S.sheet.mode==="search"){ shuffle(me().lib); log(`${me().name} shuffles.`);} S.sheet=null; break;
    case "showlog": S.sheet={kind:"log"}; break;
    case "close": S.sheet = S.sheet&&S.sheet.ret ? S.sheet.ret : null; break;
    case "tap": { const f=find(+d.id); f.c.tapped=!f.c.tapped; log(`${me().name} ${f.c.tapped?"taps":"untaps"} ${f.c.n}.`); S.sheet=null; break; }
    case "ctr": { const f=find(+d.id); f.c.ctr+=+d.d; log(`${f.c.n} gets a ${+d.d>0?"+1/+1":"−1/−1"} counter.`); break; }
    case "mv": { const ret=S.sheet&&S.sheet.ret; move(+d.id,d.z,{bottom:!!d.b}); S.sheet=ret||null; break; }
    case "ctl": { const f=find(+d.id); S.players[f.pi].bf.splice(f.i,1); S.players[+d.p].bf.push(f.c); log(`${S.players[+d.p].name} takes control of ${f.c.n}.`); S.sheet=null; break; }
    case "bcol": S.browse.col=d.k; break;
    case "kind": { const s=S.setup.seats[+d.seat], isPreset=Object.values(PRESETS).some(p=>p.name===s.name); s.kind=d.k;
      if(d.k==="ai"){ s.t={...PRESETS[s.preset].t}; if(/^Player \d$/.test(s.name)||isPreset) s.name=PRESETS[s.preset].name; }
      else if(isPreset) s.name="Player "+(+d.seat+1); break; }
    case "preset": { const s=S.setup.seats[+d.seat]; if(Object.values(PRESETS).some(p=>p.name===s.name)) s.name=PRESETS[d.k].name; s.preset=d.k; s.t={...PRESETS[d.k].t}; break; }
    case "aicont": return nextTurn();
    case "attack": S.sheet={kind:"attack",di:null,sel:[]}; break;
    case "atkdef": S.sheet.di=+d.p; break;
    case "atksel": { const sel=S.sheet.sel, id=+d.id, i=sel.indexOf(id); if(i>=0) sel.splice(i,1); else sel.push(id); break; }
    case "atkgo": { const sh=S.sheet; if(!sh.sel.length) break; const att=sh.sel.map(id=>find(id).c), D=S.players[sh.di];
      log(`${me().name} attacks ${D.name} with ${att.map(c=>c.n).join(", ")}.`);
      if(D.ai) S.sheet={kind:"report",lines:resolveCombat(S.turn,sh.di,aiBlocks(sh.di,att))};
      else { S.pend={ai:S.turn,di:sh.di,att:sh.sel.slice(),blocks:{}}; S.sheet={kind:"block",solid:true}; }
      break; }
    case "blockgo": { const pd=S.pend, used=new Set();
      const pairs=pd.att.map(id=>{ const a=find(id).c; let b=null; const bid=pd.blocks[id]; if(bid&&!used.has(+bid)){ const f=find(+bid); if(f&&f.z==="bf"&&f.pi===pd.di){ b=f.c; used.add(+bid); } } return {a,b}; });
      const lines=resolveCombat(pd.ai,pd.di,pairs), byAI=!!S.players[pd.ai].ai; S.pend=null;
      S.sheet={kind:"report",lines,solid:!byAI,label:byAI?"Close":"Hand the device back to "+S.players[S.turn].name};
      if(byAI) return aiEnd(); break; }
  }
  render();
});
document.addEventListener("input", e=>{
  const t=e.target;
  if(t.dataset.seat!==undefined && t.tagName==="INPUT"){ S.setup.seats[+t.dataset.seat].name=t.value; return; }
  if(t.dataset.tr){ const [i,k]=t.dataset.tr.split(":"); const s=S.setup.seats[+i]; if(!s.t) s.t={...PRESETS[s.preset].t}; s.t[k]=+t.value/100; return; }
  if(t.dataset.att){ if(S.pend) S.pend.blocks[t.dataset.att]=t.value; return; }
  if(t.dataset.oname!==undefined){ S.osetup.seats[+t.dataset.oname].name=t.value; return; }
  if(t.dataset.oemail!==undefined){ S.osetup.seats[+t.dataset.oemail].email=t.value.trim(); return; }
  if(t.dataset.otr){ const [i,k]=t.dataset.otr.split(":"); const s=S.osetup.seats[+i]; if(!s.t) s.t={...PRESETS[s.preset].t}; s.t[k]=+t.value/100; return; }
  if(t.id==="notify"){ const v=t.checked; api("/api/me",{notify:v}).then(r=>{ S.user=r.user; }).catch(er=>flash(er.message)); return; }
  if(t.id==="q"||t.id==="ty"){ if(t.id==="q") S.browse.q=t.value; else S.browse.type=t.value; const pos=t.selectionStart; render(); if(t.id==="q"){ const q=document.getElementById("q"); q.focus(); try{ q.setSelectionRange(pos,pos); }catch(_){} } }
});
document.addEventListener("change", e=>{ const t=e.target; if(t.dataset.oemail!==undefined) render(); });
document.addEventListener("submit", async e=>{
  if(e.target.id!=="emailform") return; e.preventDefault();
  const em=document.getElementById("em").value.trim(); if(!em) return;
  try{ await api("/api/auth/email",{email:em,next:S.after||""}); S.sent=em; render(); }catch(er){ flash(er.message); }
});
document.addEventListener("keydown", e=>{ if(e.key==="Escape" && S.sheet && S.sheet.kind!=="block"){ S.sheet=null; render(); } });
render();
(async()=>{
  try{ S.server=await api("/api/config"); }catch(_){ S.server=null; }
  if(!S.server) return;
  try{ S.user=(await api("/api/me")).user; }catch(_){ S.user=null; }
  render(); route(); window.addEventListener("hashchange", route);
})();
