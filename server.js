const path = require("path");
const http = require("http");
const express = require("express");
const { Server } = require("socket.io");

const PORT = parseInt(process.env.PORT || "10000", 10);
const DEFAULT_USERNAME = (process.env.TIKTOK_USERNAME || "fortixzp")
  .replace(/^@/, "")
  .trim()
  .toLowerCase();
const DEFAULT_API_KEY = (
  process.env.EULER_API_KEY ||
  process.env.TIKTOK_API_KEY ||
  "euler_TbKZbfJ4Ozi8eKnEPZ3blBstuhbcowU71ObkthVJ4fr"
).trim();

const app = express();
const server = http.createServer(app);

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

const chatHistory = [];
let nextMsgId = 1;
let currentRoomId = "";
let isConnecting = false;
let isConnected = false;
let lastError = null;
let retryTimer = null;
let connectorInstance = null;
let tiktokModulePromise = null;

function broadcastChat(entry) {
  const targetRoom = `stream:${entry.user}`;
  io.to(targetRoom).to("stream:all").emit("chat", entry);
  io.to(targetRoom).to("stream:all").emit("chat.message", entry);
  io.to(targetRoom).to("stream:all").emit("chatMessage", {
    id: entry.id,
    user: entry.nickname,
    nickname: entry.nickname,
    uniqueId: entry.uniqueId,
    comment: entry.comment,
    text: entry.comment,
    avatar: entry.avatar,
    ts: entry.ts
  });
}

function recordChat(userKey, raw = {}) {
  const cleanUser = String(userKey || DEFAULT_USERNAME)
    .replace(/^@/, "")
    .trim()
    .toLowerCase();
  const comment = String(raw.comment || "").trim();
  if (!comment) return null;

  const entry = {
    id: nextMsgId++,
    user: cleanUser,
    username: raw.nickname || raw.uniqueId || "Зритель",
    uniqueId: raw.uniqueId || "viewer",
    nickname: raw.nickname || raw.uniqueId || "Зритель",
    comment,
    avatar: raw.avatar || "",
    source: raw.source || "tiktok",
    ts: Date.now()
  };

  chatHistory.push(entry);
  if (chatHistory.length > 500) {
    chatHistory.shift();
  }

  broadcastChat(entry);
  console.log(`💬 [#${entry.id}] @${cleanUser} | ${entry.nickname}: ${entry.comment}`);
  return entry;
}

async function loadTikTokConnector() {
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
          throw new Error("Не найден класс подключения tiktok-live-connector");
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

async function findActiveRoomId(username) {
  const cleanUser = String(username || DEFAULT_USERNAME).replace(/^@/, "").trim();
  if (!cleanUser) return "";

  const headers = {
    "User-Agent":
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
    "Accept-Language": "ru-RU,ru;q=0.9,en-US;q=0.8,en;q=0.7",
    Referer: `https://www.tiktok.com/@${encodeURIComponent(cleanUser)}`
  };

  try {
    const res = await fetch(`https://www.tiktok.com/@${encodeURIComponent(cleanUser)}/live`, { headers });
    const html = await res.text();
    if (/"status"\s*:\s*4/.test(html)) {
      return "";
    }
    const patterns = [
      /"roomId"\s*:\s*"(\d{10,25})"/,
      /room_id=(\d{10,25})/,
      /"room_id"\s*:\s*"?(\d{10,25})"?/
    ];
    for (const re of patterns) {
      const m = html.match(re);
      if (m && m[1]) return m[1];
    }
  } catch (err) {
    lastError = `Ошибка поиска эфира: ${err?.message || err}`;
  }

  try {
    const apiUrl = `https://webcast.tiktok.com/webcast/room/live_data/?room_id=&unique_id=${encodeURIComponent(cleanUser)}&aid=1988`;
    const apiRes = await fetch(apiUrl, { headers });
    const text = await apiRes.text();
    if (/"status"\s*:\s*4/.test(text)) {
      return "";
    }
    const m = text.match(/"room_id"\s*:\s*"?(\d{10,25})"?/) || text.match(/"roomId"\s*:\s*"(\d{10,25})"/);
    if (m && m[1]) return m[1];
  } catch (err) {
    lastError = `Ошибка webcast API: ${err?.message || err}`;
  }

  return "";
}

function scheduleReconnect(delayMs = 25000) {
  clearTimeout(retryTimer);
  retryTimer = setTimeout(() => {
    connectToLive(DEFAULT_USERNAME);
  }, Math.max(15000, delayMs));
}

async function connectToLive(username = DEFAULT_USERNAME) {
  if (isConnecting || isConnected) return;
  isConnecting = true;

  const cleanUser = String(username || DEFAULT_USERNAME)
    .replace(/^@/, "")
    .trim()
    .toLowerCase();

  try {
    const freshRoomId = await findActiveRoomId(cleanUser);
    if (!freshRoomId) {
      currentRoomId = "";
      isConnecting = false;
      isConnected = false;
      lastError = `Эфир @${cleanUser} сейчас не в сети`;
      console.log(`⏳ ${lastError}`);
      scheduleReconnect(25000);
      return;
    }

    currentRoomId = freshRoomId;
    console.log(`🔄 Подключаемся к свежему эфиру @${cleanUser} (roomId: ${freshRoomId})...`);

    const { ConnectorClass, WebcastEvent, ControlEvent } = await loadTikTokConnector();

    if (connectorInstance) {
      try {
        connectorInstance.disconnect();
      } catch (_) {}
      connectorInstance = null;
    }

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

    const conn = new ConnectorClass(cleanUser, options);
    connectorInstance = conn;

    conn.on(WebcastEvent.CHAT, (data) => {
      const comment = data?.comment || data?.message || "";
      if (!comment) return;
      recordChat(cleanUser, {
        uniqueId: data?.uniqueId || data?.user?.uniqueId || "viewer",
        nickname: data?.nickname || data?.user?.nickname || data?.uniqueId || "Зритель",
        comment,
        avatar:
          data?.profilePictureUrl ||
          data?.user?.profilePictureUrl ||
          data?.user?.avatarThumb ||
          ""
      });
    });

    conn.on(ControlEvent.DISCONNECTED, () => {
      isConnecting = false;
      isConnected = false;
      lastError = "Соединение разорвано";
      scheduleReconnect(20000);
    });

    conn.on(ControlEvent.STREAM_END, () => {
      isConnecting = false;
      isConnected = false;
      currentRoomId = "";
      lastError = "Стрим завершён";
      scheduleReconnect(30000);
    });

    conn.on(ControlEvent.ERROR, (err) => {
      isConnected = false;
      lastError = err?.message || String(err || "Ошибка подключения");
    });

    const stateInfo = await conn.connect(freshRoomId);
    isConnecting = false;
    isConnected = true;
    lastError = null;
    if (stateInfo?.roomId) {
      currentRoomId = String(stateInfo.roomId);
    }
    console.log(`✅ Подключено к TikTok LIVE @${cleanUser} (roomId: ${currentRoomId})`);
  } catch (err) {
    isConnecting = false;
    isConnected = false;
    currentRoomId = "";
    lastError = err?.message || String(err || "Ошибка подключения");
    console.error(`❌ Ошибка подключения к @${cleanUser}: ${lastError}`);
    scheduleReconnect(25000);
  }
}

io.on("connection", (socket) => {
  const rawUser = String(socket.handshake.auth?.user || socket.handshake.query?.user || DEFAULT_USERNAME)
    .replace(/^@/, "")
    .trim()
    .toLowerCase();
  const roomName = rawUser ? `stream:${rawUser}` : "stream:all";
  socket.join(roomName);
  if (!rawUser) socket.join("stream:all");

  const offset = Number(socket.handshake.auth?.serverOffset || socket.handshake.query?.lastEventId || 0) || 0;
  socket.emit("connected", {
    ok: true,
    socketId: socket.id,
    room: roomName,
    latestMessageId: nextMsgId - 1
  });

  if (!socket.recovered && offset > 0) {
    const missed = chatHistory.filter((m) => m.id > offset && (!rawUser || m.user === rawUser));
    for (const item of missed) {
      socket.emit("chat", item);
    }
  }

  socket.on("joinStream", (payload = {}, ack) => {
    const target = String(payload.user || "").replace(/^@/, "").trim().toLowerCase();
    for (const r of socket.rooms) {
      if (r.startsWith("stream:")) socket.leave(r);
    }
    const nextRoom = target ? `stream:${target}` : "stream:all";
    socket.join(nextRoom);
    if (typeof ack === "function") {
      ack({ ok: true, room: nextRoom, latestMessageId: nextMsgId - 1 });
    }
  });
});

app.get("/api/status", (req, res) => {
  const user = String(req.query.user || DEFAULT_USERNAME)
    .replace(/^@/, "")
    .trim()
    .toLowerCase();
  res.json({
    ok: true,
    username: user,
    roomId: currentRoomId,
    connected: isConnected,
    connecting: isConnecting,
    lastError,
    socketClientsCount: io.of("/").sockets.size,
    latestMessageId: nextMsgId - 1
  });
});

app.get("/api/chat/history", (req, res) => {
  const after = parseInt(req.query.after || "0", 10) || 0;
  const user = String(req.query.user || "")
    .replace(/^@/, "")
    .trim()
    .toLowerCase();
  const messages = chatHistory.filter((m) => {
    if (after && m.id <= after) return false;
    if (user && m.user && m.user !== user) return false;
    return true;
  });
  res.json({
    ok: true,
    after,
    latestMessageId: nextMsgId - 1,
    messages
  });
});

app.post("/api/connect", async (req, res) => {
  const user = String(req.body?.username || req.body?.user || DEFAULT_USERNAME)
    .replace(/^@/, "")
    .trim()
    .toLowerCase();
  if (!isConnected && !isConnecting) {
    connectToLive(user);
  }
  res.json({
    ok: true,
    username: user,
    roomId: currentRoomId,
    connected: isConnected
  });
});

app.post("/api/chat", (req, res) => {
  const body = req.body || {};
  const user = String(body.username || body.user || DEFAULT_USERNAME)
    .replace(/^@/, "")
    .trim()
    .toLowerCase();
  const comment = String(body.comment || body.message || body.text || "").trim();
  const nickname = String(body.nickname || body.uniqueId || "Зритель").trim();
  if (!comment) {
    return res.status(400).json({ ok: false, error: "Пустое сообщение" });
  }
  const entry = recordChat(user, {
    uniqueId: nickname,
    nickname,
    comment,
    avatar: String(body.avatar || "").trim(),
    source: "api"
  });
  return res.json({ ok: true, id: entry.id, message: entry });
});

app.get("/api/test-chat", (req, res) => {
  const user = String(req.query.user || DEFAULT_USERNAME)
    .replace(/^@/, "")
    .trim()
    .toLowerCase();
  const comment = String(req.query.msg || req.query.comment || "Польша").trim();
  const nickname = String(req.query.nick || req.query.user || "ТестЗритель").trim();
  const entry = recordChat(user, {
    uniqueId: nickname,
    nickname,
    comment,
    source: "test"
  });
  res.json({ ok: true, id: entry.id, message: entry });
});

app.get("/health", (_req, res) => {
  res.json({
    status: "ok",
    username: DEFAULT_USERNAME,
    roomId: currentRoomId,
    connected: isConnected,
    socketClients: io.of("/").sockets.size
  });
});

app.get("*", (_req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

server.listen(PORT, () => {
  console.log(`🚀 Сервер запущен на порту ${PORT} (@${DEFAULT_USERNAME})`);
  connectToLive(DEFAULT_USERNAME);
});
