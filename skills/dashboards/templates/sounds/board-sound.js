/* ---------- Sound (GUIDANCE.md §6, "Sound"; plan/RULES.md §3, "Sound") ----------
   This module has one source, the dashboards skill's templates/sounds/board-sound.js: plan/scripts/sounds.js --templates writes it into
   the three work-board templates word for word, and verify/cases-sound.js fails a template whose copy differs from it.
   A work board that follows a live run on this machine announces each step and each stage the run completes: a chime the board makes itself
   (Web Audio, no sound file), then the spoken clips for it, read from docs/plans/.live/sounds/ of the checkout the board is opened from (copied
   there by plan/scripts/sounds.js; git-ignored, never committed; with no clip there, the chime alone). A step completed speaks three clips
   in turn: the repository's name clip (repo-<name>), "has completed <step>." (done-<step>) and "Now starting <step>." (next-<step>) for the
   step the run moved to, this last left out as the run lands. A stage completed speaks its one clip. A clip that is missing or fails to
   load is skipped and the next one plays. SOUND_SAY holds the words of each step and stage clip; a name clip's words are the repository's
   name, so a repository's clip is added with no change to the boards. The sound switch in the topbar, shown only while the board follows a live run, is on until it is turned off; the choice is remembered
   across boards and reloads (localStorage "dashboards-sound", shared by every dashboard of the same origin). A browser plays nothing before
   the first click or key press on the page: until then the board stays silent, its switch's knob faded and its title saying so.
   A completion is announced once across the boards open on this machine: the first board able to play it claims it (localStorage
   "dashboards-sound-said", by repository, issue, and step or stage, for SOUND_ONCE_MS), and every other board leaves it. A run's step
   completed outranks its stages completed in the same update, and one update speaks once per run. What a board reads in its first
   SOUND_SETTLE_MS is the state it opened on, never announced, and a step left for a halt, an escalation or a cancellation completed nothing. */
const SOUND_ONCE_MS=3*60000, SOUND_SETTLE_MS=12000;
const SOUND_SAY={"done-sizing":"has completed Sizing.","done-interview":"has completed Interview.","done-research":"has completed Research.",
  "done-architecture":"has completed Architecture.","done-sub-issues":"has completed Sub-issues.","done-boards":"has completed Boards.","done-plan":"has completed Plan.",
  "done-branch":"has completed Branch.","done-implementation":"has completed Implementation.","done-qa":"has completed Quality Review.",
  "done-remediation":"has completed Correction.","done-re-plan-then-remediation":"has completed Resolution.","done-document":"has completed Document.",
  "done-landing":"has completed Landing.","done-state-boards":"has completed State boards.","done-merge":"has completed Merge.",
  "next-interview":"Now starting Interview.","next-research":"Now starting Research.","next-architecture":"Now starting Architecture.",
  "next-sub-issues":"Now starting Sub-issues.","next-boards":"Now starting Boards.","next-plan":"Now starting Plan.","next-branch":"Now starting Branch.",
  "next-implementation":"Now starting Implementation.","next-qa":"Now starting Quality Review.","next-remediation":"Now starting Correction.",
  "next-re-plan-then-remediation":"Now starting Resolution.","next-document":"Now starting Document.","next-landing":"Now starting Landing.",
  "next-state-boards":"Now starting State boards.","next-merge":"Now starting Merge.",
  "stage-re-pass":"Re-pass complete.","stage-write":"Write complete.","stage-check":"Check and accept complete.","stage-consequences":"Write consequences complete.",
  "stage-report":"Report complete.","stage-generic":"Stage complete."};
const SOUND=(()=>{ const KEY="dashboards-sound", SAID="dashboards-sound-said", T0=Date.now();
  const STEPS=["sizing","interview","research","architecture","sub-issues","boards","plan","branch","implementation","qa","remediation","document","landing","state-boards","merge"];
  const NOT_DONE=["halted","escalated","cancelled"];
  let ctx=null, sw=null, last="", busy=false; const Q=[];
  const on=()=>{ try{ return localStorage.getItem(KEY)!=="off"; }catch(e){ return true; } };
  const allowed=()=>navigator.userActivation&&typeof navigator.userActivation.hasBeenActive==="boolean"?navigator.userActivation.hasBeenActive:!!(ctx&&ctx.state==="running");
  /* the clips of the checkout this board is opened from: <root>/docs/plans/.live/sounds/ (a view copy under .live/view/ reads the same folder) */
  const BASE=(()=>{ try{ const m=/^(.*?\/docs\/plans\/)/i.exec(String(location.href).split(/[?#]/)[0]); return m?m[1]+".live/sounds/":null; }catch(e){ return null; } })();
  function audio(gesture){ if(!ctx&&(gesture||allowed())){ const A=window.AudioContext||window.webkitAudioContext; if(A) try{ ctx=new A(); }catch(e){ ctx=null; } }
    if(ctx&&ctx.state==="suspended") ctx.resume().catch(()=>{}); return ctx; }
  function tone(c,f,t,d,g){ const o=c.createOscillator(), v=c.createGain(); o.type="sine"; o.frequency.setValueAtTime(f,t);
    v.gain.setValueAtTime(0.0001,t); v.gain.exponentialRampToValueAtTime(g,t+0.015); v.gain.exponentialRampToValueAtTime(0.0001,t+d);
    o.connect(v); v.connect(c.destination); o.start(t); o.stop(t+d+0.05); }
  /* a step: two rising notes, a fifth apart, with a faint octave above the second; a stage: one short soft note. Returns its length in ms. */
  function chime(kind){ const c=audio(); if(!c) return 0; const t=c.currentTime+0.03;
    try{ if(kind==="step"){ tone(c,587.33,t,0.45,0.14); tone(c,880,t+0.13,0.6,0.12); tone(c,1760,t+0.13,0.35,0.025); return 700; }
      tone(c,1174.66,t,0.22,0.07); return 300; }catch(e){ return 0; } }
  /* the completion claimed for this board, unless another board on this machine announced it within SOUND_ONCE_MS */
  function claim(k){ try{ const now=Date.now(), m=JSON.parse(localStorage.getItem(SAID)||"{}")||{}, n={};
      Object.keys(m).forEach(x=>{ if(now-Number(m[x])<SOUND_ONCE_MS) n[x]=m[x]; }); if(n[k]) return false;
      n[k]=now; localStorage.setItem(SAID,JSON.stringify(n)); return true; }catch(e){ return true; } }
  function label(){ if(!sw) return; const o=on(), ok=allowed(); sw.setAttribute("aria-checked",String(o)); sw.classList.toggle("waiting",o&&!ok);
    sw.title=!o?"Sound off. Click to announce each step and stage the run completes."
      :ok?`Sound on: each step and stage the run completes is announced${last?` (last: "${last}")`:""}. Click to turn it off.`
      :"Sound on, silent until your first click or key press on this page, as the browser requires. Click here to turn it off."; }
  function next(){ if(busy) return; const it=Q.shift(); if(!it) return;
    if(!on()||!allowed()){ Q.length=0; label(); return; }
    if(!claim(it.key)){ next(); return; }
    const list=Array.isArray(it.clips)&&it.clips.length?it.clips:[it.clip];
    busy=true; last=list.map(c=>/^repo-/.test(c)?it.name||"":SOUND_SAY[c]||"").filter(Boolean).join(" "); label();
    let ended=false; const done=()=>{ if(ended) return; ended=true; busy=false; setTimeout(next,300); };
    /* the clips one after the other: each that ends, fails to load or plays past six seconds gives way to the next */
    const play=i=>{ if(i>=list.length||!BASE||!window.Audio){ done(); return; } let gone=false; const go=()=>{ if(gone) return; gone=true; play(i+1); };
      try{ const a=new Audio(BASE+list[i]+".mp3"); a.onended=go; a.onerror=go; const p=a.play(); if(p&&p.catch) p.catch(go); }catch(e){ go(); return; }
      setTimeout(go,6000); };
    setTimeout(()=>play(0),chime(it.kind)); }
  /* each completion of one update, [{key, kind, clip}], queued once its board has settled and while the sound is on */
  function announce(list){ if(!Array.isArray(list)||!list.length||Date.now()-T0<SOUND_SETTLE_MS||!on()) return;
    list.forEach(x=>{ if(x&&x.key&&SOUND_SAY[x.clip]&&!Q.some(y=>y.key===x.key)) Q.push(x); });
    setTimeout(next,150+Math.floor(Math.random()*700)); }
  const stepDone=(a,b)=>a&&b&&a!==b&&STEPS.includes(String(a))&&!NOT_DONE.includes(String(b))?String(a):null;
  const rounds=x=>(x&&x.state==="done"?1:0)+(x&&Array.isArray(x.rounds)?x.rounds.length:0);
  function stagesDone(A,B){ const was=new Map((Array.isArray(A)?A:[]).filter(x=>x&&x.id!=null).map(x=>[String(x.id),x]));
    return (Array.isArray(B)?B:[]).filter(x=>x&&x.id!=null&&x.state==="done"&&!x.late&&rounds(x)>rounds(was.get(String(x.id)))); }
  /* the remediation step on the route that re-plans first, which the board names Resolution; on any other route, Correction */
  const resolution=w=>/^(re-)?plan/.test(String(((w.remediation&&typeof w.remediation==="object"?w.remediation:{}).route)||""));
  /* a repository's name clip, repo-<its name in lower case>; its words are the name */
  const nameOf=repo=>String(repo||"").split("/").pop().trim(), nameClip=repo=>{ const n=nameOf(repo).toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,""); return n?"repo-"+n:null; };
  /* what one run completed between two of its states (wip, or a tracking board's unit.live, or a work board's row): its step, else its last stage */
  function said(repo,issue,a,b){ a=a&&typeof a==="object"?a:{}; b=b&&typeof b==="object"?b:{}; if(issue==null) return [];
    const k=`${String(repo||"").toLowerCase()}#${issue}`, s=stepDone(a.step,b.step);
    if(s){ const to=String(b.step), done=s==="remediation"&&resolution(a)?"done-re-plan-then-remediation":"done-"+s,
        nx=to==="remediation"&&resolution(b)?"next-re-plan-then-remediation":"next-"+to, nm=nameClip(repo);
      return [{key:`${k}|step|${s}`,kind:"step",clip:done,clips:[...(nm?[nm]:[]),done,...(SOUND_SAY[nx]?[nx]:[])],name:nameOf(repo)}]; }
    const of=(w,f)=>w[f]&&typeof w[f]==="object"?w[f].stages:null;
    const st=[...stagesDone(of(a,"plan"),of(b,"plan")).map(x=>["plan",x]),...stagesDone(of(a,"architecture"),of(b,"architecture")).map(x=>["arch",x]),...stagesDone(a.stages,b.stages).map(x=>["impl",x])];
    if(!st.length) return [];
    const [kd,x]=st[st.length-1], clip=kd!=="impl"&&SOUND_SAY["stage-"+x.id]?"stage-"+x.id:"stage-generic";
    return [{key:`${k}|stage|${kd}:${x.id}:${rounds(x)}`,kind:"stage",clip}]; }
  /* the switch, put in the topbar left of the inspector switch (or the theme switch) once the board follows a live run */
  function mount(){ if(sw) return; const th=document.getElementById("inspector-switch")||document.getElementById("theme"), tools=th&&th.parentElement; if(!tools) return;
    sw=document.getElementById("sound-switch"); if(!sw){ sw=document.createElement("button"); sw.id="sound-switch"; tools.insertBefore(sw,th); }
    sw.className="switch"; sw.type="button"; sw.setAttribute("role","switch"); sw.setAttribute("aria-label","Sound: announce each step and stage the run completes");
    if(!sw.querySelector(".switch-track")) sw.innerHTML='<span class="switch-word">sound</span><span class="switch-track" aria-hidden="true"><span class="switch-knob"></span></span>';
    sw.addEventListener("click",()=>{ const o=!on(); try{ localStorage.setItem(KEY,o?"on":"off"); }catch(e){} if(o) chime("stage"); else Q.length=0; label(); });
    label(); }
  /* the page's first click or key press lets the browser play: the audio is opened inside that gesture */
  if(document.addEventListener) ["pointerdown","keydown"].forEach(t=>document.addEventListener(t,()=>{ if(on()) audio(true); setTimeout(label,0); },{capture:true,passive:true}));
  if(window.addEventListener) window.addEventListener("storage",e=>{ if(e.key===KEY) label(); });
  return {mount,announce,said,on}; })();
