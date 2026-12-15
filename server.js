const path = require("path");
const http = require("http");
const express = require("express");
const { WebSocketServer, WebSocket } = require("ws");

const PORT = parseInt(process.env.PORT || "10000", 10);
const DEFAULT_USERNAME = (process.env.TIKTOK_USERNAME || "fortixzp").replace(/^@/, "").trim();
const DEFAULT_ROOM_ID = (process.env.ROOM_ID || "7719534990010157876").trim();
const DEFAULT_API_KEY = (process.env.EULER_API_KEY || process.env.TIKTOK_API_KEY || "").trim();

const app = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ server });

// Активные подключения к комнатам TikTok
const activeRooms = new Map();
// Буфер последних сообщений чата для проверки и синхронизации
const recentChatMessages = [];
// Room ID по умолчанию для текущего запуска
let runtimeDefaultRoomId = DEFAULT_ROOM_ID;
// Отметка времени последней авто-проверки комнаты
let lastRoomCheckTs = 0;
// Метрики для диагностики доставки сообщений и ошибок
const diagnostics = {
  startedAt: Date.now(),
  totalChatEventsReceived: 0,
  totalWsBroadcasts: 0,
  lastChatReceivedAt: null,
  lastChatPreview: null,
  lastError: null,
  lastErrorAt: null,
  autoHealAttempts: 0
};

function recordError(source, err) {
  const message = err?.message || String(err || "Неизвестная ошибка");
  diagnostics.lastError = `[${source}] ${message}`;
  diagnostics.lastErrorAt = Date.now();
  console.error(`❌ ${diagnostics.lastError}`);
}

process.on("uncaughtException", (err) => {
  recordError("uncaughtException", err);
});

process.on("unhandledRejection", (reason) => {
  recordError("unhandledRejection", reason);
});

app.use(express.json({ limit: "5mb" }));
app.use(express.urlencoded({ extended: true }));
app.use((req, res, next) => {
  res.header("Access-Control-Allow-Origin", "*");
  res.header("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.header("Access-Control-Allow-Headers", "Content-Type, Authorization");
  if (req.method === "OPTIONS") {
    return res.sendStatus(204);
  }
  next();
});
app.use(express.static(path.join(__dirname)));

function pushRecentChat(userKey, data) {
  diagnostics.totalChatEventsReceived += 1;
  diagnostics.lastChatReceivedAt = Date.now();
  diagnostics.lastChatPreview = {
    user: userKey,
    nickname: data.nickname || data.uniqueId || "Зритель",
    comment: data.comment || ""
  };

  recentChatMessages.push({
    user: userKey,
    ts: Date.now(),
    ...data
  });
  if (recentChatMessages.length > 50) {
    recentChatMessages.shift();
  }
}

// Рассылка сообщений подключённым клиентам по WebSocket
function broadcastToRoom(roomKey, payload) {
  const raw = JSON.stringify(payload);
  const baseUser = String(roomKey || "").split(":")[0];
  let sentCount = 0;
  wss.clients.forEach((client) => {
    if (client.readyState !== WebSocket.OPEN) return;
    const clientUser = String(client.userKey || client.roomKey || "").split(":")[0];
    if (!clientUser || clientUser === baseUser || client.roomKey === roomKey || !clientUser) {
      try {
        client.send(raw);
        sentCount += 1;
      } catch (e) {
        recordError("ws.send", e);
      }
    }
  });
  if (payload?.event === "chat") {
    diagnostics.totalWsBroadcasts += sentCount;
    console.log(`📡 WS [${roomKey}] -> отправлено клиентам: ${sentCount}`);
  }
}

// Подробный отчёт о состоянии подключения и возможные причины отсутствия чата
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

  if (wss.clients.size === 0) {
    issues.push("Нет активных WebSocket-подключений от оверлея (проверьте, открыт ли index.html с того же хоста).");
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
    defaultUser: DEFAULT_USERNAME,
    runtimeDefaultRoomId,
    wsClients: wss.clients.size,
    bufferSize: recentChatMessages.length,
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
        return { ConnectorClass, WebcastEvent, ControlEvent };
      })
      .catch((err) => {
        tiktokModulePromise = null;
        throw err;
      });
  }
  return tiktokModulePromise;
}

// Автоматический поиск активного Room ID по нику пользователя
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
  const foundRoomId = await resolveRoomIdByUsername(cleanUser);

  if (foundRoomId) {
    const prevRoomId = runtimeDefaultRoomId;
    runtimeDefaultRoomId = foundRoomId;

    const targetKey = `${cleanUser}:${foundRoomId}`;
    const currentActive = activeRooms.get(targetKey);

    if (!currentActive || !currentActive.connected) {
      if (prevRoomId && prevRoomId !== foundRoomId) {
        const oldKey = `${cleanUser}:${prevRoomId}`;
        const oldRoom = activeRooms.get(oldKey);
        if (oldRoom) {
          clearTimeout(oldRoom.retryTimer);
          try { oldRoom.connection?.disconnect(); } catch (e) {}
          activeRooms.delete(oldKey);
        }
        console.log(`🔁 Обнаружен новый Room ID для @${cleanUser}: ${foundRoomId} (был ${prevRoomId})`);
      }
      ensureTikTokListener(cleanUser, foundRoomId);
    }
    return foundRoomId;
  }

  const fallbackRoomId = runtimeDefaultRoomId || DEFAULT_ROOM_ID;
  const fallbackKey = fallbackRoomId ? `${cleanUser}:${fallbackRoomId}` : cleanUser;
  const existing = activeRooms.get(fallbackKey);
  if (fallbackRoomId && (!existing || !existing.connected)) {
    ensureTikTokListener(cleanUser, fallbackRoomId);
  }
  return fallbackRoomId;
}
    });
    const html = await res.text();
    const patterns = [
      /"roomId"\s*:\s*"(\d{10,25})"/,
      /room_id=(\d{10,25})/,
      /"room_id"\s*:\s*"?(\d{10,25})"?/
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
  return "";
}

async function refreshRoomIdAutomatically(username = DEFAULT_USERNAME) {
  const cleanUser = String(username || DEFAULT_USERNAME).replace(/^@/, "").trim().toLowerCase();
  const existingKey = runtimeDefaultRoomId ? `${cleanUser}:${runtimeDefaultRoomId}` : cleanUser;
  const existing = activeRooms.get(existingKey) || activeRooms.get(cleanUser);
  if (existing && existing.connected) {
    return existing.currentRoomId || runtimeDefaultRoomId;
  }

  const foundRoomId = await resolveRoomIdByUsername(cleanUser);
  if (foundRoomId) {
    runtimeDefaultRoomId = foundRoomId;
    ensureTikTokListener(cleanUser, foundRoomId);
    return foundRoomId;
  }

  if (runtimeDefaultRoomId) {
    ensureTikTokListener(cleanUser, runtimeDefaultRoomId);
  }
  return runtimeDefaultRoomId;
}

// Автоматическая попытка восстановления подключения при зависании или ошибке
async function attemptAutoHeal(reason = "diagnostic-check") {
  diagnostics.autoHealAttempts += 1;
  const cleanUser = DEFAULT_USERNAME.toLowerCase();
  const existingKey = runtimeDefaultRoomId ? `${cleanUser}:${runtimeDefaultRoomId}` : cleanUser;
  const existing = activeRooms.get(existingKey) || activeRooms.get(cleanUser);
  const hasRoomId = Boolean(existing?.currentRoomId || runtimeDefaultRoomId || DEFAULT_ROOM_ID);

  if (!existing || !existing.connected || !hasRoomId) {
    for (const [key, room] of activeRooms.entries()) {
      if (key === cleanUser || key.startsWith(`${cleanUser}:`)) {
        clearTimeout(room.retryTimer);
        try { room.connection?.disconnect(); } catch (e) {}
        activeRooms.delete(key);
      }
    }
    await refreshRoomIdAutomatically(cleanUser);
    ensureTikTokListener(cleanUser, runtimeDefaultRoomId || DEFAULT_ROOM_ID);
  }
  return {
    healedAt: Date.now(),
    reason,
    autoHealAttempts: diagnostics.autoHealAttempts
  };
}

function ensureTikTokListener(username, presetRoomId = "") {
  const cleanUser = String(username || DEFAULT_USERNAME).replace(/^@/, "").trim().toLowerCase();
  if (!cleanUser) return;

  const roomKey = presetRoomId ? `${cleanUser}:${presetRoomId}` : cleanUser;
  if (activeRooms.has(roomKey)) {
    return;
  }

  const roomState = {
    connection: null,
    retryTimer: null,
    connected: false,
    currentRoomId: presetRoomId,
    lastError: "Ожидание подключения...",
    connectAttempts: 0,
    lastConnectedAt: null
  };
  activeRooms.set(roomKey, roomState);

  const connect = async () => {
    roomState.connectAttempts += 1;
    let targetRoomId = presetRoomId || runtimeDefaultRoomId || DEFAULT_ROOM_ID;
    if (!targetRoomId) {
      targetRoomId = await resolveRoomIdByUsername(cleanUser);
    }

    if (!targetRoomId) {
      roomState.connected = false;
      roomState.lastError = `Не удалось получить Room ID по @${cleanUser} с сервера`;
      recordError("resolveRoomId", roomState.lastError);
      roomState.retryTimer = setTimeout(connect, 15000);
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
              app_language: "ru-RU",
              device_platform: "web_pc"
            }
          }
        };

        if (DEFAULT_API_KEY) {
          options.apiKey = DEFAULT_API_KEY;
        }

        const tiktokLive = new ConnectorClass(cleanUser, options);
        roomState.connection = tiktokLive;

        tiktokLive
          .connect(targetRoomId)
          .then((connState) => {
            roomState.connected = true;
            roomState.lastError = null;
            roomState.lastConnectedAt = Date.now();
            const resolvedId = connState?.roomId || targetRoomId || "ok";
            console.log(`✅ Успешно подключено к стриму @${cleanUser} (Room ID: ${resolvedId})`);
            broadcastToRoom(roomKey, {
              event: "system",
              message: `Чат @${cleanUser} подключён`
            });
          })
          .catch((err) => {
            roomState.connected = false;
            const msg = err?.message || String(err);
            roomState.lastError = msg;
            recordError("tiktok.connect", msg);
            console.error(`❌ Ошибка подключения к @${cleanUser}:`, msg);
            roomState.retryTimer = setTimeout(connect, 10000);
          });

        tiktokLive.on(WebcastEvent.CHAT || "chat", (data) => {
          const uniqueId = data?.user?.uniqueId || data?.uniqueId || data?.common?.uniqueId || "user";
          const nickname = data?.user?.nickname || data?.nickname || data?.common?.nickname || uniqueId;
          const comment = data?.comment || data?.msgContent || data?.text || "";
          const avatar =
            data?.user?.profilePictureUrl ||
            data?.profilePictureUrl ||
            data?.user?.avatarThumb?.urlList?.[0] ||
            "";

          if (!String(comment).trim()) return;

          console.log(`💬 [${cleanUser}] ${nickname}: ${comment}`);

          const chatData = {
            uniqueId,
            nickname,
            comment: String(comment).trim(),
            profilePictureUrl: avatar
          };
          pushRecentChat(cleanUser, chatData);

          broadcastToRoom(roomKey, {
            event: "chat",
            data: chatData
          });
          if (roomKey !== cleanUser) {
            broadcastToRoom(cleanUser, {
              event: "chat",
              data: chatData
            });
          }
        });

        tiktokLive.on("rawData", (messageType, binary) => {
          if (messageType === "WebcastChatMessage") {
            diagnostics.lastChatReceivedAt = Date.now();
          }
        });

        tiktokLive.on(ControlEvent.DISCONNECTED || "disconnected", () => {
          roomState.connected = false;
          roomState.lastError = "Соединение разорвано TikTok";
          recordError("tiktok.disconnected", roomState.lastError);
          console.log(`⚠️ Соединение с @${cleanUser} прервано. Переподключение через 5 сек...`);
          roomState.retryTimer = setTimeout(connect, 5000);
        });

        tiktokLive.on(ControlEvent.STREAM_END || "streamEnd", () => {
          roomState.connected = false;
          roomState.lastError = "Стрим завершён или недоступен";
          console.log(`⏹️ Стрим @${cleanUser} завершён. Ожидание нового эфира...`);
          roomState.retryTimer = setTimeout(() => {
            refreshRoomIdAutomatically(cleanUser).catch((err) => recordError("streamEnd-refresh", err));
          }, 15000);
        });

        tiktokLive.on(ControlEvent.ERROR || "error", (err) => {
          roomState.lastError = err?.message || String(err);
          recordError("tiktok.error", err);
          console.error(`Ошибка потока @${cleanUser}:`, err?.message || err);
        });
      })
      .catch((loadErr) => {
        roomState.connected = false;
        roomState.lastError = loadErr?.message || String(loadErr);
        recordError("tiktok.module", loadErr);
        console.error("❌ Ошибка инициализации библиотеки:", roomState.lastError);
        roomState.retryTimer = setTimeout(connect, 10000);
      });
  };

  connect();
}

// Обработка WebSocket-соединений от оверлея
wss.on("connection", (ws, req) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
    const targetUser = (url.searchParams.get("user") || DEFAULT_USERNAME).replace(/^@/, "").trim().toLowerCase();
    const requestedRoomId = (url.searchParams.get("room") || "").trim();
    const targetRoomId =
      requestedRoomId ||
      (targetUser === DEFAULT_USERNAME.toLowerCase() ? runtimeDefaultRoomId : "");
    const roomKey = targetRoomId ? `${targetUser}:${targetRoomId}` : targetUser;

    ws.userKey = targetUser;
    ws.roomKey = roomKey;

    const historySlice = recentChatMessages
      .filter((m) => !m.user || m.user === targetUser)
      .slice(-30);

    historySlice.forEach((m) => {
      try {
        ws.send(
          JSON.stringify({
            event: "chat",
            data: {
              uniqueId: m.uniqueId || "user",
              nickname: m.nickname || m.uniqueId || "Зритель",
              comment: m.comment || "",
              profilePictureUrl: m.profilePictureUrl || "",
              msgId: m.ts ? `${m.ts}::${m.nickname || ""}::${m.comment || ""}` : ""
            }
          })
        );
      } catch (e) {
        recordError("ws.history", e);
      }
    });

    ensureTikTokListener(targetUser, targetRoomId);
  } catch (e) {
    recordError("wss.connection", e);
    ws.userKey = DEFAULT_USERNAME.toLowerCase();
    ws.roomKey = DEFAULT_USERNAME.toLowerCase();
  }
});

// Эндпоинт для внешнего моста / тестирования чата
app.post("/api/chat", (req, res) => {
  const body = req.body || {};
  const targetUser = (body.username || body.user || DEFAULT_USERNAME).replace(/^@/, "").trim().toLowerCase();
  const comment = String(body.comment || body.message || body.text || "").trim();
  const nickname = String(body.nickname || body.uniqueId || body.user || "Зритель").trim();
  const avatar = String(body.profilePictureUrl || body.avatar || "").trim();

  if (!comment) {
    return res.status(400).json({ ok: false, error: "Пустое сообщение" });
  }

  const chatData = {
    uniqueId: nickname,
    nickname,
    comment,
    profilePictureUrl: avatar
  };
  pushRecentChat(targetUser, chatData);

  const roomKey =
    targetUser === DEFAULT_USERNAME.toLowerCase() && runtimeDefaultRoomId
      ? `${targetUser}:${runtimeDefaultRoomId}`
      : targetUser;

  broadcastToRoom(roomKey, {
    event: "chat",
    data: chatData
  });

  return res.status(200).json({ ok: true, sentTo: roomKey });
});

app.get("/api/test-chat", (req, res) => {
  const targetUser = (req.query.user || DEFAULT_USERNAME).replace(/^@/, "").trim().toLowerCase();
  const comment = String(req.query.msg || req.query.comment || "Украина").trim();
  const nickname = String(req.query.nick || req.query.user || "ТестЗритель").trim();

  const chatData = {
    uniqueId: nickname,
    nickname,
    comment,
    profilePictureUrl: ""
  };
  pushRecentChat(targetUser, chatData);

  const roomKey =
    targetUser === DEFAULT_USERNAME.toLowerCase() && runtimeDefaultRoomId
      ? `${targetUser}:${runtimeDefaultRoomId}`
      : targetUser;

  broadcastToRoom(roomKey, {
    event: "chat",
    data: chatData
  });

  res.status(200).json({ ok: true, sentTo: roomKey, message: chatData });
});

app.get("/api/recent-chat", (req, res) => {
  const since = parseInt(req.query.since || "0", 10) || 0;
  const userFilter = (req.query.user || "").replace(/^@/, "").trim().toLowerCase();
  const messages = recentChatMessages.filter((m) => {
    if (since && m.ts <= since) return false;
    if (userFilter && m.user && m.user !== userFilter) return false;
    return true;
  });
  res.status(200).json({ ok: true, now: Date.now(), messages });
});

app.get("/api/diagnostics", async (req, res) => {
  if (req.query.heal === "1") {
    await attemptAutoHeal("manual-diagnostics");
  }
  res.status(200).json(buildDiagnosticsReport());
});

app.get("/health", (req, res) => {
  const now = Date.now();
  if (now - lastRoomCheckTs > 25000) {
    lastRoomCheckTs = now;
    refreshRoomIdAutomatically(DEFAULT_USERNAME).catch((err) => recordError("health-refresh", err));
  }

  const report = buildDiagnosticsReport();
  res.status(200).json({
    status: "ok",
    healthStatus: report.status,
    defaultUser: DEFAULT_USERNAME,
    runtimeDefaultRoomId,
    clients: wss.clients.size,
    rooms: report.rooms,
    issues: report.issues,
    diagnostics: report.diagnostics
  });
});

app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

server.listen(PORT, () => {
  console.log(`🚀 Сервер запущен на порту ${PORT} (аккаунт по умолчанию: @${DEFAULT_USERNAME})`);
  ensureTikTokListener(DEFAULT_USERNAME, runtimeDefaultRoomId);
  refreshRoomIdAutomatically(DEFAULT_USERNAME).catch((err) => recordError("startup-refresh", err));

  setInterval(() => {
    lastRoomCheckTs = Date.now();
    refreshRoomIdAutomatically(DEFAULT_USERNAME).catch((err) => recordError("interval-refresh", err));
  }, 20000);
});
