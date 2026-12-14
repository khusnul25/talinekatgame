const playerId = localStorage.getItem('tn_player_id') || 'plr_' + Math.random().toString(36).slice(2, 10);
localStorage.setItem('tn_player_id', playerId);

let playerName = localStorage.getItem('tn_player_name') || '';
let volume = Number(localStorage.getItem('tn_volume') ?? 70);
let gameMode = 'solo';
let currentRoom = null;
let myCharacter = 'cat';
let lobbyPollInterval = null;
let syncInterval = null;

const ANIMAL_CHARACTERS = [
  { id: 'cat', name: 'Kucing Oren', color: '#fb923c', ear: '#ea580c' },
  { id: 'dog', name: 'Anjing Shiba', color: '#facc15', ear: '#ca8a04' },
  { id: 'frog', name: 'Katak Hijau', color: '#4ade80', ear: '#16a34a' },
  { id: 'panda', name: 'Panda Kutub', color: '#f8fafc', ear: '#1e293b' },
  { id: 'fox', name: 'Rubah Merah', color: '#f87171', ear: '#b91c1c' },
  { id: 'penguin', name: 'Penguin Biru', color: '#38bdf8', ear: '#0284c7' }
];

const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
function playTone(freq, type = 'sine', duration = 0.15) {
  if (volume <= 0) return;
  if (audioCtx.state === 'suspended') audioCtx.resume();
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
  gain.gain.setValueAtTime((volume / 100) * 0.25, audioCtx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start();
  osc.stop(audioCtx.currentTime + duration);
}

async function initPlayerIdentity() {
  document.getElementById('input-volume').value = volume;
  document.getElementById('volume-val').textContent = volume + '%';

  if (!playerName) {
    try {
      const res = await fetch('/api/player', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'init', playerId })
      });
      const data = await res.json();
      playerName = data.name || 'Pemain' + Math.floor(Math.random() * 999);
    } catch {
      playerName = 'HewanNekat' + Math.floor(Math.random() * 999);
    }
    localStorage.setItem('tn_player_name', playerName);
  }

  document.getElementById('display-player-name').textContent = playerName;
  document.getElementById('input-player-name').value = playerName;
}

async function savePlayerName() {
  const newName = document.getElementById('input-player-name').value.trim();
  const feedback = document.getElementById('name-feedback');
  feedback.textContent = 'Memeriksa ketersediaan nama di server...';

  try {
    const res = await fetch('/api/player', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'update', playerId, newName, oldName: playerName })
    });
    const data = await res.json();
    if (!res.ok) {
      feedback.style.color = '#f87171';
      feedback.textContent = data.error;
      return;
    }

    playerName = data.name;
    localStorage.setItem('tn_player_name', playerName);
    document.getElementById('display-player-name').textContent = playerName;
    feedback.style.color = '#34d399';
    feedback.textContent = 'Nama berhasil dikunci untukmu!';
    playTone(520, 'triangle', 0.15);
  } catch {
    feedback.style.color = '#f87171';
    feedback.textContent = 'Gagal menghubungi server Vercel.';
  }
}

function updateVolume(val) {
  volume = Number(val);
  localStorage.setItem('tn_volume', volume);
  document.getElementById('volume-val').textContent = volume + '%';
  playTone(440, 'sine', 0.08);
}

function openScreen(id) {
  document.querySelectorAll('.screen').forEach((s) => s.classList.remove('active'));
  document.getElementById(id).classList.add('active');
  playTone(360, 'sine', 0.08);
}

function openModeSelect() {
  openScreen('screen-mode');
}

async function createRoom() {
  document.getElementById('room-error').textContent = '';
  const res = await fetch('/api/room', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'create', playerId, playerName, character: myCharacter })
  });
  const data = await res.json();
  if (res.ok) {
    currentRoom = data.room;
    enterLobby();
  }
}

async function joinRoom() {
  const code = document.getElementById('input-room-code').value.trim().toUpperCase();
  const errEl = document.getElementById('room-error');
  errEl.textContent = '';

  const res = await fetch('/api/room', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'join', code, playerId, playerName })
  });
  const data = await res.json();
  if (!res.ok) {
    errEl.textContent = data.error;
    return;
  }
  currentRoom = data.room;
  const me = currentRoom.players.find((p) => p.id === playerId);
  if (me) myCharacter = me.character;
  enterLobby();
}

function enterLobby() {
  openScreen('screen-lobby');
  renderLobby();

  clearInterval(lobbyPollInterval);
  lobbyPollInterval = setInterval(async () => {
    if (!currentRoom) return;
    const res = await fetch(`/api/room?code=${currentRoom.code}`);
    if (!res.ok) return;
    const data = await res.json();
    currentRoom = data.room;
    renderLobby();

    if (currentRoom.status === 'playing') {
      clearInterval(lobbyPollInterval);
      startOnlineGame();
    }
  }, 1000);
}

function renderLobby() {
  if (!currentRoom) return;
  document.getElementById('lobby-code').textContent = currentRoom.code;

  const teammate = currentRoom.players.find((p) => p.id !== playerId);
  const lockedChar = teammate ? teammate.character : null;

  const grid = document.getElementById('character-grid');
  grid.innerHTML = '';
  ANIMAL_CHARACTERS.forEach((char) => {
    const isLocked = char.id === lockedChar;
    const isSelected = char.id === myCharacter;
    const div = document.createElement('div');
    div.className = `char-item ${isSelected ? 'selected' : ''} ${isLocked ? 'locked' : ''}`;
    div.innerHTML = `<strong>${char.name}</strong><br><small>${isLocked ? 'Dipakai Teman' : isSelected ? 'Dipilih' : 'Tersedia'}</small>`;
    if (!isLocked) {
      div.onclick = () => selectCharacter(char.id);
    }
    grid.appendChild(div);
  });

  const list = document.getElementById('lobby-players');
  list.innerHTML = '';
  currentRoom.players.forEach((p, idx) => {
    const charObj = ANIMAL_CHARACTERS.find((c) => c.id === p.character);
    const li = document.createElement('li');
    li.textContent = `Pemain ${idx + 1}: ${p.name} (${charObj ? charObj.name : p.character}) ${p.id === currentRoom.hostId ? '👑 Host' : ''}`;
    list.appendChild(li);
  });

  const btnStart = document.getElementById('btn-host-start');
  const statusEl = document.getElementById('lobby-status');
  if (currentRoom.hostId === playerId) {
    btnStart.style.display = 'block';
    statusEl.textContent = currentRoom.players.length < 2
      ? 'Bagikan kode room ke temanmu untuk mulai!'
      : 'Tim lengkap! Tekan START GAME untuk masuk permainan.';
  } else {
    btnStart.style.display = 'none';
    statusEl.textContent = 'Menunggu pembuat room menekan START GAME...';
  }
}

async function selectCharacter(charId) {
  myCharacter = charId;
  const res = await fetch('/api/room', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'select_character', code: currentRoom.code, playerId, character: charId })
  });
  const data = await res.json();
  if (res.ok) {
    currentRoom = data.room;
    renderLobby();
    playTone(480, 'triangle', 0.1);
  }
}

async function hostStartGame() {
  const res = await fetch('/api/room', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'start', code: currentRoom.code, playerId })
  });
  const data = await res.json();
  if (!res.ok) {
    document.getElementById('lobby-status').textContent = data.error;
    return;
  }
  currentRoom = data.room;
  clearInterval(lobbyPollInterval);
  startOnlineGame();
}

function leaveRoom() {
  clearInterval(lobbyPollInterval);
  currentRoom = null;
  openScreen('screen-home');
}

function copyRoomCode() {
  if (!currentRoom) return;
  navigator.clipboard.writeText(currentRoom.code);
  playTone(600, 'sine', 0.1);
  alert('Kode Room disalin: ' + currentRoom.code);
}

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

let currentStage = 1;
let setpointStage = 1;
let isGameRunning = false;
let stageData = null;
let cameraX = 0;

const ROPE_REST_LENGTH = 170;
const ROPE_MAX_LENGTH = 230;

const p1 = { x: 80, y: 200, vx: 0, vy: 0, w: 32, h: 32, grounded: false, char: 'cat' };
const p2 = { x: 140, y: 200, vx: 0, vy: 0, w: 32, h: 32, grounded: false, char: 'dog' };

const keys = {};

window.addEventListener('keydown', (e) => { keys[e.code] = true; });
window.addEventListener('keyup', (e) => { keys[e.code] = false; });

document.querySelectorAll('.touch-btn').forEach((btn) => {
  const k = btn.dataset.key;
  btn.addEventListener('touchstart', (e) => { e.preventDefault(); keys[k] = true; });
  btn.addEventListener('touchend', (e) => { e.preventDefault(); keys[k] = false; });
});

let touchStartX = 0;
let touchStartY = 0;
canvas.addEventListener('touchstart', (e) => {
  touchStartX = e.touches[0].clientX;
  touchStartY = e.touches[0].clientY;
});
canvas.addEventListener('touchmove', (e) => {
  const dx = e.touches[0].clientX - touchStartX;
  const dy = e.touches[0].clientY - touchStartY;
  keys['swipe_left'] = dx < -25;
  keys['swipe_right'] = dx > 25;
  if (dy < -35) keys['swipe_jump'] = true;
});
canvas.addEventListener('touchend', () => {
  keys['swipe_left'] = false;
  keys['swipe_right'] = false;
  keys['swipe_jump'] = false;
});

function resizeCanvas() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight - 52;
}
window.addEventListener('resize', resizeCanvas);

function buildStage(stageNum) {
  const floorY = canvas.height - 90;
  const stageLength = 900 + stageNum * 120;
  const platforms = [];
  const fallingBlocks = [];
  const movingWalls = [];

  platforms.push({ x: 0, y: floorY, w: 260, h: 90, type: 'solid', triggered: false });

  let cursorX = 260;
  let stepIndex = 0;

  while (cursorX < stageLength - 220) {
    stepIndex++;
    const gap = Math.min(130, 45 + Math.floor(stageNum * 0.7));
    cursorX += gap;

    const platW = Math.max(90, 180 - Math.floor(stageNum * 0.6));
    const roll = (stageNum * 7 + stepIndex * 13) % 10;

    if (roll < 3) {
      platforms.push({ x: cursorX, y: floorY, w: platW, h: 90, type: 'vanish', alpha: 1, triggered: false });
    } else if (roll < 6) {
      platforms.push({
        x: cursorX,
        y: floorY - (stepIndex % 2 === 0 ? 25 : 0),
        baseX: cursorX,
        w: platW,
        h: 30,
        type: 'shift',
        shiftDir: stepIndex % 2 === 0 ? 1 : -1,
        triggered: false
      });
    } else {
      platforms.push({ x: cursorX, y: floorY, w: platW, h: 90, type: 'solid', triggered: false });
    }

    if (stageNum >= 2 && stepIndex % 2 === 0) {
      fallingBlocks.push({
        x: cursorX + 20,
        y: 20,
        w: 44,
        h: 44,
        vy: 0,
        triggered: false
      });
    }

    if (stageNum >= 3 && stepIndex % 3 === 0) {
      movingWalls.push({
        x: cursorX + platW + 10,
        gapHeight: Math.max(75, 160 - stageNum),
        closing: false
      });
    }

    cursorX += platW;
  }

  platforms.push({ x: stageLength - 200, y: floorY, w: 240, h: 90, type: 'solid' });

  return {
    stageNum,
    goalX: stageLength - 90,
    goalY: floorY - 60,
    platforms,
    fallingBlocks,
    movingWalls
  };
}

function resetPlayersToSetpoint() {
  const floorY = canvas.height - 90;
  p1.x = 70;
  p1.y = floorY - p1.h;
  p1.vx = 0;
  p1.vy = 0;

  p2.x = 130;
  p2.y = floorY - p2.h;
  p2.vx = 0;
  p2.vy = 0;

  cameraX = 0;
  stageData = buildStage(currentStage);
  document.getElementById('hud-stage').textContent = currentStage;
  document.getElementById('hud-setpoint').textContent = setpointStage;
}

async function startSoloMode() {
  gameMode = 'solo';
  try {
    const res = await fetch(`/api/progress?playerId=${playerId}`);
    const data = await res.json();
    setpointStage = data.stage || 1;
  } catch {
    setpointStage = 1;
  }
  currentStage = setpointStage;

  p1.char = myCharacter;
  p2.char = ANIMAL_CHARACTERS.find((c) => c.id !== myCharacter)?.id || 'dog';

  document.getElementById('cluster-p2').style.display = 'flex';
  openScreen('screen-game');
  resizeCanvas();
  resetPlayersToSetpoint();
  isGameRunning = true;
  requestAnimationFrame(gameLoop);
}

function startOnlineGame() {
  gameMode = 'online';
  setpointStage = currentRoom.stage || 1;
  currentStage = setpointStage;

  const meObj = currentRoom.players.find((p) => p.id === playerId);
  const mateObj = currentRoom.players.find((p) => p.id !== playerId);
  p1.char = meObj ? meObj.character : 'cat';
  p2.char = mateObj ? mateObj.character : 'dog';

  document.getElementById('cluster-p2').style.display = 'none';
  openScreen('screen-game');
  resizeCanvas();
  resetPlayersToSetpoint();
  isGameRunning = true;

  clearInterval(syncInterval);
  syncInterval = setInterval(async () => {
    if (!isGameRunning || !currentRoom) return;
    const res = await fetch('/api/room', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'sync',
        code: currentRoom.code,
        playerId,
        state: { x: p1.x, y: p1.y, vx: p1.vx, vy: p1.vy, stage: currentStage }
      })
    });
    if (res.ok) {
      const data = await res.json();
      const remoteMate = data.room.players.find((p) => p.id !== playerId);
      if (remoteMate) {
        p2.x += (remoteMate.x - p2.x) * 0.45;
        p2.y += (remoteMate.y - p2.y) * 0.45;
      }
    }
  }, 120);

  requestAnimationFrame(gameLoop);
}

function exitGame() {
  isGameRunning = false;
  clearInterval(syncInterval);
  openScreen('screen-home');
}

function applyPlayerInput(player, left, right, jump) {
  const speed = 4.2;
  if (left) player.vx = -speed;
  else if (right) player.vx = speed;
  else player.vx *= 0.75;

  if (jump && player.grounded) {
    player.vy = -11.5;
    player.grounded = false;
    playTone(500, 'square', 0.09);
  }
}

function enforceUnbreakableRope() {
  const dx = (p2.x + p2.w / 2) - (p1.x + p1.w / 2);
  const dy = (p2.y + p2.h / 2) - (p1.y + p1.h / 2);
  const dist = Math.hypot(dx, dy);

  if (dist > ROPE_REST_LENGTH) {
    const excess = dist - ROPE_REST_LENGTH;
    const nx = dx / dist;
    const ny = dy / dist;
    const pull = excess * 0.35;

    p1.x += nx * pull;
    p1.y += ny * pull;
    p2.x -= nx * pull;
    p2.y -= ny * pull;

    if (dist > ROPE_MAX_LENGTH) {
      const hardPull = (dist - ROPE_MAX_LENGTH) * 0.5;
      p1.x += nx * hardPull;
      p1.y += ny * hardPull;
      p2.x -= nx * hardPull;
      p2.y -= ny * hardPull;
    }
  }
}

function updatePhysics() {
  applyPlayerInput(
    p1,
    keys['KeyA'] || keys['p1_left'] || keys['swipe_left'],
    keys['KeyD'] || keys['p1_right'] || keys['swipe_right'],
    keys['KeyW'] || keys['p1_jump'] || keys['swipe_jump']
  );

  if (gameMode === 'solo') {
    applyPlayerInput(
      p2,
      keys['ArrowLeft'] || keys['p2_left'],
      keys['ArrowRight'] || keys['p2_right'],
      keys['ArrowUp'] || keys['p2_jump']
    );
  }

  const players = gameMode === 'solo' ? [p1, p2] : [p1];
  players.forEach((p) => {
    p.vy += 0.55;
    p.x += p.vx;
    p.y += p.vy;
    p.grounded = false;
    if (p.x < 0) p.x = 0;
  });

  enforceUnbreakableRope();

  stageData.platforms.forEach((plat) => {
    if (plat.type === 'vanish' && plat.triggered) {
      plat.alpha -= 0.04;
    }
    if (plat.alpha !== undefined && plat.alpha <= 0) return;

    [p1, p2].forEach((p) => {
      const distToPlat = Math.abs((p.x + p.w / 2) - (plat.x + plat.w / 2));
      if (plat.type === 'shift' && !plat.triggered && distToPlat < 130) {
        plat.triggered = true;
        plat.x += plat.shiftDir * 65;
        playTone(220, 'sawtooth', 0.15);
      }

      if (
        p.vy >= 0 &&
        p.x + p.w > plat.x &&
        p.x < plat.x + plat.w &&
        p.y + p.h >= plat.y &&
        p.y + p.h <= plat.y + 24
      ) {
        p.y = plat.y - p.h;
        p.vy = 0;
        p.grounded = true;
        if (plat.type === 'vanish' && !plat.triggered) {
          plat.triggered = true;
          playTone(180, 'sawtooth', 0.2);
        }
      }
    });
  });

  stageData.fallingBlocks.forEach((blk) => {
    const near = Math.abs(p1.x - blk.x) < 110 || Math.abs(p2.x - blk.x) < 110;
    if (near && !blk.triggered) {
      blk.triggered = true;
      playTone(150, 'square', 0.15);
    }
    if (blk.triggered) {
      blk.vy += 0.7;
      blk.y += blk.vy;
    }

    [p1, p2].forEach((p) => {
      if (
        p.x < blk.x + blk.w &&
        p.x + p.w > blk.x &&
        p.y < blk.y + blk.h &&
        p.y + p.h > blk.y
      ) {
        triggerGameOver();
      }
    });
  });

  stageData.movingWalls.forEach((wall) => {
    const near = Math.abs(p1.x - wall.x) < 140 || Math.abs(p2.x - wall.x) < 140;
    if (near) wall.closing = true;
    if (wall.closing && wall.gapHeight > 44) {
      wall.gapHeight -= 2.2;
    }
  });

  if (p1.y > canvas.height + 40 || p2.y > canvas.height + 40) {
    triggerGameOver();
    return;
  }

  if (p1.x >= stageData.goalX && p2.x >= stageData.goalX) {
    advanceStage();
  }

  const midX = (p1.x + p2.x) / 2;
  cameraX = Math.max(0, midX - canvas.width * 0.35);
}

function triggerGameOver() {
  playTone(110, 'sawtooth', 0.35);
  currentStage = setpointStage;
  resetPlayersToSetpoint();
}

async function advanceStage() {
  playTone(660, 'triangle', 0.25);
  if (currentStage >= 100) {
    alert('SELAMAT! Kalian berdua menaklukkan 100 Stage Tali Nekat!');
    currentStage = 1;
    setpointStage = 1;
    resetPlayersToSetpoint();
    return;
  }

  setpointStage = currentStage + 1;
  currentStage = setpointStage;

  fetch('/api/progress', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      playerId,
      roomCode: currentRoom ? currentRoom.code : null,
      completedStage: currentStage - 1
    })
  });

  resetPlayersToSetpoint();
}

function drawAnimalCharacter(player) {
  const meta = ANIMAL_CHARACTERS.find((c) => c.id === player.char) || ANIMAL_CHARACTERS[0];
  const x = player.x - cameraX;
  const y = player.y;

  ctx.fillStyle = meta.ear;
  ctx.beginPath();
  ctx.arc(x + 7, y, 6, 0, Math.PI * 2);
  ctx.arc(x + player.w - 7, y, 6, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = meta.color;
  ctx.beginPath();
  ctx.roundRect(x, y, player.w, player.h, 8);
  ctx.fill();

  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(x + 10, y + 12, 3, 0, Math.PI * 2);
  ctx.arc(x + 22, y + 12, 3, 0, Math.PI * 2);
  ctx.fill();
}

function render() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  stageData.platforms.forEach((plat) => {
    if (plat.alpha !== undefined && plat.alpha <= 0) return;
    ctx.save();
    ctx.globalAlpha = plat.alpha ?? 1;
    ctx.fillStyle = plat.type === 'vanish' ? '#f59e0b' : plat.type === 'shift' ? '#a855f7' : '#334155';
    ctx.fillRect(plat.x - cameraX, plat.y, plat.w, plat.h);
    ctx.restore();
  });

  stageData.fallingBlocks.forEach((blk) => {
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(blk.x - cameraX, blk.y, blk.w, blk.h);
  });

  stageData.movingWalls.forEach((wall) => {
    const floorY = canvas.height - 90;
    const topWallH = floorY - wall.gapHeight;
    ctx.fillStyle = '#e11d48';
    ctx.fillRect(wall.x - cameraX, 0, 24, topWallH);
  });

  ctx.fillStyle = '#22c55e';
  ctx.fillRect(stageData.goalX - cameraX, stageData.goalY, 12, 60);
  ctx.fillRect(stageData.goalX - cameraX, stageData.goalY, 36, 20);

  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(p1.x + p1.w / 2 - cameraX, p1.y + p1.h / 2);
  ctx.lineTo(p2.x + p2.w / 2 - cameraX, p2.y + p2.h / 2);
  ctx.stroke();

  drawAnimalCharacter(p1);
  drawAnimalCharacter(p2);
}

function gameLoop() {
  if (!isGameRunning) return;
  updatePhysics();
  render();
  requestAnimationFrame(gameLoop);
}

initPlayerIdentity();
