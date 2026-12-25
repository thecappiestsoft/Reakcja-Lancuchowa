/* ============================================================
   CAŁA KLASA NARAZ (dodatek)
   Wszystkie telefony dostają tę samą mikrogrę w tej samej chwili, a na wspólnym ekranie widać wynik drużyn.
   Bez pokoju gra działa jak dotąd i niczego nie wysyła. Połączenie: js/core/kapi-room.js (kopia modułu, nie zmieniać tutaj).
   ============================================================ */
const Room=(()=>{
  const KR=window.CappyRoom,HASH=location.hash,INTRO=1700,GRACE=2500;
  const TEAMS=()=>L(['Kwasy','Zasady','Sole','Tlenki'],['Acids','Bases','Salts','Oxides']);
  const SET={teams:2,of:10};
  let host=null,guest=null,opening=false,timers=[];
  const later=(f,ms)=>{const t=setTimeout(f,ms);timers.push(t);return t},stopAll=()=>{timers.forEach(clearTimeout);timers=[]};
  const pct=x=>Math.round(x*100)+'%';
  function opts(){const q=new URLSearchParams(location.search),o={app:'reakcjalancuchowa',lang:LANG,nicks:'generated'};
    if(!/^https?:$/.test(location.protocol))o.joinUrl='https://app.cappysoft.pl/Reakcja-Lancuchowa/';
    if(/^\d+$/.test(q.get('broker')||'')){o.brokers=['ws://127.0.0.1:'+q.get('broker')];o.rtc=false}  // testy: tools/room-test.js
    if(q.has('local'))o.local=true;                                                                    // karty jednej przeglądarki, bez internetu
    return o}
  const problem=()=>KR?KR.support():'unsupported';
  const say=t=>{const e=$('#roomMsg');if(e)e.textContent=t||''};
  const err=e=>say(KR?KR.errorText(e,LANG):'CappyRoom');
  const phones=()=>host?host.people.filter(p=>p.online&&!p.pilot):[];

  /** Ta sama „losowość” na wszystkich ekranach: identyczne zadanie, liczby i kolejność odpowiedzi. */
  function seeded(seed,f){const old=Math.random;let a=seed>>>0;
    Math.random=()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
    try{return f()}finally{Math.random=old}}

  /** Nazwa zadania wspólna dla wszystkich ekranów; „złap” nie ma kluczy, więc liczy się miejsce w puli. */
  const keyOf=(id,it)=>it.key||'#'+ENGINES[id].pool().indexOf(it);
  const byKey=(id,key)=>ENGINES[id]&&ENGINES[id].pool().find(x=>keyOf(id,x)===key);

  /* ---------- okno z kodem ---------- */
  function dialog(title,fill){const d=document.createElement('dialog');d.className='room-dlg';d.innerHTML=`<div class="row"><h2>${title}</h2><button class="iconbtn" type="button">${L('Zamknij','Close')}</button></div><div class="kr"></div>`;
    document.body.append(d);const ui=fill(d.querySelector('.kr'),d);d.querySelector('.iconbtn').onclick=()=>d.close();d.onclose=()=>{ui.destroy();d.remove()};d.showModal();return d}
  function showCode(){if(!host)return;dialog(L('Dołącz telefonem','Join with a phone'),(el,d)=>{const a=KR.ui.host(el,host,{lang:LANG});
    const x=document.createElement('details');x.innerHTML=`<summary>${L('Osoby i drużyny','People and teams')}</summary><p class="help">${L('Nie pokazuj tej listy na wspólnym ekranie.','Do not show this list on the shared screen.')}</p><div class="kr"></div>`;d.append(x);
    const b=KR.ui.people(x.querySelector('.kr'),host,{lang:LANG});return{destroy(){a.destroy();b.destroy()}}})}
  function showJoin(){if(problem())return err(problem());dialog(L('Mam kod pokoju','I have a room code'),(el,d)=>KR.ui.join(el,opts(),{lang:LANG,onJoin:r=>{d.close();useGuest(r)}}))}

  /* ---------- wspólny ekran ---------- */
  async function open(){if(host)return showCode();if(opening)return;if(problem())return err(problem());
    opening=true;say(L('Otwieram pokój…','Opening the room…'));try{const h=await KR.create(opts());say('');useHost(h);showCode()}catch(e){err(e)}opening=false}
  function useHost(h){host=h;host.on('people status',()=>{menu();count();allDone()});host.on('message',got);
    host.on('end',()=>{host=null;const on=G&&G.cls;stopAll();document.querySelectorAll('.room-dlg').forEach(d=>d.close());if(on)goMenu();else renderMenu()});
    teams();const s=h.hostData;if(s&&s.G){ST.mode='class';syncMode();Object.assign(SET,s.SET);G=Object.assign({token:Math.random(),onKey:null,ans:{},who:[]},s.G);show('klasa');pauseScreen()}else{state({phase:'lobby'});menu()}}
  function teams(){const n=TEAMS();host.setTeams(Array.from({length:SET.teams},(_,i)=>({id:'t'+i,name:n[i],color:COLORS[i]})),'auto')}
  const state=o=>host.setState(Object.assign({lang:LANG},o));
  /** Wywoływane po zmianie języka i ustawień w menu. */
  function sync(){if(host&&!(G&&G.cls)){teams();state({phase:'lobby'})}menu()}
  function syncMode(){document.querySelectorAll('#modeChips .chip').forEach(b=>b.setAttribute('aria-pressed',b.dataset.v===ST.mode))}
  function menu(){const box=$('#classBox');if(!box)return;const on=ST.mode==='class';box.hidden=!on;if(!on){$('#startBtn').disabled=false;return}const n=phones().length;
    const chips=(k,L2)=>`<div class="chips">${L2.map(v=>`<button class="chip" type="button" data-k="${k}" data-n="${v}" aria-pressed="${SET[k]===v}">${v}</button>`).join('')}</div>`;
    box.innerHTML=`<p class="help">${L('Każdy telefon dostaje tę samą mikrogrę w tej samej chwili. Bez kont, z losowymi pseudonimami.','Every phone gets the same microgame at the same moment. No accounts, random nicknames.')}</p>
      <h3>${L('Drużyny','Teams')}</h3>${chips('teams',[2,3,4])}<h3>${L('Liczba mikrogier','Microgames')}</h3>${chips('of',[5,10,15])}
      <div class="row room-row"><button class="chip" type="button" data-room="open">${host?L('Pokaż kod','Show the code')+' · '+host.displayCode:L('Otwórz pokój','Open a room')}</button>${host?`<span class="stat">${L('Telefony','Phones')}: ${n}</span>`:''}</div>`;
    $('#startBtn').disabled=!n}
  function save(){if(host)host.setHostData(G&&G.cls&&G.phase!=='over'?{SET,G:{cls:true,gid:G.gid,n:G.n,of:G.of,speed:G.speed,recent:G.recent,lastEngine:G.lastEngine,sum:G.sum,all:G.all,hard:G.hard}}:null)}

  function start(){if(!phones().length)return say(L('Najpierw otwórz pokój i poczekaj na telefony.','Open a room and wait for the phones first.'));
    if(!Object.keys(ENGINES).some(id=>ST.engines.has(id)&&engAvail(id)))return say(L('Brak zadań dla tego wyboru.','No tasks for this selection.'));
    say('');G={cls:true,gid:Date.now(),n:0,of:SET.of,speed:1,recent:[],lastEngine:null,sum:{},all:0,hard:[],token:Math.random(),onKey:null,ans:{},who:[]};show('klasa');round()}
  function hud(){const n=TEAMS(),s=G.n-(G.phase==='play'||G.phase==='intro'?1:0);
    $('#classHud').innerHTML=`<span class="pill"><span class="lbl">${L('Mikrogra','Microgame')}</span>${G.n} / ${G.of}</span>`+host.teams.map((t,i)=>`<span class="pill"><span class="swatch" style="background:${t.color}"></span>${n[i]} ${s>0?pct(score(t.id)):''}</span>`).join('')}
  const score=id=>{const s=G.sum[id];return s&&s.r?s.p/s.r:0};
  const stage=()=>$('#classStage');
  function ov(cls,html){stage().querySelectorAll('.ov').forEach(o=>o.remove());const o=document.createElement('div');o.className='ov '+cls;o.innerHTML=html;stage().append(o);return o}
  function round(){stopAll();cleanUp();const tok=G.token=Math.random();G.n++;G.faster=G.n>1&&G.n%5===1&&G.speed<1.8;if(G.faster)G.speed=Math.round((G.speed+.12)*100)/100;
    const seed=Math.floor(Math.random()*2**31);G.seed=seed;const g=nextGame();G.seed=null;G.g=g;G.ans={};G.who=phones().map(p=>p.id);G.phase='intro';hud();save();
    state({phase:'play',n:G.n,of:G.of,id:g.id,key:g.key,seed,time:g.time,speed:G.speed});
    stage().querySelector('.play').innerHTML='';burn(1);sIntro();
    ov('intro',`<div><div class="verb">${g.verb}</div><div class="ins">${fmt(g.ins)}</div>${G.faster?`<div class="faster">${L('SZYBCIEJ!','FASTER!')}</div>`:''}</div>`);
    later(()=>{if(!G||G.token!==tok)return;G.phase='play';ov('x','').remove();const el=stage().querySelector('.play');el.inert=true;clean=g.render(el,{speed:G.speed,onKey:null,paused:()=>false,done(){}});count();
      const t0=performance.now();const tick=()=>{if(!G||G.token!==tok||G.phase!=='play')return;const f=(performance.now()-t0)/g.time;burn(Math.max(0,1-f));if(f>=1){later(()=>finish(tok),GRACE);return}raf=requestAnimationFrame(tick)};raf=requestAnimationFrame(tick)},INTRO);
    // karta w tle wstrzymuje animację, więc koniec rundy pilnuje też zwykły zegar
    later(()=>finish(tok),INTRO+g.time+GRACE+500);allDone()}
  let clean=null,raf=0;
  const cleanUp=()=>{cancelAnimationFrame(raf);if(clean)clean();clean=null};
  const burn=f=>{$('#classBurn').style.width=f*100+'%'};
  function count(){if(!G||!G.cls)return;const e=$('#classCount');if(!e)return;const on=G.phase==='play'||G.phase==='intro';e.hidden=!on;if(on)e.textContent=L('Gotowe telefony: ','Phones done: ')+Object.keys(G.ans).length+' / '+G.who.length}
  function got(m){if(m.type!=='done')return m.reject('invalid');const d=m.data||{};if(!G||!G.cls||d.n!==G.n||G.phase==='result'||G.phase==='over'||m.person.pilot)return m.reject('closed');
    if(!(m.from in G.ans)){G.ans[m.from]=d.ok===true;if(!G.who.includes(m.from))G.who.push(m.from)}m.reply(true);count();allDone()}
  function allDone(){if(!G||!G.cls||G.phase!=='play'||!Object.keys(G.ans).length)return;const on=phones().map(p=>p.id);if(G.who.every(id=>id in G.ans||!on.includes(id))){const tok=G.token;later(()=>finish(tok),500)}}
  /** Rozwiązanie na wspólny ekran. Notatka sortowania opisuje błąd konkretnej osoby, więc tu pokazujemy całe grupy. */
  function answer(g){if(g.id!=='sort')return g.note;const it=byKey('sort',g.key);return it?`${it.a}: <b>${it.A.map(fmt).join(', ')}</b><br>${it.b}: <b>${it.B.map(fmt).join(', ')}</b>`:''}
  function finish(tok){if(!G||G.token!==tok||G.phase==='result')return;stopAll();cleanUp();G.phase='result';const g=G.g;burn(0);
    const on=host.people.filter(p=>!p.pilot&&G.who.includes(p.id)&&(p.online||p.id in G.ans)),ok=on.filter(p=>G.ans[p.id]),all=on.length?ok.length/on.length:0;
    host.teams.forEach(t=>{const m=on.filter(p=>p.team===t.id);if(!m.length)return;const s=G.sum[t.id]=G.sum[t.id]||{p:0,r:0};s.p+=m.filter(p=>G.ans[p.id]).length/m.length;s.r++});
    G.all+=all;G.hard.push({p:all,t:g.review});for(const p of on){const o=p.data||{};host.setData(p.id,{n:G.n,ok:!!G.ans[p.id],s:(o.g===G.gid?o.s:0)+(G.ans[p.id]?1:0),g:G.gid})}
    if(all>=.5)sWin();else sFail();save();hud();count();state({phase:'result',n:G.n,of:G.of});
    const last=G.n>=G.of,o=ov('result '+(all>=.5?'ok':'bad'),`<div><div class="word">${pct(all)}</div><p class="room-sub">${L('telefonów z dobrym wynikiem','of phones got it right')}</p><div class="note">${answer(g)}</div><button class="big" type="button">${last?L('Wyniki','Results'):L('Następna','Next')}</button></div>`);
    const b=o.querySelector('button');b.onclick=()=>last?over():round();b.focus({preventScroll:true})}
  function pauseScreen(){G.phase='result';hud();count();burn(0);stage().querySelector('.play').innerHTML='';state({phase:'result',n:G.n,of:G.of});
    const last=G.n>=G.of,o=ov('pause',`<div><h3>${L('Gra wznowiona','Game resumed')}</h3><button class="big" type="button">${last?L('Wyniki','Results'):L('Następna mikrogra','Next microgame')}</button></div>`);o.querySelector('button').onclick=()=>last?over():round()}
  function over(){stopAll();cleanUp();G.phase='over';const n=TEAMS(),rk=host.teams.map((t,i)=>({n:n[i],c:t.color,p:score(t.id),on:!!G.sum[t.id]})).filter(t=>t.on).sort((a,b)=>b.p-a.p);
    const tie=rk.length>1&&pct(rk[0].p)===pct(rk[1].p),hard=G.hard.slice().sort((a,b)=>a.p-b.p).filter(h=>h.p<.8).slice(0,6);state({phase:'over',of:G.of});host.setHostData(null);
    show('over');$('#overCard').innerHTML=`<div class="over-grid"><div><h2>${!rk.length?L('Koniec!','Game over!'):tie?L('Remis!','A tie!'):L(`Wygrywa drużyna ${rk[0].n}!`,`Team ${rk[0].n} wins!`)}</h2><p class="muted">${L('Średni wynik klasy','Class average')}: ${pct(G.all/Math.max(1,G.hard.length))}. ${L('Drużyny porównujemy procentem dobrych wyników, więc nie muszą być równe.','Teams are compared by the share of correct results, so they need not be equal in size.')}</p><div class="rank">${rk.map((t,i)=>`<div><span class="swatch" style="background:${t.c}"></span><span>${tie&&i===1?1:i+1}. ${t.n}</span><span>${pct(t.p)}</span></div>`).join('')}</div></div>
      <div><h3 style="font-family:var(--f-display);margin:0">${L('Do powtórki','To revise')}</h3>${hard.length?`<ul class="review">${hard.map(h=>`<li>${fmt(h.t)} <b>(${pct(h.p)})</b></li>`).join('')}</ul>`:`<p class="muted">${L('Klasa dobrze poradziła sobie ze wszystkim.','The class did well on everything.')}</p>`}</div></div>
      <div class="start-row"><button class="big" type="button" id="again">${L('Jeszcze raz','Play again')}</button><button class="big alt" type="button" id="toMenu">Menu</button></div>`;
    G.cls=false;$('#again').onclick=start;$('#toMenu').onclick=()=>{goMenu();sync()}}
  function quit(){if(G&&G.cls&&confirm(L('Zakończyć grę? Zobaczycie dotychczasowe wyniki.','End the game? You will see the results so far.')))over()}

  /* ---------- telefon ---------- */
  function useGuest(r){guest=r;document.body.classList.add('is-guest');const el=document.createElement('div');el.id='guest';document.body.append(el);
    let seen=null,mode='',run=null,mine={},wrong=[];
    const st=()=>r.state||{};const team=()=>{const t=r.teams.findIndex(x=>r.me&&x.id===r.me.team);const c=t<0?'':String(r.teams[t].color);return t<0||!TEAMS()[t]?null:{n:TEAMS()[t],c:/^[\w#(),.%\s-]+$/.test(c)?c:''}} /* dane z sieci trafiają do HTML: tylko sprawdzone kolory i liczby */;
    const frame=(html,play)=>{const t=team();el.innerHTML=`<header>${t?`<span class="swatch" style="background:${t.c}"></span><b>${t.n}</b>`:`<b>${esc2(tr('brand'))}</b>`}<span>${esc2(r.me&&r.me.nick||'')}</span></header>${play?'':`<main>${html}</main><footer><button class="iconbtn" type="button" data-leave>${L('Wyjdź z pokoju','Leave the room')}</button><a href="https://cappysoft.pl" target="_blank" rel="noopener">© 2026 CappySoft.pl</a></footer>`}`;const b=el.querySelector('[data-leave]');if(b)b.onclick=leave};
    const stop=()=>{if(run){run.off=true;cancelAnimationFrame(run.raf);if(run.clean)run.clean();run=null}};
    const wait=(h,p)=>frame(`<h1>${h}</h1><p>${p}</p>`);
    function draw(){const s=st(),over=['ended','kicked','left','replaced'].includes(r.status);if((s.lang==='pl'||s.lang==='en')&&s.lang!==LANG){setLang(s.lang)}
      if(over){stop();return wait(r.status==='replaced'?esc2(KR.errorText('replaced',LANG)):L('Pokój jest zamknięty','The room is closed'),'')}
      if(s.phase==='play'){if(seen===null){seen=s.n;mine={};return wait(L('Jesteś w grze','You are in the game'),L('Dołączysz przy następnej mikrogrze.','You will join in the next microgame.'))}
        if(s.n!==seen){seen=s.n;if(s.n===1)wrong=[];begin(s)}return}
      stop();const d=r.data||{};
      if(s.phase==='result'){if(seen===null)seen=s.n;const t=mine.n===s.n;if(t&&!mine.ok&&!mine.logged){mine.logged=true;wrong.push(mine.g.review)}
        return frame(t?`<div class="g-res ${mine.ok?'ok':'bad'}">${mine.ok?L('DOBRZE!','NICE!'):L('PUDŁO!','MISS!')}</div>${mine.ok?'':`<div class="g-note">${mine.g.note}</div>`}<p>${L('Twoje punkty','Your points')}: <b>${+d.s||0}</b></p>`:`<h1>${L('Zaraz następna mikrogra','Next microgame soon')}</h1>`)}
      if(s.phase==='over'){seen=0;return frame(`<h1>${L('Koniec gry!','Game over!')}</h1><p class="g-score"><b>${+d.s||0}</b> / ${+s.of||0}</p>${wrong.length?`<h2>${L('Do powtórki','To revise')}</h2><ul class="review">${[...new Set(wrong)].map(x=>`<li>${fmt(x)}</li>`).join('')}</ul>`:''}<p>${L('Wynik drużyn jest na wspólnym ekranie.','Team results are on the shared screen.')}</p>`)}
      seen=0;wait(L('Jesteś w pokoju','You are in the room'),L('Gra zacznie się, gdy uruchomi ją osoba prowadząca. Trzymaj palce w gotowości!','The game starts when the host is ready. Fingers at the ready!'))}
    function begin(s){stop();const eng=ENGINES[s.id],it=byKey(s.id,s.key);if(!it)return wait(L('Odśwież stronę','Reload the page'),L('Telefon ma inną wersję gry niż wspólny ekran.','This phone has a different version of the game than the shared screen.'));
      const g=seeded(s.seed,()=>eng.make(it)),me=run={off:false};mine={n:s.n,g,ok:false};frame('',true);
      const box=document.createElement('div');box.className='stage';box.innerHTML=`<div class="play"></div><div class="fuse"><i></i></div><div class="ov intro"><div><div class="verb">${eng.verb}</div><div class="ins">${fmt(g.ins)}</div></div></div>`;el.append(box);
      setTimeout(()=>{if(me.off)return;box.querySelector('.ov').remove();const t0=performance.now(),bar=box.querySelector('.fuse i');let fin=false;
        const api={speed:+s.speed||1,onKey:null,paused:()=>false,done(ok){if(fin||me.off)return;fin=true;cancelAnimationFrame(me.raf);me.api=null;mine.ok=ok;send(s.n,ok);setTimeout(()=>{if(me.off)return;stop();if(st().phase==='play'&&st().n===s.n)wait(L('Gotowe','Done'),L('Czekamy na resztę klasy.','Waiting for the rest of the class.'));else draw()},ok?150:400)}};
        me.api=api;me.clean=g.render(box.querySelector('.play'),api);
        const tick=()=>{if(me.off||fin)return;const f=(performance.now()-t0)/s.time;bar.style.width=Math.max(0,100-f*100)+'%';box.querySelector('.fuse').classList.toggle('hurry',f>.7);if(f>=1)return api.done(false);me.raf=requestAnimationFrame(tick)};me.raf=requestAnimationFrame(tick)},INTRO)}
    function send(n,ok){mine.sent=true;r.send('done',{n,ok}).catch(()=>{})}
    document.addEventListener('keydown',e=>{const a=run&&run.api;if(!a||!a.onKey||(e.target.tagName==='INPUT'&&e.target.type!=='range'))return;if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown',' ','Backspace'].includes(e.key)&&e.target.type!=='range')e.preventDefault();a.onKey(e.key)});
    r.on('state status end',draw);r.on('data people',()=>{if(!run&&!(st().phase==='play'))draw()});draw()}
  function leave(){try{guest.leave()}catch(e){}history.replaceState(null,'',location.pathname+location.search);location.reload()}

  async function boot(){$('#classBox').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.room)return open();SET[b.dataset.k]=+b.dataset.n;sync()});
    $('#joinBtn').onclick=showJoin;$('#classQuit').onclick=quit;if(problem())return;
    try{const h=await KR.resumeHost(opts());if(h)return useHost(h);const g=await KR.resumeJoin(opts());if(g)return useGuest(g)}catch(e){err(e)}
    if(KR.parseJoin(HASH)){history.replaceState(null,'',location.pathname+location.search+HASH);showJoin()}}
  return{boot,start,sync,menu,seeded,keyOf,byKey,get host(){return host},get guest(){return guest}}})();
