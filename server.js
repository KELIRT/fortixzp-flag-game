const path = require("path");
const http = require("http");
const express = require("express");
const { Server } = require("socket.io");

const PORT = parseInt(process.env.PORT || "10000", 10);
const DEFAULT_USERNAME = (process.env.TIKTOK_USERNAME || "fortixzp").replace(/^@/, "").trim();
// Не используем устаревший Room ID по умолчанию, если он явно не передан в Render Environment
const DEFAULT_ROOM_ID = (process.env.ROOM_ID || "").trim();
const DEFAULT_API_KEY = (
  process.env.EULER_API_KEY ||
  process.env.TIKTOK_API_KEY ||
  "euler_TbKZbfJ4Ozi8eKnEPZ3blBstuhbcowU71ObkthVJ4fr"
).trim();
const DEBUG_TOKEN = (process.env.DEBUG_TOKEN || "").trim();

const app = express();
const server = http.createServer(app);

// Инициализация Socket.IO v4 с восстановлением состояния при кратковременном разрыве связи
const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  },
  connectionStateRecovery: {
    maxDisconnectionDuration: 2 * 60 * 1000,
    skipMiddlewares: true
  }
});

app.use(express.json());

// Активные подключения к комнатам TikTok
const activeRooms = new Map();
// Очередь сообщений чата с монотонным уникальным ID (для догрузки при переподключении)
const chatMessageQueue = [];
let nextMessageId = 1;
// Учёт обработанных ID сообщений для защиты от повторного начисления очков
const scoredMessageIds = new Set();
// Room ID по умолчанию для текущего запуска
let runtimeDefaultRoomId = DEFAULT_ROOM_ID;
// Отметка времени последней авто-проверки комнаты
let lastRoomCheckTs = 0;

// Текущее состояние игры Flags Studio для GET /api/game
const gameState = {
  username: DEFAULT_USERNAME,
  roomId: DEFAULT_ROOM_ID,
  round: 1,
  phase: "PLAYING",
  timeLeft: 90,
  attempts: 0,
  countryCode: null,
  countryName: null,
  winner: null,
  leaderboard: [],
  updatedAt: Date.now()
};

// Метрики для диагностики доставки сообщений и ошибок
const diagnostics = {
  startedAt: Date.now(),
  totalChatEventsReceived: 0,
  totalSocketDeliveries: 0,
  lastChatReceivedAt: null,
  lastChatPreview: null,
  lastError: null,
  lastErrorAt: null,
  autoHealAttempts: 0
};

function recordError(source, err) {
  let message = "Неизвестная ошибка";
  if (typeof err === "string") {
    message = err;
  } else if (err?.message) {
    message = err.message;
  } else if (err && typeof err === "object") {
    try {
      message = JSON.stringify(err);
    } catch (e) {
      message = String(err);
    }
  }
  diagnostics.lastError = `[${source}] ${message}`;
  diagnostics.lastErrorAt = Date.now();
  console.error(`❌ ${diagnostics.lastError}`);
}

process.on("uncaughtException", (err) => {
  recordError("uncaughtException", err);
});

process.on("unhandledRejection", (err) => {
  recordError("unhandledRejection", err);
});

function getSocketClientsCount() {
  return io.of("/").sockets.size;
}

// Рассылка события всем подключённым оверлеям или в конкретную комнату стримера через Socket.IO
function broadcastSocketEvent(eventName, dataObj, userRoom = "") {
  const connectedCount = getSocketClientsCount();
  if (userRoom) {
    io.to(`stream:${userRoom}`).to("stream:all").emit(eventName, dataObj);
  } else {
    io.emit(eventName, dataObj);
  }
  if (eventName === "chat" || eventName === "chat.message") {
    diagnostics.totalSocketDeliveries += connectedCount;
  }
}

function pushRecentChat(userKey, data) {
  diagnostics.totalChatEventsReceived += 1;
  diagnostics.lastChatReceivedAt = Date.now();
  diagnostics.lastChatPreview = {
    user: userKey,
    nickname: data.nickname || data.uniqueId || "Зритель",
    comment: data.comment || ""
  };

  const id = nextMessageId;
  nextMessageId += 1;

  const entry = {
    id,
    user: userKey,
    username: data.nickname || data.uniqueId || "Зритель",
    uniqueId: data.uniqueId || "user",
    nickname: data.nickname || data.uniqueId || "Зритель",
    comment: data.comment || "",
    avatar: data.profilePictureUrl || data.avatar || "",
    profilePictureUrl: data.profilePictureUrl || data.avatar || "",
    source: data.source || "tiktok",
    ts: Date.now()
  };

  chatMessageQueue.push(entry);
  if (chatMessageQueue.length > 500) {
    chatMessageQueue.shift();
  }

  broadcastSocketEvent("chat", entry, userKey);
  broadcastSocketEvent("chat.message", entry, userKey);
  broadcastSocketEvent("chatMessage", {
    user: entry.nickname,
    nickname: entry.nickname,
    uniqueId: entry.uniqueId,
    comment: entry.comment,
    text: entry.comment,
    id: entry.id,
    avatar: entry.avatar,
    ts: entry.ts
  }, userKey);
  console.log(`💬 [chat #${id}] @${userKey} -> ${entry.nickname}: ${entry.comment} (Socket.IO клиентов: ${getSocketClientsCount()})`);
  return entry;
}

// Обработчик подключений Socket.IO v4
io.on("connection", (socket) => {
  const rawUser = String(socket.handshake.auth?.user || socket.handshake.query?.user || "")
    .replace(/^@/, "")
    .trim()
    .toLowerCase();

  const roomName = rawUser ? `stream:${rawUser}` : "stream:all";
  socket.join(roomName);
  if (!rawUser) {
    socket.join("stream:all");
  }

  const clientOffset = Number(socket.handshake.auth?.serverOffset || socket.handshake.query?.lastEventId || 0) || 0;
  console.log(`🔗 Socket.IO клиент подключился (${socket.id}) в комнату ${roomName}`);

  socket.emit("connected", {
    ok: true,
    transport: "socket.io",
    recovered: Boolean(socket.recovered),
    socketId: socket.id,
    room: roomName,
    latestMessageId: nextMessageId - 1,
    game: gameState
  });

  // Если встроенное восстановление не сработало, досылаем пропущенные сообщения по clientOffset
  if (!socket.recovered) {
    const missed = chatMessageQueue.filter((m) => {
      if (clientOffset && m.id <= clientOffset) return false;
      if (rawUser && m.user && m.user !== rawUser) return false;
      return true;
    });

    for (const item of missed) {
      socket.emit("chat", item);
      diagnostics.totalSocketDeliveries += 1;
    }
  }

  socket.on("joinStream", (payload = {}, ack) => {
    const target = String(payload.user || "").replace(/^@/, "").trim().toLowerCase();
    for (const r of socket.rooms) {
      if (r.startsWith("stream:")) {
        socket.leave(r);
      }
    }
    const nextRoom = target ? `stream:${target}` : "stream:all";
    socket.join(nextRoom);
    if (typeof ack === "function") {
      ack({ ok: true, room: nextRoom, latestMessageId: nextMessageId - 1 });
    }
  });

  // Приём тестового/клиентского сообщения с подтверждением
  socket.on("chat message", (payload, ack) => {
    const data = typeof payload === "string" ? { comment: payload } : payload || {};
    const targetUser = String(data.user || rawUser || DEFAULT_USERNAME).replace(/^@/, "").trim().toLowerCase();
    const comment = String(data.comment || data.message || "").trim();
    if (!comment) {
      if (typeof ack === "function") ack({ ok: false, error: "Пустое сообщение" });
      return;
    }
    const entry = pushRecentChat(targetUser, {
      uniqueId: data.username || "SocketUser",
      nickname: data.nickname || data.username || "SocketUser",
      comment,
      avatar: data.avatar || "",
      source: "socket.io"
    });
    if (typeof ack === "function") {
      ack({ ok: true, id: entry.id, message: entry });
    }
  });

  socket.on("disconnect", (reason) => {
    console.log(`🔌 Socket.IO клиент отключился (${socket.id}): ${reason}`);
  });
});

function buildDiagnosticsReport() {
  const rooms = {};
  const issues = [];

  activeRooms.forEach((val, key) => {
    rooms[key] = {
      connected: val.connected,
      roomId: val.currentRoomId,
      lastError: val.lastError,
      connectAttempts: val.connectAttempts || 0,
      lastConnectedAt: val.lastConnectedAt || null
    };
    if (!val.connected && val.lastError) {
      issues.push(`Комната ${key} не подключена: ${val.lastError}`);
    }
  });

  const socketClientsCount = getSocketClientsCount();
  if (socketClientsCount === 0) {
    issues.push("Нет активных Socket.IO подключений от оверлея.");
  }

  const secSinceLastChat = diagnostics.lastChatReceivedAt
    ? Math.round((Date.now() - diagnostics.lastChatReceivedAt) / 1000)
    : null;

  if (diagnostics.totalChatEventsReceived === 0) {
    issues.push("Сервер ещё не получил ни одного сообщения чата из TikTok LIVE.");
  } else if (secSinceLastChat !== null && secSinceLastChat > 120) {
    issues.push(`Сообщений из чата не было уже ${secSinceLastChat} сек — возможен обрыв Webcast-потока.`);
  }

  if (diagnostics.lastError) {
    issues.push(`Последняя ошибка: ${diagnostics.lastError}`);
  }

  return {
    status: issues.length === 0 ? "ok" : "warning",
    transport: "socket.io",
    socketClientsCount,
    defaultUser: DEFAULT_USERNAME,
    runtimeDefaultRoomId,
    game: gameState,
    queueSize: chatMessageQueue.length,
    latestMessageId: nextMessageId - 1,
    secSinceLastChat,
    diagnostics,
    rooms,
    issues
  };
}

let tiktokModulePromise = null;

async function getTikTokModule() {
  if (!tiktokModulePromise) {
    tiktokModulePromise = import("tiktok-live-connector")
      .then((mod) => {
        const ConnectorClass =
          mod.TikTokLiveConnection ||
          mod.WebcastPushConnection ||
          mod.default?.TikTokLiveConnection ||
          mod.default?.WebcastPushConnection ||
          mod.default;
        const WebcastEvent = mod.WebcastEvent || mod.default?.WebcastEvent || { CHAT: "chat" };
        const ControlEvent = mod.ControlEvent || mod.default?.ControlEvent || {
          DISCONNECTED: "disconnected",
          STREAM_END: "streamEnd",
          ERROR: "error"
        };
        if (!ConnectorClass) {
          throw new Error("Не удалось найти класс подключения в tiktok-live-connector");
        }
        if (mod.RoomIdRouteConfig) {
          mod.RoomIdRouteConfig.skipFetchRoomIdFromEulerRoute = true;
        } else if (mod.default?.RoomIdRouteConfig) {
          mod.default.RoomIdRouteConfig.skipFetchRoomIdFromEulerRoute = true;
        }
        return { ConnectorClass, WebcastEvent, ControlEvent };
      })
      .catch((err) => {
        tiktokModulePromise = null;
        throw err;
      });
  }
  return tiktokModulePromise;
}

async function resolveRoomIdByUsername(username) {
  const cleanUser = String(username || "").replace(/^@/, "").trim();
  if (!cleanUser) return "";

  const headers = {
    "User-Agent":
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
    "Accept-Language": "ru-RU,ru;q=0.9,en-US;q=0.8,en;q=0.7",
    "Referer": `https://www.tiktok.com/@${encodeURIComponent(cleanUser)}`
  };

  try {
    const res = await fetch(`https://www.tiktok.com/@${encodeURIComponent(cleanUser)}/live`, { headers });
    const html = await res.text();
    // Проверяем, действительно ли стрим идёт прямо сейчас (status === 2), а не просто вшит старый ID
    const offlineMatch = html.match(/"status"\s*:\s*4/);
    if (offlineMatch) {
      return "";
    }
    const patterns = [
      /"roomId"\s*:\s*"(\d{10,25})"/,
      /room_id=(\d{10,25})/,
      /"room_id"\s*:\s*"?(\d{10,25})"?/,
      /liveRoomUserInfo[\s\S]{0,400}?"roomId"\s*:\s*"(\d{10,25})"/
    ];
    for (const re of patterns) {
      const match = html.match(re);
      if (match && match[1]) {
        return match[1];
      }
    }
  } catch (e) {
    recordError("resolveRoomId", e);
  }

  try {
    const apiUrl = `https://webcast.tiktok.com/webcast/room/live_data/?room_id=&unique_id=${encodeURIComponent(cleanUser)}&aid=1988`;
    const apiRes = await fetch(apiUrl, { headers });
    const text = await apiRes.text();
    if (/"status"\s*:\s*4/.test(text)) {
      return "";
    }
    const match = text.match(/"room_id"\s*:\s*"?(\d{10,25})"?/) || text.match(/"roomId"\s*:\s*"(\d{10,25})"/);
    if (match && match[1]) {
      return match[1];
    }
  } catch (e) {
    recordError("resolveRoomId.webcast", e);
  }

  return "";
}

async function refreshRoomIdAutomatically(username = DEFAULT_USERNAME) {
  const cleanUser = String(username || DEFAULT_USERNAME).replace(/^@/, "").trim().toLowerCase();
  if (!cleanUser) return runtimeDefaultRoomId || DEFAULT_ROOM_ID;

  for (const [key, room] of activeRooms.entries()) {
    if (key === cleanUser || key.startsWith(`${cleanUser}:`)) {
      if (room.connected || room.isConnecting) {
        return room.currentRoomId || runtimeDefaultRoomId || DEFAULT_ROOM_ID;
      }
    }
  }

  const foundRoomId = await resolveRoomIdByUsername(cleanUser);

  if (foundRoomId) {
    runtimeDefaultRoomId = foundRoomId;
    gameState.roomId = foundRoomId;
    gameState.updatedAt = Date.now();
    ensureTikTokListener(cleanUser, foundRoomId);
    return foundRoomId;
  }

  const fallbackRoomId = runtimeDefaultRoomId || DEFAULT_ROOM_ID;
  if (fallbackRoomId) {
    ensureTikTokListener(cleanUser, fallbackRoomId);
  }
  return fallbackRoomId;
}

async function attemptAutoHeal(reason = "diagnostic-check") {
  diagnostics.autoHealAttempts += 1;
  const cleanUser = DEFAULT_USERNAME.toLowerCase();

  for (const [, room] of activeRooms.entries()) {
    if (room.connected || room.isConnecting) {
      return {
        healedAt: Date.now(),
        reason,
        skippedBecauseActive: true,
        autoHealAttempts: diagnostics.autoHealAttempts
      };
    }
  }

  await refreshRoomIdAutomatically(cleanUser);
  return {
    healedAt: Date.now(),
    reason,
    autoHealAttempts: diagnostics.autoHealAttempts
  };
}

function ensureTikTokListener(username, presetRoomId = "") {
  const cleanUser = String(username || DEFAULT_USERNAME).replace(/^@/, "").trim().toLowerCase();
  if (!cleanUser) return;

  const roomKey = cleanUser;
  const existing = activeRooms.get(roomKey);
  if (existing && (existing.connected || existing.isConnecting || existing.retryTimer)) {
    if (presetRoomId && !existing.currentRoomId) {
      existing.currentRoomId = presetRoomId;
    }
    return;
  }

  const roomState = {
    connection: null,
    retryTimer: null,
    connected: false,
    isConnecting: false,
    currentRoomId: presetRoomId || runtimeDefaultRoomId || DEFAULT_ROOM_ID || "",
    lastError: "Ожидание подключения...",
    connectAttempts: 0,
    lastConnectedAt: null
  };
  activeRooms.set(roomKey, roomState);

  const scheduleRetry = (delayMs) => {
    clearTimeout(roomState.retryTimer);
    const safeDelay = Math.max(15000, Number(delayMs) || 30000);
    roomState.retryTimer = setTimeout(connect, safeDelay);
  };

  const connect = async () => {
    if (roomState.isConnecting || roomState.connected) {
      return;
    }
    roomState.isConnecting = true;
    roomState.connectAttempts += 1;

    let targetRoomId = roomState.currentRoomId || presetRoomId || runtimeDefaultRoomId || DEFAULT_ROOM_ID;
    if (!targetRoomId) {
      targetRoomId = await resolveRoomIdByUsername(cleanUser);
    }

    if (!targetRoomId) {
      roomState.isConnecting = false;
      roomState.connected = false;
      roomState.currentRoomId = "";
      roomState.lastError = `Эфир @${cleanUser} сейчас не запущен (ожидание стрима...)`;
      console.log(`⏳ ${roomState.lastError}`);
      scheduleRetry(30000);
      return;
    }

    roomState.currentRoomId = targetRoomId;
    console.log(`🔄 Подключаемся к прямому эфиру @${cleanUser} (Room ID: ${targetRoomId})...`);

    getTikTokModule()
      .then(({ ConnectorClass, WebcastEvent, ControlEvent }) => {
        const options = {
          processInitialData: false,
          enableExtendedGiftInfo: false,
          fetchRoomInfoOnConnect: false,
          webConfigOverrides: {
            DEFAULT_HTTP_CLIENT_PARAMS: {
              aid: 1988,
              app_language: "ru-RU",
              device_platform: "web_pc"
            }
          }
        };

        if (DEFAULT_API_KEY) {
          options.apiKey = DEFAULT_API_KEY;
          options.signApiKey = DEFAULT_API_KEY;
        }

        if (roomState.connection) {
          try { roomState.connection.disconnect(); } catch (e) {}
          roomState.connection = null;
        }

        const connection = new ConnectorClass(cleanUser, options);
        roomState.connection = connection;

        connection.on(WebcastEvent.CHAT, (data) => {
          const comment = data?.comment || data?.message || "";
          if (!comment) return;
          console.log(`📩 [TikTok LIVE] @${cleanUser} получил комментарий от ${data?.nickname || data?.uniqueId || "Зритель"}: "${comment}"`);
          pushRecentChat(cleanUser, {
            uniqueId: data?.uniqueId || data?.user?.uniqueId || "user",
            nickname: data?.nickname || data?.user?.nickname || data?.uniqueId || "Зритель",
            comment,
            profilePictureUrl:
              data?.profilePictureUrl ||
              data?.user?.profilePictureUrl ||
              data?.user?.avatarThumb ||
              ""
          });
        });

        connection.on(ControlEvent.DISCONNECTED, () => {
          roomState.isConnecting = false;
          roomState.connected = false;
          roomState.lastError = "Соединение с TikTok LIVE разорвано, переподключаемся...";
          scheduleRetry(20000);
        });

        connection.on(ControlEvent.STREAM_END, () => {
          roomState.isConnecting = false;
          roomState.connected = false;
          roomState.lastError = "Трансляция завершена, ожидаем новый эфир...";
          scheduleRetry(45000);
        });

        connection.on(ControlEvent.ERROR, (err) => {
          roomState.connected = false;
          const errMsg = err?.message || err?.info || String(err || "Ошибка TikTok LIVE");
          roomState.lastError = errMsg;
          recordError("tiktok.error", err);

          if (errMsg.includes("DEVICE_BLOCKED")) {
            roomState.isConnecting = false;
            scheduleRetry(15000);
          }
        });

        connection
          .connect(targetRoomId || undefined)
          .then((state) => {
            roomState.isConnecting = false;
            roomState.connected = true;
            roomState.lastError = null;
            roomState.lastConnectedAt = Date.now();
            if (state?.roomId) {
              roomState.currentRoomId = String(state.roomId);
              runtimeDefaultRoomId = String(state.roomId);
            }
            console.log(`✅ Подключено к TikTok LIVE @${cleanUser} (roomId: ${roomState.currentRoomId})`);
          })
          .catch((err) => {
            roomState.isConnecting = false;
            roomState.connected = false;
            const errMsg = err?.message || String(err || "Не удалось подключиться");
            roomState.lastError = errMsg;
            recordError("tiktok.connect", err);

            // Если TikTok отклонил прямой roomId (400 Bad Request), сбрасываем кэш ID и переподключаемся быстро
            if (errMsg.includes("400") || errMsg.includes("ERR_NON_2XX_3XX_RESPONSE")) {
              roomState.currentRoomId = "";
              runtimeDefaultRoomId = "";
              scheduleRetry(15000);
              return;
            }

            const errStr = JSON.stringify(err || {});
            const retryMatch = errStr.match(/"retryAfter"\s*:\s*(\d+)/);
            const suggestedWait = retryMatch ? Number(retryMatch[1]) + 5000 : 30000;
            scheduleRetry(suggestedWait);
          });
      })
      .catch((err) => {
        roomState.isConnecting = false;
        roomState.connected = false;
        roomState.lastError = err?.message || String(err || "Ошибка загрузки коннектора");
        recordError("tiktok.module", err);
        scheduleRetry(45000);
      });
  };

  connect();
}

app.get("/api/chat/history", (req, res) => {
  const after = parseInt(req.query.after || req.query.since || "0", 10) || 0;
  const userFilter = (req.query.user || req.query.username || "")
    .replace(/^@/, "")
    .trim()
    .toLowerCase();

  const messages = chatMessageQueue.filter((m) => {
    if (after && m.id <= after) return false;
    if (userFilter && m.user && m.user !== userFilter) return false;
    return true;
  });

  const latestMessageId =
    messages.length > 0
      ? Math.max(after, ...messages.map((m) => Number(m.id) || 0))
      : Math.max(after, nextMessageId - 1);

  res.status(200).json({
    ok: true,
    now: Date.now(),
    after,
    latestMessageId,
    messages
  });
});

app.post("/api/game/guess", (req, res) => {
  const body = req.body || {};
  const messageId = String(body.messageId || "").trim();
  const playerName = String(body.playerName || "Зритель").trim() || "Зритель";
  const points = Number(body.points) || 0;
  const round = Number(body.round) || gameState.round;

  if (messageId && scoredMessageIds.has(messageId)) {
    return res.status(200).json({
      ok: true,
      alreadyScored: true,
      game: gameState
    });
  }

  if (messageId) {
    scoredMessageIds.add(messageId);
    if (scoredMessageIds.size > 3000) {
      const first = scoredMessageIds.values().next().value;
      scoredMessageIds.delete(first);
    }
  }

  if (points > 0) {
    gameState.round = round;
    gameState.phase = "REVEAL";
    gameState.winner = { name: playerName, points };
    gameState.updatedAt = Date.now();
    broadcastSocketEvent("game", { game: gameState });
  }

  return res.status(200).json({
    ok: true,
    alreadyScored: false,
    game: gameState
  });
});

app.post("/api/game/next", (req, res) => {
  const body = req.body || {};
  const nextRound = Number(body.round) || Number(gameState.round || 1) + 1;
  gameState.round = nextRound;
  gameState.phase = "PLAYING";
  gameState.winner = null;
  gameState.attempts = 0;
  gameState.updatedAt = Date.now();
  broadcastSocketEvent("game", { action: "next", game: gameState });
  return res.status(200).json({ ok: true, game: gameState });
});

app.post("/api/game/reset", (req, res) => {
  gameState.round = 1;
  gameState.phase = "PLAYING";
  gameState.timeLeft = 90;
  gameState.attempts = 0;
  gameState.winner = null;
  gameState.leaderboard = [];
  gameState.updatedAt = Date.now();
  broadcastSocketEvent("game", { action: "reset", game: gameState });
  return res.status(200).json({ ok: true, game: gameState });
});

app.get("/api/status", (req, res) => {
  const requestedUser = (req.query.user || req.query.username || gameState.username || DEFAULT_USERNAME)
    .replace(/^@/, "")
    .trim()
    .toLowerCase();

  const roomsList = [];
  activeRooms.forEach((val, key) => {
    roomsList.push({
      key,
      connected: Boolean(val.connected),
      roomId: val.currentRoomId || "",
      lastError: val.lastError || null,
      connectAttempts: val.connectAttempts || 0,
      lastConnectedAt: val.lastConnectedAt || null
    });
  });

  const activeForUser = roomsList.find(
    (r) => r.key === requestedUser || r.key.startsWith(`${requestedUser}:`)
  );

  res.status(200).json({
    ok: true,
    transport: "socket.io",
    socketClientsCount: getSocketClientsCount(),
    username: requestedUser,
    roomId: activeForUser?.roomId || runtimeDefaultRoomId || "",
    connected: Boolean(activeForUser?.connected),
    lastError: activeForUser?.lastError || null,
    latestMessageId: nextMessageId - 1,
    queueSize: chatMessageQueue.length,
    secSinceLastChat: diagnostics.lastChatReceivedAt
      ? Math.round((Date.now() - diagnostics.lastChatReceivedAt) / 1000)
      : null,
    rooms: roomsList
  });
});

app.get("/api/game", (req, res) => {
  res.status(200).json({
    ok: true,
    game: gameState
  });
});

app.post("/api/game", (req, res) => {
  const body = req.body || {};
  if (typeof body.username === "string" && body.username.trim()) {
    gameState.username = body.username.replace(/^@/, "").trim().toLowerCase();
  }
  if (typeof body.roomId === "string") {
    gameState.roomId = body.roomId.trim();
  }
  if (typeof body.round === "number") gameState.round = body.round;
  if (typeof body.phase === "string") gameState.phase = body.phase;
  if (typeof body.timeLeft === "number") gameState.timeLeft = body.timeLeft;
  if (typeof body.attempts === "number") gameState.attempts = body.attempts;
  if ("countryCode" in body) gameState.countryCode = body.countryCode || null;
  if ("countryName" in body) gameState.countryName = body.countryName || null;
  if ("winner" in body) gameState.winner = body.winner || null;
  if (Array.isArray(body.leaderboard)) {
    gameState.leaderboard = body.leaderboard.slice(0, 20);
  }
  gameState.updatedAt = Date.now();

  res.status(200).json({
    ok: true,
    game: gameState
  });
});

app.post("/api/connect", async (req, res) => {
  const body = req.body || {};
  const rawUser = String(body.username || body.user || gameState.username || DEFAULT_USERNAME)
    .replace(/^@/, "")
    .trim()
    .toLowerCase();

  if (!rawUser) {
    return res.status(400).json({ ok: false, error: "Не указан username TikTok-аккаунта" });
  }

  try {
    gameState.username = rawUser;
    gameState.updatedAt = Date.now();

    const existing = activeRooms.get(rawUser);
    if (existing && (existing.connected || existing.isConnecting)) {
      return res.status(200).json({
        ok: true,
        username: rawUser,
        roomId: existing.currentRoomId || runtimeDefaultRoomId || "",
        status: existing.connected ? "connected" : "connecting"
      });
    }

    if (existing) {
      clearTimeout(existing.retryTimer);
      try { existing.connection?.disconnect(); } catch (e) {}
      activeRooms.delete(rawUser);
    }

    const resolvedRoomId = await resolveRoomIdByUsername(rawUser);
    if (resolvedRoomId) {
      runtimeDefaultRoomId = resolvedRoomId;
      gameState.roomId = resolvedRoomId;
    }

    ensureTikTokListener(rawUser, resolvedRoomId || "");

    return res.status(200).json({
      ok: true,
      username: rawUser,
      roomId: resolvedRoomId || "",
      status: resolvedRoomId ? "connecting" : "waiting-for-live"
    });
  } catch (err) {
    recordError("api.connect", err);
    return res.status(500).json({ ok: false, error: err?.message || "Ошибка подключения аккаунта" });
  }
});

app.post("/api/chat", (req, res) => {
  const body = req.body || {};
  const targetUser = (body.username || body.user || DEFAULT_USERNAME).replace(/^@/, "").trim().toLowerCase();
  const comment = String(body.comment || body.message || body.text || "").trim();
  const nickname = String(body.nickname || body.uniqueId || body.user || "Зритель").trim();
  const avatar = String(body.profilePictureUrl || body.avatar || "").trim();

  if (!comment) {
    return res.status(400).json({ ok: false, error: "Пустое сообщение" });
  }

  const queued = pushRecentChat(targetUser, {
    uniqueId: nickname,
    nickname,
    comment,
    profilePictureUrl: avatar
  });

  return res.status(200).json({ ok: true, id: queued.id, message: queued });
});

app.post("/api/debug/push", (req, res) => {
  if (DEBUG_TOKEN) {
    const headerToken = String(req.headers["x-debug-token"] || "").trim();
    if (headerToken !== DEBUG_TOKEN) {
      return res.status(401).json({ ok: false, error: "Неверный x-debug-token" });
    }
  }

  const body = req.body || {};
  const username = String(body.username || "TEST_USER").trim() || "TEST_USER";
  const comment = String(body.comment || "Украина").trim() || "Украина";
  const targetUser = (body.user || DEFAULT_USERNAME).replace(/^@/, "").trim().toLowerCase();

  const queued = pushRecentChat(targetUser, {
    uniqueId: username,
    nickname: username,
    comment,
    avatar: String(body.avatar || "").trim(),
    source: "debug"
  });

  return res.status(200).json({
    success: true,
    ok: true,
    id: queued.id,
    socketClients: getSocketClientsCount(),
    message: queued
  });
});

app.get("/api/test-chat", (req, res) => {
  const targetUser = (req.query.user || DEFAULT_USERNAME).replace(/^@/, "").trim().toLowerCase();
  const comment = String(req.query.msg || req.query.comment || "Украина").trim();
  const nickname = String(req.query.nick || req.query.user || "ТестЗритель").trim();

  const queued = pushRecentChat(targetUser, {
    uniqueId: nickname,
    nickname,
    comment,
    profilePictureUrl: ""
  });

  res.status(200).json({ ok: true, id: queued.id, message: queued });
});

app.get("/api/recent-chat", (req, res) => {
  const since = parseInt(req.query.since || "0", 10) || 0;
  const after = parseInt(req.query.after || "0", 10) || 0;
  const userFilter = (req.query.user || "").replace(/^@/, "").trim().toLowerCase();
  const messages = chatMessageQueue.filter((m) => {
    if (after && m.id <= after) return false;
    if (since && m.ts <= since) return false;
    if (userFilter && m.user && m.user !== userFilter) return false;
    return true;
  });
  res.status(200).json({ ok: true, now: Date.now(), lastId: nextMessageId - 1, messages });
});

app.get("/api/diagnostics", async (req, res) => {
  if (req.query.heal === "1") {
    await attemptAutoHeal("manual-diagnostics");
  }
  res.status(200).json(buildDiagnosticsReport());
});

app.get("/health", (req, res) => {
  const now = Date.now();
  if (now - lastRoomCheckTs > 60000) {
    lastRoomCheckTs = now;
    refreshRoomIdAutomatically(DEFAULT_USERNAME).catch((err) => recordError("health-refresh", err));
  }

  const report = buildDiagnosticsReport();
  res.status(200).json({
    status: "ok",
    transport: "socket.io",
    healthStatus: report.status,
    socketClients: getSocketClientsCount(),
    totalChatMessages: diagnostics.totalChatEventsReceived,
    defaultUser: DEFAULT_USERNAME,
    runtimeDefaultRoomId,
    latestMessageId: nextMessageId - 1,
    rooms: report.rooms,
    issues: report.issues,
    diagnostics: report.diagnostics
  });
});

app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

server.listen(PORT, () => {
  console.log(`🚀 Сервер запущен на порту ${PORT} (Socket.IO v4, аккаунт: @${DEFAULT_USERNAME}, EulerKey: ${DEFAULT_API_KEY ? "активен" : "нет"})`);
  ensureTikTokListener(DEFAULT_USERNAME, runtimeDefaultRoomId);

  setInterval(() => {
    lastRoomCheckTs = Date.now();
    refreshRoomIdAutomatically(DEFAULT_USERNAME).catch((err) => recordError("interval-refresh", err));
  }, 60000);
});
