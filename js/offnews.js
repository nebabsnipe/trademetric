/* ===== Offseason News (js/offnews.js) =====
   What the News tab shows in offseason mode: Feed · Following · Moves, a countdown to the next phase of the calendar,
   a Pro impact block on stories about players you follow, and bell alerts for players you follow. It uses the look of
   the TradeMetric Rankings (shared .tm-* styles in css/styles.css): jersey tiles, position|team chips, tier bars for
   days and weeks, and rows that open like a Rankings breakdown. The in-season News (js/news.js:
   big plays, Injuries, Clips, #1/#2 finishes and banners) is not shown in offseason mode.
   Loaded after offseason.js, before app.js. Styles are in the "Offseason News" block at the end of css/styles.css.

   Data:
   - /api/news?off=1&days=30 : moves from the shared outlets (trade, sign, release, retire, coach, inj, susp, contract),
     no rumors, each with every outlet that ran it. The Feed shows the last 14 days, Moves the last 30.
   - NFL_DATA.moves (team to team) and NFL_DATA.txn (signings and releases) from the nightly data update.
   - data/tmhist.json : one TradeMetric Rankings snapshot per day (scripts/tm_snapshot.mjs), for the impact line.
   - /api/take?outlooks= : role outlooks of takes that already exist. The feed never writes a take.

   Verified: a trade, signing or release is only shown once it is backed by a team change in the nightly data or by
   two outlets running it. Every alert has to be verified that way, whatever the kind. */

/* The offseason calendar: [date, the countdown title, the short name of the stretch it starts (shown on the day bars)].
   Dates for 2027 are estimates from past years: update them when the NFL announces them. A null date is skipped. */
var TMN_PHASES=[
  ['2027-01-10','The regular season ends','Season over'],
  ['2027-01-16','The playoffs start','Playoffs'],
  ['2027-02-14','The Super Bowl is','Super Bowl week'],
  ['2027-02-23','The combine starts','Combine'],
  ['2027-03-02','The franchise tag deadline is','Franchise tags'],
  ['2027-03-08','Free agency talks open','Free agency talks'],
  ['2027-03-10','Free agency opens','Free agency'],
  ['2027-04-22','The NFL Draft starts','NFL Draft'],
  ['2027-05-07','Rookie minicamps start','Minicamps'],
  ['2027-07-20','Training camps open','Training camp'],
  ['2027-08-05','The preseason starts','Preseason'],
  ['2027-09-09','The 2027 season kicks off','Kickoff']];
var OFN={f:'feed',pos:'ALL',open:null,data:null,busy:false,hist:null,histBusy:false,outl:{},outlKey:'',outlBusy:false,q:'',idx:null};
var OFN_LS='tm-offnews-v1',OFN_FEED_DAYS=14,OFN_MOVE_DAYS=30,OFN_TOP=300;
var OFN_TABS=[['feed','Feed'],['following','Following'],['moves','Moves']];
/* kind tags: one quiet style; the big moves get a thin left accent (mv = moved, out = gone, bad = injury/suspension) */
var OFN_KIND={trade:['Traded','mv'],team:['New team','mv'],sign:['Signed','mv'],release:['Released','out'],retire:['Retired','out'],
  coach:['Coaching change',''],inj:['Injury','bad'],susp:['Suspended','bad'],contract:['Contract','']};
var OFN_TXN=['trade','team','sign','release','retire','contract'];   /* the Moves tab */
var OFN_PROOF=['trade','sign','release'];                              /* never shown unless verified */
var OFN_SEASON_OVER=/\b(season-ending|out for the (season|year)|torn (acl|achilles)|tears? (his )?(acl|achilles)|ruptured)\b/i;
try{const c=JSON.parse(localStorage.getItem(OFN_LS)||'null');if(c&&c.items&&Date.now()-c.at<12*3600e3)OFN.data={...c,at:c.at-10*60e3}}catch(e){}

/* ---------- the calendar ---------- */
const ofnDay=d=>d?new Date(d+'T00:00:00'):null;
const ofnMd=t=>t.toLocaleDateString('en-US',{month:'short',day:'numeric'});
/* the next phase with a date: {t, n (days away), title} */
function ofnNext(){const t0=new Date();t0.setHours(0,0,0,0);
  for(const [d,l] of TMN_PHASES){const t=ofnDay(d);if(!t||isNaN(t)||t<t0)continue;
    return {t,n:Math.round((t-t0)/864e5),title:l.replace(/^The /,'').replace(/ is$/,'')}}
  return null}
/* the stretch of the calendar a moment falls in ('' before the first phase) */
function ofnPhaseAt(at){let nm='';for(const [d,,n] of TMN_PHASES){const t=ofnDay(d);if(!t||isNaN(t))continue;if(t.getTime()<=at)nm=n}return nm}
/* day bars: TODAY, YESTERDAY, MON · NOV 30 */
function ofnDayLabel(at){const d=new Date(at),ds=d.toDateString();if(ds===new Date().toDateString())return 'Today';
  if(ds===new Date(Date.now()-864e5).toDateString())return 'Yesterday';return d.toLocaleDateString('en-US',{weekday:'short'})+' · '+ofnMd(d)}
/* the Monday of the week a moment falls in, for the Moves tab's week bars */
function ofnWeek(at){const d=new Date(at);d.setHours(0,0,0,0);d.setDate(d.getDate()-((d.getDay()+6)%7));return ofnMd(d)}

/* ---------- loading ---------- */
/* at most one try a minute, so a failed load can't turn into a loop (the alerts and the page both ask for it) */
async function ofnLoad(){if(OFN.busy||(OFN.data&&Date.now()-OFN.data.at<10*60e3)||Date.now()-(OFN.tried||0)<60e3)return;OFN.busy=true;OFN.tried=Date.now();
  try{const r=await fetch('/api/news?off=1&days='+OFN_MOVE_DAYS+'&b='+Math.floor(Date.now()/600000));const j=r.ok?await r.json():null;
    if(j&&Array.isArray(j.items)){OFN.data={at:Date.now(),items:j.items};OFN.idx=null;try{localStorage.setItem(OFN_LS,JSON.stringify(OFN.data))}catch(e){}}}catch(e){}
  OFN.busy=false;ofnRepaint();if(typeof renderAlerts==='function')renderAlerts()}
async function ofnLoadHist(){if(OFN.hist||OFN.histBusy)return;OFN.histBusy=true;
  try{const r=await fetch('data/tmhist.json',{cache:'no-cache'});const j=r.ok?await r.json():null;OFN.hist=j&&Array.isArray(j.days)?j.days:[]}catch(e){OFN.hist=[]}
  OFN.histBusy=false;ofnRepaint()}
async function ofnLoadOutlooks(ids){ids=[...new Set(ids)].filter(id=>/^[a-z0-9-]+$/.test(id)).slice(0,80);const key=ids.sort().join(',');
  if(!ids.length||OFN.outlBusy||key===OFN.outlKey||!tmoIsPro())return;OFN.outlBusy=true;OFN.outlKey=key;
  try{const tok=await tmoToken();if(tok){const r=await fetch('/api/take?outlooks='+encodeURIComponent(key),{headers:{authorization:'Bearer '+tok}});const j=r.ok?await r.json():null;
    if(j&&j.ok&&j.items){Object.assign(OFN.outl,j.items);ofnRepaint()}}}catch(e){}
  OFN.outlBusy=false}
function ofnRepaint(){if(document.body.dataset.tab==='news'&&tmoMode()==='off'&&document.getElementById('ofn-feed'))ofnRenderBody()}

/* ---------- players ---------- */
function ofnRanks(){const m={};tmoRows().forEach(o=>m[o.id]=o);return m}
/* rank on a past day from the snapshots (null when there is no snapshot that old, or he wasn't ranked) */
function ofnHistRank(id,beforeDay){const H=OFN.hist||[];let snap=null;for(const s of H)if(s.d<beforeDay)snap=s;if(!snap)return null;const i=snap.ids.indexOf(id);return i<0?0:i+1}
function ofnLastRank(id){const H=OFN.hist||[];for(let i=H.length-1;i>=0;i--){const k=H[i].ids.indexOf(id);if(k>=0)return k+1}return null}
/* a player who has dropped off the player list (released) is still shown from the name the nightly data kept */
function ofnPlayer(id){if(byId[id])return byId[id];const D=window.NFL_DATA,x=((D&&D.txn)||[]).find(m=>m[0]===id&&m[4]);return x?{id,n:x[4],pos:x[5]||'',t:''}:null}
/* players you follow: your follows plus everyone on your saved league rosters. Signed-in only. */
function ofnFollowed(){const s=new Set();if(!tmoSignedIn()||typeof S==='undefined'||!S)return s;(S.following||[]).forEach(id=>s.add(id));
  try{if(typeof tmnLeagues==='function')tmnLeagues().forEach(c=>c.roster.forEach(id=>s.add(id)))}catch(e){}
  s.forEach(id=>{const p=byId[id];if(p&&(p.pos==='DST'||p.pos==='K'))s.delete(id)});return s}
/* names a headline can match: everyone in the TradeMetric Rankings plus anyone you follow */
function ofnIndex(F){const key=tmoRows().length+'|'+[...F].join(',');if(OFN.idx&&OFN.idx.key===key)return OFN.idx;
  const ids=new Set([...tmoRows().map(o=>o.id),...F]),L=[];ids.forEach(id=>{const p=ofnPlayer(id);if(p&&p.pos!=='DST'&&p.pos!=='K'){const n=norm(p.n);if(n.includes(' '))L.push([n,id])}});
  const R=ofnRanks();L.sort((a,b)=>((R[a[1]]||{}).rank||999)-((R[b[1]]||{}).rank||999));
  return OFN.idx={key,L,by:Object.fromEntries(L)}}

/* ---------- proof from the nightly data: a team change near the story's date ---------- */
function ofnData(){const D=window.NFL_DATA||{},day=s=>Date.parse(s+'T12:00:00');
  return {moves:(D.moves||[]).map(m=>({id:m[0],from:m[1],to:m[2],at:day(m[3])})),txn:(D.txn||[]).map(m=>({id:m[0],from:m[1],to:m[2],at:day(m[3])}))}}
function ofnProof(X,pid,kind,at){const near=m=>m.id===pid&&m.at&&Math.abs(m.at-at)<=7*864e5;
  if(kind==='trade')return X.moves.find(near)||null;
  if(kind==='sign')return X.txn.find(m=>near(m)&&m.to)||X.moves.find(near)||null;
  if(kind==='release')return X.txn.find(m=>near(m)&&!m.to)||X.moves.find(near)||null;
  return null}

/* ---------- every item: stories matched to players (or a team, for coaching changes), plus team changes with no story ---------- */
function ofnItems(){const F=ofnFollowed(),R=ofnRanks(),X=ofnData(),{L,by}=ofnIndex(F),out=[];
  const find=a=>{const ath=(a.athletes||[]).map(norm).find(n=>by[n]);if(ath)return by[ath];
    for(const t of [a.title,String(a.desc||'').slice(0,220)]){const h=normT(t);const hit=L.find(([n])=>wordIn(h,n));if(hit)return hit[1]}return null};
  ((OFN.data&&OFN.data.items)||[]).forEach(a=>{const at=Date.parse(a.at||0);if(!at)return;
    const base={k:'s:'+a.url,kind:a.kind,at,url:a.url,title:a.title,desc:a.desc||'',outlet:a.outlet,outlets:(a.outlets||[a.outlet]).filter(Boolean),img:a.img,pay:!!a.pay,teams:a.teams||[]};
    if(a.kind==='coach'){const t=base.teams[0];if(!t)return;out.push({...base,team:t});return}
    const pid=find(a);if(!pid)return;
    /* the same move from another outlet, a few days apart: one item, every outlet counts toward verifying it */
    const d=out.find(o=>o.pid===pid&&o.kind===a.kind&&Math.abs(o.at-at)<3*864e5);
    if(d){base.outlets.forEach(o=>{if(!d.outlets.includes(o))d.outlets.push(o)});if(d.pay&&!base.pay)Object.assign(d,{url:base.url,title:base.title,desc:base.desc,outlet:base.outlet,pay:false});return}
    out.push({...base,pid})});
  out.forEach(x=>{if(!x.pid){x.ok=x.outlets.length>=2;return}const pr=ofnProof(X,x.pid,x.kind,x.at);x.proof=pr;x.ok=!!pr||x.outlets.length>=2;
    if(pr){x.from=pr.from;x.to=pr.to}else if(x.kind==='sign'){x.to=x.teams[0]||''}else if(x.kind==='release'){x.from=x.teams[0]||''}});
  /* team changes the nightly data saw with no story: shown on their own (the data is the proof). A player who only dropped
     off the list isn't shown without a story, since that can also mean the data just lost him. */
  const covered=(pid,at)=>out.some(o=>o.pid===pid&&['trade','sign','release','team'].includes(o.kind)&&Math.abs(o.at-at)<=7*864e5);
  X.moves.forEach(m=>{if(!ofnPlayer(m.id)||covered(m.id,m.at))return;out.push({k:'m:'+m.id+':'+m.to,kind:'team',pid:m.id,at:m.at,from:m.from,to:m.to,ok:true,data:true,outlets:[]})});
  X.txn.forEach(m=>{if(!m.to||!ofnPlayer(m.id)||covered(m.id,m.at))return;out.push({k:'t:'+m.id+':'+m.to,kind:'sign',pid:m.id,at:m.at,from:'',to:m.to,ok:true,data:true,outlets:[]})});
  out.forEach(x=>{x.mine=x.pid?F.has(x.pid):[...F].some(id=>{const p=byId[id];return p&&p.t===x.team});
    const r=x.pid&&R[x.pid];x.rank=r?r.rank:x.pid?ofnLastRank(x.pid):null});
  return out.filter(x=>!OFN_PROOF.includes(x.kind)||x.ok).sort((a,b)=>b.at-a.at)}
/* fantasy-relevant: inside the TradeMetric top 300, or someone you follow. Coaching changes always count. */
const ofnRelevant=x=>!x.pid||x.mine||(x.rank&&x.rank<=OFN_TOP);

/* ---------- shared row bits ---------- */
/* the team he plays for after this story: the new team for a move, none after a release */
function ofnTeamNow(x,p){if(['trade','team','sign'].includes(x.kind)&&x.to)return x.to;if(x.kind==='release')return '';return p.t||''}
const ofnKind=x=>{const [l,a]=OFN_KIND[x.kind]||['News',''];return `<span class="ofn-kind${a?' k-'+a:''}">${l}</span>`};
/* his TM rank before the story, from the daily snapshots (Pro): null = no snapshot that old, 0 = he wasn't ranked */
function ofnWas(x){return OFN.hist&&x.pid?ofnHistRank(x.pid,new Date(x.at).toISOString().slice(0,10)):null}
const ofnChg=(was,now)=>{const d=was-now;return `<span class="ofn-chg ${d>0?'up':d<0?'dn':'z'}" title="TM rank before the story → now">${was} → ${now}${d?`<i aria-hidden="true">${d>0?'▲':'▼'}</i>`:''}</span>`};
const ofnTile=t=>{const c=TEAM_COLORS[t];return `<span class="ofn-tile${c&&teamDark(t)?' dk':''}"${c?` style="--tb:${c.bg};--tf:${c.fg}"`:''}>${esc(t||'')}</span>`};
const ofnRole=s=>/head coach/i.test(s)?'HC':/offensive coordinator/i.test(s)?'OC':/defensive coordinator/i.test(s)?'DC':'';
function ofnHead(x,p){const R=typeof tmnRecaps==='function'&&x.url?tmnRecaps()[x.url]:null;
  if(R&&R.t)return {t:p?tmnTitleFor(p,R.t):R.t,pts:R.pts||[]};
  if(x.title)return {t:p?tmnTitleFor(p,x.title):x.title,pts:[]};
  const tn=t=>t?'the '+teamName(t):'a new team';
  return {t:x.kind==='sign'?`${p.n} signed with ${tn(x.to)}`:`${p.n} is now with ${tn(x.to)}`,pts:[x.from?`Moved from the ${teamName(x.from)} to the ${teamName(x.to)}.`:'']}}
const ofnRoute=x=>`<span class="ofn-route">${tmoTeam(x.from,'solo')}<i aria-hidden="true">→</i>${tmoTeam(x.to,'solo')}</span>`;

/* ---------- story rows (Feed, Following): a Rankings row that opens ---------- */
function ofnRankCell(x){if(!x.pid)return '';const R=ofnRanks()[x.pid],now=R?R.rank:null,was=ofnWas(x);
  return (now?`<b class="tm-num">${now}</b>`:'<b class="tm-num z" title="Not in the TradeMetric Rankings">—</b>')
    +(was&&now?ofnChg(was,now):was&&!now?`<span class="ofn-chg dn">${was} → out</span>`:was===0&&now?'<span class="ofn-chg up">New</span>':'')}
function ofnRow(x){const p=x.pid?ofnPlayer(x.pid):null;if(x.pid&&!p)return '';const open=OFN.open===x.k,h=ofnHead(x,p),kind=ofnKind(x);
  let face,l1,l2;
  if(p){const t=ofnTeamNow(x,p);face=tmoJy({...p,t});l1=`<b class="ofn-nm">${esc(p.n)}</b>${tmoChip(p.pos,t)}${kind}${byId[p.id]?tmoStar(p.id,p.n):''}`;l2=`${kind}<span class="ofn-tt">${esc(h.t)}</span>`}
  else{const r=ofnRole(x.title||'');face=ofnTile(x.team);l1=`<b class="ofn-nm">${esc(x.team?teamName(x.team):'Coaching change')}</b>${kind}`;l2=`${r?`<b class="ofn-role">${r}</b>`:''}<span class="ofn-tt">${esc(h.t)}</span>`}
  return `<article class="tm-row ofn-row ofn-g ${x.mine?'mine':'lg'}${open?' open':''}" data-ofn-row="${esc(x.k)}" tabindex="0" aria-expanded="${open}">
    <span class="ofn-dot" title="${x.mine?'A player you follow':'Around the league'}"></span>${face}
    <span class="ofn-mid"><span class="ofn-l1">${l1}</span><span class="ofn-l2">${l2}</span></span><span class="ofn-rk">${ofnRankCell(x)}</span></article>`
    +(open?`<div class="tm-why ofn-why">${ofnWhy(x,p,h)}</div>`:'')}
/* the open panel: the story on the left, the Pro impact (or the players you follow on that team) on the right */
function ofnWhy(x,p,h){const pts=h.pts.filter(Boolean).slice(0,3),link=x.url&&!x.pay,d=new Date(x.at);
  const src=x.data&&!x.url?'Team change':x.pay?`${esc(x.outlet||'Subscriber story')} · key facts here`:`${esc(tmnSrcOf(x))}${x.outlets.length>1?` +${x.outlets.length-1}`:''}`;
  const when=d.toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'})+(x.data?'':' · '+tmnClock(x.at));
  const story=`<h4>The story</h4>${pts.length?`<ul class="ofn-pts">${pts.map(t=>`<li>${esc(t)}</li>`).join('')}</ul>`:`<p class="ofn-desc">${esc(x.desc&&x.desc!==x.title?x.desc:h.t)}</p>`}
    ${(x.kind==='trade'||x.kind==='team')&&(x.from||x.to)?ofnRoute(x):''}
    <p class="ofn-meta"><span>${src}</span><span>${when}</span>${link?`<a class="tmo-link" href="${esc(x.url)}" target="_blank" rel="noopener">Read ↗</a>`:''}</p>`;
  const side=p?ofnImpact(x,p):ofnTeamFollows(x);
  return `<div class="tmo-why-in${side?'':' one'}"><div class="tmo-why-col">${story}</div>${side?`<div class="tmo-why-col">${side}</div>`:''}</div>`}
/* Pro impact: his TM rank before → now and his role outlook from a take that already exists. Players you follow only. */
function ofnImpact(x,p){const R=ofnRanks()[p.id];if(!R&&!x.rank)return '';
  if(!tmoIsPro())return `<div class="tmo-take-h"><h4>Pro impact</h4><span class="tmo-lock">${TMO_LOCK}Pro</span></div><p class="tmo-take-t muted">How this moves his TradeMetric rank, and his role outlook. <a class="tmo-link" href="${tmoSignedIn()?'#account-plan':'#signin'}">${tmoSignedIn()?'See Pro':'Sign in free'}</a></p>`;
  if(!x.mine)return '';
  const now=R?R.rank:null,was=ofnWas(x),o=OFN.outl[p.id],k=o&&TMO_OUTLOOK[o],dd=was&&now?was-now:null;
  const tag=k?`<span class="tmo-out ${esc(o)}" title="Role outlook: ${k[1]}"><svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${k[2]}</svg><span class="tmo-out-l">Role</span>${k[0]}</span>`:'';
  return `<div class="tmo-take-h"><h4>Pro impact</h4>${tag}</div><ul class="tmo-facts">
    <li><span>TM rank</span><b>${was&&now?`${was} → ${now}`:now||(was?`${was} → unranked`:'Unranked')}</b></li>
    ${dd!=null?`<li><span>Since the story</span><b>${dd?`<span class="tmo-diff ${dd>0?'up':'dn'}">${dd>0?'▲':'▼'} ${Math.abs(dd)}</span>`:'No change'}</b></li>`:''}</ul>`}
function ofnTeamFollows(x){if(!x.team)return '';const ids=[...ofnFollowed()].filter(id=>byId[id]&&byId[id].t===x.team);if(!ids.length)return '';
  return `<h4>Your players on the ${esc(teamName(x.team))}</h4><div class="ofn-minis">${ids.map(id=>{const p=byId[id];return `<span class="ofn-mini">${tmoJy(p)}<b>${esc(p.n)}</b></span>`}).join('')}</div>`}
/* a list: one box with a header row, a tier bar for each day (with the stretch of the calendar it falls in), the rows */
function ofnList(list,head){if(!list.length)return '';let html='',last='';
  list.forEach(x=>{const ds=new Date(x.at).toDateString();if(ds!==last){last=ds;const ph=ofnPhaseAt(x.at);
    html+=`<div class="tm-tierbar ofn-bar"><span>${ofnDayLabel(x.at)}</span>${ph?`<span class="ofn-bar-ph">${esc(ph)}</span>`:''}</div>`}html+=ofnRow(x)});
  return `<div class="tm-box ofn-list"><div class="tm-head ofn-g"><span></span><span class="ofn-hd">${head}</span><span class="r">TM rank</span></div>${html}</div>`}
/* loading: rows the size of real rows, no spinner */
const ofnSkel=head=>`<div class="tm-box ofn-list" role="status" aria-label="Loading the latest moves"><div class="tm-head ofn-g"><span></span><span class="ofn-hd">${head}</span><span class="r">TM rank</span></div>`
  +[1,2,3,4,5].map(()=>`<div class="ofn-row ofn-g ofn-sk"><span></span><i class="skel ofn-sk-j"></i><span class="ofn-mid"><i class="skel"></i><i class="skel"></i></span><span class="ofn-rk"><i class="skel"></i></span></div>`).join('')+'</div>';
/* empty states: one centered line (plus a button), like the Rankings "No players match" row */
const ofnNote=(t,btn)=>`<div class="tm-box ofn-note"><p>${t}</p>${btn||''}</div>`;
/* fewer than 3 stories in the last 7 days */
function ofnQuiet(list){if(list.filter(x=>x.at>=Date.now()-7*864e5).length>=3)return '';
  const fa=TMN_PHASES.find(x=>x[2]==='Free agency'),t=fa&&ofnDay(fa[0]),soon=t&&!isNaN(t)&&t>=new Date();
  return `<p class="ofn-quiet">Quiet stretch.${!fa||!t||soon?` Moves pick up when free agency opens${soon?' on '+ofnMd(t):''}.`:''}</p>`}

/* ---------- Moves tab: verified transactions in the TradeMetric top 300, last 30 days, as a Rankings-style table ---------- */
function ofnMoveTxt(x){if(x.kind==='trade'||x.kind==='team')return x.from||x.to?ofnRoute(x):'Traded';
  if(x.kind==='sign')return `<span class="ofn-route">Signed<i aria-hidden="true">·</i>${tmoTeam(x.to,'solo')}</span>`;
  if(x.kind==='release')return `<span class="ofn-route">Released<i aria-hidden="true">·</i>${tmoTeam(x.from,'solo')}</span>`;
  return (OFN_KIND[x.kind]||['Move'])[0]}
function ofnMoveRow(x,pro){const p=ofnPlayer(x.pid),R=ofnRanks()[x.pid];if(!p)return '';
  const when=ofnMd(new Date(x.at)),t=ofnTeamNow(x,p),now=R?R.rank:null,was=pro?ofnWas(x):null,d=was&&now?was-now:null;
  const rest=`<i class="ofn-pdate">${when}</i><span class="ofn-prk">${R?`${R.pos}${R.posRank}${R.age1!=null?' · Age '+Math.floor(R.age1):''}`:x.rank?`Was TM #${x.rank}`:''}</span>`;
  const chg=!pro?`<span class="ofn-lk" title="Pro: how his TM rank moved since">${TMO_LOCK}</span>`:d==null?'':d===0?'<span class="tmo-diff z">—</span>'
    :`<span class="tmo-diff ${d>0?'up':'dn'}" title="TM rank ${was} before the move, ${now} now">${d>0?'▲':'▼'} ${Math.abs(d)}</span>`;
  const read=x.url&&!x.pay?`<a class="ofn-read" href="${esc(x.url)}" target="_blank" rel="noopener" aria-label="Read the story">Read ↗</a>`:'';
  return `<tr class="${R?'tm-row':'ofn-nr'}"${R?` data-ofn-rank="${p.id}" tabindex="0"`:''}><td class="tm-rk ofn-dc">${when}</td>
    <td>${tmoWho({...p,t},rest)}${byId[p.id]?tmoStar(p.id,p.n):''}</td><td class="ofn-mvc">${ofnMoveTxt(x)}${read}</td>
    <td class="r ofn-rkc"><b class="tm-num">${now||'—'}</b><span class="ofn-rchg">${chg}</span></td><td class="r ofn-cc">${chg}</td></tr>`}
function ofnMoves(list){const pro=tmoIsPro();let body='',wk='';
  list.forEach(x=>{const w=ofnWeek(x.at);if(w!==wk){wk=w;body+=`<tr class="tm-tier"><td class="tm-tierbar" colspan="5">Week of ${w}</td></tr>`}body+=ofnMoveRow(x,pro)});
  return `<div class="tablebox tm-table ofn-mt"><table><thead><tr><th>Date</th><th>Player</th><th>Move</th><th class="r" title="Where TradeMetric ranks him now">TM rank</th><th class="r" title="How his TM rank moved since the move">Since</th></tr></thead><tbody>${body}</tbody></table></div>`}

/* ---------- Following tab: who you follow, and a search to follow more ---------- */
function ofnFollowList(F){const ids=[...F].filter(id=>byId[id]);
  const box=ids.length?`<div class="tm-box ofn-fol"><div class="tm-head">Following · ${ids.length} player${ids.length===1?'':'s'}</div><div class="ofn-fol-chips">${ids.map(id=>{const p=byId[id],own=!(S.following||[]).includes(id);
      return `<span class="ofn-mini">${tmoJy(p)}<b>${esc(p.n)}</b>${tmoChip(p.pos,p.t)}${own?'<em title="On one of your league rosters">Roster</em>':`<button type="button" data-follow="${id}" aria-label="Unfollow ${esc(p.n)}">×</button>`}</span>`}).join('')}</div></div>`
    :ofnNote('You aren’t following anyone yet. Star players in the Rankings and their news lands here.','<a class="btn" href="#tmrank">Open the Rankings</a>');
  return box+`<div class="tm-toolbar tmo-toolbar ofn-fol-add"><input type="search" id="ofn-q" placeholder="Follow a player" autocomplete="off" aria-label="Find a player to follow" value="${esc(OFN.q)}"></div><div id="ofn-q-res"></div>`}
function ofnSearch(){const box=document.getElementById('ofn-q-res');if(!box)return;const q=norm(OFN.q||'').trim();if(q.length<2){box.innerHTML='';return}
  const R=ofnRanks(),F=ofnFollowed();
  const hits=POOL.filter(p=>p.pos!=='DST'&&p.pos!=='K'&&norm(p.n).includes(q)).sort((a,b)=>((R[a.id]||{}).rank||999)-((R[b.id]||{}).rank||999)).slice(0,6);
  box.innerHTML=`<div class="tm-box ofn-q-res">${hits.length?hits.map(p=>`<div class="ofn-q-row">${tmoWho(p,R[p.id]?`TM #${R[p.id].rank}`:'')}${F.has(p.id)?'<em>Following</em>':`<button type="button" class="btn small" data-follow="${p.id}">Follow</button>`}</div>`).join('')
    :'<p class="ofn-q-none">No players match.</p>'}</div>`}

/* ---------- the page ---------- */
function renderOffNews(){const el=document.getElementById('news-body');if(!el)return;if(!OFN_TABS.some(([k])=>k===OFN.f))OFN.f='feed';
  /* opening #news directly: app.js draws the first page before its later helpers exist, so wait for it to finish loading */
  try{wordIn;normT;teamName;isFollowing}catch(e){setTimeout(renderOffNews,0);return}
  ofnLoad();if(tmoIsPro())ofnLoadHist();
  const nx=ofnNext();
  const cd=nx?`<div class="tm-box ofn-cd" title="${esc(nx.title)} ${nx.n===0?'today':'in '+nx.n+' day'+(nx.n===1?'':'s')}"><span class="ofn-cd-k">${esc(nx.title)}</span>
    <span class="ofn-cd-n"><b class="tm-num">${nx.n===0?'Today':nx.n}</b>${nx.n?`<small>day${nx.n===1?'':'s'}</small>`:''}</span><span class="ofn-cd-d">${nx.t.toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'})}</span></div>`:'';
  el.innerHTML=`<div class="ofn-lay"><aside class="ofn-side" aria-label="News sections">
      <header class="hero ofn-hero"><div><div class="kicker">Offseason</div><h1>News</h1></div></header>${cd}
      <div class="seg ofn-tabs" role="group" aria-label="Show" id="ofn-seg"></div></aside>
    <div class="ofn-main" id="ofn-feed"></div></div>`;
  ofnRenderBody()}
function ofnRenderBody(){const el=document.getElementById('ofn-feed');if(!el)return;
  const all=ofnItems(),F=ofnFollowed(),signed=tmoSignedIn(),cut=Date.now()-OFN_FEED_DAYS*864e5,f=OFN.f;
  const feed=all.filter(x=>x.at>=cut&&ofnRelevant(x)),mine=feed.filter(x=>x.mine),lg=feed.filter(x=>!x.mine);
  const mvCut=Date.now()-OFN_MOVE_DAYS*864e5,moves=all.filter(x=>OFN_TXN.includes(x.kind)&&x.ok&&x.pid&&x.at>=mvCut&&x.rank&&x.rank<=OFN_TOP);
  const seg=document.getElementById('ofn-seg');
  if(seg)seg.innerHTML=OFN_TABS.map(([k,l])=>{const n=k==='following'?mine.length:k==='moves'?moves.length:0;return `<button type="button" data-ofn-f="${k}" aria-pressed="${f===k}">${l}${n?`<span class="ofn-n">${n}</span>`:''}</button>`}).join('');
  const loading=!OFN.data&&OFN.busy;
  let html='';
  if(f==='feed'){
    html=(mine.length?ofnList(mine,'Players you follow'):'')+(lg.length?ofnList(lg,'Around the league'):'');
    if(!html)html=loading?ofnSkel('Around the league'):ofnNote('Quiet around the league. Trades, signings, releases, retirements, coaching changes, big injuries and suspensions show up here as they happen.');
    if(!loading)html+=ofnQuiet(feed);}
  else if(f==='following'){
    if(!signed)html=ofnNote('Sign in to follow players. Their moves show up first in your Feed, and the big ones land in your alerts.','<a class="btn accent" href="#signin">Sign in free</a>');
    else html=ofnFollowList(F)+(mine.length?ofnList(mine,'Their news')+ofnQuiet(mine):F.size?(loading?ofnSkel('Their news'):ofnNote('Nothing on your players in the last 14 days.')+ofnQuiet(mine)):'');}
  else{const pos=OFN.pos,list=pos==='ALL'?moves:moves.filter(x=>{const p=ofnPlayer(x.pid);return p&&p.pos===pos});
    const seg2=[['ALL','All'],['QB','QB'],['RB','RB'],['WR','WR'],['TE','TE']].map(([v,l])=>`<button type="button" data-ofn-pos="${v}" aria-pressed="${v===pos}">${l}</button>`).join('');
    html=`<div class="tm-toolbar"><div class="seg" role="group" aria-label="Position">${seg2}</div><span class="note ofn-mv-note">Confirmed moves for TradeMetric top-${OFN_TOP} players · last ${OFN_MOVE_DAYS} days</span></div>
      ${list.length?ofnMoves(list):loading?ofnSkel('Player'):ofnNote(`No confirmed moves${pos==='ALL'?'':' at '+pos} in the last ${OFN_MOVE_DAYS} days.`)}`}
  el.innerHTML=html;
  if(f==='following')ofnSearch();
  /* AI recaps for the stories on screen (cached per story), and role outlooks for the players on screen (Pro) */
  const shown=f==='moves'?[]:f==='following'?mine:feed;
  if(typeof tmnLoadRecaps==='function'&&!TMN.rcBusy){const RC=tmnRecaps(),tried=TMN.rcTried||new Set();
    const need=shown.filter(x=>x.pid&&byId[x.pid]&&x.url&&!RC[x.url]&&!tried.has(x.url)).map(x=>({type:'lg',kind:x.kind,url:x.url,pid:x.pid,title:x.title,desc:x.desc,outlet:x.outlet,pay:x.pay,from:x.from,to:x.to}));
    if(need.length)tmnLoadRecaps(need).then(ofnRepaint)}
  if(tmoIsPro())ofnLoadOutlooks(shown.filter(x=>x.pid&&x.mine).map(x=>x.pid))}

/* ---------- alerts (the bell) for players you follow: major events only, every one verified ---------- */
function ofnAlerts(){if(!tmoSignedIn())return [];try{wordIn;normT;teamName}catch(e){return []}ofnLoad();const cut=Date.now()-OFN_FEED_DAYS*864e5,F=ofnFollowed();if(!F.size)return [];
  const tn=t=>t?'the '+teamName(t):'free agency';
  return ofnItems().filter(x=>x.mine&&x.at>=cut&&(x.pid?(x.ok&&(['trade','team','sign','release','retire','susp'].includes(x.kind)||(x.kind==='inj'&&OFN_SEASON_OVER.test(x.title+' '+x.desc)))):x.kind==='coach'&&x.outlets.length>=2))
    .map(x=>{const p=x.pid?ofnPlayer(x.pid):null,day=new Date(x.at).toISOString().slice(0,10);
      if(!p){const fp=[...F].map(id=>byId[id]).find(q=>q&&q.t===x.team);return {k:`off-coach-${x.team}-${day}`,lvl:'warn',t:`Coaching change: ${teamName(x.team)}`,d:x.title,open:fp?fp.id:''}}
      const t={trade:`${p.n} was traded to ${tn(x.to)}`,team:`${p.n} is now with ${tn(x.to)}`,sign:`${p.n} signed with ${tn(x.to)}`,release:`${p.n} was released`,retire:`${p.n} is retiring`,inj:`${p.n}: season-ending injury`,susp:`${p.n} was suspended`}[x.kind];
      return {k:`off-${x.kind}-${x.pid}-${day}`,lvl:x.kind==='inj'||x.kind==='susp'?'bad':'trade',t,d:x.title||(x.from?`${x.from} → ${x.to}`:''),open:byId[x.pid]?x.pid:''}}).slice(0,12)}

/* ---------- events ---------- */
function ofnGoRank(id){const o=tmoRows().find(r=>r.id===id);if(!o)return;TMO.open=id;TMO.view='all';TMO.pos='ALL';TMO.q='';if(o.rank>TMO.limit)TMO.limit=Math.ceil(o.rank/50)*50;
  location.hash='tmrank';setTimeout(()=>{const r=document.querySelector(`[data-tmo-row="${id}"]`);if(r)r.scrollIntoView({block:'center'})},80)}
document.addEventListener('click',e=>{const t=e.target;if(!t.closest)return;
  const f=t.closest('[data-ofn-f]');if(f){OFN.f=f.dataset.ofnF;ofnRenderBody();return}
  const ps=t.closest('[data-ofn-pos]');if(ps){OFN.pos=ps.dataset.ofnPos;ofnRenderBody();return}
  const rw=t.closest('[data-ofn-row]');if(rw&&!t.closest('a,button')){const k=rw.dataset.ofnRow;OFN.open=OFN.open===k?null:k;ofnRenderBody();return}
  const r=t.closest('[data-ofn-rank]');if(r&&!t.closest('a,button')){ofnGoRank(r.dataset.ofnRank);return}});
document.addEventListener('keydown',e=>{const w=e.target.closest&&e.target.closest('[data-ofn-row]');if(w&&e.target===w&&(e.key==='Enter'||e.key===' ')){e.preventDefault();w.click();return}
  const r=e.target.closest&&e.target.closest('[data-ofn-rank]');if(r&&e.target===r&&(e.key==='Enter'||e.key===' ')){e.preventDefault();ofnGoRank(r.dataset.ofnRank)}});
document.addEventListener('input',e=>{if(e.target.id!=='ofn-q')return;OFN.q=e.target.value;ofnSearch()});
