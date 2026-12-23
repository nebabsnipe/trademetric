/* Offseason mode: the mode switch, the offseason Home page and TradeMetric Rankings.
   Loaded after app.js. Styles are in the "Offseason mode" block at the end of css/styles.css.

   TM Score blends expert consensus, the market (ADP) and the TradeMetric opportunity score.
   The weights are in TMO_W. All three parts are put on the same scale (the market's value curve
   at each position) before they are blended, so a QB rank and an RB rank mean the same thing.

   Preview data note: until offseason consensus and ADP feeds exist, consensus = rest-of-season expert
   ranks (data/nfl.json "ros") and market = FantasyCalc redraft values (data/market.json "fc1"). */
var TMO_W={cons:.40,adp:.275,tm:.325};
/* BETA: is the beta on (every signed-in account gets Pro free)? This follows the one switch, TM_BETA_PRO in
   Vercel, through js/plan.js. There is no separate switch here any more. */
function tmoBeta(){return typeof tmBeta==='function'?tmBeta():true}
var TMO_MODE_KEY='tm_mode_override',TMO_PRO_KEY='tm_pro_preview';
var TMO={rows:null,pos:'ALL',view:'all',q:'',open:null,limit:100,market:null,takes:{}};
/* Pro tools that have a tab in the offseason nav. Signed out they show a locked page; signed in, a Coming soon page. */
var TMO_PRO_TABS=['recap','drafttools','leaguefit'];
var TMO_PUBLIC=['home','tmrank'].concat(TMO_PRO_TABS);
/* public without sign-in: the offseason pages, plus News while in offseason mode (js/offnews.js) */
function tmoPublic(t){return TMO_PUBLIC.includes(t)||(t==='news'&&tmoMode()==='off')}
var TMO_IS_PREVIEW=!/(^|\.)trademetric\.app$/.test(location.hostname);

/* ---------- mode ---------- */
function tmoOverride(){try{return localStorage.getItem(TMO_MODE_KEY)}catch(e){return null}}
function tmoMode(){
  const o=tmoOverride();if(o==='off'||o==='in')return o;
  /* No league connected (signed out, or still on the sample league) -> offseason */
  const hasLeague=typeof USER!=='undefined'&&USER&&typeof S!=='undefined'&&S&&!S.example&&!S.noLeague;
  /* the league on screen finished a while ago -> offseason too */
  return hasLeague&&Date.now()<tmoSeasonEnd()+TMO_OFF_DAYS*864e5?'in':'off';
}
/* How long after a league's last playoff week its owner stays on the in-season site before it switches to offseason.
   The Recap tab opens as soon as the league ends, so it can be watched during these days. */
var TMO_OFF_DAYS=7;
/* when the league on screen ends (S.real.endAt, set by the league sync in js/app.js). A league that doesn't say (typed in
   by hand, or a private one that can't be read) counts as over at the regular season's end, which makes it mid-January. */
function tmoSeasonEnd(){return (S.real&&S.real.endAt)||lgWeekEnd(18)}
function tmoLeagueOver(){return tmoSignedIn()&&typeof S!=='undefined'&&!!S&&!S.example&&!S.noLeague&&!!(S.real&&S.real.src)&&Date.now()>=tmoSeasonEnd()}
function tmoApplyMode(){
  const m=tmoMode(),was=TMO.mode;TMO.mode=m;document.body.classList.toggle('lg-over',tmoLeagueOver());
  /* the league just switched to offseason while an in-season page was open: go to the offseason Home */
  if(was==='in'&&m==='off'&&tmoSignedIn()&&['team','trade','season','hub','rankings'].includes(document.body.dataset.tab))setTimeout(()=>{if(tmoMode()==='off')location.hash='home'},0);document.body.classList.toggle('mode-off',m==='off');document.body.classList.toggle('mode-in',m==='in');
  document.body.classList.toggle('tmo-is-pro',tmoIsPro());
  const p=document.getElementById('mode-pill');
  if(p){p.dataset.mode=m;p.querySelector('.mp-l').textContent=m==='off'?'Offseason':'In-season';p.title='Switch to '+(m==='off'?'in-season':'offseason')+' mode'}
}
function tmoSetMode(m){
  try{localStorage.setItem(TMO_MODE_KEY,m)}catch(e){}
  tmoApplyMode();
  const target=m==='off'?'home':'team';
  if(location.hash.slice(1)===target)go(target);else location.hash=target;
}
function tmoHomeTab(){return tmoMode()==='off'?'home':'team'}
function tmoSignedIn(){return typeof USER!=='undefined'&&!!USER}
function tmoIsPro(){
  if(typeof tmIsPro==='function'){if(tmIsPro())return true}
  else{if(tmoSignedIn())return true;if(typeof PROFILE!=='undefined'&&PROFILE&&PROFILE.plan&&PROFILE.plan!=='free')return true}
  try{return TMO_IS_PREVIEW&&localStorage.getItem(TMO_PRO_KEY)==='1'}catch(e){return false}
}

/* ---------- the TM Score ---------- */
var TMO_PEAK={QB:[26,33],RB:[23,26],WR:[24,28],TE:[25,29]};
var TMO_CAP={QB:36,RB:72,WR:96,TE:36};
function tmoHalfPPR(p){return (p.pyd||0)/25+(p.ptd||0)*4-(p.int||0)*2+(p.ryd||0)/10+(p.rtd||0)*6+(p.rec||0)*.5+(p.recyd||0)/10+(p.rectd||0)*6-(p.fl||0)*2}
function tmoPct(list,key){
  const v=list.filter(r=>r[key]!=null).map(r=>r[key]).sort((a,b)=>a-b),n=v.length;
  list.forEach(r=>{if(r[key]==null){r[key+'P']=.35;return}let lo=0;while(lo<n&&v[lo]<r[key])lo++;r[key+'P']=n>1?lo/(n-1):.5});
}
function tmoBuild(){
  const D=window.NFL_DATA,M=TMO.market||(typeof MARKET!=='undefined'?MARKET:null);if(!D)return null;
  const fc=(M&&M.fc1)||{},ros=D.ros||{},dyn=D.dyn||{},exp=D.exp||{},eff=D.eff||{},depth=D.depth||{};
  let all=D.players.filter(x=>TMO_PEAK[x[2]]).map(([id,n,pos,t,st,inj,pr,log])=>{
    const o={id,n,pos,t};D.fields.forEach((f,k)=>o[f]=pr[k]);
    const g=(log||[]).length;o.g=g;o.ppg=tmoHalfPPR(o);
    o.age=dyn[id]?dyn[id][2]:null;o.age1=o.age!=null?o.age+1:null; /* age next season */
    o.ecr=ros[id]?ros[id][0]:null;o.fc=fc[id]||null;
    const e=exp[id];o.xfpg=e&&g?e[2]/g:null;o.fpoeg=e&&g?e[3]/g:null;
    o.wopr=eff[id]&&o.pos!=='QB'?eff[id][0]:null;o.dep=depth[id]?depth[id][0]:null;
    return o});
  /* team offense = skill players' half-PPR points per game */
  const off={};all.forEach(o=>{if(o.g)off[o.t]=(off[o.t]||0)+o.ppg});all.forEach(o=>o.off=off[o.t]||null);
  const out=[];
  Object.keys(TMO_PEAK).forEach(pos=>{
    let L=all.filter(o=>o.pos===pos&&(o.ecr!=null||o.fc!=null));
    L.sort((a,b)=>(a.ecr??999)-(b.ecr??999)||(b.fc||0)-(a.fc||0));L=L.slice(0,TMO_CAP[pos]);
    /* the market's value curve at this position */
    const curve=L.map(o=>o.fc).filter(Boolean).sort((a,b)=>b-a);
    const at=r=>{if(!curve.length)return 0;if(r<=1)return curve[0];const i=r-1,lo=Math.floor(i),f=i-lo;
      if(lo+1<curve.length)return curve[lo]*(1-f)+curve[lo+1]*f;const last=curve[curve.length-1];return last*Math.pow(.93,i-(curve.length-1))};
    const mk=[...L].sort((a,b)=>(b.fc||0)-(a.fc||0));mk.forEach((o,i)=>o.mPos=o.fc?i+1:null);
    ['xfpg','fpoeg','wopr','off'].forEach(k=>tmoPct(L,k));
    L.forEach(o=>{
      const [a,b]=TMO_PEAK[pos];let ageF=.6;if(o.age1!=null)ageF=o.age1<a?Math.max(.55,1-.08*(a-o.age1)):o.age1>b?Math.max(0,1-.14*(o.age1-b)):1;
      const depF=o.dep==null?.4:o.dep===1?1:o.dep===2?.55:.25;
      let opp=pos==='QB'?.55*o.xfpgP+.12*o.fpoegP+.13*ageF+.10*depF+.10*o.offP
                        :.40*o.xfpgP+.15*o.woprP+.10*o.fpoegP+.15*ageF+.10*depF+.10*o.offP;
      if(o.g<4)opp=.5+(opp-.5)*o.g/4; /* small samples pulled toward average */
      o.opp=opp;o.ageF=ageF;o.depF=depF;
    });
    const op=[...L].sort((a,b)=>b.opp-a.opp);op.forEach((o,i)=>o.oPos=i+1);
    L.forEach(o=>{
      const nm=curve.length;
      o.vCons=at(o.ecr!=null?o.ecr:(o.mPos||nm+1));
      o.vAdp=o.fc?o.fc:at(Math.max(o.ecr||0,nm+1));
      o.vTm=at(o.oPos);
      out.push(o);
    });
  });
  const top=Math.max(...out.map(o=>Math.max(o.vCons,o.vAdp,o.vTm)))||1;
  out.forEach(o=>{o.sCons=o.vCons/top*100;o.sAdp=o.vAdp/top*100;o.sTm=o.vTm/top*100;o.raw=TMO_W.cons*o.sCons+TMO_W.adp*o.sAdp+TMO_W.tm*o.sTm});
  const best=Math.max(...out.map(o=>o.raw))||1;out.forEach(o=>o.score=o.raw/best*100);
  out.sort((a,b)=>b.score-a.score);out.forEach((o,i)=>o.rank=i+1);
  [...out].sort((a,b)=>b.vAdp-a.vAdp).forEach((o,i)=>o.mRank=i+1);
  [...out].sort((a,b)=>b.vCons-a.vCons).forEach((o,i)=>o.cRank=i+1);
  const pc={};out.forEach(o=>{pc[o.pos]=(pc[o.pos]||0)+1;o.posRank=pc[o.pos]});
  out.forEach(o=>{o.diff=o.mRank-o.rank;const need=Math.max(6,Math.round(.12*Math.min(o.rank,o.mRank)));
    o.tag=o.diff>=need&&o.rank<=150?'sleeper':o.diff<=-need&&o.mRank<=150?'bust':null;o.grade=tmoGrade(o)});
  return out;
}
function tmoGrade(o){
  /* opportunity grade: where his opportunity score sits among everyone at his position */
  const p=o.oPos/TMO_CAP[o.pos];return p<=.06?'A+':p<=.15?'A':p<=.25?'B+':p<=.38?'B':p<=.5?'C+':p<=.65?'C':p<=.8?'D':'F';
}
function tmoTiers(list){
  /* a new tier starts where the drop to the next player is much bigger than the drops around it */
  let t=1;list.forEach((o,i)=>{
    if(i===0){o.tier=1;o.tierStart=true;return}
    const gap=list[i-1].score-o.score,win=[];for(let j=Math.max(1,i-6);j<=Math.min(list.length-1,i+6);j++)if(j!==i)win.push(list[j-1].score-list[j].score);
    win.sort((a,b)=>a-b);const med=win.length?win[Math.floor(win.length/2)]:0;
    const since=i-list.findLastIndex((x,k)=>k<i&&x.tierStart);
    if((gap>Math.max(.6,2.2*med)&&since>=3)||since>=16){t++;o.tierStart=true}else o.tierStart=false;o.tier=t});
}
function tmoRows(){if(!TMO.rows)TMO.rows=tmoBuild();return TMO.rows||[]}

/* ---------- shared bits ---------- */
var TMO_LOCK='<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';
function tmoPctW(x){return +(x*100).toFixed(1)+'%'}
function tmoDiff(d){if(!d)return '<span class="tmo-diff z">—</span>';return `<span class="tmo-diff ${d>0?'up':'dn'}" title="${d>0?'TradeMetric ranks him '+d+' spots higher than the market':'TradeMetric ranks him '+(-d)+' spots lower than the market'}">${d>0?'▲':'▼'} ${Math.abs(d)}</span>`}
/* the position|team chip: position half in the position colors, team half in the team's main color (TEAM_COLORS in
   js/teams.js). No team or an unknown one: "FA" in muted text on the grey surface. */
function tmoTeam(t,cls){const c=t&&typeof TEAM_COLORS!=='undefined'?TEAM_COLORS[t]:null;cls=cls?' '+cls:'';
  return c?`<span class="tmo-tm${cls}${teamDark(t)?' dk':''}" style="--tb:${c.bg};--tf:${c.fg}">${esc(t)}</span>`:`<span class="tmo-tm fa${cls}">FA</span>`}
function tmoChip(pos,t){return `<span class="tmo-chip"><span class="tmo-pos p-${esc(pos)}">${esc(pos)}</span>${tmoTeam(t)}</span>`}
/* the follow star on a player row (Rankings and offseason News): signed in only */
function tmoStar(id,n){if(!tmoSignedIn()||typeof S==='undefined'||!S)return '';const on=(S.following||[]).includes(id);
  return `<button type="button" class="md-rkfav${on?' on':''}" data-md-fav="${id}" data-n="${esc(n)}" aria-pressed="${on}" title="${on?'Favorite. Click to remove':'Add to favorites: his news comes first and he is starred in your mock drafts'}" aria-label="${on?'Remove from favorites':'Add to favorites'}">${on?'★':'☆'}</button>`}
/* the jersey tile (jersey() in js/app.js, offseason style), with the News injury badge when he's ruled out */
function tmoJy(p){if(typeof jersey!=='function')return '';let m=null;try{m=typeof tmnInjMark==='function'?tmnInjMark(p.id):null}catch(e){}
  const c=typeof TEAM_COLORS!=='undefined'&&TEAM_COLORS[p.t],n=typeof NUM!=='undefined'?NUM[p.id]:null;
  return `<span class="tmo-jy${c&&teamDark(p.t)?' dk':''}" title="${esc((c?p.t:'Free agent')+(n!=null?' · #'+n:''))}">${jersey({id:p.id,n:p.n,pos:p.pos,t:c?p.t:''},false,{off:true})}${m?tmnInjBadge(m):''}</span>`}
/* jersey, name, then [POS|TEAM] and the rest of the line */
function tmoWho(p,rest){return `<span class="tmo-pl">${tmoJy(p)}<span class="tmo-nm"><b>${esc(p.n)}</b><small>${tmoChip(p.pos,p.t)}${rest?`<span>${rest}</span>`:''}</small></span></span>`}
function tmoName(o){return tmoWho(o,`${o.pos}${o.posRank}${o.age1!=null?' · Age '+Math.floor(o.age1):''}`)}
function tmoUpdated(){const d=window.NFL_DATA&&window.NFL_DATA.rosDate;if(!d)return '';const x=new Date(d+'T12:00:00');return 'Updated '+x.toLocaleDateString('en-US',{month:'short',day:'numeric'})}

/* ---------- Home ---------- */
function renderOffHome(){
  const el=document.getElementById('off-home');if(!el)return;const R=tmoRows();
  const top=R.slice(0,10),sl=R.filter(o=>o.tag==='sleeper').sort((a,b)=>b.diff/b.mRank-a.diff/a.mRank).slice(0,5),
        bu=R.filter(o=>o.tag==='bust').sort((a,b)=>a.diff/a.rank-b.diff/b.rank).slice(0,5);
  const signed=typeof USER!=='undefined'&&USER,pro=tmoIsPro();
  const mini=(L,kind)=>L.length?L.map(o=>`<li><a href="#tmrank" data-tmo-go="${o.id}">${tmoName(o)}<span class="tmo-mini-r"><span class="tmo-rk">#${o.rank}</span>${tmoDiff(o.diff)}</span></a></li>`).join(''):`<li class="note">No ${kind} right now.</li>`;
  const TOOLS=[
    ['Season Recap','Your season, card by card: best and worst trades, your best waiver add and how your standing moved week to week.','recap'],
    ['League-fit rankings','The rankings re-sorted for your league’s scoring, roster spots and your own roster needs.','fit'],
    ['TM Score breakdown','See exactly why we rank each player where we do: consensus, market and our opportunity model.','why'],
    ['Draft pick values','Is 1.04 worth more than 1.07 plus a 3rd? Grade any pick trade before your draft.','picks'],
    ['Mock drafts','Practice against opponents that draft like real leagues, then get your draft graded.','mock'],
    ['Trade analyzer','When the season starts: grades every trade with your league’s standings and lineups.','trade']];
  el.innerHTML=`
  <div class="tmo-hero">
    <div class="tmo-hero-in">
      <div class="kicker">Offseason</div>
      <h1>Get ready for your next draft.</h1>
      <p>TradeMetric Rankings blend expert consensus, the market and our own opportunity model into one number, so you see who the market is missing before your league does.</p>
      <div class="tmo-cta">
        <a class="btn accent tmo-big" href="#tmrank">See the rankings</a>
        ${signed?'':'<a class="btn tmo-big tmo-ghost" href="#signin">Sign in</a>'}
      </div>
    </div>
    <dl class="tmo-hero-stats">
      <div><dt>Players ranked</dt><dd>${R.length}</dd></div>
      <div><dt>Sleepers flagged</dt><dd>${R.filter(o=>o.tag==='sleeper').length}</dd></div>
      <div><dt>Busts flagged</dt><dd>${R.filter(o=>o.tag==='bust').length}</dd></div>
    </dl>
  </div>

  <div class="tmo-grid">
    <section class="card tmo-top">
      <div class="card-h"><h2>Top 10</h2><a class="tmo-link" href="#tmrank">Full rankings →</a></div>
      <ol class="tmo-top-list">${top.map(o=>`<li><a href="#tmrank" data-tmo-go="${o.id}"><span class="tmo-rk">${o.rank}</span>${tmoName(o)}<span class="tmo-score-mini"><b>${o.score.toFixed(1)}</b><small>TM Score</small></span></a></li>`).join('')}</ol>
    </section>
    <div class="tmo-sb">
      <section class="card tmo-sb-card sl">
        <div class="card-h"><h2>Sleepers</h2><span class="note">We rank them well above the market</span></div>
        <ul class="tmo-mini">${mini(sl,'sleepers')}</ul>
        <a class="tmo-link" href="#tmrank" data-tmo-view="sleeper">All sleepers →</a>
      </section>
      <section class="card tmo-sb-card bu">
        <div class="card-h"><h2>Busts</h2><span class="note">The market likes them more than we do</span></div>
        <ul class="tmo-mini">${mini(bu,'busts')}</ul>
        <a class="tmo-link" href="#tmrank" data-tmo-view="bust">All busts →</a>
      </section>
    </div>
  </div>

  <section class="tmo-pro">
    <div class="tmo-pro-h">
      <div><div class="kicker">TradeMetric Pro</div><h2>Built for your league, not everyone's.</h2>
      <p>The rankings are free. Pro turns them into decisions for your team.${tmoBeta()?' <b>Free for every account during the beta.</b>':''}</p></div>
      ${pro?`<span class="tmo-pro-on">${tmoBeta()?'Pro active · free during beta':'Pro active'}</span>`:`<a class="btn accent" href="${signed?'#account':'#signin'}">${signed?'See Pro plans':tmoBeta()?'Sign in for free Pro':'Sign in to get Pro'}</a>`}
    </div>
    <div class="tmo-tools">${TOOLS.map(([h,p,k])=>`<div class="tmo-tool"><div class="tmo-tool-h"><h3>${h}</h3>${pro?'':'<span class="tmo-lock">'+TMO_LOCK+'Pro</span>'}</div><p>${p}</p>${k==='trade'||k==='picks'||k==='fit'?'<span class="tmo-soon">Coming soon</span>':k==='recap'?'<a class="tmo-link" href="#recap">Open Recap →</a>':k==='mock'?'<a class="tmo-link" href="#drafttools">Open Draft Tools →</a>':''}</div>`).join('')}</div>
  </section>
  ${TMO_IS_PREVIEW&&!tmoBeta()?`<p class="tmo-dev note">Preview only: <button class="btn small" type="button" data-tmo-pro>${pro?'View as free':'View as Pro'}</button> Consensus and market numbers use this season's rest-of-season data until the offseason feeds are added.</p>`:''}`;
}

/* ---------- Rankings ---------- */
function renderTmRank(){
  const el=document.getElementById('tm-rank');if(!el)return;const R=tmoRows(),pro=tmoIsPro();
  const signed=tmoSignedIn()&&typeof S!=='undefined'&&!!S;
  let L=TMO.pos==='ALL'?R.slice():R.filter(o=>o.pos===TMO.pos);
  tmoTiers(L);
  if(TMO.view!=='all')L=L.filter(o=>o.tag===TMO.view);
  if(TMO.q){const q=TMO.q.toLowerCase();L=L.filter(o=>o.n.toLowerCase().includes(q)||(o.t||'').toLowerCase()===q)}
  const filtered=TMO.view!=='all'||TMO.q,shown=filtered?L:L.slice(0,TMO.limit);
  const seg=(attr,cur,opts)=>opts.map(([v,l])=>`<button type="button" data-${attr}="${v}" aria-pressed="${v===cur}">${l}</button>`).join('');
  const rows=shown.map(o=>{
    const tierRow=!filtered&&o.tierStart?`<tr class="tm-tier"><td class="tm-tierbar" colspan="8">Tier ${o.tier}</td></tr>`:'';
    const open=TMO.open===o.id;
    return tierRow+`<tr class="tm-row tmo-row${open?' open':''}" data-tmo-row="${o.id}" tabindex="0" aria-expanded="${open}">
      <td class="r tm-rk tmo-rkc">${o.rank}</td>
      <td>${tmoName(o)}${o.tag?`<span class="tmo-tag ${o.tag}">${o.tag==='sleeper'?'Sleeper':'Bust'}</span>`:''}${signed?tmoStar(o.id,o.n):''}</td>
      <td class="tmo-sc"><span class="tmo-bar"><i style="width:${Math.max(4,o.score).toFixed(1)}%"></i></span><b class="tm-num">${o.score.toFixed(1)}</b></td>
      <td class="r">${tmoDiff(o.diff)}</td>
      <td class="r num">${o.cRank}</td>
      <td class="r num">${o.mRank}</td>
      <td class="c"><span class="tmo-grade g-${o.grade[0]}">${o.grade}</span></td>
      <td class="r num">${o.g?o.ppg.toFixed(1):'—'}</td></tr>`+
      (open?`<tr class="tmo-why"><td class="tm-why" colspan="8">${tmoWhy(o,pro)}</td></tr>`:'');
  }).join('');
  el.innerHTML=`
  <div class="hero tmo-rank-hero">
    <div><div class="kicker">Offseason · ${tmoUpdated()}</div><h1>TradeMetric Rankings</h1>
    <p>Half-PPR redraft. Ranked by TM Score, our blend of expert consensus, the market and TradeMetric's opportunity model. Select a player to see why.</p></div>
  </div>
  <div class="tm-toolbar tmo-toolbar">
    <div class="seg" role="group" aria-label="Position">${seg('tmo-pos',TMO.pos,[['ALL','All'],['QB','QB'],['RB','RB'],['WR','WR'],['TE','TE']])}</div>
    <div class="seg" role="group" aria-label="Show">${seg('tmo-view',TMO.view,[['all','Everyone'],['sleeper','Sleepers'],['bust','Busts']])}</div>
    <input type="search" id="tmo-q" placeholder="Search players or teams" value="${esc(TMO.q)}" aria-label="Search players or teams">
  </div>
  <div class="tablebox tm-table tmo-table"><table>
    <thead><tr><th class="r">#</th><th>Player</th><th title="TradeMetric Score, 0 to 100">TM Score</th><th class="r" title="How many spots higher (▲) or lower (▼) we rank him than the market">vs Market</th><th class="r" title="Expert consensus rank">Experts</th><th class="r" title="Market rank (average draft position)">Market</th><th class="c" title="Opportunity grade at his position: volume, role, age, depth chart and offense">Opp.</th><th class="r" title="Half-PPR points per game this season">2026 Pts/G</th></tr></thead>
    <tbody>${rows||'<tr><td colspan="8" class="note" style="padding:24px">No players match.</td></tr>'}</tbody></table></div>
  ${!filtered&&L.length>shown.length?`<div class="rank-more"><button class="btn" type="button" data-tmo-more>Show ${Math.min(50,L.length-shown.length)} more</button></div>`:''}
  <p class="note tmo-foot">Tiers break where the score drops off the most. Ages are for next season.</p>`;
  if(TMO.open&&pro){const o=R.find(r=>r.id===TMO.open);if(o)tmoTakeLoad(o)}
}
function tmoOrd(n){const t=n%100;return n+(t>=11&&t<=13?'th':['th','st','nd','rd'][n%10]||'th')}
function tmoWhy(o,pro){
  const bar=(l,v,c)=>`<div class="tmo-wb"><span>${l}</span><span class="tmo-bar ${c}"><i style="width:${Math.max(3,v).toFixed(0)}%"></i></span><b>${v.toFixed(0)}</b></div>`;
  const f=(l,v)=>`<li><span>${l}</span><b>${v}</b></li>`,pct=x=>x==null?'':' · '+tmoOrd(Math.round(x*100))+' pct';
  const inner=`<div class="tmo-why-in">
    <div class="tmo-why-col"><h4>Score parts</h4>${bar('Experts',o.sCons,'c')}${bar('Market',o.sAdp,'m')}${bar('TradeMetric model',o.sTm,'t')}
      <ul class="tmo-facts">
      ${f('Expected points per game',o.xfpg!=null?o.xfpg.toFixed(1)+pct(o.xfpgP):'—')}
      ${o.pos!=='QB'?f('Receiving role (WOPR)',o.wopr!=null?o.wopr.toFixed(2)+pct(o.woprP):'—'):''}</ul></div>
    <div class="tmo-why-col tmo-take" data-tmo-take="${o.id}">${pro?tmoTakeHtml(o):tmoTakeGhost()}</div></div>`;
  return pro?inner:`<div class="tmo-locked"><div class="tmo-blur" aria-hidden="true">${inner}</div><div class="tmo-unlock">${TMO_LOCK}<b>See why we rank ${esc(o.n.replace(/\s+(Jr\.?|Sr\.?|II|III|IV|V)$/,'').split(' ').slice(-1)[0])} #${o.rank}</b><span>${tmoBeta()?'Sign in to see the score breakdown and our take on him. Pro is free during the beta.':'The score breakdown and our take on him are part of TradeMetric Pro.'}</span><a class="btn accent small" href="${tmoSignedIn()?'#account':'#signin'}">${tmoBeta()?'Sign in free':'Get Pro'}</a></div></div>`;
}

/* ---------- the TradeMetric take (Pro): written on the server by AI the first time a panel is opened ---------- */
var TMO_OUTLOOK={growing:['Growing','His role looks set to get bigger','<path d="M5 17l6-6 4 4 5-7"/><path d="M15 8h5v5"/>'],
  steady:['Steady','His role looks about the same','<path d="M4 12h15"/><path d="M14 7l5 5-5 5"/>'],
  threatened:['Threatened','His role could shrink','<path d="M5 7l6 6 4-4 5 7"/><path d="M15 16h5v-5"/>']};
function tmoTakeHead(tag){return `<div class="tmo-take-h"><h4>TradeMetric take</h4>${tag||''}</div>`}
function tmoTakeGhost(){return tmoTakeHead('<span class="tmo-out ghost"></span>')+'<div class="tmo-take-sk still"><i></i><i></i><i></i></div>'}
function tmoTakeHtml(o){
  const t=TMO.takes[o.id];
  if(!t||t.st==='load')return tmoTakeHead()+'<div class="tmo-take-sk" role="status" aria-label="Writing the take"><i class="skel"></i><i class="skel"></i><i class="skel"></i></div>';
  if(t.st==='ok'){const k=TMO_OUTLOOK[t.outlook]||TMO_OUTLOOK.steady,d=t.updated?new Date(t.updated):null;
    return tmoTakeHead(`<span class="tmo-out ${esc(t.outlook)}" title="Role outlook: ${k[1]}"><svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${k[2]}</svg><span class="tmo-out-l">Role</span>${k[0]}</span>`)+
      `<p class="tmo-take-t">${esc(t.take)}</p>${d&&!isNaN(d)?`<p class="tmo-take-d">Updated ${d.toLocaleDateString('en-US',{month:'short',day:'numeric'})}</p>`:''}`}
  const msg={signin:'Sign in again to see the take.',pro:'The take is part of TradeMetric Pro.',rate:'That’s a lot of takes in an hour. Try again in a bit.',ai_off:'Takes aren’t switched on yet.'}[t.code]||'We couldn’t load the take.';
  return tmoTakeHead()+`<p class="tmo-take-t muted">${msg}${t.code==='signin'||t.code==='pro'||t.code==='ai_off'?'':` <button class="btn small" type="button" data-tmo-take-retry="${o.id}">Try again</button>`}</p>`;
}
async function tmoToken(){try{if(typeof SB!=='undefined'&&SB){const {data}=await SB.auth.getSession();return data&&data.session?data.session.access_token:null}}catch(e){}return null}
function tmoTakePaint(o){const el=document.querySelector(`[data-tmo-take="${o.id}"]`);if(el&&tmoIsPro())el.innerHTML=tmoTakeHtml(o)}
async function tmoTakeLoad(o,force){
  const cur=TMO.takes[o.id];if(cur&&!force&&(cur.st==='load'||cur.st==='ok'||Date.now()-cur.at<60e3))return;
  TMO.takes[o.id]={st:'load',at:Date.now()};tmoTakePaint(o);
  let out={st:'err',code:'net',at:Date.now()};
  try{
    const tok=await tmoToken();
    if(!tok)out.code='signin';
    else{
      const r1=x=>x==null?null:+x.toFixed(3);
      const r=await fetch('/api/take',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+tok},
        body:JSON.stringify({id:o.id,n:o.n,pos:o.pos,t:o.t,age:o.age,rank:o.rank,posRank:o.posRank,cRank:o.cRank,mRank:o.mRank,tag:o.tag,grade:o.grade,g:o.g,ppg:r1(o.ppg),xfpg:r1(o.xfpg),xfpgP:r1(o.xfpgP),wopr:r1(o.wopr),woprP:r1(o.woprP)})});
      const j=await r.json().catch(()=>null);
      if(j&&j.ok&&j.take)out={st:'ok',take:j.take,outlook:j.outlook,updated:j.updated,at:Date.now()};
      else out.code=(j&&j.code)||(r.status===401?'signin':'net');
    }
  }catch(e){}
  TMO.takes[o.id]=out;tmoTakePaint(o);
}

/* ---------- Pro tool pages (Recap, Draft Tools, League Fit) ---------- */
var TMO_CHECK='<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
var TMO_PAGES={
  recap:{nav:'Recap',h:'Season Recap',lead:'Your whole season, card by card. See what won you games, what cost you, and how you stacked up against your league.',
    pts:['Your best and worst trades, graded with what happened after','Your best waiver pickup and the points it added','How your standing moved week to week','A final card you can save and share'],
    cards:[['Trades, graded again','Every deal you made, re-graded with how the players really finished.'],['Your season in numbers','Points for and against, luck, your best week and your worst.'],['A card to share','One clean summary card to drop in your league chat.']]},
  drafttools:{nav:'Draft Tools',h:'Draft Tools',lead:'Go into your draft with a plan. Know what every pick is worth, and practice until the board stops surprising you.',
    pts:['Mock drafts against CPU teams that change strategy every run','Draft with friends from an invite link, or join an online lobby','A live pick clock, a queue and a board that fills in','A draft grade when you finish'],
    cards:[['Mock drafts','Practice from your real draft slot against opponents that draft like real leagues.'],['Draft grade','Finish a mock and see where you won value and where you reached.'],['Pick values (coming soon)','Is 1.04 worth more than 1.07 plus a 3rd? See the answer before you say yes.']]},
  leaguefit:{nav:'League Fit',h:'League Fit',lead:'The TradeMetric Rankings, re-sorted for your league. Your scoring, your roster spots and what your team needs.',
    pts:['Rankings adjusted to your league’s scoring','Position value based on your roster spots and league size','Players who fit your roster needs moved up','Works with the league you already connected'],
    cards:[['Your scoring','PPR, half-PPR, bonuses, TE premium. The order changes with the rules.'],['Your roster spots','Two flex spots or superflex changes what a position is worth.'],['Your needs','Thin at running back? The players who fix it rise to the top.']]}};
function renderProTab(){
  const key=document.body.dataset.tab,P=TMO_PAGES[key],el=document.getElementById('pro-'+key);if(!P||!el)return;
  const signed=tmoSignedIn(),pro=tmoIsPro();
  /* Draft Tools: mock drafts (js/mockdraft.js) for anyone signed in; signed out keeps the locked page, with a board preview */
  if(key==='drafttools'&&typeof mdRender==='function'){
    let code=null;try{code=sessionStorage.getItem('md-join')}catch(e){}
    if(signed){if(code){try{sessionStorage.removeItem('md-join')}catch(e){}MD.join=code}mdRender();return}
    document.body.classList.remove('md-in-room');
  }
  /* Recap, signed in: the slide-to-play screen (js/recap-tab.js). Signed out keeps the locked page below. */
  if(key==='recap'&&typeof rcTabRender==='function'){if(signed&&pro){el.dataset.k='';rcTabRender(el);return}rcTabOff()}
  const live=key==='recap';/* the Season Recap slideshow is built (recap.html); the other pages are still on the way */
  /* the Recap page keeps its preview video running: only rebuild it when what it shows would change */
  const stamp=key+'|'+signed+'|'+pro;if(live&&el.dataset.k===stamp&&el.firstElementChild)return;el.dataset.k=live?stamp:'';
  const chip=pro?(live?'':'<span class="tmo-soon-chip">Coming soon</span>'):`<span class="tmo-lock">${TMO_LOCK}Pro</span>`;
  const cta=pro&&live?`<p class="tmo-pp-note"><b>Your recap is ready.</b> It plays like a slideshow, about a minute start to finish. Tap to move through the cards.</p>
      <div class="tmo-cta"><a class="btn accent tmo-big" href="/recap" data-recap-open="mine">Open your recap</a></div>`
    :pro?`<p class="tmo-pp-note"><b>You’re in.</b> ${tmoBeta()?'Pro is free for your account during the beta, and ':'It’s part of your Pro plan, and '}${esc(P.h)} will show up here as soon as it’s ready.</p>
      <div class="tmo-cta"><a class="btn tmo-big" href="#tmrank">See the rankings</a></div>`
    :signed?`<p class="tmo-pp-note">${esc(P.h)} is part of TradeMetric Pro.</p><div class="tmo-cta"><a class="btn accent tmo-big" href="#account-plan">See Pro plans</a></div>`
    :`<p class="tmo-pp-note">${tmoBeta()?'<b>Pro is free during the beta.</b> Sign in and it’s yours, no card needed.':'Sign in to get TradeMetric Pro.'}</p>
      <div class="tmo-cta"><a class="btn accent tmo-big" href="#signin">${tmoBeta()?'Sign in free':'Sign in'}</a><a class="btn tmo-big" href="#tmrank">See the free rankings</a></div>`;
  el.innerHTML=`<div class="tmo-pp">
    <div class="tmo-pp-main">
      <div class="tmo-pp-k"><span class="kicker">TradeMetric Pro</span>${chip}</div>
      <h1>${esc(P.h)}</h1>
      <p class="tmo-pp-lead">${P.lead}</p>
      <ul class="tmo-pp-list">${P.pts.map(x=>`<li>${TMO_CHECK}<span>${x}</span></li>`).join('')}</ul>
      ${cta}
    </div>
    ${live?`<div class="tmo-rcp" aria-hidden="true">
      <div class="tmo-rcp-glow" aria-hidden="true"></div>
      <div class="tmo-rcp-phone"><video src="/media/recap-sample.mp4?v=3" poster="/media/recap-sample.jpg?v=2" ${matchMedia('(prefers-reduced-motion: reduce)').matches?'':'autoplay'} muted loop playsinline preload="metadata" tabindex="-1" aria-hidden="true" disablepictureinpicture disableremoteplayback></video></div>
    </div>`:`<div class="tmo-pp-cards">${P.cards.map(([h,p],i)=>`<div class="tmo-pp-card"><span class="tmo-pp-n">${i+1}</span><div><h3>${h}</h3><p>${p}</p></div></div>`).join('')}</div>`}
  </div>`;
  if(key==='drafttools'&&typeof mdPreview==='function')mdPreview(el);
}

/* ---------- Season Recap, opened on top of the site (the page behind stays, dimmed) ---------- */
function tmoRecapOpen(card,still){/* card: start on that card (skips the cover). still: open it finished and paused */
  if(document.getElementById('rcx'))return;
  const w=document.createElement('div');w.id='rcx';w.className='rcx';w.setAttribute('role','dialog');w.setAttribute('aria-modal','true');w.setAttribute('aria-label','Season Recap');
  w.innerHTML=`<iframe class="rcx-f" title="Season Recap" src="/recap?embed=1${card?'#card='+card+(still?'&still':''):''}" style="color-scheme:light" allow="web-share"></iframe>
    <button class="rcx-x" type="button" data-recap-close aria-label="Close recap"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>`;
  TMO.recapBack=document.activeElement;document.body.appendChild(w);document.documentElement.classList.add('rcx-open');
  const f=w.querySelector('iframe');f.addEventListener('load',()=>{try{f.contentWindow.focus()}catch(e){}});
}
function tmoRecapClose(){const w=document.getElementById('rcx');if(!w)return;w.remove();document.documentElement.classList.remove('rcx-open');try{TMO.recapBack&&TMO.recapBack.focus()}catch(e){}TMO.recapBack=null;document.dispatchEvent(new CustomEvent('tm-recap-close'))}
addEventListener('message',e=>{if(e.origin===location.origin&&e.data&&e.data.rc==='close')tmoRecapClose()});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&document.getElementById('rcx'))tmoRecapClose();});

/* ---------- events ---------- */
document.addEventListener('click',e=>{
  const t=e.target;
  if(t.closest('[data-recap-close]')||t.id==='rcx'){tmoRecapClose();return}
  const ro=t.closest('[data-recap-open]');if(ro){e.preventDefault();tmoRecapOpen();return}
  if(t.closest('#mode-pill')){tmoSetMode(tmoMode()==='off'?'in':'off');return}
  const v=t.closest('[data-tmo-view]');if(v){TMO.view=v.dataset.tmoView;TMO.open=null;if(document.body.dataset.tab==='tmrank'){e.preventDefault();renderTmRank()}return}
  const p=t.closest('[data-tmo-pos]');if(p){TMO.pos=p.dataset.tmoPos;TMO.open=null;TMO.limit=100;renderTmRank();return}
  if(t.closest('[data-tmo-more]')){TMO.limit+=50;renderTmRank();return}
  const tr=t.closest('[data-tmo-take-retry]');if(tr){const o=tmoRows().find(r=>r.id===tr.dataset.tmoTakeRetry);if(o)tmoTakeLoad(o,true);return}
  if(t.closest('[data-tmo-pro]')){try{localStorage.setItem(TMO_PRO_KEY,tmoIsPro()?'0':'1')}catch(x){}render();return}
  const g=t.closest('[data-tmo-go]');if(g){TMO.open=g.dataset.tmoGo;TMO.view='all';TMO.pos='ALL';TMO.q='';const o=tmoRows().find(r=>r.id===TMO.open);if(o&&o.rank>TMO.limit)TMO.limit=Math.ceil(o.rank/50)*50;
    setTimeout(()=>{const r=document.querySelector(`[data-tmo-row="${TMO.open}"]`);if(r)r.scrollIntoView({block:'center'})},60);return}
  const row=t.closest('[data-tmo-row]');if(row&&!t.closest('a,button')){TMO.open=TMO.open===row.dataset.tmoRow?null:row.dataset.tmoRow;renderTmRank();return}
});
document.addEventListener('keydown',e=>{const row=e.target.closest&&e.target.closest('[data-tmo-row]');if(row&&(e.key==='Enter'||e.key===' ')){e.preventDefault();row.click()}});
document.addEventListener('input',e=>{if(e.target.id!=='tmo-q')return;TMO.q=e.target.value;const pos=e.target.selectionStart;renderTmRank();const q=document.getElementById('tmo-q');q.focus();q.setSelectionRange(pos,pos)});

/* ---------- start ---------- */
fetch('data/market.json',{cache:'no-cache'}).then(r=>r.ok?r.json():null).then(d=>{if(d){TMO.market=d;TMO.rows=null;if(['home','tmrank'].includes(document.body.dataset.tab))render()}}).catch(()=>{});
/* a small lock on the Pro tabs for anyone without Pro (hidden by css once body has tmo-is-pro) */
document.querySelectorAll('.nav .pro-tab').forEach(b=>{if(!b.querySelector('.nav-lock'))b.insertAdjacentHTML('beforeend','<span class="nav-lock" title="Pro">'+TMO_LOCK+'</span>')});
tmoApplyMode();
