const DB = Object.fromEntries(CARDS.map(c => [c.n, c]));
const BASIC = {W:"Plains", U:"Island", B:"Swamp", R:"Mountain", G:"Forest"};
const COLN = {W:"White", U:"Blue", B:"Black", R:"Red", G:"Green"};
const COLTHEME = {W:"martyrs and clergy", U:"Doctors of the Church", B:"penitents and the Last Things", R:"the zealous and missionaries", G:"hermits and Franciscans"};

/* ---------- helpers ---------- */
const esc = s => String(s).replace(/[&<>"']/g, m => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[m]));
function shuffle(a){ for(let i=a.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [a[i],a[j]]=[a[j],a[i]]; } return a; }
function frame(c){ if(/Land/.test(c.t.split("—")[0])) return "fL"; if(c.k.length>1) return "fM"; return "f"+(c.k||"N"); }
function pips(cost){ if(!cost) return ""; const parts = cost.match(/\d+|[WUBRGC]/g)||[]; return '<span class="pips">'+parts.map(p=>`<span class="pip ${/[WUBRG]/.test(p)?p:""}">${p}</span>`).join("")+"</span>"; }
function rules(x){ return esc(x).replace(/\{([^}]+)\}/g,(m,p)=> p==="T" ? '<span class="pip" title="tap">↻</span>' : `<span class="pip ${/^[WUBRG]$/.test(p)?p:""}">${p}</span>`); }
function artUrl(c){ return c.a ? "https://commons.wikimedia.org/wiki/Special:FilePath/"+encodeURIComponent(c.a.replace(/ /g,"_"))+"?width=420" : ""; }
function isType(c,t){ return c.t.split("—")[0].includes(t); }
function log(msg){ (S.turnLog||(S.turnLog=[])).push(msg); S.log.unshift(`R${S.round} · ${msg}`); if(S.log.length>80) S.log.pop(); }
function me(){ return S.players[S.turn]; }
function actor(){ return S.actor!=null && S.players[S.actor] ? S.players[S.actor] : me(); }

/* ---------- decks ---------- */
function buildDeck(cols){
  const ok = c => !c.tok && !isType(c,"Land") && (c.k==="" ? c.v<=3 : [...c.k].every(x=>cols.includes(x)));
  const pool = CARDS.filter(ok);
  const cre = shuffle(pool.filter(c=>isType(c,"Creature")));
  const oth = shuffle(pool.filter(c=>!isType(c,"Creature")));
  const pick = []; let big=0, art=0;
  for(const c of cre){ if(pick.length>=15) break; if(c.v>=5){ if(big>=3) continue; big++; } pick.push(c); }
  let n=0; for(const c of oth){ if(n>=8) break; if(c.k===""){ if(art>=3) continue; art++; } pick.push(c); n++; }
  for(const c of [...cre,...oth]){ if(pick.length>=23) break; if(!pick.includes(c)) pick.push(c); }
  const lands = [];
  if(cols.length===2){
    const dual = CARDS.find(c=>isType(c,"Land") && c.x.includes("{"+cols[0]+"}") && c.x.includes("{"+cols[1]+"}"));
    if(dual) lands.push(dual.n, dual.n);
    const rest = 17-lands.length;
    for(let i=0;i<rest;i++) lands.push(BASIC[cols[i%2]]);
  } else { for(let i=0;i<17;i++) lands.push(BASIC[cols[0]]); }
  return shuffle([...pick.map(c=>c.n), ...lands]);
}
function inst(name, owner, tok){ return {id:S.uid++, n:name, owner, tapped:false, ctr:0, tok:!!tok, sick:false}; }

/* ---------- game actions ---------- */
function startGame(){
  S.players = S.setup.seats.slice(0,S.setup.n).map((s,i)=>({name:s.name.trim()||("Player "+(i+1)), cols:s.cols, life:20, lib:[], hand:[], bf:[], gy:[], ex:[], lastHit:null,
    ai: s.kind==="ai" ? {preset:s.preset, t:{...(s.t||PRESETS[s.preset].t)}} : null}));
  S.players.forEach((p,i)=>{ const same=S.players.slice(0,i).filter(q=>q.name===p.name||q.name.startsWith(p.name+" ")).length; if(same) p.name+=" "+["II","III","IV"][same-1]; });
  S.players.forEach((p,i)=>{ p.lib = buildDeck(p.cols).map(n=>inst(n,i)); draw(i,7,true); });
  S.turn=0; S.round=1; S.log=[]; S.first=true; S.pend=null;
  log("Game begins. Each player has 20 life and seven cards.");
  enterTurn();
}
function draw(pi,n,quiet){ const p=S.players[pi]; let d=0; for(let i=0;i<n;i++){ const c=p.lib.shift(); if(!c) break; p.hand.push(c); d++; } if(!quiet) log(`${p.name} draws ${d===1?"a card":d+" cards"}${d<n?" (library is empty)":""}.`); return d; }
function enterTurn(){
  S.sheet=null; S.turnLog=[];
  if(alive().length<=1){ S.view="over"; return render(); }
  if(me().ai) return runAI();
  if(!S.online && S.players.filter(p=>!p.ai).length>1){ S.view="curtain"; return render(); }
  beginTurn();
}
function upkeep(){
  const p=me(); p.bf.forEach(c=>{ c.tapped=false; c.sick=false; });
  if(S.first){ S.first=false; log(`${p.name} takes the first turn (no draw).`); }
  else { log(`${p.name} begins the turn and untaps.`); draw(S.turn,1); }
}
function beginTurn(){ upkeep(); S.view="game"; render(); }
function nextTurn(){
  let t=S.turn; for(let i=0;i<S.players.length;i++){ t=(t+1)%S.players.length; if(t===0) S.round++; if(S.players[t].life>0) break; }
  S.turn=t; enterTurn();
}
function endTurn(){ log(`${me().name} ends the turn.`); nextTurn(); }
function find(id){ for(let pi=0;pi<S.players.length;pi++){ const p=S.players[pi]; for(const z of ["hand","bf","gy","ex","lib"]){ const i=p[z].findIndex(c=>c.id===id); if(i>=0) return {pi,z,i,c:p[z][i]}; } }
  if(S.peek){ const i=S.peek.findIndex(c=>c.id===id); if(i>=0) return {pi:S.me,z:"lib",i,c:S.peek[i],peeked:true}; }
  return null; }
const ZN = {hand:"hand", bf:"the battlefield", gy:"the graveyard", ex:"exile", lib:"the library"};
function move(id, toZone, opt={}){
  const f=find(id); if(!f) return; const c=f.c; S.players[f.pi][f.z].splice(f.i,1);
  const dest = toZone==="bf" ? (opt.to ?? f.pi) : c.owner;
  if(c.tok && toZone!=="bf"){ if(!opt.quiet) log(`${c.n} token leaves play.`); return; }
  if(toZone!=="bf"){ c.tapped=false; c.ctr=0; } else if(f.z!=="bf") c.sick=true;
  if(toZone==="lib" && !opt.bottom) S.players[dest].lib.unshift(c); else S.players[dest][toZone].push(c);
  const hidden = (f.z==="hand"||f.z==="lib") && (toZone==="lib"||toZone==="hand");
  if(!opt.quiet) log(`${actor().name}: ${hidden?"a card":c.n} → ${S.players[dest].name}'s ${toZone==="lib"?(opt.bottom?"library bottom":"library top"):ZN[toZone].replace("the ","")}.`);
}
function token(name, pi){ const c=inst(name,pi,true); c.sick=true; S.players[pi].bf.push(c); log(`${S.players[pi].name} creates ${name}.`); }
function life(pi,d){ const p=S.players[pi]; p.life+=d; log(`${p.name} ${d>0?"gains":"loses"} ${Math.abs(d)} life (${p.life}).`); if(p.life<=0) log(`${p.name} is defeated.`); }

/* ---------- combat and computer players ---------- */
const PRESETS = {
  crusader:{name:"The Crusader", blurb:"Attacks early and often, and seldom holds anyone back.", t:{zeal:.9,prud:.15,amb:.35,wrath:.3}},
  abbot:{name:"The Abbot", blurb:"Builds a wall and strikes only when it is safe.", t:{zeal:.25,prud:.9,amb:.65,wrath:.1}},
  inquisitor:{name:"The Inquisitor", blurb:"Remembers who struck it and goes after them.", t:{zeal:.55,prud:.5,amb:.5,wrath:.95}},
  mendicant:{name:"The Mendicant", blurb:"Spends every coin on cheap cards and swarms.", t:{zeal:.65,prud:.35,amb:.05,wrath:.2}},
  scholar:{name:"The Scholar", blurb:"Saves its mana for the greatest card in hand.", t:{zeal:.4,prud:.6,amb:.95,wrath:.2}}
};
const TRAITS = [["zeal","Zeal","how readily it attacks"],["prud","Prudence","how many blockers it keeps home"],["amb","Ambition","dearest card first, or many cheap ones"],["wrath","Wrath","turns on whoever last attacked it"]];
const KW = ["flying","first strike","vigilance","lifelink","deathtouch","trample","haste","defender","reach","menace","hexproof","flash","indestructible","islandwalk"];
function kws(d){ if(d._k) return d._k; const s=new Set(); for(const line of d.x.split("\n")){ const parts=line.toLowerCase().split(/,\s*/).map(p=>p.trim()); if(parts.every(p=>KW.includes(p))) parts.forEach(p=>s.add(p)); } return d._k=s; }
const has = (c,k) => kws(DB[c.n]).has(k);
const isCre = c => isType(DB[c.n],"Creature");
const pw = c => Math.max(0, +DB[c.n].p.split("/")[0] + c.ctr);
const tf = c => +DB[c.n].p.split("/")[1] + c.ctr;
const val = c => isCre(c) ? pw(c)+tf(c)+DB[c.n].v*0.5 : DB[c.n].v+1;
const alive = () => S.players.filter(p=>p.life>0);
const foes = pi => S.players.map((_,i)=>i).filter(i=>i!==pi && S.players[i].life>0);
function canAttack(c){ return isCre(c) && !c.tapped && pw(c)>0 && !has(c,"defender") && (!c.sick || has(c,"haste")); }
function canBlock(b,a){ return isCre(b) && !b.tapped && (!has(a,"flying") || has(b,"flying") || has(b,"reach")); }
function kill(c){ move(c.id,"gy",{quiet:true}); }

function resolveCombat(ai, di, pairs){
  const A=S.players[ai], D=S.players[di], rep=[]; let toPlayer=0, gainA=0, gainD=0; const dead=[];
  D.lastHit=ai;
  for(const {a,b} of pairs){
    if(!has(a,"vigilance")) a.tapped=true;
    if(!b){ const n=pw(a); toPlayer+=n; if(has(a,"lifelink")) gainA+=n; rep.push(`${a.n} is not blocked and deals ${n} to ${D.name}.`); continue; }
    let da=0, db=0, dtA=false, dtB=false;
    const strikeA=()=>{ const p=pw(a); if(p<=0) return; let toB=p; if(has(a,"trample")){ const need=has(a,"deathtouch")?1:Math.max(0,tf(b)-db); toB=Math.min(p,need); toPlayer+=p-toB; } db+=toB; if(has(a,"deathtouch")&&toB>0) dtB=true; if(has(a,"lifelink")) gainA+=p; };
    const strikeB=()=>{ const p=pw(b); if(p<=0) return; da+=p; if(has(b,"deathtouch")) dtA=true; if(has(b,"lifelink")) gainD+=p; };
    const deadA=()=>!has(a,"indestructible") && (da>=tf(a) || (dtA&&da>0));
    const deadB=()=>!has(b,"indestructible") && (db>=tf(b) || (dtB&&db>0));
    const fa=has(a,"first strike"), fb=has(b,"first strike");
    if(fa&&!fb){ strikeA(); if(!deadB()) strikeB(); }
    else if(fb&&!fa){ strikeB(); if(!deadA()) strikeA(); }
    else { strikeA(); strikeB(); }
    const xa=deadA(), xb=deadB();
    rep.push(`${a.n} (${pw(a)}/${tf(a)}) is blocked by ${b.n} (${pw(b)}/${tf(b)}): ${xa&&xb?"both die":xa?a.n+" dies":xb?b.n+" dies":"neither dies"}.`);
    if(xa) dead.push(a); if(xb) dead.push(b);
  }
  rep.forEach(r=>log(r));
  dead.forEach(kill);
  if(toPlayer>0) life(di,-toPlayer);
  if(gainA>0) life(ai,gainA);
  if(gainD>0) life(di,gainD);
  if(toPlayer>0) rep.push(`${D.name} takes ${toPlayer} and is at ${D.life}.`);
  if(D.life<=0) rep.push(`${D.name} is defeated.`);
  return rep;
}

function aiBlocks(di, attackers){
  const D=S.players[di], t=D.ai.t, avail=D.bf.filter(c=>isCre(c)&&!c.tapped);
  const pairs=attackers.map(a=>({a,b:null}));
  const dies=(b,a)=>!has(b,"indestructible") && (pw(a)>=tf(b) || (has(a,"deathtouch")&&pw(a)>0));
  const kills=(b,a)=>!has(a,"indestructible") && (pw(b)>=tf(a) || (has(b,"deathtouch")&&pw(b)>0)) && !(has(a,"first strike")&&!has(b,"first strike")&&dies(b,a));
  const take=(pr,b)=>{ pr.b=b; avail.splice(avail.indexOf(b),1); };
  for(const pr of [...pairs].sort((x,y)=>pw(y.a)-pw(x.a))){
    const c=avail.filter(b=>canBlock(b,pr.a)).sort((x,y)=>val(x)-val(y));
    let pick=c.find(b=>kills(b,pr.a)&&!dies(b,pr.a));
    if(!pick && t.prud>0.3) pick=c.find(b=>!dies(b,pr.a));
    if(!pick && t.prud>0.5) pick=c.find(b=>kills(b,pr.a)&&val(b)<=val(pr.a));
    if(pick) take(pr,pick);
  }
  const incoming=()=>pairs.filter(x=>!x.b).reduce((s,x)=>s+pw(x.a),0);
  while(incoming()>=D.life && avail.length){
    const pr=pairs.filter(x=>!x.b && avail.some(b=>canBlock(b,x.a))).sort((x,y)=>pw(y.a)-pw(x.a))[0]; if(!pr) break;
    take(pr, avail.filter(b=>canBlock(b,pr.a)).sort((x,y)=>val(x)-val(y))[0]);
  }
  return pairs;
}

function pickFoe(pi){
  const P=S.players[pi], t=P.ai.t;
  return foes(pi).map(i=>({i, s:(20-S.players[i].life)*(0.3+t.zeal) + (P.lastHit===i ? t.wrath*25 : 0) - S.players[i].bf.filter(isCre).length*(1-t.zeal) + Math.random()*4})).sort((a,b)=>b.s-a.s)[0]?.i;
}
function aiAttack(pi){
  const P=S.players[pi], t=P.ai.t, di=pickFoe(pi); if(di===undefined) return null;
  const D=S.players[di], can=P.bf.filter(canAttack); if(!can.length) return null;
  const blockers=D.bf.filter(c=>isCre(c)&&!c.tapped);
  const through=can.map(pw).sort((a,b)=>b-a).slice(blockers.length).reduce((s,n)=>s+n,0);
  const allIn = through>=D.life;
  const threat=foes(pi).reduce((s,i)=>s+S.players[i].bf.filter(isCre).reduce((q,c)=>q+pw(c),0),0);
  const hold=Math.round(t.prud*Math.min(can.length, threat>=P.life ? can.length : Math.ceil(threat/3)));
  const stay=new Set(can.filter(c=>!has(c,"vigilance")).sort((a,b)=>tf(b)-tf(a)).slice(0,hold));
  const att=can.filter(c=>{ if(allIn) return true; if(stay.has(c)) return false;
    const safe=!blockers.some(b=>canBlock(b,c) && (pw(b)>=tf(c) || has(b,"deathtouch")));
    return safe || Math.random()<t.zeal*0.8; });
  return att.length ? {di, att} : null;
}

/* lands and payment */
function landCols(c){ const d=DB[c.n]; if(d._lc) return d._lc; const s=new Set(); for(const m of d.x.matchAll(/Add ([^.]*)\./g)) for(const k of m[1].matchAll(/\{([WUBRGC])\}/g)) s.add(k[1]); if(!s.size) s.add("C"); return d._lc=s; }
function payPlan(P,cost){
  const free=P.bf.filter(c=>isType(DB[c.n],"Land")&&!c.tapped).sort((a,b)=>landCols(a).size-landCols(b).size);
  let generic=0; const use=[];
  for(const p of (cost.match(/\d+|[WUBRG]/g)||[])){
    if(/\d/.test(p)){ generic+=+p; continue; }
    const i=free.findIndex(l=>landCols(l).has(p)); if(i<0) return null; use.push(free.splice(i,1)[0]);
  }
  if(free.length<generic) return null;
  return use.concat(free.slice(0,generic));
}

/* the handful of card effects the computer knows how to carry out */
const NUM={a:1,an:1,one:1,two:2,three:3};
function clause(d){ if(isType(d,"Instant")||isType(d,"Sorcery")) return d.x; const m=d.x.match(/When [^\n]*? enters the battlefield, ([^\n]*)/); return m?m[1]:""; }
function enemyCreatures(pi, f, targeted=true){ const out=[]; for(const i of foes(pi)) for(const c of S.players[i].bf) if(isCre(c) && (!targeted||!has(c,"hexproof")) && (!f||f(c))) out.push(c); return out.sort((a,b)=>val(b)-val(a)); }
function effect(d, pi, run){
  const P=S.players[pi], t=P.ai.t, x=clause(d); if(!x) return 0;
  if(/gets? \+|gain control|counter target|can't block|additional cost|base power|with defender/i.test(x)) return 0;
  let v=0, m; const say=s=>{ if(run) log(s); };
  if(/destroy all creatures/i.test(x)){
    const sum=q=>q.bf.filter(isCre).reduce((s,c)=>s+val(c),0), mine=sum(P), theirs=foes(pi).reduce((s,i)=>s+sum(S.players[i]),0);
    if(theirs-mine>6){ v+=theirs-mine; if(run){ for(const q of S.players) for(const c of [...q.bf]) if(isCre(c)&&!has(c,"indestructible")) kill(c); say("Every creature is destroyed."); } }
  }
  if((m=x.match(/deals (\d+) damage to (any target|target creature)/i))){
    const n=+m[1], tg=enemyCreatures(pi,c=>tf(c)<=n&&!has(c,"indestructible"))[0];
    if(tg){ v+=val(tg)+2; if(run){ const own=find(tg.id).pi; say(`${d.n} deals ${n} damage to ${tg.n}, which dies.`); kill(tg); const m2=x.match(/and (\d+) damage to that creature's controller/); if(m2) life(own,-m2[1]); } }
    else if(m[2].toLowerCase()==="any target"){ const o=pickFoe(pi); if(o!==undefined){ v+=n*(0.4+t.zeal); if(run){ say(`${d.n} deals ${n} damage to ${S.players[o].name}.`); life(o,-n); } } }
  }
  if((m=x.match(/deals (\d+) damage to each creature your opponents control/i))){
    const tg=enemyCreatures(pi,c=>tf(c)<=+m[1]&&!has(c,"indestructible"),false); v+=tg.reduce((s,c)=>s+val(c),0);
    if(run&&tg.length){ say(`${d.n} destroys ${tg.map(c=>c.n).join(", ")}.`); tg.forEach(kill); }
  }
  if((m=x.match(/destroy target ([^.\n]*)/i))){
    const w=m[1].toLowerCase(); let tg;
    if(/artifact|enchantment/.test(w) && !/creature/.test(w)){
      const ok=c=>!isCre(c) && ((/artifact/.test(w)&&isType(DB[c.n],"Artifact")) || (/enchantment/.test(w)&&isType(DB[c.n],"Enchantment"))) && !has(c,"hexproof") && !has(c,"indestructible");
      tg=foes(pi).flatMap(i=>S.players[i].bf.filter(ok)).sort((a,b)=>val(b)-val(a))[0];
    } else tg=enemyCreatures(pi,c=>!has(c,"indestructible") && (!/demon or target black/.test(w) || /Demon/.test(DB[c.n].t) || DB[c.n].k.includes("B")))[0];
    if(tg){ v+=val(tg)+2; if(run){ say(`${d.n} destroys ${tg.n}.`); kill(tg); } }
  }
  if(/return target (creature|nonland permanent) to its owner's hand/i.test(x)){
    const tg=enemyCreatures(pi)[0]; if(tg){ v+=val(tg)*0.6; if(run){ say(`${d.n} returns ${tg.n} to its owner's hand.`); move(tg.id,"hand",{quiet:true}); } }
  }
  if((m=x.match(/target creature gets -(\d+)\/-(\d+)/i))){
    const tg=enemyCreatures(pi,c=>tf(c)<=+m[2]&&!has(c,"indestructible"))[0]; if(tg){ v+=val(tg)+2; if(run){ say(`${d.n} shrinks ${tg.n}, which dies.`); kill(tg); } }
  }
  if((m=x.match(/(target opponent|each player) sacrifices a creature/i))){
    const weakest=i=>S.players[i].bf.filter(isCre).sort((a,b)=>val(a)-val(b))[0];
    const each=/each/i.test(m[1]), o=pickFoe(pi), who=each?[...foes(pi),pi]:(o===undefined?[]:[o]);
    const vic=who.map(i=>({i,c:weakest(i)})).filter(q=>q.c);
    const gain=vic.reduce((s,q)=>s+(q.i===pi?-val(q.c):val(q.c)),0);
    if(gain>0){ v+=gain+1; if(run){ for(const q of vic){ say(`${S.players[q.i].name} sacrifices ${q.c.n}.`); if(/gain life equal to that creature's toughness/.test(x)&&q.i!==pi) life(pi,tf(q.c)); kill(q.c); } } }
  }
  if((m=x.match(/each opponent loses (\d+) life/i))){ v+=+m[1]*foes(pi).length*0.5; if(run) foes(pi).forEach(i=>life(i,-m[1])); }
  if((m=x.match(/you gain (\d+) life/i))){ v+=+m[1]*(P.life<=10?0.6:0.25); if(run) life(pi,+m[1]); }
  if((m=x.match(/draw (a|two|three|\d+) cards?/i))){ const n=NUM[m[1].toLowerCase()]||+m[1]; v+=n*1.6; if(run){ if(/^discard a card/i.test(x)&&P.hand.length){ const w=[...P.hand].sort((a,b)=>DB[b.n].v-DB[a.n].v)[0]; move(w.id,"gy",{quiet:true}); } draw(pi,n); } }
  if(d.rel && d.rel.length && /create/i.test(x)){
    const each=(d.rel.length===1 && /create two/i.test(x))?2:1; v+=2*each*d.rel.length;
    if(run) for(const r of d.rel) for(let i=0;i<each;i++) token(r,pi);
  }
  if((m=x.match(/return (up to two )?target creature cards? [^.]*from your graveyard to your hand/i))){
    const g=P.gy.filter(isCre).sort((a,b)=>val(b)-val(a)).slice(0,m[1]?2:1); v+=g.reduce((s,c)=>s+val(c)*0.5,0);
    if(run) g.forEach(c=>{ say(`${P.name} returns ${c.n} from the graveyard to hand.`); move(c.id,"hand",{quiet:true}); });
  }
  if(/return target creature card from your graveyard to the battlefield/i.test(x)){
    const c=P.gy.filter(isCre).sort((a,b)=>val(b)-val(a))[0]; if(c){ v+=val(c); if(run){ say(`${c.n} returns to the battlefield.`); move(c.id,"bf",{quiet:true}); } }
  }
  if((m=x.match(/search your library for (an?|up to two) ([^,.]*?) cards?\b/i))){
    const w=m[2].toLowerCase();
    const ok=c=>{ const q=DB[c.n]; return w.includes("basic land")?/Basic Land/.test(q.t): w.includes("legendary creature")?(/Legendary/.test(q.t)&&isType(q,"Creature")): q.t.toLowerCase().includes(w); };
    const got=P.lib.filter(ok).sort((a,b)=>DB[b.n].v-DB[a.n].v).slice(0,/two/.test(m[1])?2:1); v+=got.length*1.5;
    if(run){ got.forEach((c,i)=>{ if(i===0&&/onto the battlefield tapped/.test(x)){ move(c.id,"bf",{quiet:true}); c.tapped=true; } else move(c.id,"hand",{quiet:true}); }); if(got.length) say(`${P.name} searches the library and takes ${got.length===1?"a card":"two cards"}.`); shuffle(P.lib); }
  }
  return v;
}

function aiMain(pi){
  const P=S.players[pi], t=P.ai.t;
  const lands=P.hand.filter(c=>isType(DB[c.n],"Land"));
  if(lands.length){
    const have=new Set(); P.bf.forEach(c=>{ if(isType(DB[c.n],"Land")) landCols(c).forEach(k=>have.add(k)); });
    const need=new Set(P.hand.flatMap(c=>[...DB[c.n].k]));
    const slow=l=>/enters the battlefield tapped/.test(DB[l.n].x);
    const pick=lands.find(l=>[...landCols(l)].some(k=>need.has(k)&&!have.has(k))) || lands.find(l=>!slow(l)) || lands[0];
    move(pick.id,"bf",{quiet:true}); if(slow(pick)) pick.tapped=true; log(`${P.name} plays ${pick.n}.`);
  }
  for(let guard=0; guard<12; guard++){
    let best=null;
    for(const c of P.hand){
      const d=DB[c.n]; if(isType(d,"Land")) continue;
      const plan=payPlan(P,d.c); if(!plan) continue;
      const spell=isType(d,"Instant")||isType(d,"Sorcery"); let base;
      if(spell){ base=effect(d,pi,false); if(base<1.5) continue; }
      else if(/Aura/.test(d.t)) continue;
      else if(/Equipment/.test(d.t)) base=0.5;
      else base=(d.p ? +d.p.split("/")[0] + +d.p.split("/")[1] : 2) + d.v*0.5 + effect(d,pi,false);
      const s=t.amb*base + (1-t.amb)*3*base/(d.v+1) + Math.random()*0.3;
      if(!best||s>best.s) best={c,d,plan,s,spell};
    }
    if(!best) break;
    best.plan.forEach(l=>l.tapped=true);
    log(`${P.name} casts ${best.d.n}.`);
    move(best.c.id, best.spell?"gy":"bf", {quiet:true});
    effect(best.d,pi,true);
  }
}
function runAI(){
  const pi=S.turn; S.view="ai"; upkeep(); aiMain(pi);
  const a=aiAttack(pi);
  if(a){
    const D=S.players[a.di];
    log(`${me().name} attacks ${D.name} with ${a.att.map(c=>c.n).join(", ")}.`);
    if(D.ai) resolveCombat(pi,a.di,aiBlocks(a.di,a.att));
    else { S.pend={ai:pi,di:a.di,att:a.att.map(c=>c.id),blocks:{}}; S.sheet={kind:"block"}; return render(); }
  }
  aiEnd();
}
function aiEnd(){
  const P=me();
  while(P.hand.length>7){ const w=[...P.hand].sort((a,b)=>DB[b.n].v-DB[a.n].v)[0]; move(w.id,"gy",{quiet:true}); log(`${P.name} discards a card.`); }
  render();
}

/* ---------- online play: one action from one seat, checked and applied ---------- */
function advance(){ for(let g=0; g<200 && alive().length>1 && !S.pend && me().ai; g++) nextTurn(); }
function settle(){
  if(alive().length<=1){ S.pend=null; return; }
  if(S.pend && (S.players[S.pend.di].life<=0 || S.players[S.pend.ai].life<=0)){ const byAI=!!S.players[S.pend.ai].ai; S.pend=null; if(byAI) aiEnd(); }
  if(me().life<=0 && !S.pend) nextTurn();
  advance();
}
function doAct(pi, a){ S.actor=pi; try{ return doAct_(pi, a||{}); } finally{ S.actor=null; } }
function doAct_(pi, a){
  const P=S.players[pi]; if(!P) return {err:"You have no seat in this game."};
  if(alive().length<=1) return {err:"The game is over."};
  if(P.life<=0) return {err:"You are out of this game."};
  const myTurn=S.turn===pi, f=a.id!=null?find(+a.id):null;
  const onBf=()=>f&&f.z==="bf";
  switch(a.a){
    case "mv":
      if(!f) return {err:"That card is no longer there."};
      if((f.z==="hand"||f.z==="lib") && f.pi!==pi) return {err:"That card is not yours."};
      if(!["hand","bf","gy","ex","lib"].includes(a.z)) return {err:"Unknown zone."};
      move(f.c.id, a.z, {bottom:!!a.b}); break;
    case "tap":
      if(!onBf()) return {err:"Only cards on the battlefield can be tapped."};
      f.c.tapped=!f.c.tapped; log(`${P.name} ${f.c.tapped?"taps":"untaps"} ${f.c.n}.`); break;
    case "ctr": {
      if(!onBf()) return {err:"Counters go on cards on the battlefield."};
      const d=+a.d>0?1:-1; f.c.ctr+=d; log(`${P.name} puts a ${d>0?"+1/+1":"−1/−1"} counter on ${f.c.n}.`); break; }
    case "ctl": {
      if(!onBf()) return {err:"Only cards on the battlefield change hands."};
      let to; if(f.pi!==pi) to=pi; else if(f.c.owner!==pi) to=f.c.owner; else return {err:"You already control it."};
      S.players[f.pi].bf.splice(f.i,1); S.players[to].bf.push(f.c); log(`${S.players[to].name} takes control of ${f.c.n}.`); break; }
    case "mk": {
      const d=DB[a.n]; if(!d||!d.tok) return {err:"Unknown token."};
      const to=Number.isInteger(a.p)&&S.players[a.p]?a.p:pi; token(d.n,to); break; }
    case "life": {
      const d=Math.trunc(+a.d); if(!S.players[a.p]||!d||Math.abs(d)>20) return {err:"Life changes by 1 to 20 at a time."};
      life(a.p,d); break; }
    case "draw": draw(pi,1); break;
    case "untap": P.bf.forEach(c=>c.tapped=false); log(`${P.name} untaps everything.`); break;
    case "mull": P.lib.push(...P.hand); P.hand=[]; shuffle(P.lib); draw(pi,7,true); log(`${P.name} takes a mulligan.`); break;
    case "shuf": shuffle(P.lib); log(`${P.name} shuffles.`); break;
    case "peek": {
      const m=a.m==="search"?"search":"top";
      log(m==="top"?`${P.name} looks at the top of the library.`:`${P.name} searches the library.`);
      const cards=m==="top"?P.lib.slice(0,3):[...P.lib].sort((x,y)=>x.n.localeCompare(y.n));
      return {ok:true, peek:{mode:m, cards:JSON.parse(JSON.stringify(cards))}}; }
    case "end":
      if(!myTurn) return {err:"It is not your turn."};
      if(S.pend) return {err:"Combat is waiting for blockers."};
      endTurn(); break;
    case "attack": {
      if(!myTurn) return {err:"It is not your turn."};
      if(S.pend) return {err:"Combat is already waiting for blockers."};
      const di=+a.di; if(!foes(pi).includes(di)) return {err:"Choose a player to attack."};
      const ids=[...new Set((Array.isArray(a.ids)?a.ids:[]).map(Number))];
      const att=ids.map(id=>find(id)).filter(g=>g&&g.z==="bf"&&g.pi===pi&&canAttack(g.c)).map(g=>g.c);
      if(!att.length||att.length!==ids.length) return {err:"One of those creatures cannot attack."};
      const D=S.players[di]; log(`${P.name} attacks ${D.name} with ${att.map(c=>c.n).join(", ")}.`);
      if(D.ai){ const lines=resolveCombat(pi,di,aiBlocks(di,att)); settle(); return {ok:true, lines}; }
      S.pend={ai:pi,di,att:ids,blocks:{}}; break; }
    case "block": {
      const pd=S.pend; if(!pd||pd.di!==pi) return {err:"No attack is waiting on you."};
      const bl=(a.blocks&&typeof a.blocks==="object")?a.blocks:{}, used=new Set();
      const pairs=pd.att.map(id=>{ const fa=find(id); if(!fa||fa.z!=="bf") return null; let b=null; const bid=+bl[id];
        if(bid&&!used.has(bid)){ const g=find(bid); if(g&&g.z==="bf"&&g.pi===pi&&canBlock(g.c,fa.c)){ b=g.c; used.add(bid); } }
        return {a:fa.c,b}; }).filter(Boolean);
      const byAI=!!S.players[pd.ai].ai; S.pend=null;
      const lines=resolveCombat(pd.ai,pd.di,pairs); if(byAI) aiEnd(); settle(); return {ok:true, lines}; }
    case "concede": P.life=0; log(`${P.name} concedes.`); break;
    default: return {err:"Unknown action."};
  }
  settle(); return {ok:true};
}
