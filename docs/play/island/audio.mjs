// Original 16-bar theme. MIDI notes keep the arrangement separate from synthesis.
const chords = [
  [50,57,61,66], [45,52,59,61], [47,54,57,62], [43,50,57,59],
  [40,47,55,59], [47,54,57,62], [43,50,59,62], [45,52,59,61],
];
const melody = [
  [74,0,78,81], [76,0,0,73], [71,74,78,0], [76,74,0,69],
  [71,0,74,76], [78,81,0,78], [74,0,71,69], [73,0,76,0],
  [81,0,85,86], [85,81,76,0], [78,0,81,83], [81,78,74,0],
  [76,79,83,0], [81,78,74,71], [74,76,78,74], [73,69,0,0],
];
const hz = note => 440 * 2 ** ((note - 69) / 12);

function synth(ctx) {
  const music = ctx.createGain(), effects = ctx.createGain();
  const limiter = ctx.createDynamicsCompressor();
  music.connect(limiter);
  effects.connect(limiter);
  limiter.connect(ctx.destination);

  // A quiet stereo echo gives the plucks space without delaying impact sounds.
  const instruments = ctx.createGain();
  instruments.connect(music);
  for (const side of [-1,1]) {
    const echo = ctx.createDelay(), pan = ctx.createStereoPanner(), level = ctx.createGain();
    pan.pan.value = side * .72;
    echo.delayTime.value = side < 0 ? .34 : .51;
    level.gain.value = .14;
    instruments.connect(echo).connect(level).connect(pan).connect(music);
  }
  const noise = ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate);
  const samples = noise.getChannelData(0);
  for (let i=0; i<samples.length; i++) samples[i] = Math.random()*2-1;

  function play(source, output, bus, time, duration, volume, attack) {
    const envelope = ctx.createGain();
    envelope.gain.setValueAtTime(0,time);
    envelope.gain.linearRampToValueAtTime(volume,time+attack);
    envelope.gain.exponentialRampToValueAtTime(.0001,time+duration);
    output.connect(envelope).connect(bus);
    source.start(time);
    source.stop(time+duration);
  }
  function tone(bus,time,pitch,duration,volume,type='sine',attack=.008,end=pitch) {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(pitch,time);
    osc.frequency.exponentialRampToValueAtTime(end,time+duration);
    play(osc,osc,bus,time,duration,volume,attack);
  }
  function sweep(bus,time,from,to,duration,volume,attack=.006) {
    const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter();
    source.buffer = noise;
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(from,time);
    filter.frequency.exponentialRampToValueAtTime(to,time+duration);
    source.connect(filter);
    play(source,filter,bus,time,duration,volume,attack);
  }
  function beat(step,time,battle) {
    const bar = Math.floor(step/8), i = step%8;
    const chord = chords[bar%8];
    if (!i) {
      tone(instruments,time,hz(chord[0]-12),3,.09,'sine',.09);
      for (const n of chord) tone(instruments,time,hz(n),3.8,.023,'triangle',.52);
    }
    const pluck = chord[[0,1,3,2,1,3,2,1][i]]+12;
    tone(instruments,time,hz(pluck),1,.035,'triangle');
    const lead = i%2 ? 0 : melody[bar][i/2];
    if (lead) {
      tone(instruments,time,hz(lead),1.65,.052,'sine',.09);
      tone(instruments,time,hz(lead)*2.004,1.1,.012,'triangle',.08);
    }
    if (battle) {
      tone(instruments,time,hz(chord[i%2]),.34,.054,'triangle');
      if ([0,3,4,7].includes(i)) tone(music,time,143,.38,.18,'sine',.004,48);
      if (i%4===2) sweep(music,time,1600,580,.28,.13);
    }
  }
  function cue(name) {
    const t = ctx.currentTime;
    const thump = (from,to) => tone(effects,t,from,.31,.33,'sine',.003,to);
    const chime = (notes,gap) => notes.forEach((n,i) => {
      tone(effects,t+i*gap,hz(n),1.1,.085);
      tone(effects,t+i*gap,hz(n)*2.99,.38,.021);
    });
    switch(name) {
      case 'swing': sweep(effects,t,440,4200,.25,.38,.074); break;
      case 'heavySwing': sweep(effects,t,290,3300,.32,.46,.11); break;
      case 'perfectDodge': chime([78,85],.065); break;
      case 'dodge': sweep(effects,t,2200,240,.34,.38,.035); break;
      case 'charge': tone(effects,t,248,.39,.08,'triangle',.07,496); break;
      case 'rush': sweep(effects,t,1600,360,.33,.32,.04); break;
      case 'slam': thump(116,38); sweep(effects,t,820,120,.6,.54); break;
      case 'hurt': thump(160,46); tone(effects,t,225,.34,.12,'triangle',.009,84); break;
      case 'block':
        for (const f of [524,913,1487,2614]) tone(effects,t,f,.48,.07);
        sweep(effects,t,4200,1280,.13,.38);
        break;
      case 'hit':
      case 'critical':
        thump(215,54);
        sweep(effects,t,5100,340,.21,.65);
        if (name==='critical') chime([81,88,93],.045);
        break;
      case 'defeat': chime([66,69,74],.09); break;
      case 'seal': chime([71,78,83,86],.08); break;
      case 'beacon': chime([62,69,74,78,81,86],.18); break;
    }
  }
  return {music,effects,beat,cue};
}

export function createAudio(root,orbit) {
  const key = 'quanpu.island.sound';
  const music = root.querySelector('#island-music');
  const effects = root.querySelector('#island-sfx');
  const shake = root.querySelector('#island-shake');
  let ctx, voices, next=0, step=0, paused=false, battle=false, reveal=false;
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    if (saved) {
      music.value = saved.music;
      effects.value = saved.effects;
      shake.checked = saved.shake;
    }
  } catch {}
  function mix() {
    orbit.steady = !shake.checked;
    if (!voices) return;
    voices.music.gain.setTargetAtTime(music.value/100 * (reveal ? .32 : 1),ctx.currentTime,.06);
    voices.effects.gain.setTargetAtTime(effects.value/100,ctx.currentTime,.02);
  }
  for (const control of [music,effects,shake]) control.addEventListener('input',()=>{
    mix();
    try {
      localStorage.setItem(key,JSON.stringify({music:music.value,effects:effects.value,shake:shake.checked}));
    } catch {}
  });
  mix();
  function schedule() {
    if (paused || ctx.state!=='running') return;
    next=Math.max(next,ctx.currentTime);
    while(next<ctx.currentTime+.13){
      if (+music.value) voices.beat(step,next,battle);
      step=(step+1)%128;
      next+=.34;
    }
  }
  function unlock() {
    if (paused || !window.AudioContext) return;
    if (!ctx) {
      try {
        ctx=new AudioContext();
        voices=synth(ctx);
        voices.music.gain.value=music.value/100;
        voices.effects.gain.value=effects.value/100;
        mix();
        setInterval(schedule,40);
      } catch { return; }
    }
    if (ctx.state!=='running') ctx.resume().catch(()=>{});
  }
  for (const event of ['pointerdown','pointerup','keydown']) root.addEventListener(event,unlock,true);

  return {
    pause(value) {
      if (paused===value) return;
      paused=value;
      if (ctx) (paused ? ctx.suspend() : ctx.resume()).catch(()=>{});
    },
    update(state,previous) {
      const c=state.combat, old=previous.combat;
      battle=!state.reveal && c.enemies.some(e=>e.hp && e.phase!=='idle');
      if (reveal!==Boolean(state.reveal)) {
        reveal=Boolean(state.reveal);
        mix();
      }
      if (!voices || paused || !+effects.value) return;
      const {cue}=voices;
      if (c.swingId !== old.swingId) cue(c.stroke === 3 || c.counterSwing ? 'heavySwing' : 'swing');
      if (c.perfectDodge !== old.perfectDodge) cue('perfectDodge');
      if (c.dodge>old.dodge) cue('dodge');
      if (c.impact.id!==old.impact.id) cue(c.impact.kind);
      c.enemies.forEach((e,i)=>{
        const before=old.enemies[i];
        if (!e.hp && before.hp && !e.retired) cue('defeat');
        if (!e.hp || e.phase===before.phase) return;
        if (e.phase==='charge' || e.phase==='rush') cue(e.phase);
        if (e.phase==='recover' && before.phase==='charge') cue('slam');
      });
      if (state.unsealed && !previous.unsealed) cue('seal');
      if (state.lit.length>previous.lit.length || state.reveal>previous.reveal) cue('beacon');
    }
  };
}
