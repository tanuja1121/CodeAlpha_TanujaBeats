'use strict';

// All demo music is original instrumental material bundled with this project.
const demos = [
  {id:'midnight',title:'Midnight Drift',artist:'Tanuja Beats Studio',genre:'Lo-fi / Downtempo',duration:28,src:'assets/audio/midnight.mp3',cover:'assets/covers/midnight.jpg',local:false},
  {id:'sunrise',title:'Sunrise Theory',artist:'Tanuja Beats Studio',genre:'Chill Electronic',duration:30,src:'assets/audio/sunrise.mp3',cover:'assets/covers/sunrise.jpg',local:false},
  {id:'afterglow',title:'Afterglow',artist:'Tanuja Beats Studio',genre:'Acoustic / Instrumental',duration:26,src:'assets/audio/afterglow.mp3',cover:'assets/covers/afterglow.jpg',local:false}
];

const $ = selector => document.querySelector(selector);
const audio = $('#audio');
const player = $('.player');
const playlist = $('#playlist');
const storage = {
  get(key, fallback) {try {return JSON.parse(localStorage.getItem(key)) ?? fallback;} catch {return fallback;}},
  set(key, value) {try {localStorage.setItem(key, JSON.stringify(value));} catch {}}
};
const storedFavorites = storage.get('tanuja-beats-favorites', []);
const favorites = new Set(Array.isArray(storedFavorites) ? storedFavorites : []);
let tracks = demos.slice();
let currentId = demos[0].id;
let filter = 'all';
let query = '';
let shuffle = Boolean(storage.get('tanuja-beats-shuffle', false));
let repeat = storage.get('tanuja-beats-repeat', 'off');
if (!['off','all','one'].includes(repeat)) repeat = 'off';
let autoplay = Boolean(storage.get('tanuja-beats-autoplay', true));
let volume = Math.max(0, Math.min(1, Number(storage.get('tanuja-beats-volume', .75))));
if (!Number.isFinite(volume)) volume = .75;
let previousVolume = volume || .75;
let audioContext = null;
let analyser = null;
let frequency = null;
let animationId = null;
let toastTimer;
let loadingId = 0;
let databasePromise;
const visualizerBars = [];
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function createIcon(name) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  const use = document.createElementNS(ns, 'use');
  use.setAttribute('href', '#i-' + name);
  svg.setAttribute('aria-hidden', 'true');
  svg.append(use);
  return svg;
}
function setIcon(button, name) {button.querySelector('use').setAttribute('href','#i-' + name);}
function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) seconds = 0;
  const total = Math.floor(seconds);
  return Math.floor(total / 60) + ':' + String(total % 60).padStart(2,'0');
}
function getCurrent() {return tracks.find(track => track.id === currentId);}
function notify(message) {
  clearTimeout(toastTimer);
  $('#toast').textContent = message;
  $('#toast').classList.add('show');
  toastTimer = setTimeout(() => $('#toast').classList.remove('show'), 2200);
}
function setError(message) {
  $('#playerError').textContent = message;
  $('#playerError').hidden = !message;
}
function setRange(input, value) {
  input.value = value;
  const min = Number(input.min) || 0;
  const max = Number(input.max) || 100;
  const percentage = max > min ? (Number(value)-min)/(max-min)*100 : 0;
  input.style.setProperty('--progress', Math.max(0,Math.min(100,percentage))+'%');
}

function visibleTracks() {
  const search = query.trim().toLowerCase();
  return tracks.filter(track => {
    const match = [track.title,track.artist,track.genre].some(value=>value.toLowerCase().includes(search));
    return match && (filter==='all' || (filter==='favorites' && favorites.has(track.id)) || (filter==='local' && track.local));
  });
}
function favoriteButton(button,id) {
  const active = favorites.has(id);
  button.classList.toggle('active', active);
  button.setAttribute('aria-pressed', String(active));
  button.setAttribute('aria-label', active ? 'Remove from favorites' : 'Add to favorites');
  button.title = active ? 'Remove from favorites' : 'Add to favorites';
}
function toggleFavorite(id) {
  if (favorites.has(id)) {favorites.delete(id);notify('Removed from favorites');}
  else {favorites.add(id);notify('Added to favorites');}
  storage.set('tanuja-beats-favorites',[...favorites]);
  renderPlaylist();
  if (currentId === id) favoriteButton($('#favoriteCurrent'),id);
}

function makeTrackRow(track) {
  const row = document.createElement('div');
  row.className = 'track-row';
  row.dataset.id = track.id;
  const select = document.createElement('button');
  select.className = 'track-select';
  select.type = 'button';
  select.setAttribute('aria-label','Play '+track.title);
  const thumb = document.createElement('span');
  thumb.className = 'thumb';
  if (track.cover) {
    const image = document.createElement('img');
    image.src = track.cover;
    image.alt = '';
    image.loading = 'lazy';
    thumb.append(image);
  } else thumb.append(createIcon('music'));
  const overlay = document.createElement('span');
  overlay.className = 'thumb-play';
  overlay.append(createIcon('play'));
  thumb.append(overlay);
  const meta = document.createElement('span');
  meta.className = 'track-meta';
  const title = document.createElement('strong');
  title.textContent = track.title;
  const small = document.createElement('small');
  small.textContent = track.artist + (track.local ? ' · Local audio' : ' · ' + track.genre);
  meta.append(title,small);
  const duration = document.createElement('span');
  duration.className = 'track-duration';
  duration.textContent = formatTime(track.duration);
  select.append(thumb,meta,duration);
  select.addEventListener('click', () => {
    if (track.id===currentId) togglePlay();
    else loadTrack(track.id,true);
  });
  const heart = document.createElement('button');
  heart.className = 'icon-button favorite-track';
  heart.type = 'button';
  heart.append(createIcon('heart'));
  favoriteButton(heart,track.id);
  heart.addEventListener('click',() => toggleFavorite(track.id));
  row.append(select,heart);
  if (track.local) {
    const remove = document.createElement('button');
    remove.className = 'icon-button remove-track';
    remove.type = 'button';
    remove.append(createIcon('trash'));
    remove.setAttribute('aria-label','Remove '+track.title);
    remove.title = 'Remove local audio';
    remove.addEventListener('click',()=>removeTrack(track.id));
    row.append(remove);
  }
  return row;
}
function refreshRowStates() {
  [...playlist.children].forEach(row => {
    const current = row.dataset.id === currentId;
    row.classList.toggle('current',current);
    const active = current && !audio.paused && !audio.ended;
    const select = row.querySelector('.track-select');
    const track = tracks.find(item=>item.id===row.dataset.id);
    if(track) select.setAttribute('aria-label',(active?'Pause ':'Play ')+track.title);
    row.querySelector('.thumb-play use').setAttribute('href',active?'#i-pause':'#i-play');
  });
}
function renderPlaylist() {
  const visible = visibleTracks();
  playlist.replaceChildren(...visible.map(makeTrackRow));
  $('#libraryCount').textContent = visible.length + (visible.length===1?' track':' tracks') + (visible.length!==tracks.length?' of '+tracks.length:'');
  $('#favoriteCount').textContent = tracks.filter(track=>favorites.has(track.id)).length;
  $('#emptyPlaylist').hidden = visible.length>0;
  $('#emptyTitle').textContent = filter==='favorites' && !query ? 'No favorites yet' : filter==='local' && !query ? 'No local tracks yet' : 'No tracks found';
  $('#emptyDescription').textContent = filter==='favorites' && !query ? 'Tap a heart to save a track here.' : filter==='local' && !query ? 'Add music from your device to build your library.' : 'Try another search or filter.';
  $('#emptyAction').textContent = filter==='local' && !query ? 'Add music' : 'Show all tracks';
  document.querySelectorAll('.filter').forEach(button => {
    const active = button.dataset.filter===filter;
    button.classList.toggle('active',active);
    button.setAttribute('aria-pressed',String(active));
  });
  refreshRowStates();
}
function updateDuration(track) {
  $('#duration').textContent = formatTime(Number.isFinite(audio.duration) ? audio.duration : track.duration);
  const index = tracks.findIndex(item=>item.id===currentId);
  $('#trackPosition').textContent = (index+1)+' / '+tracks.length;
}
function updateTrackInfo(track) {
  $('#trackTitle').textContent = track.title;
  $('#trackArtist').textContent = track.artist;
  $('#artworkGenre').textContent = track.genre;
  $('#coverArt').hidden = !track.cover;
  $('#localArt').hidden = Boolean(track.cover);
  if (track.cover) {$('#coverArt').src=track.cover;$('#coverArt').alt='Artwork for '+track.title;}
  else $('#coverArt').removeAttribute('src');
  favoriteButton($('#favoriteCurrent'),track.id);
  $('#currentTime').textContent='0:00';
  setRange($('#progress'),0);
  updateDuration(track);
  if ('mediaSession' in navigator && typeof MediaMetadata!=='undefined') {
    try {
      const metadata = {title:track.title,artist:track.artist,album:'TANUJA BEATS'};
      if (track.cover) metadata.artwork=[{src:new URL(track.cover,location.href).href,sizes:'1000x1000',type:'image/jpeg'}];
      navigator.mediaSession.metadata=new MediaMetadata(metadata);
    } catch {}
  }
}
function loadTrack(id, play = false) {
  const track = tracks.find(item=>item.id===id);
  if (!track) return;
  loadingId++;
  audio.pause();
  currentId=id;
  storage.set('tanuja-beats-current',id);
  setError('');
  audio.src=track.src;
  audio.load();
  updateTrackInfo(track);
  renderPlaylist();
  updatePlaybackUI();
  if (play) playAudio();
}

async function unlockVisualizer() {
  // A file:// music source can be restricted by Web Audio. Keep normal audio
  // playback in that context and use a simple animated fallback instead.
  if (location.protocol==='file:' || reducedMotion) return;
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return;
  try {
    if (!audioContext) {
      audioContext = new AudioContextClass();
      analyser = audioContext.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = .75;
      const source = audioContext.createMediaElementSource(audio);
      source.connect(analyser);
      analyser.connect(audioContext.destination);
      frequency=new Uint8Array(analyser.frequencyBinCount);
    }
    if(audioContext.state==='suspended') await audioContext.resume();
  } catch {
    // If the browser cannot initialize a visualizer, the player remains usable.
  }
}
async function playAudio() {
  const track=getCurrent();
  if (!track) return;
  const call=loadingId;
  setError('');
  try {
    // Call play directly in the user activation instead of waiting for the visualizer.
    const visualizerReady=unlockVisualizer();
    const playback=audio.play();
    await playback;
    await visualizerReady;
    if(call===loadingId) updatePlaybackUI();
  } catch(error) {
    if(call!==loadingId || error.name==='AbortError') return;
    setError(error.name==='NotAllowedError' ? 'Tap Play to start audio.' : 'This audio could not be played. Try another track.');
    updatePlaybackUI();
  }
}
function togglePlay() {
  if(audio.paused || audio.ended) playAudio();
  else audio.pause();
}
function updatePlaybackUI() {
  const playing=!audio.paused && !audio.ended;
  player.classList.toggle('playing',playing);
  setIcon($('#playPause'),playing?'pause':'play');
  $('#playPause').setAttribute('aria-label',playing?'Pause':'Play');
  $('#playPause').title=playing?'Pause':'Play';
  $('#playerState').textContent=playing?'Now playing':audio.currentTime>0 && !audio.ended?'Paused':'Ready to play';
  refreshRowStates();
  if (playing) startVisualizer();
  else stopVisualizer();
  if ('mediaSession' in navigator) {
    try {navigator.mediaSession.playbackState=playing?'playing':'paused';} catch {}
  }
}
function pickNext(automatic=false) {
  const index=tracks.findIndex(track=>track.id===currentId);
  if (!tracks.length) return null;
  if (automatic && repeat==='one') return currentId;
  if(shuffle && tracks.length>1){
    const options=tracks.filter(track=>track.id!==currentId);
    return options[Math.floor(Math.random()*options.length)].id;
  }
  if (index<tracks.length-1) return tracks[index+1].id;
  if(!automatic || repeat==='all') return tracks[0].id;
  return null;
}
function nextTrack(automatic=false) {
  const id=pickNext(automatic);
  if(id) loadTrack(id,true);
  else {audio.pause();updatePlaybackUI();}
}
function previousTrack() {
  if(audio.currentTime>3) {audio.currentTime=0;return;}
  const index=tracks.findIndex(track=>track.id===currentId);
  loadTrack(tracks[(index-1+tracks.length)%tracks.length].id,true);
}
function updateProgress() {
  $('#currentTime').textContent=formatTime(audio.currentTime);
  setRange($('#progress'),Number.isFinite(audio.duration)&&audio.duration>0 ? audio.currentTime/audio.duration*100 : 0);
}
function syncVolume() {
  audio.volume=volume;
  setRange($('#volume'),volume*100);
  $('#volumeText').textContent=Math.round(volume*100)+'%';
  const muted=volume===0;
  setIcon($('#mute'),muted?'muted':'volume');
  $('#mute').setAttribute('aria-label',muted?'Unmute':'Mute');
  $('#mute').title=muted?'Unmute':'Mute';
  storage.set('tanuja-beats-volume',volume);
}
function toggleMute() {
  if(volume>0) {previousVolume=volume;volume=0;}
  else volume=previousVolume || .75;
  syncVolume();
}
function syncModes() {
  $('#shuffle').classList.toggle('active',shuffle);
  $('#shuffle').setAttribute('aria-pressed',String(shuffle));
  $('#shuffle').title=shuffle?'Shuffle on':'Shuffle off';
  $('#repeat').classList.toggle('active',repeat!=='off');
  $('#repeat').setAttribute('aria-pressed',String(repeat!=='off'));
  $('#repeat').setAttribute('aria-label','Repeat '+repeat);
  $('#repeat').title='Repeat '+repeat;
  $('#repeatOne').hidden=repeat!=='one';
  $('#autoplay').checked=autoplay;
  storage.set('tanuja-beats-shuffle',shuffle);
  storage.set('tanuja-beats-repeat',repeat);
  storage.set('tanuja-beats-autoplay',autoplay);
}

// Real-time frequency bars for same-origin tracks, with a visual-only fallback.
for(let i=0;i<48;i++){
  const bar=document.createElement('span');
  bar.style.setProperty('--bar',(8+Math.sin(i*.6)**2*23)+'%');
  $('#visualizer').append(bar);
  visualizerBars.push(bar);
}
function startVisualizer() {
  if(animationId!==null || reducedMotion)return;
  function draw(time){
    if(audio.paused || audio.ended){animationId=null;return;}
    if(analyser && frequency) analyser.getByteFrequencyData(frequency);
    visualizerBars.forEach((bar,i)=>{
      const sample=analyser && frequency ? frequency[Math.min(frequency.length-1,Math.floor(i*frequency.length/visualizerBars.length))]/255 : (.5+Math.sin(time*.006+i*.55)*.42);
      bar.style.setProperty('--bar',(8+sample*90)+'%');
    });
    animationId=requestAnimationFrame(draw);
  }
  animationId=requestAnimationFrame(draw);
}
function stopVisualizer(){
  if(animationId!==null)cancelAnimationFrame(animationId);
  animationId=null;
  visualizerBars.forEach((bar,i)=>bar.style.setProperty('--bar',(8+Math.sin(i*.6)**2*23)+'%'));
}

// Local audio is kept in IndexedDB where browser storage permits it.
// No upload to a server, and no internet connection is required.
function openDatabase(){
  if(!databasePromise)databasePromise=new Promise((resolve,reject)=>{
    if(!('indexedDB' in window)){reject(new Error('Local storage not supported'));return;}
    const request=indexedDB.open('tanuja-beats-audio',1);
    request.onupgradeneeded=()=>request.result.createObjectStore('tracks',{keyPath:'id'});
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error);
  });
  return databasePromise;
}
async function databaseAction(mode,action){
  const db=await openDatabase();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('tracks',mode);
    const request=action(tx.objectStore('tracks'));
    tx.oncomplete=()=>resolve(request.result);
    tx.onerror=()=>reject(tx.error);
    tx.onabort=()=>reject(tx.error);
  });
}
async function restoreLocalTracks(){
  try{
    const items=await databaseAction('readonly',store=>store.getAll());
    for(const item of items.sort((a,b)=>a.added-b.added)){
      if(item.file instanceof Blob){
        tracks.push({...item,src:URL.createObjectURL(item.file),local:true,cover:null});
      }
    }
  }catch{}
}
function getAudioMetadata(url){
  return new Promise(resolve=>{
    const probe=new Audio();
    const done=value=>{
      clearTimeout(timeout);
      probe.removeAttribute('src');
      probe.load();
      resolve(value);
    };
    const timeout=setTimeout(()=>done(null),12000);
    probe.preload='metadata';
    probe.addEventListener('loadedmetadata',()=>done(Number.isFinite(probe.duration)&&probe.duration>0?probe.duration:null),{once:true});
    probe.addEventListener('error',()=>done(null),{once:true});
    probe.src=url;
  });
}
function readTitle(filename) {
  const name=filename.replace(/\.[^.]+$/,'').replace(/_/g,' ').trim();
  const parts=name.split(' - ');
  if(parts.length>1) return {artist:parts[0].trim()||'Local audio',title:parts.slice(1).join(' - ').trim()||name};
  return {artist:'Local audio',title:name||'Untitled track'};
}
async function importFiles(files){
  if(!files.length)return;
  $('#addSongs').disabled=true;
  $('#addSongsSecondary').disabled=true;
  notify('Adding audio...');
  let added=0,skipped=0,temporary=0;
  for(const file of files){
    if(!file.type.startsWith('audio/')&&!/\.(mp3|wav|ogg|m4a|flac|aac|opus|webm)$/i.test(file.name)){skipped++;continue;}
    const url=URL.createObjectURL(file);
    const duration=await getAudioMetadata(url);
    if(duration===null){URL.revokeObjectURL(url);skipped++;continue;}
    const id='local-'+(globalThis.crypto?.randomUUID?.()||Date.now()+'-'+Math.random().toString(36).slice(2));
    const metadata=readTitle(file.name);
    const item={id,...metadata,genre:'Local audio',duration,file,added:Date.now()};
    tracks.push({...item,src:url,cover:null,local:true});
    try{await databaseAction('readwrite',store=>store.put(item));}catch{temporary++;}
    added++;
  }
  $('#addSongs').disabled=false;
  $('#addSongsSecondary').disabled=false;
  if(added){
    filter='local';
    query='';
    $('#searchInput').value='';
  }
  renderPlaylist();
  updateDuration(getCurrent());
  notify(added+' added'+(skipped?' · '+skipped+' unsupported':'')+(temporary?' · '+temporary+' session only':''));
}
async function removeTrack(id){
  const track=tracks.find(item=>item.id===id);
  if(!track?.local)return;
  const wasCurrent=currentId===id;
  tracks=tracks.filter(item=>item.id!==id);
  favorites.delete(id);
  storage.set('tanuja-beats-favorites',[...favorites]);
  if(wasCurrent)loadTrack(tracks[0].id,false);
  URL.revokeObjectURL(track.src);
  try{await databaseAction('readwrite',store=>store.delete(id));}
  catch{notify('Removed for this session; storage unavailable');renderPlaylist();return;}
  renderPlaylist();
  updateDuration(getCurrent());
  notify('Local audio removed');
}

$('#playPause').addEventListener('click',togglePlay);
$('#next').addEventListener('click',()=>nextTrack());
$('#prev').addEventListener('click',previousTrack);
$('#favoriteCurrent').addEventListener('click',()=>toggleFavorite(currentId));
$('#shuffle').addEventListener('click',()=>{shuffle=!shuffle;syncModes();notify(shuffle?'Shuffle on':'Shuffle off');});
$('#repeat').addEventListener('click',()=>{repeat=repeat==='off'?'all':repeat==='all'?'one':'off';syncModes();notify('Repeat '+repeat);});
$('#autoplay').addEventListener('change',event=>{autoplay=event.target.checked;syncModes();});
$('#mute').addEventListener('click',toggleMute);
$('#volume').addEventListener('input',event=>{volume=Number(event.target.value)/100;if(volume>0)previousVolume=volume;syncVolume();});
$('#progress').addEventListener('input',event=>{
  if(Number.isFinite(audio.duration)&&audio.duration>0){audio.currentTime=Number(event.target.value)/100*audio.duration;updateProgress();}
});
audio.addEventListener('loadedmetadata',()=>{
  const track=getCurrent();
  if(track&&Number.isFinite(audio.duration)){
    track.duration=audio.duration;
    updateDuration(track);
    renderPlaylist();
  }
});
audio.addEventListener('timeupdate',updateProgress);
audio.addEventListener('play',updatePlaybackUI);
audio.addEventListener('pause',updatePlaybackUI);
audio.addEventListener('ended',()=>{
  if(repeat==='one' || autoplay)nextTrack(true);
  else updatePlaybackUI();
});
audio.addEventListener('error',()=>{setError('Audio could not be loaded. Check the file or choose another track.');updatePlaybackUI();});

document.querySelectorAll('.filter').forEach(button=>button.addEventListener('click',()=>{filter=button.dataset.filter;renderPlaylist();}));
$('#searchInput').addEventListener('input',event=>{query=event.target.value;renderPlaylist();});
$('#emptyAction').addEventListener('click',()=>{
  if(filter==='local'&&!query)$('#fileInput').click();
  else{filter='all';query='';$('#searchInput').value='';renderPlaylist();}
});
$('#addSongs').addEventListener('click',()=>$('#fileInput').click());
$('#addSongsSecondary').addEventListener('click',()=>$('#fileInput').click());
$('#fileInput').addEventListener('change',event=>{const files=[...event.target.files];event.target.value='';importFiles(files);});

document.addEventListener('keydown',event=>{
  if(event.ctrlKey||event.metaKey||event.altKey||event.target.matches('input,button,textarea,select'))return;
  if(event.code==='Space'){event.preventDefault();togglePlay();}
  else if(event.key==='ArrowLeft'){event.preventDefault();if(Number.isFinite(audio.duration))audio.currentTime=Math.max(0,audio.currentTime-5);}
  else if(event.key==='ArrowRight'){event.preventDefault();if(Number.isFinite(audio.duration))audio.currentTime=Math.min(audio.duration,audio.currentTime+5);}
  else if(event.key.toLowerCase()==='m')toggleMute();
});

function setTheme(theme){
  const dark=theme!=='light';
  document.documentElement.dataset.theme=dark?'dark':'light';
  setIcon($('#themeToggle'),dark?'sun':'moon');
  $('#themeToggle').setAttribute('aria-label',dark?'Switch to light mode':'Switch to dark mode');
  $('meta[name="theme-color"]').content=dark?'#131716':'#f1f5ef';
}
setTheme(storage.get('tanuja-beats-theme','dark'));
$('#themeToggle').addEventListener('click',()=>{
  const theme=document.documentElement.dataset.theme==='dark'?'light':'dark';
  setTheme(theme);storage.set('tanuja-beats-theme',theme);
});

let deferredInstall;
window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();deferredInstall=event;$('#installApp').hidden=false;});
$('#installApp').addEventListener('click',async()=>{
  if(!deferredInstall)return;
  await deferredInstall.prompt();
  deferredInstall=null;
  $('#installApp').hidden=true;
});
window.addEventListener('appinstalled',()=>{$('#installApp').hidden=true;notify('TANUJA BEATS installed');});
if('serviceWorker' in navigator&&['http:','https:'].includes(location.protocol)){
  window.addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));
}
if('mediaSession' in navigator){
  const handlers={play:playAudio,pause:()=>audio.pause(),nexttrack:()=>nextTrack(),previoustrack:previousTrack,seekto:details=>{if(Number.isFinite(details.seekTime))audio.currentTime=details.seekTime;}};
  Object.entries(handlers).forEach(([action,handler])=>{try{navigator.mediaSession.setActionHandler(action,handler);}catch{}});
}

async function initialize(){
  syncModes();
  syncVolume();
  const savedId=storage.get('tanuja-beats-current',demos[0].id);
  loadTrack(demos.find(track=>track.id===savedId)?.id||demos[0].id,false);
  await restoreLocalTracks();
  const restored=tracks.find(track=>track.id===savedId);
  if(restored&&restored.id!==currentId&&!audio.currentTime&&audio.paused)loadTrack(restored.id,false);
  renderPlaylist();
  updateDuration(getCurrent());
}
initialize();
