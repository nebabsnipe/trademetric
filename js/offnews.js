/* ===== Offseason News (js/offnews.js) =====
   What the News tab shows in offseason mode: Feed · Following · Moves, a countdown card ("Free agency opens in 12 days"),
   a Pro impact block on stories about players you follow, and bell alerts for players you follow. It is built from the
   TradeMetric Rankings pieces (js/offseason.js: jersey tile, [POS|TEAM] chip, ☆, TM number, tier bars) so the two pages
   look like one product. The in-season News (js/news.js:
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

/* The offseason calendar: [date, what happens that day, the name of the stretch it starts]. The name shows on the right
   of the News day bars for days inside that stretch; the first two show in the countdown card. Dates for 2027 are
   estimates from past years: update them when the NFL announces them. A date that isn't known yet can be null (skipped). */
var TMN_PHASES=[
  ['2027-01-10','The regular season ends','Season over'],
  ['2027-01-16','The playoffs start','Playoffs'],
  ['2027-02-14','The Super Bowl is','Offseason'],
  ['2027-02-23','The combine starts','Combine'],
  ['2027-03-02','The franchise tag deadline is','Tag deadline'],
  ['2027-03-08','Free agency talks open','Free agency talks'],
  ['2027-03-10','Free agency opens','Free agency'],
  ['2027-04-22','The NFL Draft starts','NFL Draft'],
  ['2027-05-07','Rookie minicamps start','Rookie minicamps'],
  ['2027-07-20','Training camps open','Training camp'],
  ['2027-08-05','The preseason starts','Preseason'],
  ['2027-09-09','The 2027 season kicks off','Kickoff']];
var OFN={f:'feed',pos:'ALL',data:null,busy:false,hist:null,histBusy:false,outl:{},outlKey:'',outlBusy:false,q:'',idx:null,open:null,allF:false};
var OFN_LS='tm-offnews-v1',OFN_FEED_DAYS=14,OFN_MOVE_DAYS=30,OFN_TOP=300;
var OFN_TABS=[['feed','Feed'],['following','Following'],['moves','Moves']];
/* kind tags: one quiet style; ac-mv / ac-qt / ac-hurt add a thin left accent for the big moves (never the position colors) */
var OFN_TAG={trade:['Traded','ac-mv'],team:['New team','ac-mv'],sign:['Signed','ac-mv'],release:['Released','ac-qt'],retire:['Retired','ac-qt'],
  coach:['Coaching change',''],inj:['Injury','ac-hurt'],susp:['Suspended','ac-hurt'],contract:['Contract','']};
var OFN_TXN=['trade','team','sign','release','retire','contract'];   /* the Moves tab */
var OFN_PROOF=['trade','sign','release'];                              /* never shown unless verified */
var OFN_SEASON_OVER=/\b(season-ending|out for the (season|year)|torn (acl|achilles)|tears? (his )?(acl|achilles)|ruptured)\b/i;
try{const c=JSON.parse(localStorage.getItem(OFN_LS)||'null');if(c&&c.items&&Date.now()-c.at<12*3600e3)OFN.data={...c,at:c.at-10*60e3}}catch(e){}

/* ---------- the calendar: the next date (countdown card) and the stretch a day falls in (day bars) ---------- */
const ofnDay0=d=>{const t=new Date(d);t.setHours(0,0,0,0);return t};
const ofnPhases=()=>TMN_PHASES.filter(p=>p[0]).map(([d,l,n])=>({t:new Date(d+'T00:00:00'),l,n})).filter(p=>!isNaN(p.t)).sort((a,b)=>a.t-b.t);
function ofnNext(){const t0=ofnDay0(Date.now()),p=ofnPhases().find(x=>x.t>=t0);return p?{...p,days:Math.round((p.t-t0)/864e5)}:null}
function ofnPhaseOn(d){const t=ofnDay0(d);let cur=null;for(const p of ofnPhases())if(p.t<=t)cur=p;return cur?cur.n:''}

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

/* ---------- rows: the same building blocks as the TradeMetric Rankings rows (jersey, [POS|TEAM] chip, ☆, TM number) ---------- */
function ofnHead(x,p){const R=typeof tmnRecaps==='function'&&x.url?tmnRecaps()[x.url]:null;
  if(R&&R.t)return {t:p?tmnTitleFor(p,R.t):R.t,pts:R.pts||[]};
  if(x.title)return {t:p?tmnTitleFor(p,x.title):x.title,pts:[]};
  const tn=t=>t?'the '+teamName(t):'a new team';
  return {t:x.kind==='sign'?`${p.n} signed with ${tn(x.to)}`:`${p.n} is now with ${tn(x.to)}`,pts:[x.from?`Moved from the ${teamName(x.from)} to the ${teamName(x.to)}.`:'']}}
/* the team he's on after the story: the new team for a trade or a signing, no team after a release */
function ofnTeamOf(x,p){return x.kind==='release'?'':['trade','team','sign'].includes(x.kind)&&x.to?x.to:p.t||''}
const ofnAs=(x,p)=>({...p,t:ofnTeamOf(x,p)});
const ofnTag=x=>{const [l,c]=OFN_TAG[x.kind]||['News',''];return `<span class="ofn-tag${c?' '+c:''}">${l}</span>`};
function ofnTeamChip(t){const c=t&&typeof TEAM_COLORS!=='undefined'?TEAM_COLORS[t]:null;
  return `<span class="tmo-chip">${c?`<span class="tmo-tm${teamDark(t)?' dk':''}" style="--tb:${c.bg};--tf:${c.fg}">${esc(t)}</span>`:'<span class="tmo-tm fa">FA</span>'}</span>`}
/* coaching changes have no player: a team tile in the team's colors instead of a jersey */
function ofnTeamTile(t){const c=t&&typeof TEAM_COLORS!=='undefined'?TEAM_COLORS[t]:null;
  return `<span class="ofn-tt${c&&teamDark(t)?' dk':''}"${c?` style="--tb:${c.bg};--tf:${c.fg}"`:''} title="${esc(teamName(t))}">${esc(t||'')}</span>`}
function ofnCoachRole(x){const s=x.title+' '+x.desc;return /head coach/i.test(s)?'HC':/offensive coordinator|\bOC\b/.test(s)?'OC':/defensive coordinator|\bDC\b/.test(s)?'DC':'Coach'}
/* the Rankings ☆ (same button, same handler in js/mockdraft.js). lbl: the phone version inside an opened row */
function ofnStar(p,lbl){if(!tmoSignedIn()||typeof S==='undefined'||!S||!byId[p.id])return '';const on=(S.following||[]).includes(p.id);
  return `<button type="button" class="md-rkfav${on?' on':''}${lbl?' ofn-xfav':''}" data-md-fav="${p.id}" data-n="${esc(p.n)}" aria-pressed="${on}" title="${on?'Following. Click to unfollow':'Follow: his news comes first and big moves land in your alerts'}" aria-label="${on?'Unfollow':'Follow'} ${esc(p.n)}">${on?'★':'☆'}${lbl?`<span>${on?'Following':'Follow'}</span>`:''}</button>`}
/* his TM rank now, and (Pro) on the day before the story from the daily snapshots: 0 = not ranked then, null = no snapshot */
function ofnRk(x){const R=x.pid?ofnRanks()[x.pid]:null,now=R?R.rank:null;
  const was=x.pid&&tmoIsPro()&&OFN.hist?ofnHistRank(x.pid,new Date(x.at).toISOString().slice(0,10)):null;return {now,was}}
function ofnRkCell({now,was}){let sub='<small class="ofn-rk-l">TM rank</small>';
  if(was>0){const c=!now?'dn':was>now?'up':was<now?'dn':'z';
    sub=`<small class="ofn-chg ${c}" title="TM rank the day before the story, and now">${was} → ${now||'—'}${c==='z'?'':` <i aria-hidden="true">${c==='up'?'▲':'▼'}</i>`}</small>`}
  else if(was===0&&now)sub='<small class="ofn-chg z" title="Not in the rankings the day before the story">New</small>';
  return `<span class="ofn-rk"><b class="tm-score">${now?'#'+now:'—'}</b>${sub}</span>`}
function ofnWhen(t){const d=new Date(t),today=d.toDateString()===new Date().toDateString(),c=typeof tmnClock==='function'?tmnClock(t):'';
  return today?`Today${c?' · '+c:''}`:d.toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'})+(c?' · '+c:'')}
/* Pro, players you follow: how the story shows up in the rankings, and his role outlook if a take already exists. Never writes a take. */
function ofnImpact(x){if(!x.pid)return '';
  if(!tmoIsPro())return `<div class="ofn-lock">${TMO_LOCK}<b>Pro impact</b><span>How this moves his TradeMetric rank.</span><a class="btn accent small" href="${tmoSignedIn()?'#account-plan':'#signin'}">${tmoSignedIn()?'See Pro':'Sign in free'}</a></div>`;
  if(!x.mine)return '';
  const {now,was}=ofnRk(x),o=OFN.outl[x.pid],k=o&&TMO_OUTLOOK[o];if(!now&&!was&&!k)return '';
  const role=k?`<span class="tmo-out ${esc(o)}" title="Role outlook: ${k[1]}"><svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${k[2]}</svg><span class="tmo-out-l">Role</span>${k[0]}</span>`:'';
  const n=v=>`<b class="tm-score">${v?'#'+v:'Unranked'}</b>`;
  let line,note;
  if(was>0){const d=now?was-now:0;line=`${n(was)}<i aria-hidden="true">→</i>${n(now)}${d?`<span class="tmo-diff ${d>0?'up':'dn'}">${d>0?'▲':'▼'} ${Math.abs(d)}</span>`:''}`;note='The day before the story, and now'}
  else{line=n(now);note=was===0&&now?'New to the rankings since the story':now?'No rankings snapshot from before the story yet':''}
  return `<div class="ofn-imp"><div class="tmo-take-h"><h4>Pro impact</h4>${role}</div><p class="ofn-imp-r"><span>TM rank</span>${line}</p>${note?`<p class="tmo-take-d">${note}</p>`:''}</div>`}
/* the followed players on a team (coaching changes) */
function ofnTeamFollows(t){const ids=[...ofnFollowed()].filter(id=>byId[id]&&byId[id].t===t);if(!ids.length)return '';
  return `<div class="ofn-tf"><h4>Your players on the ${esc(teamName(t))}</h4><div class="ofn-pcs">${ids.map(id=>`<span class="ofn-pc">${tmoJy(byId[id])}${esc(byId[id].n)}</span>`).join('')}</div></div>`}
/* the opened row: like the Rankings breakdown, the story on the left and the Pro impact on the right */
function ofnOpen(x,p,h){const pts=h.pts.filter(Boolean).slice(0,3),link=x.url&&!x.pay;
  const body=pts.length?`<ul class="ofn-pts">${pts.map(t=>`<li>${esc(t)}</li>`).join('')}</ul>`:x.desc&&x.desc!==x.title?`<p class="ofn-desc">${esc(x.desc)}</p>`:`<p class="ofn-desc">${esc(h.t)}</p>`;
  const route=(x.kind==='trade'||x.kind==='team')&&(x.from||x.to)?`<p class="ofn-route">${ofnTeamChip(x.from)}<i aria-hidden="true">→</i>${ofnTeamChip(x.to)}</p>`:'';
  const src=x.data&&!x.url?'Team change':x.pay?`${esc(x.outlet||'Subscriber story')} · key facts here`:x.url?esc(tmnSrcOf(x))+(x.outlets.length>1?` +${x.outlets.length-1}`:''):'';
  const foot=`<p class="ofn-src"><span>${[src,ofnWhen(x.at)].filter(Boolean).join(' · ')}</span>${link?`<a href="${esc(x.url)}" target="_blank" rel="noopener">Read ↗</a>`:''}${p&&ofnRanks()[p.id]?`<a class="tmo-link" href="#tmrank" data-ofn-rank="${p.id}">In the Rankings →</a>`:''}</p>`;
  const imp=p?ofnImpact(x):'';
  return `<div class="ofn-x"><div class="ofn-x-in${imp?' two':''}"><div class="ofn-x-col"><h4>The story</h4>${body}${route}${p?'':ofnTeamFollows(x.team)}${foot}${p?ofnStar(p,true):''}</div>${imp?`<div class="ofn-x-col">${imp}</div>`:''}</div></div>`}
/* one story: a Rankings-style row (marker where the rank sits, jersey, name and kind, [POS|TEAM] and the title, TM rank) */
function ofnRow(x){const p=x.pid?ofnPlayer(x.pid):null;if(x.pid&&!p)return '';
  const h=ofnHead(x,p),open=OFN.open===x.k;let face,name,chip;
  if(p){const q=ofnAs(x,p);face=tmoJy(q);name=p.n;chip=tmoChip(p.pos,q.t)}
  else{face=ofnTeamTile(x.team);name=teamName(x.team);chip=`<span class="ofn-role">${ofnCoachRole(x)}</span>`}
  return `<li class="ofn-it ${x.mine?'mine':'lg'}${open?' open':''}"><div class="ofn-row" data-ofn-open="${esc(x.k)}" tabindex="0" role="button" aria-expanded="${open}">
    <span class="ofn-mk" title="${x.mine?(p?'A player you follow':'A team with players you follow'):'Around the league'}"><i></i></span>
    <span class="ofn-who">${face}<span class="tmo-nm"><b><span class="ofn-nm">${esc(name)}</span>${ofnTag(x)}${p?ofnStar(p):''}</b><small>${chip}<span>${esc(h.t)}</span></small></span></span>
    ${p?ofnRkCell(ofnRk(x)):'<span class="ofn-rk"></span>'}</div>${open?ofnOpen(x,p,h):''}</li>`}
/* day bars in the Rankings tier bar style: TODAY, YESTERDAY, MON · NOV 30, with the offseason stretch on the right */
function ofnDayLabel(d){const ds=d.toDateString();if(ds===new Date().toDateString())return 'Today';if(ds===new Date(Date.now()-864e5).toDateString())return 'Yesterday';
  return d.toLocaleDateString('en-US',{weekday:'short'})+' · '+d.toLocaleDateString('en-US',{month:'short',day:'numeric'})}
const ofnBar=(l,ph,tag)=>`<${tag||'li'} class="tm-tierbar"${tag==='td'?' colspan="6"':''}><div class="ofn-bar"><span>${esc(l)}</span>${ph?`<i aria-hidden="true"></i><small>${esc(ph)}</small>`:''}</div></${tag||'li'}>`;
function ofnList(list){if(!list.length)return '';let last='',html='';
  list.forEach(x=>{const d=new Date(x.at);if(d.toDateString()!==last){last=d.toDateString();html+=ofnBar(ofnDayLabel(d),ofnPhaseOn(d))}html+=ofnRow(x)});
  return `<ol class="tm-box ofn-list">${html}</ol>`}
/* loading: rows the same height as the real ones */
const ofnSk=n=>`<ol class="tm-box ofn-list" aria-busy="true" aria-label="Loading the latest moves">${Array.from({length:n},()=>`<li class="ofn-it sk"><div class="ofn-row"><span class="ofn-mk"></span><span class="ofn-who"><i class="sk-bar ofn-sk-jy"></i><span class="tmo-nm"><i class="sk-bar"></i><i class="sk-bar"></i></span></span><span class="ofn-rk"><i class="sk-bar"></i></span></div></li>`).join('')}</ol>`;
const ofnSec=(title,note,html)=>html?`<section class="ofn-sec"><div class="ofn-sec-h"><h2>${title}</h2>${note?`<span>${note}</span>`:''}</div>${html}</section>`:'';
const ofnEmpty=(line,btn)=>`<div class="tm-box ofn-empty"><p class="note">${line}</p>${btn||''}</div>`;
/* fewer than 3 stories in the last 7 days: say so, with the free agency date when it is known and still ahead */
function ofnQuiet(list){if(list.filter(x=>x.at>=Date.now()-7*864e5).length>=3)return '';
  const fa=TMN_PHASES.find(p=>p[2]==='Free agency'),t=fa&&fa[0]?new Date(fa[0]+'T00:00:00'):null;
  if(t&&!isNaN(t)&&t<ofnDay0(Date.now()))return '';
  return `<p class="ofn-quiet">Quiet stretch. Moves pick up when free agency opens${t&&!isNaN(t)?' on '+t.toLocaleDateString('en-US',{month:'short',day:'numeric'}):''}.</p>`}

/* ---------- Moves tab: verified transactions in the TradeMetric top 300, last 30 days, as a Rankings-style table ---------- */
function ofnMoveText(x,p){const f=x.from,t=x.to;
  return x.kind==='trade'||x.kind==='team'?(f||t?`${esc(f||'FA')} → ${esc(t||'FA')}`:x.kind==='trade'?'Traded':'New team'):x.kind==='sign'?`Signed${t?' · '+esc(t):''}`:x.kind==='release'?`Released${f?' · '+esc(f):''}`
    :x.kind==='retire'?'Retired':`Contract${p.t?' · '+esc(p.t):''}`}
function ofnMoveRow(x){const p=ofnPlayer(x.pid),R=ofnRanks()[x.pid];if(!p)return '';
  const when=new Date(x.at).toLocaleDateString('en-US',{month:'short',day:'numeric'}),{now,was}=ofnRk(x);
  const d=was>0&&now?was-now:null,chg=was>0&&!now?'<span class="tmo-diff dn" title="Out of the rankings since the move">Out</span>':d==null?'':!d?'<span class="tmo-diff z">—</span>'
    :`<span class="tmo-diff ${d>0?'up':'dn'}" title="${d>0?'Up':'Down'} ${Math.abs(d)} since the move (#${was} the day before)">${d>0?'▲':'▼'} ${Math.abs(d)}</span>`;
  const story=x.url&&!x.pay?`<a class="ofn-read" href="${esc(x.url)}" target="_blank" rel="noopener" aria-label="Read the story">Read ↗</a>`:'';
  return `<tr class="ofn-mr${R?' tm-row':''}"${R?` data-ofn-rank="${p.id}" tabindex="0"`:''}>
    <td class="ofn-md">${when}</td><td>${tmoWho(ofnAs(x,p),`<span class="ofn-mdate">${when} · </span>${R?R.pos+R.posRank:esc(p.pos)}`)}</td>
    <td class="ofn-mm"><span>${ofnMoveText(x,p)}</span>${story}</td><td class="r"><b class="tm-score">${now||'—'}</b>${chg?`<span class="ofn-mchg">${chg}</span>`:''}</td><td class="r ofn-mc">${chg}</td><td class="ofn-ms">${ofnStar(p)}</td></tr>`}
function ofnMoves(list,loading){const pos=OFN.pos,pro=tmoIsPro();
  const seg=[['ALL','All'],['QB','QB'],['RB','RB'],['WR','WR'],['TE','TE']].map(([v,l])=>`<button type="button" data-ofn-pos="${v}" aria-pressed="${v===pos}">${l}</button>`).join('');
  let rows='',wk='';
  list.forEach(x=>{const m=ofnDay0(x.at);m.setDate(m.getDate()-(m.getDay()+6)%7);const k=m.toDateString();
    if(k!==wk){wk=k;rows+=`<tr class="tmo-tier">${ofnBar('Week of '+m.toLocaleDateString('en-US',{month:'short',day:'numeric'}),'','td')}</tr>`}rows+=ofnMoveRow(x)});
  const lock=pro?'':` <a class="ofn-thlock" href="${tmoSignedIn()?'#account-plan':'#signin'}" title="Pro: sign in free to see how each move changed his rank">${TMO_LOCK}</a>`;
  return `<section class="ofn-sec"><div class="tmo-toolbar"><div class="seg" role="group" aria-label="Position">${seg}</div></div>
    ${loading&&!list.length?ofnSk(6):list.length?`<div class="tablebox tm-table ofn-mt"><table>
      <thead><tr><th>Date</th><th>Player</th><th>Move</th><th class="r" title="TradeMetric rank now">TM rank</th><th class="r" title="How many spots his TM rank moved since the day before the move">Since move${lock}</th><th aria-label="Follow"></th></tr></thead>
      <tbody>${rows}</tbody></table></div>`
      :ofnEmpty(`No confirmed moves${pos==='ALL'?'':' at '+pos} in the last ${OFN_MOVE_DAYS} days.`)}
    ${loading?'':ofnQuiet(list)}<p class="note tmo-foot">Confirmed moves for TradeMetric top-${OFN_TOP} players in the last ${OFN_MOVE_DAYS} days. Select a player to see him in the Rankings.</p></section>`}

/* ---------- Following tab: who you follow, and a search to follow more ---------- */
function ofnFollowList(F){const ids=[...F].filter(id=>byId[id]),max=16,show=OFN.allF?ids:ids.slice(0,max);
  return `<div class="ofn-fol"><div class="ofn-pcs">${show.map(id=>{const p=byId[id],own=!(S.following||[]).includes(id);
      return `<span class="ofn-pc">${tmoJy(p)}${esc(p.n)}${own?'<em title="On one of your league rosters">Roster</em>':`<button type="button" data-follow="${id}" aria-label="Unfollow ${esc(p.n)}">×</button>`}</span>`}).join('')}
      ${ids.length>max?`<button type="button" class="ofn-more" data-ofn-allf>${OFN.allF?'Show fewer':`+${ids.length-max} more`}</button>`:''}</div>
    <div class="tmo-toolbar ofn-fol-add"><input type="search" id="ofn-q" placeholder="Follow a player" autocomplete="off" aria-label="Find a player to follow" value="${esc(OFN.q)}"></div><ul id="ofn-q-res" class="ofn-q-res"></ul></div>`}
function ofnSearch(){const box=document.getElementById('ofn-q-res');if(!box)return;const q=norm(OFN.q||'').trim();if(q.length<2){box.innerHTML='';return}
  const R=ofnRanks(),F=ofnFollowed();
  const hits=POOL.filter(p=>p.pos!=='DST'&&p.pos!=='K'&&norm(p.n).includes(q)).sort((a,b)=>((R[a.id]||{}).rank||999)-((R[b.id]||{}).rank||999)).slice(0,6);
  box.innerHTML=hits.length?hits.map(p=>`<li>${tmoWho(p,R[p.id]?'TM #'+R[p.id].rank:'')}${F.has(p.id)?'<em>Following</em>':`<button type="button" class="btn small" data-follow="${p.id}">Follow</button>`}</li>`).join('')
    :'<li class="note">No players match.</li>'}

/* ---------- the page: a rail (title, countdown, tabs) beside the list, like the Rankings page header ---------- */
function ofnCountdown(){const c=ofnNext();if(!c)return '';
  return `<div class="ofn-cd" role="note"><span class="ofn-cd-l">${esc(c.l)}</span><b class="tm-score ofn-cd-n">${c.days===0?'Today':c.days}${c.days?`<small> day${c.days===1?'':'s'}</small>`:''}</b><span class="ofn-cd-d">${c.t.toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'})}</span></div>`}
function renderOffNews(){const el=document.getElementById('news-body');if(!el)return;if(!OFN_TABS.some(([k])=>k===OFN.f))OFN.f='feed';
  /* opening #news directly: app.js draws the first page before its later helpers exist, so wait for it to finish loading */
  try{wordIn;normT;teamName;isFollowing}catch(e){setTimeout(renderOffNews,0);return}
  ofnLoad();if(tmoIsPro())ofnLoadHist();
  el.innerHTML=`<div class="ofn-lay"><aside class="ofn-side" aria-label="News sections">
      <header class="hero ofn-head"><div><div class="kicker">Offseason</div><h1>News</h1></div></header>
      ${ofnCountdown()}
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
    if(loading)html=ofnSk(6);
    else{html=ofnSec('Players you follow','',ofnList(mine))+ofnSec('Around the league','Fantasy-relevant players',ofnList(lg));
      html=(html||ofnEmpty('Quiet around the league. Trades, signings, releases, retirements, coaching changes, big injuries and suspensions for fantasy-relevant players show up here as they happen.'))+ofnQuiet(feed)}}
  else if(f==='following'){
    if(!signed)html=ofnEmpty(`${TMO_LOCK}Sign in to follow players. Their moves show up here first, and the big ones land in your alerts.`,'<a class="btn accent small" href="#signin">Sign in free</a>');
    else if(!F.size)html=ofnEmpty('You aren’t following anyone yet. Star players in the Rankings to follow them.','<a class="btn" href="#tmrank">Open the Rankings</a>');
    else html=ofnSec('Following',`${F.size} player${F.size===1?'':'s'} · your follows and your league rosters`,ofnFollowList(F))
      +(loading?ofnSk(3):ofnSec('Their news','Last 14 days',ofnList(mine)||ofnEmpty('Nothing on your players in the last 14 days.')))+(loading?'':ofnQuiet(mine));}
  else{const pos=OFN.pos;html=ofnMoves(pos==='ALL'?moves:moves.filter(x=>{const p=ofnPlayer(x.pid);return p&&p.pos===pos}),loading)}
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
/* one story open at a time, like the Rankings breakdown */
function ofnToggle(k){OFN.open=OFN.open===k?null:k;ofnRenderBody();const r=[...document.querySelectorAll('[data-ofn-open]')].find(x=>x.dataset.ofnOpen===k);if(r)r.focus({preventScroll:true})}
/* the ☆ is handled by js/mockdraft.js (it stops the click); redraw the News rows after it has saved */
document.addEventListener('click',e=>{if(e.target.closest&&e.target.closest('[data-md-fav]')&&document.getElementById('ofn-feed'))setTimeout(ofnRepaint,0)},true);
document.addEventListener('click',e=>{const t=e.target;if(!t.closest)return;
  const f=t.closest('[data-ofn-f]');if(f){OFN.f=f.dataset.ofnF;OFN.open=null;ofnRenderBody();return}
  const ps=t.closest('[data-ofn-pos]');if(ps){OFN.pos=ps.dataset.ofnPos;ofnRenderBody();return}
  if(t.closest('[data-ofn-allf]')){OFN.allF=!OFN.allF;ofnRenderBody();return}
  const lk=t.closest('a[data-ofn-rank]');if(lk){e.preventDefault();ofnGoRank(lk.dataset.ofnRank);return}
  if(t.closest('a,button,input'))return;
  const o=t.closest('[data-ofn-open]');if(o){ofnToggle(o.dataset.ofnOpen);return}
  const r=t.closest('[data-ofn-rank]');if(r){ofnGoRank(r.dataset.ofnRank);return}});
document.addEventListener('keydown',e=>{if(e.key!=='Enter'&&e.key!==' ')return;const t=e.target;if(!t.closest)return;
  if(t.matches('[data-ofn-open]')){e.preventDefault();ofnToggle(t.dataset.ofnOpen);return}
  if(t.matches('tr[data-ofn-rank]')){e.preventDefault();ofnGoRank(t.dataset.ofnRank)}});
document.addEventListener('input',e=>{if(e.target.id!=='ofn-q')return;OFN.q=e.target.value;ofnSearch()});
