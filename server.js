<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Угадай страну — Оверлей</title>
  <script src="https://cdn.tailwindcss.com"></script>
  <script src="https://cdn.socket.io/4.7.5/socket.io.min.js"></script>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Montserrat:wght@700;800;900&family=Inter:wght@500;600;700;800&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg-card: rgba(45, 11, 39, 0.82);
      --pink-neon: #ff9ce3;
      --pink-border: rgba(255, 156, 227, 0.35);
      --text-dark: #2a0623;
    }

    * {
      box-sizing: border-box;
      user-select: none;
    }

    body {
      margin: 0;
      padding: 0;
      background-color: #140411;
      font-family: 'Inter', sans-serif;
      color: #ffffff;
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      overflow-x: hidden;
    }

    .font-display {
      font-family: 'Montserrat', sans-serif;
    }

    .stream-stage {
      width: 100%;
      max-width: 460px;
      min-height: 100vh;
      max-height: 920px;
      background: radial-gradient(circle at 50% 18%, #47113d 0%, #270822 55%, #1b0517 100%);
      position: relative;
      display: flex;
      flex-direction: column;
      padding: 14px 16px 18px;
      box-shadow: 0 25px 70px rgba(0, 0, 0, 0.85);
      overflow: hidden;
    }

    @media (min-width: 500px) {
      .stream-stage {
        min-height: 820px;
        height: 94vh;
        border-radius: 28px;
        border: 1px solid rgba(255, 156, 227, 0.25);
      }
    }

    .pink-pill {
      background: linear-gradient(180deg, #fface7 0%, #ff8ede 100%);
      color: var(--text-dark);
      box-shadow: 0 4px 18px rgba(255, 156, 227, 0.28);
    }

    .game-card {
      background: var(--bg-card);
      border: 1.5px solid var(--pink-border);
      border-radius: 22px;
      backdrop-filter: blur(8px);
    }

    @keyframes flagPopIn {
      0% { transform: scale(0.85) translateY(8px); opacity: 0; }
      100% { transform: scale(1) translateY(0); opacity: 1; }
    }

    .flag-animate {
      animation: flagPopIn 0.4s cubic-bezier(0.22, 1, 0.36, 1) forwards;
    }

    .letter-tile {
      background: linear-gradient(180deg, #fface7 0%, #f58ad5 100%);
      color: #26051f;
      font-family: 'Montserrat', sans-serif;
      font-weight: 900;
      border-radius: 50%;
      box-shadow: 0 3px 0 #b84d98, 0 5px 12px rgba(0, 0, 0, 0.35);
      display: flex;
      align-items: center;
      justify-content: center;
      flex: 0 0 auto;
      aspect-ratio: 1 / 1;
      line-height: 1;
    }

    .letter-tile.hidden-letter {
      background: rgba(255, 156, 227, 0.22);
      border: 1.5px solid rgba(255, 156, 227, 0.45);
      color: rgba(255, 156, 227, 0.55);
      box-shadow: 0 3px 0 rgba(184, 77, 152, 0.25);
    }

    @keyframes winnerSlideUp {
      0% { opacity: 0; transform: translateY(12px) scale(0.96); }
      100% { opacity: 1; transform: translateY(0) scale(1); }
    }

    .winner-appear {
      animation: winnerSlideUp 0.35s ease-out forwards;
    }

    @keyframes urgentPulse {
      0%, 100% { transform: scale(1); color: #ff4d6d; }
      50% { transform: scale(1.1); color: #ffccd5; }
    }

    .timer-urgent {
      animation: urgentPulse 0.6s infinite;
    }

    @keyframes chatMsgIn {
      0% { opacity: 0; transform: translateX(8px); }
      100% { opacity: 1; transform: translateX(0); }
    }

    .chat-item {
      animation: chatMsgIn 0.22s ease-out forwards;
    }

    .no-scrollbar::-webkit-scrollbar {
      display: none;
    }
    .no-scrollbar {
      -ms-overflow-style: none;
      scrollbar-width: none;
    }

    #confetti-canvas {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      pointer-events: none;
      z-index: 40;
    }
  </style>
</head>
<body>

  <div class="stream-stage" id="stream-stage">
    <canvas id="confetti-canvas"></canvas>

    <div class="pink-pill rounded-full py-2 px-4 flex items-center justify-center mb-2.5 z-10">
      <div class="text-center font-extrabold text-[13px] sm:text-sm tracking-tight">
        Угадай страну в чат • играют: <span id="players-count">1</span>
      </div>
    </div>

    <div class="game-card py-2.5 px-3 mb-3 grid grid-cols-3 items-center text-center relative z-10">
      <div class="border-r border-[#ff9ce3]/20">
        <div class="text-[10px] font-bold tracking-wider text-white/70 uppercase">ВРЕМЯ</div>
        <div id="timer-display" class="font-display font-black text-2xl sm:text-[26px] leading-tight text-[#ff9ce3]">1:30</div>
      </div>
      <div class="border-r border-[#ff9ce3]/20">
        <div class="text-[10px] font-bold tracking-wider text-white/70 uppercase">ПОПЫТОК</div>
        <div id="attempts-display" class="font-display font-black text-2xl sm:text-[26px] leading-tight text-white">0</div>
      </div>
      <div>
        <div class="text-[10px] font-bold tracking-wider text-white/70 uppercase">РАУНД</div>
        <div id="round-display" class="font-display font-black text-2xl sm:text-[26px] leading-tight text-white">1</div>
      </div>
    </div>

    <div class="game-card p-3.5 mb-3 relative flex flex-col items-center justify-center z-10">
      <div class="w-full flex items-center justify-start mb-2">
        <span id="status-badge" class="pink-pill text-[11px] font-display font-black uppercase px-3 py-1 rounded-full tracking-wide">
          ИДЁТ РАУНД
        </span>
      </div>

      <div class="relative my-1 flex items-center justify-center w-full h-44 sm:h-48">
        <div id="flag-wrapper" class="relative rounded-2xl overflow-hidden shadow-[0_10px_30px_rgba(0,0,0,0.6)] border-2 border-white/80 bg-[#1a0516] max-w-[260px] w-full aspect-[3/2] flex items-center justify-center">
          <img id="flag-image" src="" alt="Флаг страны" class="w-full h-full object-cover" />
        </div>
      </div>

      <div class="mt-2 -mb-1 z-10 max-w-full px-2">
        <div id="country-pill" class="pink-pill px-5 py-1.5 rounded-full font-display font-black text-sm sm:text-base uppercase tracking-wider min-w-[160px] max-w-full truncate text-center">
          ? ? ?
        </div>
      </div>
    </div>

    <div id="letters-container" class="w-full flex flex-col items-center justify-center gap-1.5 mb-3 min-h-[46px] px-1 z-10"></div>

    <div id="winner-slot" class="min-h-[96px] mb-3 flex items-center justify-center z-10">
      <div id="winner-empty" class="w-full h-[94px] rounded-[22px] border border-dashed border-[#ff9ce3]/15 flex items-center justify-center">
        <span class="text-xs font-semibold text-[#ff9ce3]/30 tracking-wide">Кто угадает первым? Пиши в чат!</span>
      </div>

      <div id="winner-card" class="hidden game-card w-full p-3 flex items-center gap-3.5 winner-appear border-[#ff9ce3]/60 bg-[#3a0d32]/90">
        <div class="relative shrink-0">
          <img id="winner-avatar" src="" alt="Аватар" class="w-16 h-16 rounded-full object-cover border-2 border-[#ff9ce3] shadow-md bg-[#250820]" />
          <div class="absolute -top-2 -right-1 text-lg">👑</div>
        </div>
        <div class="flex-1 min-w-0">
          <div class="text-[10px] font-extrabold uppercase tracking-wider text-[#ff9ce3]">
            УГАДАЛ ПЕРВЫМ
          </div>
          <div id="winner-name" class="font-display font-black text-xl sm:text-2xl text-white truncate leading-tight">
            Игрок
          </div>
          <div class="flex items-center gap-2 mt-1 flex-wrap">
            <span id="winner-points" class="pink-pill text-[11px] font-extrabold px-2.5 py-0.5 rounded-full">
              +98 очков
            </span>
            <span class="text-[11px] font-semibold text-white/80">
              Следующий раунд через <strong id="next-round-timer" class="text-[#ff9ce3]">10</strong> с
            </span>
          </div>
        </div>
      </div>
    </div>

    <div class="grid grid-cols-2 gap-2.5 flex-1 min-h-[165px] z-10">
      <div class="game-card p-2.5 flex flex-col overflow-hidden">
        <div class="text-[10px] font-extrabold uppercase tracking-wider text-[#ff9ce3]/80 mb-2 flex items-center justify-between">
          <span>ЛУЧШИЕ ИГРОКИ</span>
          <span>🏆</span>
        </div>
        <div id="leaderboard-list" class="flex flex-col gap-1.5 overflow-y-auto no-scrollbar flex-1"></div>
      </div>

      <div class="game-card p-2.5 flex flex-col overflow-hidden">
        <div class="text-[10px] font-extrabold uppercase tracking-wider text-[#ff9ce3]/80 mb-2 flex items-center justify-between">
          <span>ЧАТ</span>
          <span class="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
        </div>
        <div id="chat-list" class="flex flex-col gap-1.5 overflow-y-auto no-scrollbar flex-1 justify-end"></div>
      </div>
    </div>
  </div>

  <script>
    const DEFAULT_USER = "fortixzp";
    const DEFAULT_ROOM_ID = "7719534990010157876";
    const DEFAULT_TOKEN = "d33a0278fc35b06e8390f12a76f84b41964e722a60573541c13ba95baa45443d";

    const COUNTRIES = [
      { code: "ua", name: "УКРАИНА", aliases: ["украина", "украини", "украину", "украйина", "укр", "ukraine"] },
      { code: "ru", name: "РОССИЯ", aliases: ["россия", "росия", "расия", "рф", "russia"] },
      { code: "kz", name: "КАЗАХСТАН", aliases: ["казахстан", "казакстан", "казах", "кз", "kazakhstan"] },
      { code: "by", name: "БЕЛАРУСЬ", aliases: ["беларусь", "белоруссия", "белорусия", "рб", "belarus"] },
      { code: "uz", name: "УЗБЕКИСТАН", aliases: ["узбекистан", "узбек", "uzbekistan"] },
      { code: "us", name: "США", aliases: ["сша", "америка", "соединенные штаты", "usa", "america"] },
      { code: "de", name: "ГЕРМАНИЯ", aliases: ["германия", "немеция", "фрг", "germany"] },
      { code: "fr", name: "ФРАНЦИЯ", aliases: ["франция", "францыя", "france"] },
      { code: "it", name: "ИТАЛИЯ", aliases: ["италия", "италея", "italy"] },
      { code: "es", name: "ИСПАНИЯ", aliases: ["испания", "испанея", "spain"] },
      { code: "gb", name: "ВЕЛИКОБРИТАНИЯ", aliases: ["великобритания", "англия", "британия", "uk", "england"] },
      { code: "jp", name: "ЯПОНИЯ", aliases: ["япония", "японея", "japan"] },
      { code: "kr", name: "ЮЖНАЯ КОРЕЯ", aliases: ["южная корея", "корея", "korea"] },
      { code: "cn", name: "КИТАЙ", aliases: ["китай", "кнр", "china"] },
      { code: "br", name: "БРАЗИЛИЯ", aliases: ["бразилия", "бразилея", "brazil"] },
      { code: "ar", name: "АРГЕНТИНА", aliases: ["аргентина", "argentina"] },
      { code: "ca", name: "КАНАДА", aliases: ["канада", "canada"] },
      { code: "tr", name: "ТУРЦИЯ", aliases: ["турция", "турцыя", "turkey"] },
      { code: "pl", name: "ПОЛЬША", aliases: ["польша", "полша", "poland"] },
      { code: "ge", name: "ГРУЗИЯ", aliases: ["грузия", "сакартвело", "georgia"] },
      { code: "am", name: "АРМЕНИЯ", aliases: ["армения", "armenia"] },
      { code: "az", name: "АЗЕРБАЙДЖАН", aliases: ["азербайджан", "азербайжан", "azerbaijan"] },
      { code: "kg", name: "КЫРГЫЗСТАН", aliases: ["кыргызстан", "киргизия", "киргизстан", "kyrgyzstan"] },
      { code: "tj", name: "ТАДЖИКИСТАН", aliases: ["таджикистан", "тажикистан", "tajikistan"] },
      { code: "md", name: "МОЛДОВА", aliases: ["молдова", "молдавия", "moldova"] },
      { code: "se", name: "ШВЕЦИЯ", aliases: ["швеция", "sweden"] },
      { code: "no", name: "НОРВЕГИЯ", aliases: ["норвегия", "norway"] },
      { code: "fi", name: "ФИНЛЯНДИЯ", aliases: ["финляндия", "finland"] },
      { code: "ch", name: "ШВЕЙЦАРИЯ", aliases: ["швейцария", "switzerland"] },
      { code: "nl", name: "НИДЕРЛАНДЫ", aliases: ["нидерланды", "голландия", "netherlands", "holland"] },
      { code: "pt", name: "ПОРТУГАЛИЯ", aliases: ["португалия", "portugal"] },
      { code: "gr", name: "ГРЕЦИЯ", aliases: ["греция", "greece"] },
      { code: "eg", name: "ЕГИПЕТ", aliases: ["египет", "egypt"] },
      { code: "ae", name: "ОАЭ", aliases: ["оаэ", "эмираты", "дубай", "uae"] },
      { code: "in", name: "ИНДИЯ", aliases: ["индия", "india"] },
      { code: "au", name: "АВСТРАЛИЯ", aliases: ["австралия", "australia"] },
      { code: "mx", name: "МЕКСИКА", aliases: ["мексика", "mexico"] },
      { code: "th", name: "ТАИЛАНД", aliases: ["таиланд", "тайланд", "thailand"] },
      { code: "il", name: "ИЗРАИЛЬ", aliases: ["израиль", "израйль", "israel"] },
      { code: "cz", name: "ЧЕХИЯ", aliases: ["чехия", "czechia"] },
      { code: "at", name: "АВСТРИЯ", aliases: ["австрия", "austria"] },
      { code: "be", name: "БЕЛЬГИЯ", aliases: ["бельгия", "belgium"] },
      { code: "ro", name: "РУМЫНИЯ", aliases: ["румыния", "romania"] },
      { code: "bg", name: "БОЛГАРИЯ", aliases: ["болгария", "bulgaria"] },
      { code: "rs", name: "СЕРБИЯ", aliases: ["сербия", "serbia"] },
      { code: "hr", name: "ХОРВАТИЯ", aliases: ["хорватия", "croatia"] },
      { code: "sc", name: "СЕЙШЕЛЫ", aliases: ["сейшелы", "сейшельские острова", "seychelles"] },
      { code: "vn", name: "ВЬЕТНАМ", aliases: ["вьетнам", "vietnam"] },
      { code: "id", name: "ИНДОНЕЗИЯ", aliases: ["индонезия", "бали", "indonesia"] },
      { code: "sa", name: "САУДОВСКАЯ АРАВИЯ", aliases: ["саудовская аравия", "аравия", "saudi arabia"] }
    ];

    const sound = {
      ctx: null,
      init() {
        if (!this.ctx) {
          const AudioCtx = window.AudioContext || window.webkitAudioContext;
          if (AudioCtx) this.ctx = new AudioCtx();
        }
        if (this.ctx && this.ctx.state === "suspended") {
          this.ctx.resume().catch(() => {});
        }
      },
      playTone(freq, duration, type = "sine", vol = 0.12, delay = 0) {
        try {
          this.init();
          if (!this.ctx) return;
          const now = this.ctx.currentTime + delay;
          const osc = this.ctx.createOscillator();
          const gain = this.ctx.createGain();
          osc.type = type;
          osc.frequency.setValueAtTime(freq, now);
          gain.gain.setValueAtTime(vol, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
          osc.connect(gain);
          gain.connect(this.ctx.destination);
          osc.start(now);
          osc.stop(now + duration);
        } catch (e) {}
      },
      newRound() {
        this.playTone(440, 0.14, "triangle", 0.12, 0);
        this.playTone(659.25, 0.22, "triangle", 0.14, 0.09);
      },
      tick() {
        this.playTone(880, 0.06, "sine", 0.08, 0);
      },
      letterHint() {
        this.playTone(587.33, 0.12, "sine", 0.08, 0);
      },
      win() {
        this.playTone(523.25, 0.16, "triangle", 0.16, 0);
        this.playTone(659.25, 0.16, "triangle", 0.16, 0.1);
        this.playTone(783.99, 0.18, "triangle", 0.16, 0.2);
        this.playTone(1046.5, 0.42, "triangle", 0.2, 0.3);
      },
      timeout() {
        this.playTone(330, 0.22, "sawtooth", 0.09, 0);
        this.playTone(261.63, 0.35, "sawtooth", 0.09, 0.18);
      }
    };

    const state = {
      round: 0,
      roundDuration: 90,
      timeLeft: 90,
      nextRoundCountdown: 10,
      attempts: 0,
      phase: "PLAYING",
      currentCountry: null,
      usedCodes: new Set(),
      revealedIndices: new Set(),
      players: new Map(),
      activeUsers: new Set(),
      mainTimer: null,
      intermissionTimer: null,
      ws: null,
      wsReconnectTimer: null,
      socketIo: null,
      broadcastChannel: null,
      lastChatSyncTs: Date.now(),
      seenChatIds: new Set()
    };

    function getFlagUrl(code) {
      return `https://flagcdn.com/${code.toLowerCase()}.svg`;
    }

    function getPngFlagUrl(code) {
      return `https://flagcdn.com/w320/${code.toLowerCase()}.png`;
    }

    function buildInlineFlagFallbackSvg(country) {
      const code = String(country?.code || "GL").toUpperCase();
      const name = String(country?.name || "СТРАНА").replace(/[<>&"]/g, "");
      const svg = `
        <svg xmlns="http://www.w3.org/2000/svg" width="320" height="213" viewBox="0 0 320 213">
          <defs>
            <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stop-color="#5a154d"/>
              <stop offset="100%" stop-color="#290723"/>
            </linearGradient>
          </defs>
          <rect width="320" height="213" rx="14" fill="url(#bg)"/>
          <rect x="10" y="10" width="300" height="193" rx="10" fill="none" stroke="#ff9ce3" stroke-opacity="0.55" stroke-width="2"/>
          <text x="160" y="96" text-anchor="middle" fill="#fface7" font-family="Arial, sans-serif" font-size="44" font-weight="900">${code}</text>
          <text x="160" y="138" text-anchor="middle" fill="#ffffff" font-family="Arial, sans-serif" font-size="18" font-weight="700">${name}</text>
        </svg>
      `.trim();
      return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    }

    function applyFlagToElement(flagImg, country) {
      if (!flagImg || !country) return;
      const inlineFallback = buildInlineFlagFallbackSvg(country);
      const pngUrl = getPngFlagUrl(country.code);
      const svgUrl = getFlagUrl(country.code);

      flagImg.style.opacity = "1";
      flagImg.style.visibility = "visible";
      flagImg.style.display = "block";
      flagImg.alt = `Флаг: ${country.name}`;

      flagImg.onerror = () => {
        if (flagImg.src.includes(".svg")) {
          flagImg.src = pngUrl;
        } else {
          flagImg.onerror = null;
          flagImg.src = inlineFallback;
        }
      };

      flagImg.src = svgUrl;

      setTimeout(() => {
        if (flagImg && (!flagImg.complete || flagImg.naturalWidth === 0)) {
          flagImg.src = pngUrl;
          setTimeout(() => {
            if (flagImg && (!flagImg.complete || flagImg.naturalWidth === 0)) {
              flagImg.src = inlineFallback;
            }
          }, 1800);
        }
      }, 1800);
    }

    function getAvatarUrl(seed) {
      const text = encodeURIComponent(String(seed || "U").slice(0, 2).toUpperCase());
      return `https://placehold.co/96x96/47113d/ff9ce3?text=${text}`;
    }

    function formatTime(sec) {
      const s = Math.max(0, Math.floor(sec));
      const m = Math.floor(s / 60);
      const r = s % 60;
      return `${m}:${String(r).padStart(2, "0")}`;
    }

    function normalizeGuess(text) {
      return String(text || "")
        .toLowerCase()
        .replace(/ё/g, "е")
        .replace(/[^a-zа-я0-9\s-]/gi, " ")
        .replace(/\s+/g, " ")
        .trim();
    }

    function pickNextCountry() {
      if (state.usedCodes.size >= COUNTRIES.length) {
        state.usedCodes.clear();
      }
      const pool = COUNTRIES.filter((c) => !state.usedCodes.has(c.code));
      const chosen = pool[Math.floor(Math.random() * pool.length)] || COUNTRIES[0];
      state.usedCodes.add(chosen.code);
      return chosen;
    }

    function renderLetterTiles() {
      const container = document.getElementById("letters-container");
      if (!container || !state.currentCountry) return;

      container.innerHTML = "";
      const words = state.currentCountry.name.split(" ");
      const totalChars = state.currentCountry.name.replace(/\s+/g, "").length;
      const tileSize = totalChars > 11 ? 24 : totalChars > 8 ? 28 : 32;

      let globalCharIdx = 0;

      words.forEach((word) => {
        const wordRow = document.createElement("div");
        wordRow.className = "flex items-center justify-center gap-1.5 flex-wrap";

        for (let i = 0; i < word.length; i += 1) {
          const ch = word[i];
          const idx = globalCharIdx;
          globalCharIdx += 1;

          const tile = document.createElement("div");
          const isRevealed = state.phase !== "PLAYING" || state.revealedIndices.has(idx);

          tile.className = `letter-tile ${isRevealed ? "" : "hidden-letter"}`;
          tile.style.width = `${tileSize}px`;
          tile.style.height = `${tileSize}px`;
          tile.style.fontSize = `${Math.max(11, Math.floor(tileSize * 0.48))}px`;
          tile.textContent = isRevealed ? ch : "?";
          wordRow.appendChild(tile);
        }

        container.appendChild(wordRow);
      });
    }

    function revealRandomHintLetter() {
      if (!state.currentCountry || state.phase !== "PLAYING") return;
      const nameNoSpaces = state.currentCountry.name.replace(/\s+/g, "");
      const hidden = [];
      for (let i = 0; i < nameNoSpaces.length; i += 1) {
        if (!state.revealedIndices.has(i)) hidden.push(i);
      }
      if (hidden.length > 1) {
        const pick = hidden[Math.floor(Math.random() * hidden.length)];
        state.revealedIndices.add(pick);
        sound.letterHint();
        renderLetterTiles();
      }
    }

    function renderLeaderboard() {
      const list = document.getElementById("leaderboard-list");
      const playersEl = document.getElementById("players-count");
      if (!list) return;

      const sorted = Array.from(state.players.values()).sort((a, b) => b.score - a.score);
      if (playersEl) {
        const activeCount = Math.max(1, state.activeUsers.size, sorted.length);
        playersEl.textContent = String(activeCount);
      }

      if (sorted.length === 0) {
        list.innerHTML = `<div class="text-xs text-white/40 text-center my-auto">Пока нет очков</div>`;
        return;
      }

      list.innerHTML = "";
      sorted.slice(0, 6).forEach((p, idx) => {
        const row = document.createElement("div");
        row.className = "flex items-center justify-between gap-1.5 bg-white/5 rounded-xl px-2 py-1 text-xs";
        row.innerHTML = `
          <div class="flex items-center gap-1.5 min-w-0">
            <span class="font-extrabold text-[#ff9ce3] shrink-0">${idx + 1}.</span>
            <span class="font-semibold text-white truncate">${escapeHtml(p.name)}</span>
          </div>
          <span class="font-display font-bold text-[#fface7] shrink-0">${p.score}</span>
        `;
        list.appendChild(row);
      });
    }

    function escapeHtml(str) {
      return String(str || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
    }

    function appendChatMessage(user, comment, avatar, isWinnerGuess = false) {
      const list = document.getElementById("chat-list");
      if (!list) return;

      const item = document.createElement("div");
      item.className = `chat-item flex items-start gap-1.5 text-[11px] leading-snug rounded-xl px-2 py-1 ${
        isWinnerGuess ? "bg-emerald-500/25 border border-emerald-400/50" : "bg-white/5"
      }`;
      item.innerHTML = `
        <img src="${escapeHtml(avatar || getAvatarUrl(user))}" alt="" class="w-4 h-4 rounded-full object-cover shrink-0 mt-0.5 bg-[#250820]" />
        <div class="min-w-0 break-words">
          <span class="font-bold text-[#ff9ce3]">${escapeHtml(user || "Зритель")}:</span>
          <span class="text-white/95">${escapeHtml(comment)}</span>
        </div>
      `;
      list.appendChild(item);

      while (list.children.length > 35) {
        list.removeChild(list.firstChild);
      }
      list.scrollTop = list.scrollHeight;
    }

    function isCountryGuess(comment, country) {
      if (!country) return false;
      const normComment = normalizeGuess(comment);
      if (!normComment) return false;

      const tokens = normComment.split(" ").filter(Boolean);
      const candidates = [country.name, ...(country.aliases || [])].map(normalizeGuess).filter(Boolean);

      return candidates.some((cand) => {
        if (normComment === cand) return true;
        if (cand.length >= 4 && tokens.includes(cand)) return true;
        if (cand.length >= 6 && normComment.includes(cand)) return true;
        return false;
      });
    }

    function startIntermission(winnerInfo = null) {
      state.phase = "INTERMISSION";
      state.nextRoundCountdown = 10;

      clearInterval(state.mainTimer);
      clearInterval(state.intermissionTimer);

      const badge = document.getElementById("status-badge");
      const countryPill = document.getElementById("country-pill");
      const emptySlot = document.getElementById("winner-empty");
      const winnerCard = document.getElementById("winner-card");
      const countdownEl = document.getElementById("next-round-timer");

      if (badge) badge.textContent = winnerInfo ? "УГАДАЛИ!" : "ВРЕМЯ ВЫШЛО";
      if (countryPill && state.currentCountry) countryPill.textContent = state.currentCountry.name;
      renderLetterTiles();

      if (countdownEl) countdownEl.textContent = String(state.nextRoundCountdown);

      if (winnerInfo && winnerCard && emptySlot) {
        emptySlot.classList.add("hidden");
        winnerCard.classList.remove("hidden");
        document.getElementById("winner-name").textContent = winnerInfo.name;
        document.getElementById("winner-points").textContent = `+${winnerInfo.points} очков`;
        document.getElementById("winner-avatar").src = winnerInfo.avatar || getAvatarUrl(winnerInfo.name);
        launchConfetti();
      } else if (emptySlot && winnerCard) {
        winnerCard.classList.add("hidden");
        emptySlot.classList.remove("hidden");
      }

      state.intermissionTimer = setInterval(() => {
        state.nextRoundCountdown -= 1;
        const el = document.getElementById("next-round-timer");
        if (el) el.textContent = String(Math.max(0, state.nextRoundCountdown));
        if (state.nextRoundCountdown <= 0) {
          clearInterval(state.intermissionTimer);
          startNewRound();
        }
      }, 1000);
    }

    function startNewRound() {
      clearInterval(state.mainTimer);
      clearInterval(state.intermissionTimer);

      state.round += 1;
      state.attempts = 0;
      state.timeLeft = state.roundDuration;
      state.phase = "PLAYING";
      state.currentCountry = pickNextCountry();
      state.revealedIndices = new Set([0]);

      const roundEl = document.getElementById("round-display");
      const attemptsEl = document.getElementById("attempts-display");
      const timerEl = document.getElementById("timer-display");
      const badgeEl = document.getElementById("status-badge");
      const pillEl = document.getElementById("country-pill");
      const flagImg = document.getElementById("flag-image");
      const flagWrapper = document.getElementById("flag-wrapper");
      const emptySlot = document.getElementById("winner-empty");
      const winnerCard = document.getElementById("winner-card");

      if (roundEl) roundEl.textContent = String(state.round);
      if (attemptsEl) attemptsEl.textContent = "0";
      if (timerEl) {
        timerEl.textContent = formatTime(state.timeLeft);
        timerEl.classList.remove("timer-urgent");
      }
      if (badgeEl) badgeEl.textContent = "ИДЁТ РАУНД";
      if (pillEl) pillEl.textContent = "? ? ?";
      if (emptySlot && winnerCard) {
        winnerCard.classList.add("hidden");
        emptySlot.classList.remove("hidden");
      }

      if (flagImg) {
        flagImg.classList.remove("flag-animate");
        void flagImg.offsetWidth;
        applyFlagToElement(flagImg, state.currentCountry);
        flagImg.classList.add("flag-animate");
      }
      if (flagWrapper) {
        flagWrapper.classList.remove("flag-animate");
        void flagWrapper.offsetWidth;
        flagWrapper.classList.add("flag-animate");
      }

      renderLetterTiles();
      sound.newRound();

      state.mainTimer = setInterval(() => {
        if (state.phase !== "PLAYING") return;
        state.timeLeft -= 1;

        const tEl = document.getElementById("timer-display");
        if (tEl) {
          tEl.textContent = formatTime(Math.max(0, state.timeLeft));
          if (state.timeLeft <= 10 && state.timeLeft > 0) {
            tEl.classList.add("timer-urgent");
          } else {
            tEl.classList.remove("timer-urgent");
          }
        }

        if (state.timeLeft > 0 && state.timeLeft <= 10) {
          sound.tick();
        }

        if (state.timeLeft > 0 && state.timeLeft % 30 === 0) {
          revealRandomHintLetter();
        }

        if (state.timeLeft <= 0) {
          sound.timeout();
          startIntermission(null);
        }
      }, 1000);
    }

    function processIncomingChat(user, comment, avatar, msgId = "") {
      const cleanComment = String(comment || "").trim();
      if (!cleanComment) return;

      const playerName = String(user || "Зритель").trim() || "Зритель";
      const dedupKey = msgId ? String(msgId) : `${playerName.toLowerCase()}::${cleanComment}::${Math.floor(Date.now() / 1500)}`;
      if (state.seenChatIds.has(dedupKey)) return;
      state.seenChatIds.add(dedupKey);
      if (state.seenChatIds.size > 400) {
        const firstKey = state.seenChatIds.values().next().value;
        state.seenChatIds.delete(firstKey);
      }

      const playerAvatar = avatar || getAvatarUrl(playerName);
      state.activeUsers.add(playerName.toLowerCase());

      let wonThisMsg = false;

      if (state.phase === "PLAYING") {
        state.attempts += 1;
        const attemptsEl = document.getElementById("attempts-display");
        if (attemptsEl) attemptsEl.textContent = String(state.attempts);

        if (isCountryGuess(cleanComment, state.currentCountry)) {
          wonThisMsg = true;
          const speedBonus = Math.max(25, Math.round((state.timeLeft / state.roundDuration) * 100));
          const existing = state.players.get(playerName.toLowerCase()) || {
            name: playerName,
            score: 0,
            avatar: playerAvatar
          };
          existing.name = playerName;
          existing.avatar = playerAvatar;
          existing.score += speedBonus;
          state.players.set(playerName.toLowerCase(), existing);

          renderLeaderboard();
          sound.win();
          startIntermission({
            name: playerName,
            points: speedBonus,
            avatar: playerAvatar
          });
        }
      }

      appendChatMessage(playerName, cleanComment, playerAvatar, wonThisMsg);
      renderLeaderboard();
    }

    function connectBroadcastBridge() {
      if (typeof BroadcastChannel === "undefined") return;
      try {
        if (state.broadcastChannel) state.broadcastChannel.close();
        const ch = new BroadcastChannel("fortixzp_flag_chat");
        state.broadcastChannel = ch;
        ch.onmessage = (event) => {
          const payload = event.data;
          if (!payload) return;
          if (payload.type === "tiktok-chat" && payload.comment) {
            processIncomingChat(payload.nickname || payload.uniqueId || payload.user, payload.comment, payload.avatar);
          } else if (typeof payload === "string" && payload.trim()) {
            processIncomingChat("Зритель", payload.trim());
          }
        };
      } catch (e) {}
    }

    function connectServerWebSocket(targetUser, targetRoomId) {
      try {
        if (state.wsReconnectTimer) {
          clearTimeout(state.wsReconnectTimer);
          state.wsReconnectTimer = null;
        }
        if (state.ws) {
          try {
            state.ws.onclose = null;
            state.ws.close();
          } catch (e) {}
        }
        const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
        const qs = new URLSearchParams({ user: targetUser });
        if (targetRoomId) qs.set("room", targetRoomId);
        const ws = new WebSocket(`${proto}//${window.location.host}/?${qs.toString()}`);
        state.ws = ws;

        ws.onmessage = (event) => {
          try {
            const msg = JSON.parse(event.data);
            if (!msg || typeof msg !== "object") return;

            const candidateData = msg.data && typeof msg.data === "object" ? msg.data : msg;
            const comment =
              candidateData.comment ||
              candidateData.message ||
              candidateData.text ||
              msg.comment ||
              msg.message ||
              msg.text ||
              "";

            if (!comment || msg.event === "system") return;

            const userName =
              candidateData.nickname ||
              candidateData.uniqueId ||
              candidateData.user?.nickname ||
              candidateData.user?.uniqueId ||
              msg.nickname ||
              msg.uniqueId ||
              msg.user ||
              "Зритель";

            const avatarUrl =
              candidateData.profilePictureUrl ||
              candidateData.avatar ||
              candidateData.user?.profilePictureUrl ||
              msg.avatar ||
              "";

            const eventId = candidateData.msgId || candidateData.id || msg.id || "";
            processIncomingChat(userName, comment, avatarUrl, eventId);
          } catch (e) {}
        };

        ws.onclose = () => {
          state.wsReconnectTimer = setTimeout(() => {
            connectServerWebSocket(targetUser, targetRoomId);
          }, 3000);
        };
      } catch (e) {}
    }

    function connectSocketIO(sioUrl, options = {}) {
      if (typeof io === "undefined") return;
      try {
        if (state.socketIo) {
          try { state.socketIo.disconnect(); } catch (e) {}
        }
        const targetUser = options.username || DEFAULT_USER;
        const socket = io(sioUrl, {
          transports: ["websocket", "polling"],
          query: options.query || undefined,
          reconnection: true,
          reconnectionDelay: 2000
        });
        state.socketIo = socket;

        const handleChatEvent = (d) => {
          if (!d) return;
          const comment = d.comment || d.message || d.text || "";
          if (!comment) return;
          processIncomingChat(
            d.nickname || d.uniqueId || d.user?.nickname || d.user?.uniqueId,
            comment,
            d.profilePictureUrl || d.user?.profilePictureUrl
          );
        };

        socket.on("connect", () => {
          socket.emit("setUniqueId", targetUser, {
            token: options.token || undefined,
            sessionId: options.token || undefined
          });
          socket.emit("join", {
            uniqueId: targetUser,
            username: targetUser,
            token: options.token || undefined
          });
          if (options.token) {
            socket.emit("auth", options.token);
            socket.emit("token", options.token);
          }
        });

        socket.on("chat", handleChatEvent);
        socket.on("chatMessage", handleChatEvent);
        socket.on("tiktokMessage", (payload) => {
          if (!payload) return;
          if (payload.event === "chat") handleChatEvent(payload.data);
          else if (payload.comment || payload.message || payload.text) handleChatEvent(payload);
        });
      } catch (e) {}
    }

    function launchConfetti() {
      const canvas = document.getElementById("confetti-canvas");
      const stage = document.getElementById("stream-stage");
      if (!canvas || !stage) return;

      canvas.width = stage.clientWidth;
      canvas.height = stage.clientHeight;
      const ctx = canvas.getContext("2d");

      const colors = ["#ff9ce3", "#fface7", "#ffffff", "#ffd166", "#06d6a0"];
      const particles = Array.from({ length: 65 }, () => ({
        x: canvas.width / 2 + (Math.random() - 0.5) * 140,
        y: canvas.height * 0.38,
        vx: (Math.random() - 0.5) * 10,
        vy: -Math.random() * 9 - 3,
        size: Math.random() * 6 + 4,
        color: colors[Math.floor(Math.random() * colors.length)],
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.25
      }));

      let frame = 0;
      function draw() {
        frame += 1;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        particles.forEach((p) => {
          p.x += p.vx;
          p.y += p.vy;
          p.vy += 0.28;
          p.rot += p.vRot;

          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.65);
          ctx.restore();
        });
        if (frame < 75) {
          requestAnimationFrame(draw);
        } else {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
        }
      }
      draw();
    }

    function syncRecentChatFromServer() {
      fetch(`/api/recent-chat?since=${state.lastChatSyncTs}`, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (!data || !data.ok) return;
          if (typeof data.now === "number" && data.now > state.lastChatSyncTs) {
            state.lastChatSyncTs = data.now;
          }
          if (Array.isArray(data.messages)) {
            data.messages.forEach((m) => {
              if (m && typeof m.ts === "number" && m.ts > state.lastChatSyncTs) {
                state.lastChatSyncTs = m.ts;
              }
              processIncomingChat(
                m.nickname || m.uniqueId || "Зритель",
                m.comment,
                m.profilePictureUrl || "",
                m.ts ? `${m.ts}::${m.nickname || ""}::${m.comment || ""}` : ""
              );
            });
          }
        })
        .catch(() => {});
    }

    window.addEventListener("load", () => {
      const params = new URLSearchParams(window.location.search);

      const customTime = parseInt(params.get("time"), 10);
      if (customTime && customTime >= 15 && customTime <= 600) {
        state.roundDuration = customTime;
      }

      renderLeaderboard();
      startNewRound();
      connectBroadcastBridge();

      document.addEventListener("pointerdown", () => sound.init(), { once: true });

      window.addEventListener("message", (event) => {
        const payload = event.data;
        if (!payload) return;
        if (payload.type === "tiktok-chat" && payload.comment) {
          processIncomingChat(payload.nickname || payload.uniqueId || payload.user, payload.comment, payload.avatar);
        } else if (payload.event === "chat" && payload.data) {
          const d = payload.data;
          const comment = d.comment || d.message || d.text;
          if (comment) {
            processIncomingChat(d.nickname || d.uniqueId || d.user?.nickname, comment, d.profilePictureUrl || d.user?.profilePictureUrl);
          }
        }
      });

      const sioHost = params.get("sio") || "https://tiktok-chat-reader.zerody.one";
      const bridgeUser = (params.get("username") || params.get("user") || DEFAULT_USER).replace(/^@/, "").trim();
      const bridgeToken = (params.get("token") || DEFAULT_TOKEN).trim();
      const roomIdParam = (params.get("room") || DEFAULT_ROOM_ID).trim();

      if (bridgeUser) {
        connectServerWebSocket(bridgeUser, roomIdParam);
        syncRecentChatFromServer();
        connectSocketIO(sioHost, {
          username: bridgeUser,
          token: bridgeToken,
          query: {
            username: bridgeUser,
            roomId: roomIdParam,
            ...(bridgeToken ? { token: bridgeToken } : {})
          }
        });

        setInterval(() => {
          if (!state.ws || state.ws.readyState !== WebSocket.OPEN) {
            connectServerWebSocket(bridgeUser, roomIdParam);
          }
          syncRecentChatFromServer();
          fetch("/health", { cache: "no-store" }).catch(() => {});
        }, 4000);
      }
    });
  </script>
</body>
</html>
