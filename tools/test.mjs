import fs from "fs"; import vm from "vm";
const html=fs.readFileSync(process.argv[2],"utf8");
const js=html.split("<script>")[1].split("</script>")[0];
const els={}; const handlers={};
const document={getElementById:id=>els[id]??(els[id]={innerHTML:"",focus(){},setSelectionRange(){}}),addEventListener:(t,f)=>handlers[t]=f,createTextNode:x=>x};
const test=`
function click(act,d={}){ const t={dataset:{act,...Object.fromEntries(Object.entries(d).map(([k,v])=>[k,String(v)]))}}; t.closest=()=>t; handlers.click({target:t}); }
let fails=0; const ok=(c,m)=>{ if(!c){fails++; if(fails<15) console.log("FAIL",m);} };
const conserve=n=>{ const total=S.players.reduce((s,q)=>s+["lib","hand","bf","gy","ex"].reduce((t,z)=>t+q[z].filter(c=>!c.tok).length,0),0); ok(total===40*n,"conservation "+total); ok(S.players.every((q,qi)=>["lib","hand","gy","ex"].every(z=>q[z].every(c=>c.owner===qi&&!c.tok))),"ownership"); };
function seat(i,kind,preset,cols){ const s=S.setup.seats[i]; s.cols=cols; if(kind==="ai"){ click("kind",{seat:i,k:"ai"}); click("preset",{seat:i,k:preset}); } else click("kind",{seat:i,k:"human"}); }
// 1. humans only, hot seat, with the attack flow and human blocks
S.setup.n=3; [0,1,2].forEach(i=>seat(i,"human","","WUBRG"[i])); click("start"); ok(S.view==="curtain","curtain");
click("begin");
for(let turn=0;turn<60&&S.view!=="over";turn++){
  const p=me(); ok(S.view==="game","game view "+S.view);
  const land=p.hand.find(c=>isType(DB[c.n],"Land")); if(land) click("mv",{id:land.id,z:"bf"});
  for(const c of [...p.hand]){ const d=DB[c.n]; if(isType(d,"Creature")&&payPlan(p,d.c)){ payPlan(p,d.c).forEach(l=>click("tap",{id:l.id})); click("mv",{id:c.id,z:"bf"}); } }
  click("attack"); render(); const can=p.bf.filter(canAttack);
  if(can.length&&foes(S.turn).length){ can.forEach(c=>click("atksel",{id:c.id})); click("atkgo"); ok(S.sheet.kind==="block","block sheet"); render();
    const pd=S.pend; const D=S.players[pd.di]; const bl=D.bf.filter(c=>isCre(c)&&!c.tapped); pd.att.forEach((id,k)=>{ if(bl[k]&&canBlock(bl[k],find(id).c)) handlers.input({target:{dataset:{att:String(id)},value:String(bl[k].id),tagName:"SELECT"}}); });
    click("blockgo"); ok(S.sheet.kind==="report","report"); render(); click("close"); }
  else click("close");
  conserve(3); click("end"); if(S.view==="curtain") click("begin");
}
// 2. one human against computers: no curtain, AI attacks open the block sheet
let blocksSeen=0;
for(let g=0;g<30;g++){
  S.setup.n=3; seat(0,"human","","G"); seat(1,"ai","crusader","R"); seat(2,"ai","abbot","WU"); click("start");
  for(let step=0;step<400&&S.view!=="over";step++){
    render();
    if(S.sheet&&S.sheet.kind==="block"){ blocksSeen++; ok(S.view==="ai","block during ai"); click("blockgo"); ok(S.sheet&&S.sheet.kind==="report","ai report"); click("close"); continue; }
    if(S.view==="ai"){ click("aicont"); continue; }
    if(S.view==="game"){ const p=me(); const land=p.hand.find(c=>isType(DB[c.n],"Land")); if(land) click("mv",{id:land.id,z:"bf"});
      const cre=p.hand.find(c=>isType(DB[c.n],"Creature")&&payPlan(p,DB[c.n].c)); if(cre) click("mv",{id:cre.id,z:"bf"});
      click("attack"); const can=p.bf.filter(canAttack); if(can.length&&foes(S.turn).length){ can.forEach(c=>click("atksel",{id:c.id})); click("atkgo"); ok(S.sheet.kind==="report","human v ai report"); }
      click("close"); conserve(3); click("end"); continue; }
    ok(false,"unexpected view "+S.view); break;
  }
  ok(S.view==="over","game 2 ends "+S.view);
}
console.log("block sheets shown to the human:",blocksSeen);
// 3. computers only: sweep
const keys=Object.keys(PRESETS), wins={}, plays={}; let rounds=0, unfinished=0; const N=1000;
for(let g=0;g<N;g++){
  const pick=[...keys].sort(()=>Math.random()-0.5).slice(0,4); const cols=[..."WUBRG"].sort(()=>Math.random()-0.5);
  S.setup.n=4; pick.forEach((k,i)=>seat(i,"ai",k,cols[i])); click("start");
  let step=0; while(S.view!=="over"&&step++<600) click("aicont");
  if(S.view!=="over"){ unfinished++; continue; }
  conserve(4); rounds+=S.round; pick.forEach(k=>plays[k]=(plays[k]||0)+1); const w=alive()[0]; if(w) wins[w.ai.preset]=(wins[w.ai.preset]||0)+1;
}
console.log("sweep",N,"unfinished",unfinished,"avg rounds",(rounds/(N-unfinished)).toFixed(1));
for(const k of keys) console.log(k,((wins[k]||0)/plays[k]*100).toFixed(0)+"%");
// colour win rates
const cw={},cp={}; for(let g=0;g<600;g++){ const cols=[..."WUBRG"].sort(()=>Math.random()-0.5); S.setup.n=4; cols.slice(0,4).forEach((c,i)=>seat(i,"ai","inquisitor",c)); click("start"); let step=0; while(S.view!=="over"&&step++<600) click("aicont"); if(S.view!=="over") continue; cols.slice(0,4).forEach(c=>cp[c]=(cp[c]||0)+1); const w=alive()[0]; if(w) cw[w.cols]=(cw[w.cols]||0)+1; }
console.log("colour win rate", Object.keys(cp).map(c=>c+" "+((cw[c]||0)/cp[c]*100).toFixed(0)+"%").join(", "));
for(const v of ["home","setup","browse"]){ S.view=v; S.sheet=null; render(); ok(els.app.innerHTML.length>200,"view "+v); }
console.log("fails",fails);
`;
vm.runInNewContext(js+test,{els,handlers,document,console,Math,Object,String,Number,JSON,encodeURIComponent,Set});
