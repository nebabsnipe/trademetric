/* NFL team colors: the one shared map. Read by the jersey tile (js/app.js), the offseason Rankings, Home and the
   offseason News Moves tab (js/offseason.js, js/offnews.js). Loaded before every other script.

   bg   = the team's main color (jersey body, and the team half of the position|team chip)
   fg   = text on bg in the chip. Picked so it reaches at least 4.5:1 contrast against bg.
   trim = the team's second color, for the jersey's stripes and number outline (the jersey swaps in white or near-black
          when trim is too close to bg to see).

   Adjusted for text contrast (white on the true main color was under 4.5:1):
   CIN, DEN, MIA: dark text on the chip. CAR, LAC: main blue a touch darker so white reads.
   NO, PIT: dark text (as before). */
var TEAM_COLORS={
  ARI:{bg:'#97233F',fg:'#fff',trim:'#FFB612'},
  ATL:{bg:'#A71930',fg:'#fff',trim:'#000000'},
  BAL:{bg:'#241773',fg:'#fff',trim:'#9E7C0C'},
  BUF:{bg:'#00338D',fg:'#fff',trim:'#C60C30'},
  CAR:{bg:'#007ABA',fg:'#fff',trim:'#101820'},
  CHI:{bg:'#0B162A',fg:'#fff',trim:'#C83803'},
  CIN:{bg:'#FB4F14',fg:'#101820',trim:'#000000'},
  CLE:{bg:'#311D00',fg:'#fff',trim:'#FF3C00'},
  DAL:{bg:'#003594',fg:'#fff',trim:'#869397'},
  DEN:{bg:'#FB4F14',fg:'#101820',trim:'#002244'},
  DET:{bg:'#0076B6',fg:'#fff',trim:'#B0B7BC'},
  GB:{bg:'#203731',fg:'#fff',trim:'#FFB612'},
  HOU:{bg:'#03202F',fg:'#fff',trim:'#A71930'},
  IND:{bg:'#002C5F',fg:'#fff',trim:'#A2AAAD'},
  JAX:{bg:'#006778',fg:'#fff',trim:'#D7A22A'},
  KC:{bg:'#E31837',fg:'#fff',trim:'#FFB81C'},
  LV:{bg:'#000000',fg:'#fff',trim:'#A5ACAF'},
  LAC:{bg:'#007ABC',fg:'#fff',trim:'#FFC20E'},
  LAR:{bg:'#003594',fg:'#fff',trim:'#FFA300'},
  MIA:{bg:'#008E97',fg:'#101820',trim:'#FC4C02'},
  MIN:{bg:'#4F2683',fg:'#fff',trim:'#FFC62F'},
  NE:{bg:'#002244',fg:'#fff',trim:'#C60C30'},
  NO:{bg:'#D3BC8D',fg:'#101820',trim:'#101820'},
  NYG:{bg:'#0B2265',fg:'#fff',trim:'#A71930'},
  NYJ:{bg:'#125740',fg:'#fff',trim:'#000000'},
  PHI:{bg:'#004C54',fg:'#fff',trim:'#A5ACAF'},
  PIT:{bg:'#FFB612',fg:'#101820',trim:'#101820'},
  SF:{bg:'#AA0000',fg:'#fff',trim:'#B3995D'},
  SEA:{bg:'#002244',fg:'#fff',trim:'#69BE28'},
  TB:{bg:'#D50A0A',fg:'#fff',trim:'#34302B'},
  TEN:{bg:'#0C2340',fg:'#fff',trim:'#4B92DB'},
  WAS:{bg:'#5A1414',fg:'#fff',trim:'#FFB612'}};
/* relative luminance (WCAG) of a #rrggbb color */
function teamLum(hex){const n=parseInt(String(hex).slice(1),16);return [n>>16,n>>8&255,n&255].map(v=>{v/=255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4)}).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0)}
/* the jersey number: white like a real jersey, dark only on a light jersey (NO gold, PIT yellow) */
function teamNumColor(c){return teamLum(c.bg)>.4?c.fg:'#fff'}
/* very dark main colors (LV black, CHI navy...) that would vanish on the dark theme: they get a soft grey outline */
function teamDark(t){const c=TEAM_COLORS[t];return !!c&&teamLum(c.bg)<.035}
