// BIOBORO • interactive slide 61/27
(() => {
  'use strict';
  const $ = s => document.querySelector(s);
  const lab = $('#lab'), feed = $('#feed'), body = $('.organism');
  const controls = $('#motion'), sound = $('#sound');
  const eyes = [...body.querySelectorAll('.eye')];
  const layer = $('.events'), canvas = $('#dust'), ctx = canvas.getContext('2d');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const elastic = window.BioboroSoftBodies?.();
  const assets = {};
  for (const id of ['bubble','drop','rod','gold','dose','bottle','lid','cyan','violet']) {
    const sprite = new Image();
    sprite.src = 'assets/access/' + id + '.webp';
    assets[id] = sprite;
  }

  // Motion, time and geometry use coordinates local to the slide.
  let width, height, cx, cy, size, dust, arenaWidth;
  let paused = lab.classList.contains('paused'), done = false, leaving = false;
  let frame, previous, elapsed = 0, experiment = 0;
  let targetX = 0, targetY = .2, gazeX = 0, gazeY = .2;
  let force = 0, speed = 0;
  let lastKey = -Infinity, lastDraw = -Infinity, nextBlink = 1.75, swallow = 0, alarm = 0;
  let scan;
  const pending = new Set();
  const random = (min,max) => min + Math.random() * (max-min);
  const point = (x,y) => ({x:cx+x*size, y:cy+y*size});
  const clamp = (n,min,max) => Math.max(min, Math.min(n,max));
  function later(ms,action) {
    if (!paused) pending.add({at:elapsed+ms/1000,action});
  }
  function cancel() {
    dropHand();
    mainActor.soft?.reset();
    for (const p of pupils) p.soft?.reset();
    scan?.cancel();
    pending.clear();
    for (const anim of lab.getAnimations({subtree:true})) {
      if (anim!==bulletin && !('animationName' in anim) && !('transitionProperty' in anim)) anim.cancel();
    }
    layer.replaceChildren();
    projectiles=[];
    if (launch) launch.node.style.translate='';
    hand=launch=null;
    lab.classList.remove('alarmed','eating');
    swallow=alarm=force=speed=experiment=0;
  }

  // One decoded sample bank. Time offsets are in seconds, independent of device sample rate.
  // BEGIN LAB CUES
  const cues = {
    poke0: [0.0, 0.360431],
    poke1: [0.423424, 0.413583],
    poke2: [0.9, 0.486803],
    poke3: [1.449796, 0.245714],
    poke4: [1.758503, 0.593016],
    poke5: [2.414512, 0.532086],
    poke6: [3.009592, 0.506327],
    tap0: [3.578912, 0.178549],
    tap1: [3.820454, 0.178549],
    tap2: [4.061995, 0.178549],
    tap3: [4.303537, 0.178549],
    bounce0: [4.545079, 0.151202],
    hit0: [4.759274, 0.281542],
    gulp0: [5.10381, 0.269615],
    bounce1: [5.436417, 0.151202],
    hit1: [5.650612, 0.227642],
    gulp1: [5.941247, 0.356009],
    bounce2: [6.360249, 0.151202],
    hit2: [6.574444, 0.327619],
    gulp2: [6.965057, 0.259705],
    sprout: [7.287755, 0.191701],
    throw: [7.542449, 0.230385],
    sling: [7.835828, 0.259025],
    split0: [8.157846, 0.925215],
    split1: [9.146054, 0.650748],
    split2: [9.859796, 0.555488],
    bottle: [10.478277, 0.529501],
    cork: [11.070771, 0.272608],
    rattle: [11.406372, 0.77458],
    cleanse: [12.243946, 0.738707],
    key0: [13.045646, 0.077234],
    key1: [13.185873, 0.085283],
    key2: [13.33415, 0.129501],
    key3: [13.526644, 0.174263],
    denied: [13.7639, 0.792381],
    open: [14.619274, 0.972698],
    page0: [15.654966, 0.431361],
    page1: [16.14932, 0.338299],
    switch: [16.550612, 0.16102],
    stamp: [16.774626, 0.358367],
    badge: [17.195986, 0.527642],
    gold: [17.786621, 1.398889],
    catch: [19.248503, 0.686508],
    snatch: [19.998005, 0.997098],
    crowd: [21.058095, 1.227596],
    fuse: [22.348685, 0.707324],
    beast: [23.119002, 1.036735],
    lens: [24.21873, 0.942381],
    heart: [25.224104, 0.828821],
    fly: [26.115918, 1.063696],
    bite: [27.242608, 0.759546],
    beg0: [28.065147, 0.503333],
    beg1: [28.631474, 0.375465],
    beg2: [29.069932, 0.3861],
    purr0: [29.519025, 0.978277],
    purr1: [30.560295, 0.978277],
    purr2: [31.601565, 0.978277],
    tick: [32.642834, 0.220476],
    wake: [32.926304, 0.708186],
    alarm: [33.697483, 0.670726],
    vortex: [34.431202, 1.102766],
    crack: [35.596961, 1.65737],
    salvo: [37.317324, 1.448005],
    rescue: [38.828322, 1.154603],
    certificate: [40.045918, 1.33898]
  };
  // END LAB CUES
  const Audio = window.AudioContext || window.webkitAudioContext;
  let wanted=true;
  const voices = new Set(), recent = new Map(), variants = new Map();
  const counts = {};
  for (const key of Object.keys(cues)) {
    const group=key.replace(/\d+$/,'');
    if (group!==key) counts[group]=(counts[group]||0)+1;
  }
  const gap={poke:.075,key:.093,bounce:.38,hit:.09,purr:.52,throw:.16,split:.14,beg:.52};
  const voicesWithSpeech=new Set(['poke','split','beg','purr','snatch','crowd','heart','beast','wake','denied']);
  const incidental=new Set(['bounce','key','badge','tap','sprout','rattle']);
  let tapRun=0;
  let audio, bank, bus, pendingSound, loading=false, waking=false;

  function flushSound() {
    if (!bank || audio.state!=='running' || !pendingSound) return;
    const {at,args}=pendingSound;
    pendingSound=null;
    if (args[0]==='switch' || performance.now()-at<350) play(...args);
  }

  function silence() {
    pendingSound=null;
    if (!audio) return;
    const now=audio.currentTime;
    for (const voice of voices) {
      voice.volume.gain.setTargetAtTime(0,now,.005);
      voice.source.stop(now+.025);
    }
    voices.clear();
    recent.clear();
  }
  function ready() {
    return wanted && !!bank && audio?.state==='running';
  }
  function reflectSound() {
    if (done) return;
    sound.setAttribute('aria-pressed',String(ready()));
    sound.title=!Audio?'Звук недоступен в этом браузере':ready()?'Выключить звук':
      wanted && loading?'Звук загружается':wanted && !bank?'Повторить загрузку звука':'Включить звук';
    if (ready()) flushSound();
  }
  // A classic script can also load the MP3 bytes when opened directly from disk.
  function localBank() {
    return new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      script.src='js/foley-local.js?v=2026-12-28q';
      script.onerror=()=>{script.remove();reject(Error('SFX'));};
      script.onload=()=>{
        try {
          const binary=atob(script.dataset.mp3);
          resolve(Uint8Array.from(binary,ch=>ch.charCodeAt(0)).buffer);
        } catch (error) {reject(error);}
        finally {script.remove();}
      };
      document.head.append(script);
    });
  }
  async function loadBank() {
    if (done || loading || bank || !Audio) return;
    loading=true;
    try {
      if (!audio || audio.state==='closed') {
        audio=new Audio({latencyHint:'interactive'});
        audio.onstatechange=reflectSound;
        bus=audio.createDynamicsCompressor();
        bus.threshold.value=-12;
        bus.knee.value=12;
        bus.ratio.value=5;
        bus.attack.value=.004;
        bus.release.value=.14;
        bus.connect(audio.destination);
      }
      if (location.protocol!=='file:') {
        try {
          const response=await fetch('assets/lab-foley.mp3?v=2026-12-28q');
          if (response.ok && !done) bank=await audio.decodeAudioData(await response.arrayBuffer());
        } catch { /* Local copy below also covers failed HTTP requests. */ }
      }
      if (!bank && !done) bank=await audio.decodeAudioData(await localBank());
    } catch {
      pendingSound=null;
    } finally {
      loading=false;
      reflectSound();
    }
  }
  // Keep the default preference separate from the browser's autoplay permission.
  function wakeAudio(event) {
    if (done || !wanted || event?.target?.closest?.('#sound')) return;
    if (!bank) loadBank();
    if (!audio || audio.state==='running') return;
    waking=true;
    audio.resume().catch(()=>{}).finally(()=>{waking=false;reflectSound();});
  }
  for (const event of ['pointerdown','touchend','keydown','click']) {
    lab.addEventListener(event,wakeAudio,{capture:true,passive:true});
  }
  const visibility=()=>{ if (document.hidden) silence(); else wakeAudio(); };
  document.addEventListener('visibilitychange',visibility);
  function play(name, x=0, level=1, rate=1, delay=0) {
    if (done || !wanted || document.hidden || !audio) return;
    if (!bank || (waking && audio.state!=='running')) {
      if (pendingSound?.args[0]!=='switch') pendingSound={args:[name,x,level,rate,delay],at:performance.now()};
      return;
    }
    if (audio.state!=='running') return;
    const now=audio.currentTime, since=now-(recent.get(name)??-Infinity);
    if (since<(gap[name]??.06)) return;
    recent.set(name,now);
    // Let the current voice finish. A burst of taps plays a rising set of pops.
    const talking=[...voices].some(v=>voicesWithSpeech.has(v.name));
    if (name==='poke') {
      if (since<.6 || talking) {
        name='tap';
        rate*=1+.071*Math.min(tapRun++,5);
        level*=.9;
      } else tapRun=0;
    } else if (name==='split' && (since<.95 || talking)) {
      name='sprout';
    } else if (talking && (name==='purr' || name==='beg') && since<1) {
      name='tap';
    }
    if (voices.size>=4 && incidental.has(name)) return;
    if (voices.size>=6) {
      const quiet=[...voices].find(v=>incidental.has(v.name)) || voices.values().next().value;
      quiet.volume.gain.setTargetAtTime(0,now,.005);
      quiet.source.stop(now+.025);
      voices.delete(quiet);
    }
    let clip=name;
    const count=counts[name];
    if (count) {
      const last=variants.get(name);
      const index=last===undefined ? Math.floor(Math.random()*count) :
        (last+1+Math.floor(Math.random()*(count-1)))%count;
      variants.set(name,index);
      clip+=index;
      rate*=random(.96,1.04);
    }
    const [offset,duration]=cues[clip];
    const source=audio.createBufferSource(), volume=audio.createGain();
    source.buffer=bank;
    source.playbackRate.value=rate;
    volume.gain.value=level;
    source.connect(volume);
    if (x && audio.createStereoPanner) {
      const pan=audio.createStereoPanner();
      pan.pan.value=clamp(x*1.6/width,-.68,.68);
      volume.connect(pan).connect(bus);
    } else volume.connect(bus);
    const voice={name,source,volume};
    voices.add(voice);
    source.onended=()=>voices.delete(voice);
    source.start(now+delay,offset,duration);
  }
  sound.onclick=()=>{
    wanted=!ready();
    if (!wanted) silence();
    else {
      wakeAudio();
      play('switch');
    }
    reflectSound();
  };
  sound.disabled=!Audio;
  loadBank();
  reflectSound();

  function layout() {
    dropHand();
    const bounds = lab.getBoundingClientRect();
    const rect = $('.field').getBoundingClientRect();
    size = rect.width;
    width = bounds.width;
    height = bounds.height;
    cx = rect.x - bounds.x + rect.width/2;
    cy = rect.y - bounds.y + rect.height/2;
    // In landscape the password form occupies the right half of the screen.
    arenaWidth = Math.min(width,2*cx);
    const scale = Math.min(1.5, devicePixelRatio || 1, Math.sqrt(2300000 / (width * height)));
    canvas.width = Math.round(width*scale);
    canvas.height = Math.round(height*scale);
    ctx.setTransform(scale,0,0,scale,0,0);
    dust = Array.from({length: Math.round(clamp(width*height/4100,105,460))}, (_,i) => {
      const x = random(0,width), y = random(0,height);
      const key = i%17 === 0 ? 'bubble' : i%31 === 0 ? 'rod' : i%23 === 0 ? 'drop' : '';
      const r = (key ? random(.018,.09)*size : random(.35,1.9));
      const dim = y > cy + size*.47 && Math.abs(x-cx)<300;
      return {key,x,y,r,angle:random(0,6.28),v:random(.17,.6),a:random(.18,.72)*(dim ? .14 : 1)};
    });
    if (paused) pupils.forEach((p,i)=>pose(p,i,0));
    paint();
  }
  function paint() {
    ctx.clearRect(0,0,width,height);
    aim();
    for (const obj of dust) {
      const {key,x,y,r,angle,v,a} = obj;
      const phase = angle + elapsed*v;
      const u = x + 18*Math.sin(phase) + gazeX*v*23;
      const w = y + 15*Math.cos(phase*.74) + gazeY*v*23;
      ctx.globalAlpha = a*(.8+.2*Math.sin(phase*2));
      const sprite = assets[key];
      if (sprite && sprite.naturalWidth) {
        ctx.save();
        ctx.translate(u,w);
        ctx.rotate(phase*.5);
        if (key === 'rod') ctx.globalAlpha *= .56;
        const h = r * sprite.naturalHeight / sprite.naturalWidth;
        ctx.drawImage(sprite,-r/2,-h/2,r,h);
        ctx.restore();
      } else {
        ctx.beginPath();
        ctx.arc(u,w,Math.min(2,r),0,2*Math.PI);
        ctx.fillStyle = angle < 4 ? '#b4e550' : '#dcfed5';
        ctx.fill();
      }
    }
  }

  // Eye direction is independent from the body's damped recoil.
  function tick(now) {
    if (done || paused) return;
    const dt = Math.min(.04,(now-previous)/1000 || 0);
    previous = now;
    if (book.open || document.hidden) {frame=requestAnimationFrame(tick); return;}
    elapsed += dt;
    for(const event of pending) if(elapsed>=event.at) {pending.delete(event);event.action();}
    if(!leaving) simulate(dt);
    const t = elapsed;
    force += speed*dt;
    speed += (-force*150-speed*13)*dt;
    force = clamp(force,-.28,.33);
    gazeX += (targetX-gazeX)*dt*10;
    gazeY += (targetY-gazeY)*dt*10;
    const surprised = t < alarm;
    const hungry = t < swallow;
    lab.classList.toggle('eating', hungry);
    lab.classList.toggle('alarmed',surprised);
    if (t-nextBlink > .16) nextBlink = t + random(1.9,4.6);
    const blink = Math.max(0,1-Math.abs(t-nextBlink)*11);
    const visible = lab.classList.contains('peeking');
    eyes.forEach((eye,i) => {
      const squint = visible ? .055 : clamp(1-blink,.065,1);
      eye.style.transform = 'scaleY('+squint+')';
      const gx = gazeX*34 + (i ? -6 : 6);
      eye.firstElementChild.style.transform = 'translate('+gx+'%,'+gazeY*34+'%) scale('+(surprised ? .6 : hungry ? 1.14 : 1)+')';
    });
    const sway = Math.sin(t*1.55);
    const roll = -5+sway*3.8+gazeX*5+force*18;
    const bounce = Math.cos(t*2.34)*2.15 + force*9;
    const wanted = state.mode==='takeover'?1.04:state.mode==='pet' ? .93:state.id<16 ? .69:.88+state.id*.001;
    mainSize+=(wanted-mainSize)*dt*5;
    const scale=mainSize+.016*Math.sin(t*2.3);
    body.style.transform = 'translate('+(.88*sway+gazeX*1.3)+'%,'+bounce+'%) rotate('+roll+'deg) scale('+
      (scale+force*.55)+','+(scale-force*.64)+')';
    mainActor.soft?.setKind(lab.classList.contains('mutant') || lab.classList.contains('boss') ? 'crimson':'specimen');
    mainActor.soft?.step(dt,driftX,driftY,size,t,roll+spin,leaving);
    if (!leaving && t-lastDraw >= .03) { paint(); lastDraw=t; }
    frame = requestAnimationFrame(tick);
  }
  function look(x,y) {
    const length = Math.max(size*.48,Math.hypot(x,y));
    targetX = x/length;
    targetY = y/length;
  }
  lab.addEventListener('pointermove', event => {
    cursor={x:event.pageX-cx,y:event.pageY-cy};
    if (!paused && experiment < elapsed) look(cursor.x-dragX,cursor.y-dragY);
  });
  lab.addEventListener('pointerleave', () => look(0,.13*size));
  $('#password').addEventListener('focus', () => look(0,size));

  // Temporary props are laid out relative to the specimen. WAAPI handles each flight.
  function animate(el,frames,ms,delay=0,easing='linear') {
    const play = el.animate(frames,{duration:ms,delay,easing,fill:'both'});
    play.onfinish = () => el.remove();
    return play;
  }
  function prop(name,position,span) {
    const el = name ? assets[name].cloneNode() : document.createElement('i');
    el.style.cssText = 'position:absolute;left:'+position.x+'px;top:'+position.y+'px;width:'+span+'px;pointer-events:none';
    layer.append(el);
    return el;
  }
  function move(dx=0,dy=0,angle=0,s=1) {
    return 'translate(-50%,-50%) translate('+dx+'px,'+dy+'px) rotate('+angle+'deg) scale('+s+')';
  }
  function burst(origin,count,range,heavy=false) {
    if (paused) return;
    for (let i=0;i<count;i++) {
      const angle = i/count*2*Math.PI+random(-.12,.12), dist = size*range*random(.45,1.25);
      const u = Math.cos(angle)*dist, v = Math.sin(angle)*dist*.84;
      const sprite = heavy && i%5===0 ? 'gold' : i%3===0 ? 'bubble' : 'drop';
      const el = prop(sprite,origin,random(.02,.07)*size*(sprite==='gold'?2.2:1));
      animate(el,[
        {transform:move(),opacity:0},
        {transform:move(u*.57,v*.57,i*65),opacity:1,offset:.23},
        {transform:move(u,v+size*.25,i*165,.3),opacity:0}
      ],random(560,1100),0,'ease-out');
    }
    const ripple = prop(null,origin,size);
    ripple.className = 'pulse';
    animate(ripple,[{transform:move(0,0,0,.18),opacity:.88},{transform:move(0,0,0,range*2.1),opacity:0}],620,0,'ease-out');
  }

  const colony = $('.colony'), book = $('#book');
  const storageKey = 'bioboro.experiment.61-27.v1';
  const species = ['violet','cyan','rose','specimen'];
  const labels = {violet:'Фиолетовый', cyan:'Голубой', rose:'Розовый', specimen:'Зелёный', amber:'Золотой'};
  const awards = {
    twins:['Демографический взрыв','Вызвать деление'],
    billiards:['Чертановский бильярд','Сбить соседа броском'],
    gold:['Золотая лихорадка','Поймать редкого гостя'],
    shake:['Не взбалтывать','Встряхнуть банку'],
    ricochet:['Клинически доказано ×2','Одной капсулой попасть в две цели'],
    union:['Шесть глаз на двоих','Дождаться мутации'],
    mercy:['Один остался','Помиловать последнего'],
    clean:['Стерильно','Вывести всех'],
    reverse:['По ту сторону','Узнать, кто за кем наблюдает'],
    rescue:['МЧС Чертаново','Вернуть Институт']
  };
  const fresh = () => ({id:48, mode:'live', hasPet:false, name:'', serial:'', date:'', badges:[], types:['violet','cyan'], births:0});
  let state = fresh(), canSave = true;
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (Array.isArray(saved?.badges)) {
      state.badges = Object.keys(awards).filter(k=>saved.badges.includes(k));
      // Migrate older saves without restoring a previous experiment.
      if ('id' in saved) saveBadges();
    }
  } catch { canSave=false; }
  function saveBadges() {
    try { localStorage.setItem(storageKey,JSON.stringify({badges:state.badges})); }
    catch { canSave=false; }
  }
  let pupils=[], projectiles=[], hand=null, launch=null;
  const gracePeriod=15;
  const growthInterval=()=>state.hasPet ? 3 : 2;
  // Growth follows active time, independently of rendering and frame rate.
  let growthTimer, frozenAt=null;
  const growthNow=()=>frozenAt ?? performance.now();
  function syncGrowthClock() {
    syncReplyClock();
    const now=performance.now();
    if (book.open || document.hidden) {
      frozenAt ??= now;
      clearTimeout(growthTimer);
    } else if (frozenAt!==null) {
      nextGrowth+=now-frozenAt;
      frozenAt=null;
      scheduleGrowth();
    }
  }
  function scheduleGrowth() {
    clearTimeout(growthTimer);
    if (done || leaving || frozenAt!==null || (!live() && state.id!==1)) return;
    const remaining=nextGrowth-growthNow();
    // At 1% only wake up when the displayed second changes.
    const delay=state.id===1 && remaining>0 ? (remaining%1000 || 1000) : remaining;
    growthTimer=setTimeout(advanceGrowth,Math.max(1,Math.ceil(delay)));
  }
  function advanceGrowth() {
    if (done || leaving) return;
    if (book.open || document.hidden) return syncGrowthClock();
    if (growthNow()>=nextGrowth) {
      if (state.id===1) {
        state.mode='live';
        resetScene();
        score(1);
        // The grace deadline has expired. Start a fresh regular interval after reaching 2%.
        nextGrowth=growthNow()+growthInterval()*1000;
        scheduleGrowth();
        tell(relapseLine());
        play('wake');
        return;
      }
      if (!live()) return;
      nextGrowth+=growthInterval()*1000;
      score(1);
    } else if (state.id===1) countdown();
    scheduleGrowth();
  }
  function countdown() {
    const seconds=Math.max(0,Math.ceil((nextGrowth-growthNow())/1000));
    const label='+1 · '+seconds+' с';
    const timer=$('#growthTimer');
    if (timer.textContent!==label) {
      timer.textContent=label;
      if (seconds>0 && seconds<=3) play('tick',0,1,1+(3-seconds)*.12);
    }
  }
  let nextGrowth, nextEvent, nextGold, idle=0, mutationUntil=0, panicUntil=0;
  let autoGrowth=false, merging=false, transitioning=false, dosing=false, stories=[], bulletin, flash;
  let dragX=0, dragY=0, driftX=0, driftY=0, spin=0, spinRate=0, mainSize=1;
  let contact=0, lastGrab=-10, cursor={x:0,y:0};
  const live=()=>state.mode==='live' && !leaving && !transitioning;
  const groupSize=()=>state.id<16 ? 0 : Math.min(7,Math.ceil((state.id-15)/11));
  const mainPoint=()=>({x:cx+dragX,y:cy+dragY});
  const delta=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  const choose=list=>list[Math.floor(Math.random()*list.length)];
  const stage=()=>state.id===100?'Полный Дугляк':state.id>=90?'Критическая стадия':state.id>70?'Тяжёлая стадия':
    state.id>50?'Дуглячество':state.id>30?'Прогрессирующая':state.id>15?'Лёгкая стадия':
    state.mode==='pet'?'Домашний дуглини':state.id?'Остаточная дугловатость':'Полная ремиссия';
  const tips=['Нажми на главного дуглини −1','Бросай дуглиней друг в друга','Оттяни капсулу и отпусти','Попробуй встряхнуть банку','Поймай золотого дуглини'];
  function showTip() {
    const alternatives={remission:'Сертификат готов к выдаче',pet:'Нажми на питомца',choice:'Судьба последнего в твоих руках',takeover:'Спаси Институт по протоколу 61/27'};
    $('#tip').textContent=alternatives[state.mode] || tips[Math.floor(elapsed/7)%tips.length];
  }
  const replyHold=2500, replyFadeIn=185, replyFadeOut=425;
  function clearReply() {
    if (!bulletin) return;
    const current=bulletin;
    bulletin=undefined;
    current.onfinish=null;
    current.cancel();
  }
  function syncReplyClock() {
    if (!bulletin) return;
    if (book.open || document.hidden) bulletin.pause();
    else if (bulletin.playState==='paused') bulletin.play();
  }
  function tell(line) {
    // Automatic messages never interrupt the current phrase.
    if (bulletin || done || leaving) return false;
    const [text,followUp]=Array.isArray(line) ? line : [line];
    const lastAction=idle;
    $('#reading').textContent=text;
    const el=$('#notice');
    el.textContent=text;
    const duration=paused ? replyHold : replyFadeIn+replyHold+replyFadeOut;
    const frames=paused ? [{opacity:1},{opacity:1}] : [
      {opacity:0,translate:'0 8px'},
      {opacity:1,translate:'0 0',offset:replyFadeIn/duration},
      {opacity:1,offset:1-replyFadeOut/duration},
      {opacity:0,translate:'0 -10px'}
    ];
    const current=bulletin=el.animate(frames,duration);
    current.onfinish=()=>{
      if (bulletin!==current) return;
      bulletin=undefined;
      if (followUp && idle===lastAction && live()) tell(followUp);
    };
    syncReplyClock();
    return true;
  }
  function award(key) {
    if (state.badges.includes(key)) return;
    state.badges.push(key);
    $('#journal').classList.add('new');
    saveBadges();
    play('badge',0,.68,1,.48);
    tell('★ '+awards[key][0]);
  }
  function updateMessage() {
    const msg=$('#message');
    const messages={
      live:'Введи пароль, пока дуглини не размножились',
      choice:'Последний дуглини просит пощады',
      pet:state.name ? state.name+' теперь живёт в Институте' : 'Придумай имя для своего дуглини',
      remission:'Дуглини выведены. Впервые в истории Чертаново.',
      takeover:'Подопытный № 61/27, введите пароль'
    };
    msg.dataset.hint=messages[state.mode];
    if (!lab.classList.contains('invalid') && !leaving && window.crypto?.subtle) msg.textContent=messages[state.mode];
  }
  function display() {
    const {id,mode}=state;
    lab.dataset.mode=mode;
    lab.classList.toggle('danger',id>70 && id<100);
    lab.classList.toggle('plea',mode==='choice');
    $('#value').textContent=id+'%';
    $('#growthTimer').hidden=id!==1;
    if (id===1) countdown();
    $('.meter i').style.width=id+'%';
    $('.index').title=stage();
    $('.phase').textContent=stage();
    showTip();
    $('.species').textContent=mode==='pet' ? state.name || 'Питомец' : mode==='remission' ? 'Чисто' :
      mode==='choice'?'Последний': mode==='takeover'?'Мутация': 'Дуглини × '+(state.types.length+1);
    $('#headline').textContent=id===100?'Институт захвачен':id===0?'Ремиссия':'Вход в Институт';
    $('#brand').textContent=id===100?'DUGLINI':'BIOBORO';
    for (const row of document.querySelectorAll('.actions')) row.hidden=row.id!==mode;
    $('#again').hidden=!['remission','pet'].includes(mode);
    $('#diploma').hidden=id!==0;
    feed.hidden=id===0;
    feed.setAttribute('aria-label',mode==='pet'?'Погладить питомца':mode==='choice'?'Выслушать последнего дуглини':
      mode==='takeover'?'Заглянуть за стекло':'Нажать на главного дуглини, ИД −1');
    if (mode==='choice') showPlea();
    if (mode==='pet') {
      $('#nickname').value=state.name;
      $('#namePet').textContent=state.name?'Переименовать':'Дать имя';
    }
    if (mode==='remission') certificate();
    updateMessage();
  }
  // Сначала сменим тему и дадим передышку после сценки из двух реплик.
  // К уже показанным репликам возвращаемся только после полного круга.
  function byTopic(...topics) {
    const all=topics.flatMap(topic=>topic.map(line=>({topic,line})));
    let remaining=[], last;
    return () => {
      if (!remaining.length) remaining=all.slice();
      let options=remaining.length===1 ? remaining : remaining.filter(item=>item!==last);
      if (last && topics.length>1) {
        const other=options.filter(item=>item.topic!==last.topic);
        if (other.length) options=other;
        if (Array.isArray(last.line)) {
          const singles=options.filter(item=>!Array.isArray(item.line));
          if (singles.length) options=singles;
        }
      }
      last=choose(options);
      remaining.splice(remaining.indexOf(last),1);
      return last.line;
    };
  }
  const lines=(...all)=>byTopic(all);

  // В обычных сценах пары реплик произносятся с паузой.
  const pokeLine=byTopic(
    [ // Алёшка и Таня
      'Тань, меня щас очень задело «опять».',
      'Пацаны, переснимем, я за бревном моргнул.',
      'Алёш, спили заподлицо. Крышку закрою.',
      'Тань, нас тут трое. Стыдно мне одному.',
      'Сел по-большому. Вышел Дуглас.',
      'Тань, не ори. Я ему уже имя дал.',
      'Извините, в туалет без очереди. Я фотограф.',
      ['Танин батя в сортир с рулеткой зашёл.', 'Сказал, на две ступеньки хватит.'],
      'На аву ставь ту, где я за пнём.',
      'Тань, я ж попросил бумагу. А4 убери.',
      'Смывай, пока Дуглас за бананом слез.'
    ],
    [ // Учебный совет
      'Сын шлюхи. Бетон. Самовывоз.',
      'Мам, у нас с тобой именные лавочки.',
      ['Маме скинул фотку. Обрезал по «СЫН».', 'Она нашла оригинал по картинке.'],
      '«Сын шлюхи» можно было и карандашом.',
      'Орангутанг, сиди. Мать по видео звонит.',
      'Пацану помогли на два мешка цемента.',
      '«Сын шлюхи» пишется раздельно. По лавкам.',
      'Хомяка запретили, а палец помнит.',
      'Сын, положи палец на «Ы». Маму не тронь.',
      'Ай. Вот тут, на стыке Ы и Н.'
    ],
    [ // Генерал
      'Генерал, докуривайте. Я полку держу.',
      ['Попросил у генерала одну затяжку.', 'Ноготь на большом уже отходит.'],
      'Товарищ генерал, на вас голуби сели.',
      'Бля, в курилке опять попкорном несёт.',
      'У генерала пепел с маслом и солью.',
      'Тсс, там дуголёк под пеплом спит.'
    ],
    [ // Кафедра Головачёва
      'Ваня Головачёв, вас к гарниру.',
      'Печать с Ваниной ляжки мне в зачётку.',
      'Головачёва с галёрки чую лучше, чем слышу.',
      'К Ване на пару со своим хлебом можно.',
      ['Мам, у нас Головачёв до двух.', 'А, погоди. Годен до второго.'],
      'Не вытирай, Вань. Я хлебушком.',
      'На заочку Ваню высылают в вакууме.',
      'Заявление. Собака съела научрука.',
      'К утренней паре Ваню с вечера достаньте.',
      'Вань, от батареи отсядь. Ещё две пары.',
      'После Головачёва пальцы облизывать принято.',
      'Ваню один раз вилкой ткнули. Он весь вытек.'
    ],
    [ // Гречневый продел
      ['На УЗИ простаты врач долго молчал.', 'Потом попросил убавить огонь.'],
      'Бабуль, простатит я буду без молока.',
      'В проделе два камня. Узнал оба по УЗИ.',
      'Гречневый продел по рецепту. Печать внизу.',
      'Был дугляк, стал продел. Лупи мельче.'
    ],
    [ // Хвостик
      'Пап, «чтоб хвостик не елозил» про тебя.',
      ['Я в аптеке шёпотом «для анальной железы»…', 'А она в зал «ГАЛЬ, ТВОЙ ПРИШЁЛ».'],
      'Запишите на пса. У меня вычет кончился.',
      ['Укрепляю анальную железу. Есть сдвиги.', 'Вчера до кухни доехал.'],
      'На слове «холка» я понял, что наебали.',
      'Шуров, я в трусах пришёл. В них и уйду.',
      'Шуров так же начинал. Потом снял часы.',
      'Пальцем и я могу. Ты железой попробуй.'
    ],
    [ // Обещина
      'Я в Обещине вообще на подмене, юбка жмёт.',
      'Баб Зин, я ж просил без «вайба» при ней.',
      'Вышел вытряхнуть ковёр. Избрали в Обещину.',
      'Дед, я ж вижу, что второй стул свободен.',
      'Погоди, Зин, я ещё реквизит не дожевал.',
      ['Один раз показал Зине ОК за палички.', 'Теперь морозилка закрывается с ноги.'],
      'Палец так и держи. Зин, вези палички!'
    ],
    [ // Дугляки и дугольки
      'Дугляк я дома. Здесь я ваш лечащий врач.',
      'Отец у меня ровный. Дуглю по матери.',
      'Ещё разок туда же. Слева у меня дуглит.',
      'НАЙДЕН ДУГОЛЁК. На «сын» шипит.',
      'Аккуратней, у меня под кожей дугольки.',
      'У меня на вас условный рефлекс. Дуглю.'
    ],
    [ // Дуглячок и переписка
      ['В «Дуглячке» себе девятку поставил.', 'Он включил фронталку. Тройка.'],
      'Судоку извиняется за моё ебало.',
      'Мам, это судоку. Он сам рот открыл.',
      'дан удали войс его уже маршрутка выучила',
      'Вход в «Дуглячок» с нового ебала.',
      'Этим же пальцем в чате «выздоровел» писал.'
    ],
    [ // Дуглас
      'Тихо, у Дугласа банан на громкой.',
      'Пёс, не ссы. Укол мне, пиво тебе.',
      'Дуглас Эйрлайнс. Пакетик в кармане соседа.',
      'В Чертаново пешком долетели бы уже.',
      'Орангутанг тоже вписал меня в родню.',
      ['Вместо меня тест прошёл орангутанг.', 'Мне первым в семье отменили цинк.']
    ],
    [ // Институт
      'Скальный, больно, пять звёзд, отпусти.',
      'Ну вот ты и потрогал экстракт логики.',
      'Я с этим ИД в военкомат шёл, козёл.',
      'Пять пятьсот за банку. Палец в подарок.',
      'Жми левее, там соавтор.'
    ]
  );
  const weakLine=lines(
    'Я уже у пса в анализах не свечусь.',
    'Грибок подвинулся. Я за ним постою.',
    'Тоньше меня Ваню только на банкет режут.',
    'Шуров, я с ноготь. Вы хоть цену скиньте.',
    'Уберите Зину, она меня за крошку приняла.',
    'Алёш, я вижу свет в конце слива.',
    'На общем фото я у Вани между зубов.',
    'Не дуй. Там последний дуголёк.',
    'Дуглячок, сынок, удали папкин телеграм.',
    'Мимо анальной железы только на цыпочках.',
    'Оставь на донышке. Мне там нравится.',
    'Сдам, чей волос в проделе. За помилование.',
    'У Зины под ковром ещё сдают угол.',
    'Панда божилась точно так же. Ей поверили.',
    'Тань, я в щёлку под дверью выйду.',
    'Погодите закрывать банку. Тут человек.',
    'Генерал, я в пепельнице. Не тушите.',
    'Дуглас, блох вычёсывай, меня оставь.',
    'С двух лавок на одну букву съехал.',
    'Можно я пробником останусь…',
    'Я начал понимать судоку. Мне страшно.',
    'Пальцем не надо, я на отпечатке останусь.',
    'Даже мать уже пишет «мой дуглячок»…',
    'Я в «Дуглячке» значусь как погрешность.',
    'Скальному за ноль премия. Мне пиздец.',
    'И так весь в крошку. Зин, не панируй.'
  );
  const boldLine=lines(
    'Тихо, он читает. Свернули судоку.',
    'Дугляки, шухер. У него мысль пошла.',
    'У тебя в башке Обещина. Разувайся.',
    'Голову набок. Ваню проносят целиком.',
    'ПАНДА В СЕТИ. Я ПОВТОРЯЮ. ПАНДА В СЕТИ.',
    'Лифт застрял. Генералу там на две тяги.',
    ['Тань, ты, главное, дверь не открывай.', 'Вода уже за ручку держится.'],
    'ЛЁХА, ПЕРЕКРОЙ ОБА СТОЯКА',
    'Убери вантуз, он сосёт в ответ!',
    'На снимке Алёшки нашли годовые кольца.',
    'Дуглас сел. Слово «ШЛЮХИ» под охраной.',
    'Сын, на лавке подвинься. Родня приехала.',
    'Дугольки, тлеем дружно. Генерал затянулся.',
    'Учебный совет на месте. Пацан в бегах.',
    'С банки «Анти» отвалилось. Сыпь ещё.',
    'На ковре встречка, блядь. Пса придержи.',
    'Анальная железа вышла из Обещины.',
    'Я уже из каждого твоего «ну вообще» торчу.',
    'Нас в «Дуглячке» теперь надо листать.',
    'Судоку решено. Во всех клетках я.',
    'Бортпроводники, сесть и зажать нос.',
    'Из Коммунарки в Чертаново по-большому!',
    'Говорит пилот. Снимите собаку с шасси.',
    'Обещина, закрываем двор. Дугласы плодятся.',
    'Охрана, трезвого со съезда уберите!',
    'Головачёв зацвёл. Всем открыть форточки!',
    'Мам, продел на кухне снял крышку. САМ.',
    'Свинью на бис! Она знает второй куплет!',
    'Теперь меня сам Шуров по две в день.',
    'Я всем от тебя «вообще-то» написал.',
    'Дугляк у аппарата. Хозяин пока на ковре.',
    'Дугласы, на взлёт. Окно в сортире открыто.'
  );
  // В паре с табличкой идёт ответ питомца на первое поглаживание.
  const plea=lines(
    ['СЫН ШЛЮХИ', 'Я читать не умею. Дуглас дал.'],
    ['Я ЗНАЮ ПАРОЛЬ', 'От своего «Дуглячка», естественно.'],
    ['СДАМ ДУГЛАСА', 'Дугласу я, кстати, тебя обещал.'],
    ['Я ЗАВЯЗАЛ С МАТОМ', 'Вот это, блядь, человечище.'],
    ['НЕ ТРОНУ ВАНЮ', 'Он в жилетке и пришёл, клянусь.'],
    ['НЕ БУДУ НА КОВЁР', 'До дверей на жопе не считается.'],
    ['Я СТОРОЖЕВОЙ', 'Шуров идёт. Открой ему, а я под кровать.'],
    ['ЗНАЮ КОМАНДЫ', 'Сидеть. Умница. Теперь чеши.'],
    ['ВЕРНУ КОВЁР', 'Зина, слезай. За ковром пришли.'],
    ['БУДУ ЗВАТЬ ПАПОЙ', 'Пап, у нас в школе опять эта лавка.'],
    ['НЕ ЗАЙМУ МЕСТА', 'Подушка мне низковата. Дай вторую.'],
    ['Я ГИПОАЛЛЕРГЕННЫЙ', 'Будь здоров. И ещё раз.'],
    ['Я ТОЛЬКО ДО УТРА', 'В домофон уже вписался. Под Шуровым.'],
    ['УМЕЮ ДЕЛАТЬ ОК', 'Паличку в рот вставь. А то стесняюсь.'],
    ['У МЕНЯ ЛАПКИ', 'Обе на банке. Щас покажу, где.'],
    ['Я ЛАБУБУ ОРИГИНАЛ', 'Да, пахну колбасой. Я с кафедры.'],
    ['НЕ БУДУ ДУГЛИТЬ', 'При тебе.'],
    ['УСТРОЮ В ВУЗ', 'Ваня согласен. Берёт тебя на гарнир.'],
    'Я ИЗ КОНТРОЛЬНОЙ',
    'Я К ВАМ ОТ ШУРОВА',
    'ДУГЛЮ ПО СПРАВКЕ',
    'Я НЕ ПОЛНЫЙ',
    'Я ЕЩЁ ДУГЛЯЧОК',
    'ЗИНА УЖЕ НАКРЫЛА',
    'Я ПСУ ЕЩЁ НУЖЕН',
    'ПУСТИТЕ ПОД КОВЁР',
    'МНЕ БЫ ДО ПНЯ',
    'Я С ТАНИНОЙ СТОРОНЫ',
    'ЛЁХА ЕЩЁ ТАМ',
    'МЕНЯ УЖЕ ПРОПИЛИ',
    'Я ВТОРОЙ СЛЕПОЙ',
    'ДЕДУ НЕ НА КОМ СИДЕТЬ',
    'Я В ПРОДЕЛЕ ЗА МЯСО',
    'Я ШУРОВ В ДЕТСТВЕ',
    'МАМА ЧИТАЕТ',
    'Я СВИДЕТЕЛЬ, ТАНЬ',
    'МНЕ ЧУТЬ ДУГЛИЛОСЬ',
    'МОЙ ХОД В СУДОКУ',
    'ЛАВКА ВРЁТ',
    'ВЫКУП ПАЛИЧКАМИ',
    'ЧЕСТНОЕ ХОМЯЧЬЕ',
    'ВЫЙДУ САМ С УТРА',
    'У МЕНЯ ЗАЧЁТ ПО ВАНЕ',
    'НЕ ТУШИ ДУГОЛЬКА',
    'Я ОБРАТНО В БАНКУ',
    'МНЕ ДО ОБЕЩИНЫ',
    'Я ХОМЯКА ОСУЖДАЮ',
    'МНЕ Б В ТРИ СОВЁНКА'
  );
  const petLine=lines(
    'Вот тут. Под надписью «Побочки»…',
    'Дуглас так же делал. Потом съедал находку.',
    'Не смейся. У дуглячков там кнопка «ещё».',
    'А при Шурове мы опять незнакомы.',
    'Сегодня я поведу тебя по ковру.',
    'Пахну псом. У нас шампунь и диагноз общие.',
    'Табурет от Алёшки оставь себе, я постою.',
    'Тань, на «обосрался» он лапу даёт!',
    'Ваньку мне мелко, у меня два зуба.',
    'Раз хороший, сотри на банке «Анти».',
    'Ой, ещё чуть, и нас придётся рассаживать.',
    'Почеши справа. Там гречка проклюнулась.',
    'За РИБНІ ПАЛИЧКИ и я тебе пузо почешу.',
    'Пап, у нас с Дугласом вши пополам.',
    'Скальный запретил со стола. Нагнись.',
    'Я на «сын» уже оборачивался. Зря.',
    'Не на пузо. Я там прячу дуголька.',
    'Сохранил тебя в «Дуглячке» как «мой».',
    'Герань с окна сними. Я прорастать буду.'
  );
  const theftLine=lines(
    'Держите Дугласа! Я пока подержу это.',
    'Да я сплюну. Шуров вон отвернётся щас.',
    'Зина, лови на балкон!',
    '«Антистресс» отдай. Спокойно, я сказал.',
    '«Антизависимость» поштучно больше не прёт.',
    'Дан, я взял на двоих. Ты ж завязал.',
    'Шурову скажешь, выпил. Я подтвержу.',
    'Хомяку за решётку передам. Свои поймут.',
    'У Головачёва такая вместо пуговицы.',
    'Фу, для пса. Дай запить из миски.',
    'Я в Обещине за эту хрень два ковра возьму.'
  );
  const splitLine=lines(
    'Ребят, придётся долбить «СЫНОВЬЯ».',
    'Ой, дуголёк выскочил. Тапком не бей.',
    'Тань, принеси второй рулон.',
    'Дугляк. Очень приятно, я тоже.',
    'Вань, нас в журнал одним жирным впиши.',
    'Мам, с тебя теперь и за второго дуглячка.',
    'Молодец, Дуглас. Клади к остальным.',
    'Сам дуглячок с ноготь, а уже отца лечит.',
    'Моя смена пришла. Дуглит до восьми.',
    'Его в верхнюю клетку, пусть вниз дышит.',
    'Дугольки от Дугласа. В добрые руки.',
    'Это мой «до». Мы иногда встречаемся.',
    'Сын, выбирай себе половину лавки.'
  );
  const dotLine=lines(
    'Открываю тут точку Обещины.',
    'Тьфу. У гречки обычно три угла.',
    'От «і» в «рибні» отвалилось.',
    'Это всё, что я откусил от Головачёва.',
    'ДУГЛАС, ФУ. ЭТО ИЗ-ПОД ТЕБЯ.',
    'Вот. После «сын» точка. Все домой.',
    'Изюм, блядь. Алёшка уверял, что изюм.',
    'Думал, чёрный перец. Зря я к Ване полез.',
    'Головачёв, вернись! Родинку забыл!',
    'Баб Зин, ещё одна нашлась. На чётки.'
  );
  const meetingLine=lines(
    'Сын шлюхи, выйди к сцене, мама потеряла.',
    'На «Помощь пацану» скинулся один пацан.',
    'Кто с бананом в зале, Дугласу не машите!',
    'Обещина, встаём! У Зины ковёр забирают!',
    'Съезд дугловатых, перекличка! Я! Я! Я!',
    'Микрофон свинье пониже. Ей петь тяжело.',
    'Левая лавка! СЫН! Теперь правая!',
    'Орангутанг на бэках, свинья за главного.',
    'Дуглас, у тебя в райдере банан. Один.',
    'Ваня, к сцене не жмись. Там гриль.',
    'Генерал, пепел в зал летит. Они его жрут!',
    'Лысые с задних рядов, не отсвечиваем!',
    'Таня! Иди сюда! Тут все хотят посмотреть!',
    'Чьи кеды с юбкой в гардеробе, я забрал!'
  );
  const unionLine=lines(
    'По чётным дуглю я, по нечётным тоже я.',
    'Ой. Дугласа зашили внутри.',
    'Шесть глаз, бля. И все у Шурова на учёте.',
    'В «Дуглячке» камера поймала не ту рожу.',
    'Вань, об оболочке предупреждать надо.',
    'Таня, ёршиком между нами проведи.',
    'Дим, ты ж писал «поддержи его»…',
    'Дед, ну вот, досиделись. Разлепляй.',
    'Две души. Одна анальная железа.',
    'Вань, нас перекрутили. Мы ж для нарезки.',
    'Я ВИЖУ, чем в «Трёх совятах» пахнет.',
    'Судоку ругается. Два меня в одной клетке.'
  );
  const spyLine=lines(
    'Тань, замочную скважину залепи. Проделом.',
    'У Тани даже в щёлку смотрят по очереди.',
    'СМОТРИ НА НАС, СЫН. А, ну да, смотришь.',
    'Разденусь при полном составе совета.',
    'Улыбки с лиц. Шуров снимает «до».',
    'Пап, положи телефон. Тебя в судоку видно.',
    'Алёш, не пугайся, это я под ободком.',
    'Дуглас, хватит. Я уже показал оба кармана.',
    'Товарищ генерал, вы нас пеплом выдаёте.',
    'Тсс. У анальной железы открылся глаз.',
    'Выключи глаз. У меня «Дуглячок» пиратский.',
    'Дим, твой войс теперь слушает кафедра.'
  );
  const loveLine=lines(
    'Номер оставила в судоку. Две цифры лишние.',
    'Лайкнула «СЫН». Дальше не листай, прошу.',
    'Мы познакомились в очереди за Ваней.',
    'Тань, бревно наше пустим на колыбель.',
    'Она видела всё. Даже Алёшку. И пишет.',
    'Дуголёк ты мой недотушенный…',
    'С ней хоть в Коммунарку на Дугласе.',
    'Дугловатые ей нравятся. Господи, спасибо.',
    'Зина уже юбку на вырост отложила.',
    'Она у Тани на свадьбе ловила вантуз.',
    'Подвинься, Дуглас. Тут поцелуй будет.',
    'Мы с ней уже с одного рукава едим.',
    'Я ей скинул себя без «Боро Био».'
  );
  const lunchLine=lines(
    'РИБНІ ПАЛИЧКИ! Зин, с тебя ОК, с меня рот.',
    'Дед, благослови и отойди, а то заденет.',
    'Уберите фотографа. Я её ЕМ.',
    'Ммм. Морем пахнет. И немножко Зиной.',
    'Ой, я съел ту, которая для фото.',
    'А мне доктор сказал прикладывать…',
    'Дуглас, апорт! Бля, отдай. Рыбная.',
    'Судя по чешуе, вайб свежайший.',
    'Вань, всоси язык. Гарнир прилетел.',
    'Во имя Зины, филе и святого вайба.',
    'Слева по борту РИБНІ! Пасти нараспашку!',
    'Это я показывал, сколько воздуха осталось.',
    ['Натуральное филе. Дельфин на упаковке.', 'Будем считать, что он просто талисман.'],
    'Зина, я больше не могу держать улыбку.'
  );
  const relapseLine=lines(
    'Тань, там «опять» обратно впиши.',
    'Фух. Чуть в дельфины не записали.',
    'Лёх, он всплыл. Можешь не нырять.',
    'Ваня, меня на пересдачу разморозили.',
    'У панды покороче ремиссия была, я засекал.',
    'Мать, снимай с лавки цветы.',
    'Мой дуголёк, а я уж думал, ты потух.',
    'С завтрашнего дня опять не дуглю.',
    'Двенадцать секунд не дуглил. Все видели.',
    'Шуров, ты пока набирал, я опять дугляк.',
    'Прошу засчитать эти секунды в стаж.',
    'Я услышал, как Ваню нарезают.'
  );
  const rushLine=lines(
    'СЫН, ЭТО НЕ ХОМЯК',
    'Уролог, блядь, потише.',
    'Генерал, я уже по шляпку!',
    'АЛЁШКА, КНОПКУ ЗАЖМИ',
    'Вань, я на отбивную согласен!',
    'Ты ж мой дугловатый дятел…',
    'ХОРОШ! УЖЕ ПРОДЕЛ!',
    'Тань, он по трубам идёт!',
    'Я УЖЕ ФАРШ, ИВАН',
    'Стой, это я букву Ы держу!',
    'В судоку одиночными, бля!',
    'УМЕР ХОМЯК, Я ЗА НЕГО',
    'ДА ПРОРОС Я, ПРОРОС',
    'Шуров, я же первый раз…',
    'Палец в «Боро Био» хоть макни.',
    'Между тычками я успеваю дуглить.'
  );
  // ИД после нажатия: дельфин, промокод, панда, съезд, судоку, монография, рейс.
  const idLines={
    2:lines(
      'Дельфин, подвинь ласту. Я с вами.',
      'Два дуголька. Не дыши на нас.',
      'Два процента. Один из них жирность Вани.'
    ),
    13:lines(
      'Я вам уже скидку собой сделал.',
      'Промокод ДУГЛЯК13. Списали дугляка.',
      'Чёртова дюжина дугляков в одной капсуле.'
    ),
    20:lines(
      'Щас я чёрным подмажу глаза, и выпишут.',
      'Чтоб ты знал, панде за это платят.',
      'Всё, я в норме. Дайте бамбук и адвоката.'
    ),
    27:lines(
      'Плюс 27 к уверенности. Можно без штанов.',
      'Группа 27, на ковре не обгоняем.',
      'Стаж ремиссии 27. В секундах тоже стаж.'
    ),
    42:lines(
      'Уровень 42. Поверни меня к нему губами.',
      '42-й. Первый раз вижу его в одежде.',
      'Отбой. На 42-м он ещё и со звуком.'
    ),
    61:lines(
      'На странице 61 моё фото. Я был против.',
      'Дозировка 61. В банке 60. Я пошёл.',
      'Скальный, на 61-й я с закрытыми глазами.'
    ),
    96:lines(
      'Чертаново, приём. Борт прилип к полосе.',
      'Уважаемые пассажиры, смывать будем вместе.',
      'Дуглас, выпусти шасси. Изо рта выпусти.'
    )
  };

  let petReply;
  function showPlea() {
    const line=plea();
    const [sign,reply]=Array.isArray(line) ? line : [line];
    $('#placard').textContent=sign;
    petReply=reply;
  }
  function speak(line) {
    if (done || leaving) return false;
    // Only a click on the main specimen may replace an unfinished phrase.
    clearReply();
    return tell(line);
  }
  let lastPokeAt=-Infinity, taps=0;
  function replyToPoke() {
    const now=performance.now();
    taps=now-lastPokeAt<600 ? taps+1 : 1;
    lastPokeAt=now;
    const special=idLines[state.id];
    const byStage=state.id<=15 ? weakLine : state.id>70 ? boldLine : pokeLine;
    const respond=special || (taps>=3 ? rushLine : byStage);
    speak(respond());
  }
  function score(amount,origin=mainPoint(),kind,clicked) {
    if (!live()) return;
    const passive=amount===1;
    if (amount>0 && !passive) mutationUntil=0;
    if (amount<0) autoGrowth=false;
    const old=state.id;
    state.id=clamp(old+amount,1,100);
    const diff=state.id-old;
    if (!paused) {
      const n=prop(null,origin,95);
      n.textContent=(diff>0?'+':'−')+Math.abs(diff)+'%';
      n.style.cssText+=';font:800 24px Onest;text-align:center;text-shadow:0 2px 5px #080e07;color:'+(diff>0?'#ff97b5':'#d1ff62');
      animate(n,[{transform:move(0,-18,-7,.55)},{transform:move(0,-40,-7),offset:.24},{transform:move(0,-90,-7),opacity:0}],840);
    }
    if (state.id===100) {
      state.mode='takeover';
      state.types=[];
      takeover();
      return;
    }
    if (state.id===1) {
      state.mode='choice';
      nextGrowth=growthNow()+gracePeriod*1000;
      state.types=[];
      resetScene();
      nextEvent=elapsed+2.9;
      play('beg');
    } else {
      const limit=groupSize();
      if (amount<0) {
        const remove=amount>=-5 ? 0 : Math.floor(-amount/12);
        const remaining=Math.min(limit,Math.max(0,state.types.length-remove));
        if (clicked && remaining<state.types.length) {
          state.types.splice(state.types.indexOf(clicked.kind),1);
          dismissPupil(clicked);
        }
        state.types.length=remaining;
        if (!state.types.length && state.id>=31) state.types.push(choose(species));
      } else if (limit && (!passive || !state.types.length || state.id%10===0)) {
        state.births=(state.births+1)%52;
        if (state.types.length>=limit) state.types.shift();
        state.types.push(kind || species[state.births%4]);
        if (passive) play('sprout',origin.x-cx,.75);
      }
    }
    syncColony(origin);
    display();
    if (state.mode==='live') {
      $('#reading').textContent=stage()+'. ИД '+state.id+'%';
      if (old<90 && state.id>=90) {tell('Тревога! Нарушена изоляция');play('alarm',0,.75,1,.25);}
      if (old<=70 && state.id>70 && !paused) sabotage();
    }
  }
  function refreshBook() {
    $('#manual').hidden=!live();
    $('#stage').textContent=stage()+' · ИД '+state.id+'%';
    $('#count').textContent=state.badges.length+' / '+Object.keys(awards).length;
    const list=$('#badges');
    list.replaceChildren();
    for (const [key,[name,hint]] of Object.entries(awards)) {
      const li=document.createElement('li');
      const found=state.badges.includes(key);
      li.textContent=found?'✓ '+name:'○ '+hint;
      li.classList.toggle('locked',!found);
      list.append(li);
    }
    if (!canSave) $('#storageNote').textContent='Хранилище браузера недоступно. Достижения сохранятся только до перезагрузки.';
  }
  $('#journal').onclick=()=>{
    if (leaving) return;
    dropHand();
    $('#journal').classList.remove('new');
    silence();
    play('page0');
    refreshBook();
    book.showModal();
    syncGrowthClock();
    lab.classList.add('reading');
    for (const anim of lab.getAnimations({subtree:true})) if(anim.playState==='running') anim.pause();
  };
  $('#closeBook').onclick=()=>book.close();
  const items={
    regular:{power:5,delay:10000,ready:0},
    golden:{power:8,delay:15000,ready:0},
    bottle:{power:27,delay:20000,ready:0}
  };
  const waitNote=document.createElement('span');
  waitNote.className='dose-wait';
  waitNote.setAttribute('role','status');
  let hideNote;
  function useItem(item,e) {
    if (!live()) return false;
    const now=performance.now();
    clearTimeout(hideNote);
    waitNote.remove();
    if (now>=item.ready) {
      item.ready=now+item.delay;
      return true;
    }
    const r=e.currentTarget.getBoundingClientRect();
    const keyboard=e.type==='click' && !e.detail;
    const x=keyboard ? r.left+r.width/2 : e.clientX;
    const y=keyboard ? r.top : e.clientY;
    (book.open ? book : document.body).append(waitNote);
    waitNote.textContent='Через '+Math.ceil((item.ready-now)/1000)+' сек.';
    const w=waitNote.offsetWidth,h=waitNote.offsetHeight;
    waitNote.style.left=clamp(x-w/2,8,innerWidth-w-8)+'px';
    waitNote.style.top=clamp(y<h+22 ? y+16 : y-h-14,8,innerHeight-h-8)+'px';
    hideNote=setTimeout(()=>waitNote.remove(),Math.min(950,item.ready-now));
    return false;
  }
  for (const id of ['regular','golden']) {
    $('#'+id).onclick=e=>{
      if (!useItem(items[id],e)) return;
      book.close();
      hit(items[id].power,mainPoint());
    };
  }
  book.onclose=()=>{
    syncGrowthClock();
    play('page1',0,.83);
    lab.classList.remove('reading');
    if (!paused) for (const anim of lab.getAnimations({subtree:true})) if(anim.playState==='paused') anim.play();
    $('#restart').textContent='Начать новый опыт';
  };
  $('#restart').onclick=()=>{
    if ($('#restart').textContent!=='Начать заново?') {$('#restart').textContent='Начать заново?';return;}
    book.close(); restart();
  };
  function restart() {
    clearReply();
    silence();
    const badges=state.badges;
    state={...fresh(),badges};
    stories=[];
    resetScene();
    display();
    play('cleanse');
  }
  $('#again').onclick=restart;
  function resetScene(keepGrowth=false) {
    cancel();
    lastPokeAt=-Infinity;
    hand=launch=null;
    autoGrowth=merging=transitioning=dosing=false;
    dragX=dragY=driftX=driftY=spin=spinRate=mutationUntil=panicUntil=0;
    idle=elapsed;stories=[];
    if (!keepGrowth && state.id!==1) nextGrowth=growthNow()+growthInterval()*1000;
    scheduleGrowth();
    nextEvent=elapsed+(state.mode==='choice'?3:random(9,15));
    nextGold=elapsed+15;
    mainActor.moved=false;
    $('#report').hidden=true;
    $('#watch').textContent='За стеклом';
    lab.classList.remove('research','mutant','sleep','dizzy');
    lab.classList.toggle('boss',state.mode==='takeover');
    $('#protocol').disabled=false;
    $('#watch').disabled=false;
    feed.style.transform='';
    body.style.transform='';
    $('.jar').style.transform='';
    for (const p of pupils) p.soft?.destroy();
    $('.colony').replaceChildren();
    pupils=[];
    syncColony();
  }
  // Copy only the painted layers. Avoid duplicating the SVG paint server IDs.
  function face(holder) {
    const copy=body.cloneNode(true);
    copy.querySelector('.elastic-skin')?.remove();
    copy.classList.remove('elastic-ready');
    copy.querySelectorAll('[style]').forEach(el=>el.style.translate='');
    copy.querySelector('svg').remove();
    copy.querySelector('.extra-eyes').remove();
    copy.style.transform='';
    copy.querySelectorAll('.eye').forEach(eye=>{
      eye.style.transform=eye.firstElementChild.style.transform='';
    });
    const smile=document.createElement('i');
    smile.className='grin';
    copy.append(smile);
    holder.append(copy);
    return copy;
  }
  function addPupil(kind,origin) {
    const node=document.createElement('button');
    node.type='button';
    node.dataset.kind=kind;
    node.className='pup';
    node.setAttribute('aria-label',kind==='amber'?'Поймать золотого дуглини':labels[kind]+' дуглини, ИД −1');
    const skin=face(node);
    colony.append(node);
    const i=pupils.length, sign=i%2?1:-1;
    const p={kind,node,skin,eyes:[...skin.querySelectorAll('.eye')],seed:random(0,6.28),
      x:origin?origin.x-cx:sign*.54*size,y:origin?origin.y-cy:sign*-.27*size,
      vx:sign*size*.95,vy:random(-.5,.5)*size,angle:0,turn:sign*80,
      born:elapsed,shock:0,phase:i,last:elapsed,diameter:1};
    p.soft=elastic?.attach(skin,kind);
    pupils.push(p);
    draggable(node,p);
    node.onclick=event=>{
      if (event.detail && p.moved) return;
      if (!live() || !pupils.includes(p)) return;
      idle=elapsed;
      const at={x:cx+p.x,y:cy+p.y};
      if (kind==='amber') {
        removePupil(p);
        burst(at,15,.44,true);
        score(-15,at);
        play('catch',p.x);
        award('gold');
      } else {
        p.shock=elapsed+.56;
        p.vx=-Math.sign(p.x)*size*1.6;
        p.vy=-size*.72;
        hit(1,at,p);
      }
    };
    pose(p,i,0);
    if (!paused && origin) skin.animate([
      {transform:'scale(.14,.06)'},{transform:'scale(.5,1.13)',offset:.43},
      {transform:'scale(1.22,.74)',offset:.78},{transform:'scale(1)'}],640);
  }
  function removePupil(p) {
    if (hand?.p===p) dropHand();
    p.soft?.destroy();
    p.node.remove();
    pupils=pupils.filter(q=>q!==p);
  }
  function dismissPupil(p) {
    if (!paused) burst({x:cx+p.x,y:cy+p.y},5,.23);
    removePupil(p);
  }
  function syncColony(origin) {
    const needed=state.types.slice();
    for (const p of [...pupils]) {
      if (p.kind==='amber' && live() && state.id>15) continue;
      const i=needed.indexOf(p.kind);
      if (i===-1) dismissPupil(p);
      else needed.splice(i,1);
    }
    for (const kind of needed) addPupil(kind,origin);
    if (paused) pupils.forEach((p,i)=>pose(p,i,0));
  }
  function pose(p,i,dt) {
    const small=arenaWidth<760;
    const s=size;
    const k=p.kind;
    const t=elapsed;
    const alpha=t*(k==='cyan' ? .6:k==='violet'?1.6:1.1)+p.seed;
    const side=(i%2?1:-1);
    const d=p.diameter=clamp(s*(small ? .29:.33)*(1-.032*i),46,160);
    const X=Math.min(arenaWidth*.49-d/2,s*(small ? .86:1.56));
    const Y=s*.60-d*.46;
    const sleep=k==='cyan' && (t-idle>17 || Math.sin(alpha*.75)>.8);
    const other=pupils[(i+1)%pupils.length];
    let tx=side*(s*(.57+.11*Math.sin(alpha*.79)+i*.039));
    let ty=s*(side*-.22+.19*Math.cos(alpha));
    if (i>1) ty=s*(side*.24+.17*Math.cos(alpha));
    if (k==='amber') {
      tx=X*Math.cos((t-p.born)*.88);ty=Y*Math.sin((t-p.born)*1.91);
    } else if (k==='rose' && other && other!==p && Math.sin(alpha)>.25) {
      tx=other.x;ty=other.y;
    } else if (k==='violet' && Math.sin(alpha*.78)>.88) {
      tx=dragX;ty=dragY;
    } else if (k==='specimen' && t-idle<2.4) {
      tx=cursor.x;ty=cursor.y;
    } else if (sleep) ty=Y;
    if (merging) {tx=0;ty=0;}
    if (paused) {
      const rows=Math.ceil(pupils.length/2);
      p.x=side*Math.min(X,s*.59);
      p.y=rows===1 ? -s*.1 : (Math.floor(i/2)/(rows-1)-.5)*Math.min(2*Y,(rows-1)*d*1.08);
    } else if (hand?.p!==p) {
      const gain=merging?60:k==='violet'?12:6.8;
      p.vx+=(tx-p.x)*dt*gain;
      p.vy+=(ty-p.y)*dt*gain;
      const damper=Math.exp(-dt*(t-p.last<.68?1.35:4.15));
      p.vx*=damper;p.vy*=damper;
      p.x+=dt*p.vx;p.y+=dt*p.vy;
      p.angle+=dt*p.turn;
      p.turn*=Math.exp(-dt*3);
      p.angle+=(0-p.angle)*dt*1.7;
      if (!merging && t-p.born>.28) impact(p,mainActor);
      if (Math.abs(p.x)>X && Math.sign(p.x)*p.vx>0) {
        p.soft?.bump(Math.sign(p.x),0,Math.abs(p.vx)/s*.24);
        p.vx=-Math.sign(p.x)*Math.abs(p.vx)*.84;
      }
      if (Math.abs(p.y)>Y && Math.sign(p.y)*p.vy>0) {
        p.soft?.bump(0,Math.sign(p.y),Math.abs(p.vy)/s*.24);
        p.vy=-Math.sign(p.y)*Math.abs(p.vy)*.85;
      }
    }
    p.x=clamp(p.x,-X,X);p.y=clamp(p.y,-Y,Y);
    p.node.style.width=d+'px';
    const rotation=p.angle+Math.sin(alpha)*13;
    p.node.style.transform=move(p.x,p.y,rotation,hand?.p===p?1.06:1);
    p.soft?.step(dt,p.vx,p.vy,d,t,rotation,paused || (merging && elapsed<mutationUntil));
    p.node.classList.toggle('sleep',sleep && p.shock<t && hand?.p!==p);
    p.node.classList.toggle('scared',t<Math.max(p.shock,panicUntil) || hand?.p===p);
    const dir=Math.atan2(cursor.y-p.y,cursor.x-p.x);
    for (const eye of p.eyes) {
      eye.firstElementChild.style.transform='translate('+Math.cos(dir)*30+'%,'+Math.sin(dir)*30+'%)';
      eye.style.transform=Math.sin(3*alpha)>.995?'scaleY(.08)':'';
    }
  }
  const mainActor={get x(){return dragX},get y(){return dragY},get diameter(){return mainSize*size}};
  mainActor.soft=elastic?.attach(body,'specimen');
  function impact(a,b) {
    const d=delta(a,b)||.01, r=(a.diameter+b.diameter)*.34;
    if (d>=r) return;
    const dx=(a.x-b.x)/d,dy=(a.y-b.y)/d;
    const fixed=b===mainActor;
    const rel=(a.vx-(fixed?driftX:b.vx))*dx+(a.vy-(fixed?driftY:b.vy))*dy;
    const shove=Math.max(0,-rel)*(fixed?1.34:.9);
    if (shove>size*.12) {
      const strength=clamp(shove/size*.26,0,.95);
      a.soft?.bump(-dx,-dy,strength);
      b.soft?.bump(dx,dy,strength*(fixed ? .55 : 1));
    }
    if (hand?.p!==a) {
      a.x+=dx*(r-d)*.67;a.y+=dy*(r-d)*.67;
      a.vx+=dx*shove;a.vy+=dy*shove;
    }
    if (!fixed && hand?.p!==b) {
      b.x-=dx*(r-d)*.52;b.y-=dy*(r-d)*.52;
      b.vx-=dx*shove;b.vy-=dy*shove;
    } else if (fixed && hand?.p!==mainActor) {
      driftX-=dx*shove*.13;driftY-=dy*shove*.13;
    }
    if (shove>size*.85 && elapsed-contact>.22) {
      if (live() && elapsed-idle>.25 && !merging && elapsed>experiment)
        play('bounce',a.x,clamp(shove/size*.26,.18,.68));
      contact=elapsed;
      a.turn=random(-310,310);a.shock=elapsed+.52;
      if (elapsed-lastGrab<1.2) award('billiards');
    }
  }
  function simulate(dt) {
    if (hand && elapsed-hand.at>.085) {
      // A held finger can stop sending move events. Let the stretch settle while still held.
      if (hand.p===mainActor) driftX=driftY=0;
      else hand.p.vx=hand.p.vy=0;
    }
    if (hand?.p!==mainActor) {
      const damping=elapsed-lastGrab<.49?1.5:6;
      driftX+=(-dragX*12-driftX*damping)*dt;
      driftY+=(-dragY*12-driftY*damping)*dt;
      dragX+=driftX*dt;dragY+=driftY*dt;
      spinRate+=(-spin*11-spinRate*4)*dt;spin+=spinRate*dt;
    }
    const X=Math.max(10,arenaWidth*.49-size*.42*mainSize),Y=size*(.59-.36*mainSize);
    if (Math.abs(dragX)>X && Math.sign(dragX)*driftX>0) {
      mainActor.soft?.bump(Math.sign(dragX),0,Math.abs(driftX)/size*.26);
      driftX*=-.75;
    }
    if (Math.abs(dragY)>Y && Math.sign(dragY)*driftY>0) {
      mainActor.soft?.bump(0,Math.sign(dragY),Math.abs(driftY)/size*.26);
      driftY*=-.76;
    }
    dragX=clamp(dragX,-X,X);dragY=clamp(dragY,-Y,Y);
    if (merging) dragX=dragY=0;
    feed.style.transform='translate('+dragX+'px,'+dragY+'px) rotate('+spin+'deg)';
    for(let i=0;i<pupils.length;i++) {
      const p=pupils[i];
      if(!merging) for (let j=i+1;j<pupils.length;j++) impact(p,pupils[j]);
      pose(p,i,dt);
    }
    for (const p of [...pupils]) if (p.kind==='amber' && elapsed-p.born>8 && hand?.p!==p) removePupil(p);
    moveShots(dt);
    if (live() && !hand && !launch && !merging && elapsed>experiment) {
      if (elapsed>nextGold && state.id>15 && !pupils.some(p=>p.kind==='amber')) {
        nextGold=elapsed+random(24,36);
        nextEvent=Math.max(nextEvent,elapsed+2);
        addPupil('amber',point(-1,-.22));
        play('gold',-size*.55);
        tell('Лови золотого! −15%');
      } else if (elapsed>mutationUntil && elapsed>=nextEvent && elapsed-idle>=1.5 && state.id>=16) incident();
    }
    if (state.mode==='choice' && elapsed>nextEvent) {
      nextEvent=elapsed+3.2;
      showPlea();
      speed=1.35;
    }
    lab.classList.toggle('sleep',state.mode==='pet' && elapsed-idle>14);
    lab.classList.toggle('mutant',elapsed<mutationUntil);
    lab.classList.toggle('dizzy',elapsed-lastGrab<1 && Math.abs(spin)>14);
  }
  // Capture can disappear without pointerup (OS gesture, resize, hidden tab, removed actor).
  function dropHand() {
    if (!hand) return;
    const h=hand;
    hand=null;
    h.p.moved=true;
    h.p.soft?.release();
    if (h.p===mainActor) driftX=driftY=0;
    else h.p.vx=h.p.vy=0;
    const node=h.p===mainActor?feed:h.p.node;
    if (node?.hasPointerCapture(h.id)) node.releasePointerCapture(h.id);
  }
  function draggable(node,p) {
    node.addEventListener('pointerdown',e=>{
      if (paused || leaving || book.open || (!live() && state.mode!=='pet' && state.mode!=='choice') || hand || e.button!==0 || launch) return;
      p.moved=false;
      hand={p,id:e.pointerId,x:e.pageX,y:e.pageY,px:p.x,py:p.y,t:e.timeStamp,at:elapsed,lastX:e.pageX,lastY:e.pageY,vx:0,vy:0};
      node.setPointerCapture(e.pointerId);
      p.soft?.press(e.clientX,e.clientY);
      idle=elapsed;
    });
    node.addEventListener('pointermove',e=>{
      if (!hand || hand.id!==e.pointerId || hand.p!==p) return;
      p.soft?.move(e.clientX,e.clientY);
      const h=hand, dx=e.pageX-h.x,dy=e.pageY-h.y;
      h.at=elapsed;
      if (Math.hypot(dx,dy)<5 && !p.moved) return;
      p.moved=true;
      const dt=Math.max(8,e.timeStamp-h.t)/1000;
      h.vx=clamp((e.pageX-h.lastX)/dt,-size*6,size*6);
      h.vy=clamp((e.pageY-h.lastY)/dt,-size*6,size*6);
      h.t=e.timeStamp;h.lastX=e.pageX;h.lastY=e.pageY;
      if (p===mainActor) {
        dragX=h.px+dx;dragY=h.py+dy;spin=clamp(h.vx*.034,-28,28);
        driftX=h.vx;driftY=h.vy;speed=.52;
      } else {p.x=h.px+dx;p.y=h.py+dy;p.vx=h.vx;p.vy=h.vy;}
    });
    function release(e) {
      if (!hand || hand.id!==e.pointerId || hand.p!==p) return;
      p.soft?.release();
      if (e.type!=='pointerup') p.moved=true;
      if (p.moved) {
        const slow=e.timeStamp-hand.t>100 || e.type!=='pointerup';
        const u=slow?0:hand.vx, v=slow?0:hand.vy;
        lastGrab=idle=elapsed;
        if (p===mainActor) {driftX=u;driftY=v;spinRate=u*.48;}
        else {p.vx=u;p.vy=v;p.turn=u;p.last=elapsed;}
        if (!slow) play('throw',p.x,clamp(Math.hypot(u,v)/size*.24,.3,1));
      }
      hand=null;
      if (node.hasPointerCapture(e.pointerId)) node.releasePointerCapture(e.pointerId);
    }
    node.addEventListener('pointerup',release);
    node.addEventListener('pointercancel',release);
    node.addEventListener('lostpointercapture',release);
  }
  function hearts(origin,n=7) {
    if (paused) return;
    for (let i=0;i<n;i++) {
      const heart=prop(null,origin,28);
      heart.textContent='♥';
      heart.style.cssText+=';font:900 '+random(17,37)+'px Arial;color:#ff7bb6;text-shadow:0 0 14px #ff5687';
      animate(heart,[{transform:move(0,0,0,.25)},{opacity:1,offset:.6},
        {transform:move(random(-.39,.39)*size,-random(.35,.68)*size,random(-35,35)),opacity:0}],960,i*65,'ease-out');
    }
  }
  function divide(points=4,natural=false) {
    if (!live() || merging) return;
    if (!natural) {idle=elapsed;autoGrowth=true;}
    const origin=mainPoint();
    const kind=species[(state.births+2)%4];
    const parent=pupils.find(p=>p.kind==='rose');
    if (parent && state.births%3===1) {
      origin.x+=parent.x*.45;
      origin.y+=parent.y*.45;
      parent.vx=-parent.x*4;parent.vy=-parent.y*4;
      hearts(origin);
    } else if (!paused) {
      body.getAnimations().forEach(anim=>anim.cancel());
      body.animate([
        {scale:'1 1'}, {scale:'1.26 .79',offset:.27},
        {scale:'.76 1.23',offset:.52},{scale:'1.09 .92',offset:.78},{scale:'1 1'}
      ],610);
      if (state.births%3===2) origin.y-=size*.3;
    }
    speed=2.7;
    if (points===4 && state.id<96) play('split',origin.x-cx,.92,random(.94,1.03));
    burst(origin,9,.46);
    score(points,origin,kind);
    if (points===4) award('twins');
  }
  // A runaway leaves the slide, steals the full stop and spits it back.
  // Everything here is painted in the non-interactive overlay.
  function sabotage() {
    if (paused || !live() || !pupils.length) return;
    const dot=$('#headline + span');
    const box=dot.getBoundingClientRect(), bounds=lab.getBoundingClientRect();
    const p=pupils.find(v=>v.kind==='violet') || pupils[0];
    const dest={x:box.left-bounds.left+box.width/2,y:box.bottom-bounds.top-box.height*.22};
    const d=Math.min(90,size*.27);
    const ox=cx+p.x-dest.x,oy=cy+p.y-dest.y;
    const escapee=prop(null,dest,d);
    escapee.style.height=d+'px';
    escapee.dataset.kind=p.kind;
    escapee.className='scared';
    face(escapee);
    p.skin.animate([{opacity:0},{opacity:0,offset:.9},{opacity:1}],3390);
    animate(escapee,[
      {transform:move(ox,oy,0,.82)},
      {transform:move(d*.32,oy*.46,330,1.14),offset:.18},
      {transform:move(0,-d*.09,365),offset:.29},
      {transform:move(-d*.24,-d*.62,343,1.17),offset:.48},
      {transform:move(d*.08,-d*.54,383,1.08),offset:.62},
      {transform:move(0,-d*.14,359,.86),offset:.72},
      {transform:move(ox,oy,730,.54),opacity:0}
    ],3400);
    dot.animate([{opacity:1},{opacity:1,offset:.28},{opacity:0,offset:.3},{opacity:0,offset:.7},{opacity:1,offset:.73},{opacity:1}],3400);
    later(1020,()=>{tell(dotLine());play('snatch',dest.x-cx);});
    later(2400,()=>{burst(dest,6,.16);play('bounce',dest.x-cx);});
  }
  function incident() {
    const growthEvent=autoGrowth && state.id>=31 && state.id<90;
    if (!growthEvent && !stories.length) {
      const pool=[0,1,2,3,4];
      while (pool.length) stories.push(...pool.splice(Math.floor(Math.random()*pool.length),1));
    }
    // Keep the drawn eye pending until the player has been idle long enough.
    if (!growthEvent && stories.at(-1)===2 && elapsed-idle<3) return;
    nextEvent=elapsed+random(9,15);
    if (growthEvent) {
      autoGrowth=false;
      if (Math.random()<.45 && pupils.length) {
        const thief=choose(pupils);
        const capsule=prop('dose',{x:cx+thief.x,y:cy+thief.y},size*.16);
        animate(capsule,[{transform:move(-size*.48,size*.19,45)},{transform:move(0,0,390,.15)}],670);
        play('snatch',thief.x);
        tell(theftLine());
        score(3,{x:cx+thief.x,y:cy+thief.y});
      } else {divide(4,true);tell(splitLine());}
      return;
    }
    switch(stories.pop()) {
      case 0: {
        if (state.id>70 && pupils.length) {sabotage();break;}
        if (!pupils.length) {hearts(mainPoint());break;}
        play('crowd');tell(meetingLine());
        for (const [i,p] of pupils.entries()) {
          p.turn=420;p.vy=-size*.4;
          p.skin.animate([{translate:'0 0'},{translate:'0 -18%'},{translate:'0 0'}],{duration:420,iterations:5,delay:i*100});
        }
        break;
      }
      case 1:
        if (pupils.length>=2) {
          play('fuse');
          merging=true; tell(unionLine());
          later(690,()=>{
            if (!merging || !live()) return;
            merging=false;
            mutationUntil=elapsed+6;
            panicUntil=elapsed+1.35;
            speed=-4;
            burst(mainPoint(),25,1.2);
            for (const p of pupils) {p.vx=random(-3,3)*size;p.vy=random(-2,2)*size;}
            award('union');play('beast');
          });
        } else hearts(mainPoint());
        break;
      case 2: {
        play('lens');
        tell(spyLine());
        const duration=random(5000,6000);
        const spy=prop(null,point(0,-.34),size*.66);
        spy.className='spy';spy.innerHTML='<span class="eye"><i></i></span>';
        animate(spy,[{transform:move(0,-size,0,.2)},{transform:move(),offset:.26},
          {transform:move(),offset:.81},{transform:move(0,-size)}],duration);
        for (const p of pupils) p.skin.animate([{rotate:'0deg'},{rotate:'172deg',offset:.12},{rotate:'180deg',offset:.9},{rotate:'0deg'}],duration);
        break;
      }
      case 3:
        play('heart');tell(loveLine());hearts(mainPoint(),18);
        for(const p of pupils) {p.vx=-p.x*4;p.vy=-p.y*4;}
        break;
      case 4: {
        play('fly',-size*.55);tell(lunchLine());
        const snack=prop(null,point(0,0),size*.51);
        snack.className='fish';
        animate(snack,[{transform:move(-width*.55,0,-30)},{transform:move(0,-size*.19,30),offset:.45},
          {transform:move(0,0,-20,.9),offset:.73},{transform:move(0,0,-65,.04)}],2250);
        later(1540,()=>{
          play('bite');
          swallow=elapsed+.85;for(const p of pupils) p.vx=-p.x*6;});
        break;
      }
    }
  }
  function hit(amount,at,clicked) {
    if (!live()) return;
    speed=3.2;panicUntil=elapsed+.6;
    play('hit',at.x-cx,1,amount===items.golden.power?1.17:1);
    burst(at,10,.49);
    score(-amount,at,undefined,clicked);
  }
  function vector(source,x,y) {
    const r=Math.max(1,Math.hypot(x,y));
    const scale=clamp(r*9,size*1.6,size*4.7)/r;
    return {x:source.x,y:source.y,vx:x*scale,vy:y*scale};
  }
  function aim() {
    if (!launch?.shot) return;
    const b=launch.shot;
    ctx.save();ctx.globalAlpha=.88;ctx.fillStyle='#e5ff9c';
    for(let i=1;i<22;i++) {
      const t=i*.018;
      ctx.beginPath();ctx.arc(b.x+b.vx*t,b.y+b.vy*t,3-i*.1,0,2*Math.PI);ctx.fill();
    }
    ctx.restore();
  }
  function moveShots(dt) {
    for (const b of [...projectiles]) {
      if (!live() || b.life<0) {
        b.el.remove();projectiles=projectiles.filter(item=>b!==item); continue;
      }
      b.life-=dt;
      const v=Math.hypot(b.vx,b.vy);
      const steps=Math.max(1,Math.ceil(v*dt/14));
      for(let i=0;i<steps && live() && b.life>=0;i++) {
        b.x+=b.vx*dt/steps;b.y+=b.vy*dt/steps;
        if (b.x<0 || b.x>arenaWidth) {b.vx*=-1;b.x=clamp(b.x,0,arenaWidth);}
        if (b.y<cy-size*.63 || b.y>cy+size*.64) {b.vy*=-1;b.y=clamp(b.y,cy-size*.63,cy+size*.64);}
        for (const p of (elapsed<mutationUntil ? [mainActor] : [mainActor,...pupils])) {
          if (!live() || b.hits.has(p) || Math.hypot(cx+p.x-b.x,cy+p.y-b.y)>p.diameter*.38+8) continue;
          b.hits.add(p);
          p.soft?.bump(-b.vx,-b.vy,.72);
          if (p!==mainActor) {p.vx=b.vx*.61;p.vy=b.vy*.61;}
          hit(b.power,b);
          if (b.hits.size>=2) {award('ricochet');b.life=-1;break;}
        }
      }
      b.el.style.transform=move(b.x,b.y,b.life*450);
    }
  }
  for (const node of document.querySelectorAll('.dose')) {
    const gold=node.classList.contains('east');
    const item=gold?items.golden:items.regular;
    const power=item.power;
    let moved=false;
    node.title=gold?'Золотая капсула −8. Оттяни и отпусти':'Капсула −5. Оттяни и отпусти';
    node.addEventListener('pointerdown',e=>{
      moved=false;
      if (!live() || hand || paused || launch || e.button!==0) return;
      launch={node,id:e.pointerId,x:e.pageX,y:e.pageY};
      node.setPointerCapture(e.pointerId);
    });
    node.addEventListener('pointermove',e=>{
      if (launch?.id!==e.pointerId || launch.node!==node) return;
      const x=launch.x-e.pageX,y=launch.y-e.pageY;
      if (Math.hypot(x,y)<7) return;
      moved=true;
      launch.shot=vector(launch,x,y);
      node.style.translate=(-x*.22)+'px '+(-y*.22)+'px';
    });
    function release(e) {
      if (launch?.node!==node || launch.id!==e.pointerId) return;
      const b=launch.shot;
      node.style.translate='';
      launch=null;
      if (!b || !live() || e.type!=='pointerup' || projectiles.length>=5 || !useItem(item,e)) return;
      idle=elapsed;
      const el=prop(gold?'gold':'dose',{x:0,y:0},size*.19);
      el.style.transform=move(b.x,b.y);
      projectiles.push({...b,el,hits:new Set(),power,life:2.56});
      play('sling',b.x-cx);
    }
    node.addEventListener('pointerup',release);
    node.addEventListener('pointercancel',release);
    node.addEventListener('lostpointercapture',release);
    node.onclick=e=>{
      if ((moved && e.detail) || !useItem(item,e)) return;
      idle=elapsed;
      const r=node.getBoundingClientRect();
      if (!paused) {
        shoot({x:r.x+r.width/2,y:r.y+scrollY+r.height/2},gold?'gold':'dose');
        node.animate([{opacity:0},{opacity:1}],{duration:900});
      }
      hit(power,mainPoint());
    };
  }
  // Outcomes are committed before their cinematic starts. Pausing or refreshing
  // always returns to a playable state, even during a transition.
  function takeover() {
    transitioning=true;
    autoGrowth=false;
    cancel();
    display();
    hand=launch=null;
    $('#watch').disabled=$('#protocol').disabled=true;
    play(paused?'crack':'vortex');
    if (paused) {resetScene();return;}
    for (const p of pupils) {
      const dist=Math.hypot(p.x,p.y),angle=Math.atan2(p.y,p.x);
      const frames=Array.from({length:31},(_,i)=>{
        const f=i/30,r=dist*(1-f*f),a=angle+f*f*9;
        return {transform:move(Math.cos(a)*r,Math.sin(a)*r,720*f,1-f*.78)};
      });
      p.node.animate(frames,{duration:1100,fill:'forwards'});
    }
    body.animate([{scale:'1'},{scale:'.37',offset:.7},{scale:'1.15'}],1150);
    later(1080,()=>{
      resetScene();display();
      burst(mainPoint(),36,1.22,true);
      play('crack');
      feed.animate([{scale:'.2'},{scale:'1.37',offset:.56},{scale:'1'}],640);
      $('#crack').animate([{scale:'.4',opacity:0},{scale:'1',opacity:1}],340);
      tell('Изоляция нарушена');
      later(3500,()=>{if ($('#report').hidden && state.mode==='takeover') observe();});
    });
  }
  function observe() {
    if (transitioning || state.mode!=='takeover') return;
    const report=$('#report');
    report.hidden=!report.hidden;
    lab.classList.toggle('research',!report.hidden);
    $('#watch').textContent=report.hidden?'За стеклом':'К мутанту';
    if (!report.hidden) {
      if (!paused) report.animate([{scale:'1.9',opacity:0,filter:'blur(14px)'},{scale:'1',opacity:1,filter:'blur(0)'}],{duration:720,easing:'ease-out'});
      play('lens');award('reverse');
    }
  }
  for(const el of document.querySelectorAll('.observer')) face(el);
  $('#watch').onclick=observe;
  $('#protocol').onclick=()=>{
    if (transitioning || state.mode!=='takeover') return;
    if (!$('#report').hidden) observe();
    transitioning=true;
    $('#protocol').disabled=$('#watch').disabled=true;
    function rescue() {
      state.id=27;state.mode='live';state.types=['cyan'];
      resetScene();display();award('rescue');
      tell('Институт спасён. ИД 27%');
    }
    if(paused) {rescue();return;}
    play('salvo');
    tell('Протокол 61/27 запущен');
    for(let i=0;i<27;i++){
      const x=(i%2===0?-1:1)*Math.min(arenaWidth*.46,size*1.6);
      shoot({x:cx+x,y:cy+size*random(-.48,.48)},i%4?'dose':'gold',i*46,true);
    }
    later(1430,()=>{burst(mainPoint(),50,1.82,true);play('rescue');});
    later(1920,rescue);
  };
  function certificate() {
    const c=$('#diploma'), g=c.getContext('2d');
    const ink='#12382a';
    const text=(str,x,y,font,color=ink,maxWidth=1240-x)=>{
      g.font=font;g.fillStyle=color;g.fillText(str,x,y,maxWidth);
    };
    g.fillStyle='#faf6e6';g.fillRect(0,0,c.width,c.height);
    g.strokeStyle=ink;
    for(const n of [26,39]) {g.lineWidth=n===26?6:2;g.strokeRect(n,n,1320-n*2,900-n*2);}
    g.save();
    g.translate(962,459);g.strokeStyle='#bfd9ac';g.lineWidth=1;
    for (let n=0;n<76;n++) {
      g.rotate(Math.PI/76);g.beginPath();g.ellipse(0,0,283,144,0,0,Math.PI*2);g.stroke();
    }
    g.restore();
    text('BIOBORO',80,122,'900 51px Unbounded, Arial');
    text('ЧЕРТАНОВО   /   '+state.date,830,117,'28px monospace');
    g.fillStyle=ink;g.fillRect(80,152,1160,4);
    text('СЕРТИФИКАТ   № '+state.serial,83,229,'bold 36px monospace');
    text('Полная',76,396,'800 118px Onest, Arial');
    text('ремиссия',76,506,'800 118px Onest, Arial');
    g.fillStyle='#c4f752';g.fillRect(78,575,606,75);
    text('Дуглини не обнаружены',96,627,'bold 43px Onest, Arial',ink,568);
    text('0%',832,510,'900 144px Unbounded, Arial');
    text('ИНДЕКС ДУГЛОВАТОСТИ',812,570,'26px monospace');
    text('Институт Чертановской Биоэлементологии',82,755,'bold 34px Onest, Arial');
    text('ИГРОВОЙ ДОКУМЕНТ   /   ПРОТОКОЛ 61/27',83,813,'26px monospace');
    g.save();g.translate(1090,747);g.rotate(-.16);g.strokeStyle='#b53728';g.lineWidth=7;
    g.strokeRect(-136,-52,272,104);
    text('ВЫВЕДЕНЫ',-121,12,'900 39px Onest, Arial','#b53728',242);g.restore();
  }
  $('#diploma').onclick=$('#download').onclick=()=>{
    certificate();
    const a=document.createElement('a');
    a.download='BIOBORO-'+state.serial+'.png';
    a.href=$('#diploma').toDataURL('image/png');
    a.click();
  };
  document.fonts.ready.then(()=>{if(!done && state.mode==='remission') certificate();});
  $('#purge').onclick=()=>{
    if(state.mode!=='choice') return;
    state.hasPet=false;
    state.id=0;state.mode='remission';
    state.serial='61-27-'+crypto.getRandomValues(new Uint32Array(1))[0].toString(36).toUpperCase().padStart(7,'0');
    state.date=new Date().toLocaleDateString('ru-RU');
    resetScene();display();award('clean');
    if(!paused) {
      burst(mainPoint(),34,1.55);
      $('#diploma').animate([{clipPath:'inset(0 0 99%)',translate:'0 -18%'},{clipPath:'inset(0)',translate:'0 0'}],{duration:920,easing:'ease-out'});
      lab.animate([{boxShadow:'inset 0 0 220px #c1ff66'},{boxShadow:'inset 0 0 0 transparent'}],1030);
    }
    play('certificate');
  };
  $('#spare').onclick=()=>{
    if(state.mode!=='choice') return;
    state.hasPet=true;
    state.mode='pet';
    resetScene();display();award('mercy');
    hearts(mainPoint(),12);play('purr');
  };
  $('#namePet').onclick=()=>{
    const value=$('#nickname').value.trim();
    if(!value) {$('#nickname').focus();return;}
    if (state.name===value) {$('#nickname').select();return;}
    state.name=value;
    display();idle=elapsed;
    hearts(mainPoint());play('stamp');tell('Записан в Обещину');
  };
  $('#nickname').onkeydown=e=>{if(e.key==='Enter' && !e.isComposing) $('#namePet').click();};
  function pet() {
    idle=elapsed;speed=2.6;hearts(mainPoint());play('purr');
    if (speak(petReply ?? petLine())) petReply=undefined;
  }
  function shoot(origin,type,delay=0,mini=false) {
    const goal = {...mainPoint(), y:cy+dragY+.09*size}, dx = goal.x-origin.x, dy = goal.y-origin.y;
    const el = prop(type,origin,size*(mini ? .125 : .26));
    const lift = size*(mini ? .09 : .38);
    const ms = mini ? 340 : 540;
    animate(el,[
      {transform:move(0,0,30,.35),opacity:0},
      {transform:move(dx*.18,dy*.2-lift*.61,110),opacity:1,offset:.22},
      {transform:move(dx*.5,dy*.5-lift,225),opacity:1,offset:.5},
      {transform:move(dx,dy,425,.25),opacity:1}
    ],ms,delay);
    later(delay+ms*.58, () => {swallow=elapsed+.32;look(0,size);});
    later(delay+ms, () => {
      if (mini) speed=1.6;
      else {speed=1.9;burst(goal,6,.34);play('gulp',0,.82,type==='gold'?1.2:1);}
    });
  }

  // Commit treatment only after the last pill and the bottle animation finish.
  function finishDose() {
    if (!dosing) return;
    dosing=false;
    transitioning=false;
    score(-items.bottle.power,mainPoint());
    if (live()) nextGrowth=growthNow()+growthInterval()*1000;
    scheduleGrowth();
  }
  // A dose starts with the same bottle as the first product card.
  function dose() {
    if (!live()) return;
    idle=elapsed;autoGrowth=false;
    if (paused) {score(-items.bottle.power,mainPoint());play('cork');return;}

    cancel();
    merging=false;
    dosing=transitioning=true;
    clearTimeout(growthTimer);
    experiment = elapsed+2.2;
    const small = arenaWidth<760;
    const origin = point(small ? -.52 : -.89,small ? -.06 : .07);
    const unit = size*(small ? .68 : 1);
    const bottle = prop('bottle',origin,.48*unit), lid = prop('lid',origin,.36*unit);
    const neck = {x:origin.x+unit*.265,y:origin.y-unit*.268};
    const start = move(-unit*.85,unit*.27,-35,.3);
    const path = [
      {transform:start,opacity:0},
      {transform:move(0,0,0),opacity:1,offset:.19},
      {transform:move(0,0,-9),opacity:1,offset:.26},
      {transform:move(0,0,50),opacity:1,offset:.39},
      {transform:move(0,-unit*.07,39),opacity:1,offset:.53},
      {transform:move(0,0,53),opacity:1,offset:.64},
      {transform:move(-unit*.13,0,-8),opacity:1,offset:.78},
      {transform:start,opacity:0}
    ];
    animate(bottle,path,2190);
    animate(lid,[
      {transform:start+' translateY(-335%)',opacity:0},
      {transform:move()+' translateY(-335%)',opacity:1,offset:.36},
      {transform:move(-.06*unit,-.67*unit,-45),opacity:1,offset:.61},
      {transform:move(-unit,-.47*unit,-215,.5),opacity:0}
    ],1150);
    look(-size,0);
    play('bottle',origin.x-cx);
    later(405,()=>{play('cork',neck.x-cx);speed=-2.7;});
    later(770,()=>play('rattle',neck.x-cx));
    shoot(neck,'dose',785);
    shoot(neck,'gold',1070);
    shoot(neck,'dose',1330);
    later(1850,()=>{
      burst(point(0,0),26,1.16,true);
      play('cleanse',0,.9,1,.09);
      speed=-5;
      look(0,size);
    });
    later(2200,finishDose);
  }

  draggable(feed,mainActor);
  feed.onclick=e=>{
    if ((e.detail && mainActor.moved) || leaving) return;
    if (!paused && !e.detail) mainActor.soft?.bump(0,1,.38);
    if (state.mode==='takeover') observe();
    else if(state.mode==='pet') pet();
    else if(state.mode==='choice') {
      play('beg',0,.85,random(.9,1.12));
      showPlea();speed=1.6;nextEvent=elapsed+3.6;
    } else if (live()) {
      idle=elapsed;
      speed=1.4;
      if (state.id>2) play('poke',dragX,1,state.id<16?1.19:state.id>70?.84:1);
      score(-1);
      if (live()) replyToPoke();
    }
  };
  $('#multiply').onclick=()=>divide();
  let jar=null,shaken=false;
  const btn=$('#hint');
  btn.onclick=e=>{ if ((!e.detail || !shaken) && useItem(items.bottle,e)) dose(); };
  btn.onpointerdown=e=>{
    shaken=false;
    if(!live() || paused) return;
    jar={x:e.clientX,path:0};
    btn.setPointerCapture(e.pointerId);
  };
  btn.onpointermove=e=>{
    if(!jar || shaken || !live())return;
    jar.path+=Math.abs(e.clientX-jar.x);jar.x=e.clientX;
    $('.jar').style.transform='rotate('+Math.sin(jar.path*.082)*46+'deg)';
    if(jar.path>110) {
      shaken=true;
      if (!useItem(items.bottle,e)) return;
      award('shake');dose();
      burst(point(0,.3),31,1.38,true);
    }
  };
  btn.onlostpointercapture=()=>{jar=null;$('.jar').style.transform='';};
  lab.addEventListener('split',()=>{
    if(leaving)return;
    play('denied');
    if (!paused) $('#access').animate([0,-9,8,-5,3,0].map(x=>({transform:'translateX('+x+'px)'})),320);
    if (state.mode==='choice' || state.mode==='pet') {
      state.mode='live';
      resetScene();
    }
    if (live()) {
      merging=false;
      divide(20);
      alarm=elapsed+1.4;
    }
  });
  $('#password').addEventListener('input', event => {
    if (leaving) return;
    // Never use the contents of the password in the animation.
    if (paused || !event.inputType?.startsWith('insert')) return;
    look(0,size);
    speed=-.75;
    if (elapsed-lastKey < .075) return;
    lastKey=elapsed;
    play('key');
    idle=elapsed;
    if (scan?.playState !== 'running') {
      scan = $('.beam').animate([
        {top:'94%',opacity:0}, {opacity:.88,offset:.25},
        {opacity:.75,offset:.75}, {top:'5%',opacity:0}
      ],650);
    }
    if(state.mode==='live') shoot(point(Math.random() > .5 ? .62 : -.62,.4),'dose',0,true);
  });
  lab.addEventListener('cleared',()=>{
    leaving=true;
    clearTimeout(growthTimer);
    cancel();

    silence();
    play('open');
    if (paused) return;
    burst(point(0,0),56,2.5,true);
    feed.animate([{transform:'scale(1)'},{transform:'scale(1.18) rotate(18deg)',offset:.25},{transform:'scale(0) rotate(-155deg)'}],
      {duration:510,fill:'forwards',easing:'ease-in'});
    $('.aura').animate([{opacity:1},{opacity:1,scale:'1.6',offset:.48},{opacity:0,scale:'3'}],{duration:840,fill:'forwards'});
    $('.scope').animate([{opacity:1},{opacity:0,scale:'2',rotate:'100deg'}],{duration:780,fill:'forwards'});
    $('.seal').animate([
      {transform:'scale(2.4) rotate(-27deg)',opacity:0},
      {transform:'scale(.92) rotate(-10deg)',opacity:1,offset:.24},
      {transform:'scale(1) rotate(-10deg)',opacity:1}
    ],{delay:350,duration:600,fill:'forwards',easing:'ease-out'});
  });

  function setMotion(stop) {
    paused=stop;
    lab.classList.toggle('paused',stop);
    const text=stop?'Включить анимацию':'Остановить анимацию';
    controls.setAttribute('aria-label',text);
    controls.title=text;
    cancelAnimationFrame(frame);
    if (paused) {
      // Turning motion off completes an already accepted treatment exactly once.
      finishDose();
      resetScene(nextGrowth!==undefined);
      body.style.transform='';
      eyes.forEach(eye => {eye.style.transform='';eye.firstElementChild.style.transform='';});
      paint();
    } else {
      previous=performance.now();
      frame=requestAnimationFrame(tick);
    }
  }
  controls.onclick=()=>{silence();play('switch');setMotion(!paused);};
  const preference=()=>setMotion(reduce.matches);
  reduce.addEventListener('change',preference);
  const clock = new Intl.DateTimeFormat('ru-RU',{hour:'2-digit',minute:'2-digit',second:'2-digit',timeZone:'Europe/Moscow'});
  const updateClock=()=>{ $('.clock').textContent=clock.format(new Date())+' МСК';showTip(); };
  updateClock();
  const timer=setInterval(updateClock,1000);
  const observer=new ResizeObserver(layout);
  observer.observe(lab);
  observer.observe(feed);
  layout();
  display();
  if(!paused) resetScene();
  setMotion(paused);
  document.addEventListener('visibilitychange',syncGrowthClock);
  const releaseHidden=()=>{if(document.hidden) dropHand();};
  document.addEventListener('visibilitychange',releaseHidden);
  window.addEventListener('blur',dropHand);
  syncGrowthClock();
  lab.addEventListener('leave',()=>{
    done=true;
    clearReply();
    cancel();
    cancelAnimationFrame(frame);
    clearInterval(timer);
    clearTimeout(growthTimer);
    document.removeEventListener('visibilitychange',syncGrowthClock);
    observer.disconnect();
    reduce.removeEventListener('change',preference);
    document.removeEventListener('visibilitychange',visibility);
    document.removeEventListener('visibilitychange',releaseHidden);
    window.removeEventListener('blur',dropHand);
    for (const p of pupils) p.soft?.destroy();
    mainActor.soft?.destroy();
    elastic?.destroy();
    silence();
    audio?.close();
  },{once:true});
})();


