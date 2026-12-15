<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Угадай страну — TikTok Live Оверлей</title>
  <script src="https://cdn.tailwindcss.com"></script>
  <script src="https://cdn.socket.io/4.7.5/socket.io.min.js"></script>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Montserrat:wght@700;800;900&family=Inter:wght@500;600;700;800&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg-dark: #250820;
      --bg-card: rgba(45, 11, 39, 0.78);
      --pink-neon: #ff9ce3;
      --pink-bright: #ffb3ea;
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
      0% { transform: scale(0.82) translateY(8px); opacity: 0; }
      70% { transform: scale(1.03) translateY(0); opacity: 1; }
      100% { transform: scale(1) translateY(0); opacity: 1; }
    }

    .flag-animate {
      animation: flagPopIn 0.45s cubic-bezier(0.22, 1, 0.36, 1) forwards;
    }

    .letter-tile {
      background: linear-gradient(180deg, #fface7 0%, #f58ad5 100%);
      color: #26051f;
      font-family: 'Montserrat', sans-serif;
      font-weight: 900;
      border-radius: 50%;
      box-shadow: 0 3px 0 #b84d98, 0 5px 12px rgba(0, 0, 0, 0.35);
      transition: transform 0.35s cubic-bezier(0.34, 1.56, 0.64, 1), background 0.3s ease;
      display: flex;
      align-items: center;
      justify-content: center;
      flex: 0 0 auto;
      min-width: 0;
      aspect-ratio: 1 / 1;
      line-height: 1;
    }

    .letter-tile.hidden-letter {
      background: rgba(255, 156, 227, 0.22);
      border: 1.5px solid rgba(255, 156, 227, 0.45);
      color: rgba(255, 156, 227, 0.5);
      box-shadow: 0 3px 0 rgba(184, 77, 152, 0.25);
    }

    .letter-tile.reveal-flip {
      animation: tileFlip 0.5s cubic-bezier(0.34, 1.56, 0.64, 1) forwards;
    }

    @keyframes tileFlip {
      0% { transform: rotateX(90deg) scale(0.8); }
      100% { transform: rotateX(0deg) scale(1); }
    }

    @keyframes winnerSlideUp {
      0% { opacity: 0; transform: translateY(14px) scale(0.96); }
      100% { opacity: 1; transform: translateY(0) scale(1); }
    }

    .winner-appear {
      animation: winnerSlideUp 0.4s cubic-bezier(0.22, 1, 0.36, 1) forwards;
    }

    @keyframes urgentPulse {
      0%, 100% { transform: scale(1); color: #ff4d6d; }
      50% { transform: scale(1.12); color: #ffccd5; }
    }

    .timer-urgent {
      animation: urgentPulse 0.6s infinite;
    }

    @keyframes chatMsgIn {
      0% { opacity: 0; transform: translateX(10px); }
      100% { opacity: 1; transform: translateX(0); }
    }

    .chat-item {
      animation: chatMsgIn 0.25s ease-out forwards;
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
          <div id="winner-crown" class="absolute -top-2 -right-1 text-lg">👑</div>
        </div>
        <div class="flex-1 min-w-0">
          <div id="winner-subtitle" class="text-[10px] font-extrabold uppercase tracking-wider text-[#ff9ce3]">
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
          <span class="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping"></span>
        </div>
        <div id="chat-list" class="flex flex-col gap-1.5 overflow-y-auto no-scrollbar flex-1 justify-end"></div>
      </div>
    </div>
  </div>

  <script>
    const DEFAULT_BRIDGE_USER = "fortixzp";
    const DEFAULT_BRIDGE_TOKEN = "d33a0278fc35b06e8390f12a76f84b41964e722a60573541c13ba95baa45443d";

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
      socketIo: null,
      broadcastChannel: null,
      lastSystemMsg: ""
    };

    function normalizeText(str) {
      return String(str || "")
        .toLowerCase()
        .replace(/ё/g, "е")
        .replace(/[^a-zа-я0-9\s]/g, "")
        .replace(/\s+/g, " ")
        .trim();
    }

    function levenshtein(a, b) {
      if (a === b) return 0;
      if (!a.length) return b.length;
      if (!b.length) return a.length;
      const matrix = Array.from({ length: a.length + 1 }, (_, i) => [i]);
      for (let j = 0; j <= b.length; j++) matrix[0][j] = j;
      for (let i = 1; i <= a.length; i++) {
        for (let j = 1; j <= b.length; j++) {
          const cost = a[i - 1] === b[j - 1] ? 0 : 1;
          matrix[i][j] = Math.min(
            matrix[i - 1][j] + 1,
            matrix[i][j - 1] + 1,
            matrix[i - 1][j - 1] + cost
          );
        }
      }
      return matrix[a.length][b.length];
    }

    function isCorrectGuess(message, country) {
      const clean = normalizeText(message);
      if (!clean || clean.length < 2) return false;

      const targets = [normalizeText(country.name), ...(country.aliases || []).map(normalizeText)];
      for (const target of targets) {
        if (!target) continue;
        if (clean === target) return true;
        const maxDist = target.length <= 4 ? 0 : target.length <= 7 ? 1 : 2;
        if (maxDist > 0 && Math.abs(clean.length - target.length) <= maxDist) {
          if (levenshtein(clean, target) <= maxDist) return true;
        }
      }
      return false;
    }

    function getAvatarUrl(name, providedUrl) {
      if (providedUrl && providedUrl.startsWith("http")) return providedUrl;
      const letter = encodeURIComponent((name || "?").trim().charAt(0).toUpperCase() || "?");
      return `https://placehold.co/100x100/47113d/ff9ce3?text=${letter}`;
    }

    function pickNextCountry() {
      if (state.usedCodes.size >= COUNTRIES.length) {
        state.usedCodes.clear();
      }
      const available = COUNTRIES.filter(c => !state.usedCodes.has(c.code));
      const chosen = available[Math.floor(Math.random() * available.length)];
      state.usedCodes.add(chosen.code);
      return chosen;
    }

    function startNewRound() {
      clearInterval(state.mainTimer);
      clearInterval(state.intermissionTimer);

      state.round += 1;
      state.timeLeft = state.roundDuration;
      state.attempts = 0;
      state.phase = "PLAYING";
      state.currentCountry = pickNextCountry();
      state.revealedIndices.clear();

      document.getElementById("round-display").textContent = state.round;
      document.getElementById("attempts-display").textContent = "0";
      updateTimerUI();

      const statusBadge = document.getElementById("status-badge");
      statusBadge.textContent = "ИДЁТ РАУНД";
      statusBadge.className = "pink-pill text-[11px] font-display font-black uppercase px-3 py-1 rounded-full tracking-wide";

      document.getElementById("country-pill").textContent = "? ? ?";

      const flagImg = document.getElementById("flag-image");
      const flagWrapper = document.getElementById("flag-wrapper");
      flagWrapper.classList.remove("flag-animate");
      void flagWrapper.offsetWidth;
      flagWrapper.classList.add("flag-animate");

      const codeLower = state.currentCountry.code.toLowerCase();
      const codeUpper = state.currentCountry.code.toUpperCase();

      flagImg.onerror = () => {
        flagImg.onerror = () => {
          flagImg.onerror = null;
          const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="213" viewBox="0 0 320 213"><rect width="320" height="213" fill="#270822"/><text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" fill="#ff9ce3" font-family="sans-serif" font-weight="900" font-size="56">${codeUpper}</text></svg>`;
          flagImg.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
        };
        flagImg.src = `https://flagsapi.com/${codeUpper}/flat/64.png`;
      };
      flagImg.src = `https://flagcdn.com/w320/${codeLower}.png`;

      document.getElementById("winner-empty").classList.remove("hidden");
      document.getElementById("winner-card").classList.add("hidden");

      renderLetterTiles(false);
      sound.newRound();

      state.mainTimer = setInterval(() => {
        if (state.phase !== "PLAYING") return;
        state.timeLeft -= 1;
        updateTimerUI();

        const elapsed = state.roundDuration - state.timeLeft;
        const lettersOnly = state.currentCountry.name.replace(/\s/g, "");
        if (lettersOnly.length > 3) {
          if (elapsed === Math.floor(state.roundDuration * 0.45)) revealRandomLetter();
          if (elapsed === Math.floor(state.roundDuration * 0.72)) revealRandomLetter();
        }

        if (state.timeLeft <= 10 && state.timeLeft > 0) {
          sound.tick();
        }

        if (state.timeLeft <= 0) {
          handleRoundEnd(null);
        }
      }, 1000);
    }

    function updateTimerUI() {
      const timerEl = document.getElementById("timer-display");
      const mins = Math.floor(state.timeLeft / 60);
      const secs = state.timeLeft % 60;
      timerEl.textContent = `${mins}:${secs < 10 ? "0" : ""}${secs}`;

      if (state.timeLeft <= 10 && state.phase === "PLAYING") {
        timerEl.classList.add("timer-urgent");
      } else {
        timerEl.classList.remove("timer-urgent");
      }
    }

    function revealRandomLetter() {
      const chars = state.currentCountry.name.split("");
      const candidates = [];
      chars.forEach((ch, idx) => {
        if (ch !== " " && !state.revealedIndices.has(idx)) {
          candidates.push(idx);
        }
      });
      if (candidates.length <= 1) return;
      const pick = candidates[Math.floor(Math.random() * candidates.length)];
      state.revealedIndices.add(pick);
      renderLetterTiles(false, pick);
      sound.letterHint();
    }

    function renderLetterTiles(revealAll = false, justRevealedIdx = -1) {
      const container = document.getElementById("letters-container");
      container.innerHTML = "";

      const fullWord = state.currentCountry.name;
      const words = fullWord.split(" ");
      const longestWordLen = Math.max(...words.map(w => w.length));

      const stageWidth = document.getElementById("stream-stage")?.clientWidth || 360;
      const availableWidth = Math.max(240, (container.clientWidth || (stageWidth - 36)) - 8);
      const gapPx = longestWordLen >= 12 ? 3 : longestWordLen >= 9 ? 4 : 6;
      const maxTileWidth = Math.floor((availableWidth - gapPx * (longestWordLen - 1)) / longestWordLen);

      const tileWidth = Math.max(16, Math.min(34, maxTileWidth));
      const tileHeight = tileWidth;
      const fontSize = Math.max(10, Math.min(17, Math.floor(tileWidth * 0.52)));
      const tileStyle = `width:${tileWidth}px;height:${tileHeight}px;font-size:${fontSize}px;border-radius:50%;`;

      let globalIdx = 0;
      words.forEach((wordPart, wIdx) => {
        const row = document.createElement("div");
        row.className = "flex items-center justify-center w-full max-w-full overflow-hidden";
        row.style.gap = `${gapPx}px`;

        wordPart.split("").forEach((char) => {
          const currentIdx = globalIdx;
          const isShown = revealAll || state.revealedIndices.has(currentIdx);
          const tile = document.createElement("div");
          tile.className = `letter-tile ${isShown ? "" : "hidden-letter"}`;
          tile.setAttribute("style", tileStyle);

          if (revealAll || currentIdx === justRevealedIdx) {
            tile.classList.add("reveal-flip");
            tile.style.animationDelay = revealAll ? `${currentIdx * 40}ms` : "0ms";
          }
          tile.textContent = isShown ? char : "?";
          row.appendChild(tile);
          globalIdx += 1;
        });

        container.appendChild(row);
        if (wIdx < words.length - 1) {
          globalIdx += 1;
        }
      });
    }

    function handleRoundEnd(winner) {
      if (state.phase !== "PLAYING") return;
      state.phase = "INTERMISSION";
      clearInterval(state.mainTimer);

      const timerEl = document.getElementById("timer-display");
      timerEl.classList.remove("timer-urgent");

      document.getElementById("country-pill").textContent = state.currentCountry.name;
      renderLetterTiles(true);

      const statusBadge = document.getElementById("status-badge");
      const winnerEmpty = document.getElementById("winner-empty");
      const winnerCard = document.getElementById("winner-card");
      const winnerSubtitle = document.getElementById("winner-subtitle");
      const winnerName = document.getElementById("winner-name");
      const winnerPoints = document.getElementById("winner-points");
      const winnerAvatar = document.getElementById("winner-avatar");
      const winnerCrown = document.getElementById("winner-crown");

      winnerEmpty.classList.add("hidden");
      winnerCard.classList.remove("hidden");

      if (winner) {
        statusBadge.textContent = "УГАДАНО";
        const earned = Math.max(25, Math.min(100, 35 + Math.round((state.timeLeft / state.roundDuration) * 65)));

        const existing = state.players.get(winner.name) || {
          name: winner.name,
          avatar: winner.avatar,
          score: 0
        };
        existing.score += earned;
        if (winner.avatar) existing.avatar = winner.avatar;
        state.players.set(winner.name, existing);

        winnerSubtitle.textContent = "УГАДАЛ ПЕРВЫМ";
        winnerName.textContent = winner.name;
        winnerPoints.textContent = `+${earned} очков`;
        winnerPoints.classList.remove("hidden");
        winnerCrown.classList.remove("hidden");
        winnerAvatar.src = getAvatarUrl(winner.name, existing.avatar);

        renderLeaderboard();
        sound.win();
        launchConfetti();
      } else {
        statusBadge.textContent = "ВРЕМЯ ВЫШЛО";
        winnerSubtitle.textContent = "НИКТО НЕ УГАДАЛ";
        winnerName.textContent = state.currentCountry.name;
        winnerPoints.classList.add("hidden");
        winnerCrown.classList.add("hidden");
        winnerAvatar.src = `https://flagcdn.com/w160/${state.currentCountry.code}.png`;
        sound.timeout();
      }

      state.nextRoundCountdown = 10;
      const nextTimerEl = document.getElementById("next-round-timer");
      nextTimerEl.textContent = state.nextRoundCountdown;

      state.intermissionTimer = setInterval(() => {
        state.nextRoundCountdown -= 1;
        nextTimerEl.textContent = Math.max(0, state.nextRoundCountdown);
        if (state.nextRoundCountdown <= 0) {
          clearInterval(state.intermissionTimer);
          startNewRound();
        }
      }, 1000);
    }

    function processIncomingChat(username, text, avatarUrl) {
      const cleanUser = (username || "Зритель").trim();
      const cleanMsg = (text || "").trim();
      if (!cleanMsg) return;

      state.activeUsers.add(cleanUser);
      document.getElementById("players-count").textContent = Math.max(1, state.activeUsers.size);

      const resolvedAvatar = getAvatarUrl(cleanUser, avatarUrl);
      const isMatch = state.phase === "PLAYING" && isCorrectGuess(cleanMsg, state.currentCountry);

      appendChatMessage(cleanUser, cleanMsg, resolvedAvatar, isMatch);

      if (state.phase === "PLAYING") {
        state.attempts += 1;
        document.getElementById("attempts-display").textContent = state.attempts;

        if (isMatch) {
          handleRoundEnd({ name: cleanUser, avatar: resolvedAvatar });
        }
      }
    }

    function appendChatMessage(username, text, avatarUrl, isWinner) {
      const chatList = document.getElementById("chat-list");
      const row = document.createElement("div");
      row.className = "chat-item flex items-center gap-1.5 text-[11px] leading-tight";

      const img = document.createElement("img");
      img.src = avatarUrl;
      img.alt = "";
      img.className = "w-4 h-4 rounded-full object-cover shrink-0 bg-[#250820]";
      img.onerror = () => {
        img.onerror = null;
        img.src = getAvatarUrl(username);
      };

      const nameSpan = document.createElement("span");
      nameSpan.className = `font-bold shrink-0 max-w-[78px] truncate ${isWinner ? "text-[#ff9ce3]" : "text-rose-300/90"}`;
      nameSpan.textContent = username;

      const msgSpan = document.createElement("span");
      msgSpan.className = `truncate ${isWinner ? "text-emerald-300 font-extrabold" : "text-white/90"}`;
      msgSpan.textContent = text;

      row.appendChild(img);
      row.appendChild(nameSpan);
      row.appendChild(msgSpan);
      chatList.appendChild(row);

      while (chatList.children.length > 6) {
        chatList.removeChild(chatList.firstChild);
      }
    }

    function renderLeaderboard() {
      const list = document.getElementById("leaderboard-list");
      list.innerHTML = "";

      const sorted = Array.from(state.players.values())
        .sort((a, b) => b.score - a.score)
        .slice(0, 3);

      if (sorted.length === 0) {
        const empty = document.createElement("div");
        empty.className = "text-[11px] text-white/40 my-auto text-center";
        empty.textContent = "Пока нет очков";
        list.appendChild(empty);
        return;
      }

      const rankColors = ["text-amber-300", "text-slate-300", "text-amber-600"];

      sorted.forEach((player, idx) => {
        const row = document.createElement("div");
        row.className = "flex items-center justify-between gap-1.5 text-[11px] bg-white/5 rounded-lg px-1.5 py-1";

        const left = document.createElement("div");
        left.className = "flex items-center gap-1.5 min-w-0";

        const rank = document.createElement("span");
        rank.className = `font-display font-black w-3 text-center ${rankColors[idx] || "text-white/70"}`;
        rank.textContent = idx + 1;

        const avatar = document.createElement("img");
        avatar.src = getAvatarUrl(player.name, player.avatar);
        avatar.alt = "";
        avatar.className = "w-4 h-4 rounded-full object-cover shrink-0";

        const name = document.createElement("span");
        name.className = "font-bold text-white truncate";
        name.textContent = player.name;

        left.appendChild(rank);
        left.appendChild(avatar);
        left.appendChild(name);

        const score = document.createElement("span");
        score.className = "font-display font-extrabold text-[#ff9ce3] shrink-0";
        score.textContent = player.score;

        row.appendChild(left);
        row.appendChild(score);
        list.appendChild(row);
      });
    }

    function connectBroadcastBridge() {
      if (typeof BroadcastChannel === "undefined") return;
      try {
        if (state.broadcastChannel) {
          state.broadcastChannel.close();
        }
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

    function connectSocketIO(sioUrl, options = {}) {
      if (state.socketIo) {
        try { state.socketIo.disconnect(); } catch (e) {}
      }

      const targetUser = options.username || DEFAULT_BRIDGE_USER;
      const showStatusOnce = (msg) => {
        if (!msg || state.lastSystemMsg === msg) return;
        state.lastSystemMsg = msg;
        appendChatMessage("Система", msg, getAvatarUrl("S"), false);
      };

      if (typeof io === "undefined") {
        showStatusOnce("Нет библиотеки Socket.IO");
        return;
      }

      try {
        showStatusOnce(`Подключаю чат @${targetUser}...`);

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
          showStatusOnce(`Мост подключён • @${targetUser}`);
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

        socket.on("connect_error", () => {
          showStatusOnce("Ожидание моста чата...");
        });

        socket.on("chat", handleChatEvent);
        socket.on("chatMessage", handleChatEvent);
        socket.on("tiktokMessage", (payload) => {
          if (!payload) return;
          if (payload.event === "chat") {
            handleChatEvent(payload.data);
          } else if (payload.comment || payload.message || payload.text) {
            handleChatEvent(payload);
          }
        });

        socket.onAny((eventName, ...args) => {
          if (!eventName || typeof eventName !== "string") return;
          const lower = eventName.toLowerCase();
          if (lower.includes("chat") || lower.includes("comment") || lower.includes("message")) {
            const first = args[0];
            if (first && typeof first === "object") {
              handleChatEvent(first.data && typeof first.data === "object" ? first.data : first);
            }
          }
        });

        socket.on("tiktokConnected", () => {
          showStatusOnce(`Чат @${targetUser} в эфире!`);
        });

        socket.on("tiktokDisconnected", () => {
          showStatusOnce(`Стрим @${targetUser} не в эфире`);
        });

        socket.on("streamEnd", () => {
          showStatusOnce("Стрим завершён");
        });
      } catch (e) {
        showStatusOnce("Ошибка подключения чата");
      }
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

      let frames = 0;
      function animate() {
        frames += 1;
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
        if (frames < 95) {
          requestAnimationFrame(animate);
        } else {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
        }
      }
      requestAnimationFrame(animate);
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
      const bridgeUser = (params.get("username") || params.get("user") || DEFAULT_BRIDGE_USER).replace(/^@/, "").trim();
      const bridgeToken = (params.get("token") || DEFAULT_BRIDGE_TOKEN).trim();

      connectSocketIO(sioHost, {
        username: bridgeUser,
        token: bridgeToken,
        query: {
          username: bridgeUser,
          ...(bridgeToken ? { token: bridgeToken } : {})
        }
      });
    });
  </script>
</body>
</html>
