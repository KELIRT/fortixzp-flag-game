/**
 * =========================================================================
 * СЕРВЕР ИГРЫ «УГАДАЙ СТРАНУ» + ПРЯМОЕ ПОДКЛЮЧЕНИЕ К ЧАТУ TIKTOK LIVE
 * =========================================================================
 * Запуск:
 * 1. Установите Node.js (https://nodejs.org)
 * 2. В папке с файлами выполните: npm init -y && npm install express ws tiktok-live-connector
 * 3. Запустите сервер: node server.js ВАШ_НИК_В_TIKTOK
 * 4. Откройте в TikTok Live Studio ссылку: http://localhost:3000
 */

const express = require("express");
const http = require("http");
const path = require("path");
const WebSocket = require("ws");

// Универсальный загрузчик tiktok-live-connector (поддержка v1.x и v2.x, CommonJS и ESM)
let cachedModule = null;
async function getTikTokModule() {
  if (cachedModule) return cachedModule;
  let mod;
  try {
    mod = require("tiktok-live-connector");
  } catch (err) {
    mod = await import("tiktok-live-connector");
  }
  const ConnectorClass =
    mod.TikTokLiveConnection ||
    mod.WebcastPushConnection ||
    mod.default?.TikTokLiveConnection ||
    mod.default?.WebcastPushConnection;

  if (!ConnectorClass) {
    throw new Error("Не удалось загрузить TikTokLiveConnection из tiktok-live-connector");
  }

  // Отключаем платный fallback Euler Stream для поиска roomId, чтобы не получать 401
  const RoomIdRouteConfig = mod.RoomIdRouteConfig || mod.default?.RoomIdRouteConfig;
  if (RoomIdRouteConfig) {
    RoomIdRouteConfig.skipFetchRoomIdFromEulerRoute = true;
  }

  cachedModule = {
    ConnectorClass,
    WebcastEvent: mod.WebcastEvent || mod.default?.WebcastEvent || { CHAT: "chat" },
    ControlEvent: mod.ControlEvent || mod.default?.ControlEvent || { DISCONNECTED: "disconnected", ERROR: "error" }
  };
  return cachedModule;
}

// Никнейм по умолчанию — fortixzp (и необязательный прямой ROOM_ID в обход блокировки IP)
const DEFAULT_USERNAME = (process.argv[2] || process.env.TIKTOK_USERNAME || "fortixzp").replace(/^@/, "").trim();
const DEFAULT_ROOM_ID = (process.env.ROOM_ID || "").trim();
const PORT = process.env.PORT || 3000;

const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

// Активные подключения к комнатам TikTok (ключ = никнейм)
const activeRooms = new Map();

// Раздаём index.html как полноценный сайт
app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

// Проверка работоспособности и статуса подключения к TikTok
app.get("/health", (req, res) => {
  const rooms = {};
  activeRooms.forEach((val, key) => {
    rooms[key] = { connected: val.connected, lastError: val.lastError };
  });
  res.status(200).json({ status: "ok", defaultUser: DEFAULT_USERNAME, rooms });
});

// Рассылка сообщений только тем окнам оверлея, которые смотрят нужный никнейм
function broadcastToRoom(roomKey, payload) {
  const raw = JSON.stringify(payload);
  wss.clients.forEach((client) => {
    if (client.readyState === WebSocket.OPEN && client.roomKey === roomKey) {
      client.send(raw);
    }
  });
}

// Подключение к живому чату TikTok по никнейму или прямому roomId
function ensureTikTokListener(username, explicitRoomId = "") {
  const cleanUser = (username || DEFAULT_USERNAME).replace(/^@/, "").trim().toLowerCase();
  const cleanRoomId = (explicitRoomId || (cleanUser === DEFAULT_USERNAME.toLowerCase() ? DEFAULT_ROOM_ID : "")).trim();
  const roomKey = cleanRoomId ? `${cleanUser}:${cleanRoomId}` : cleanUser;

  if (!cleanUser || activeRooms.has(roomKey)) return;

  const roomState = {
    connection: null,
    retryTimer: null,
    connected: false,
    lastError: "Ожидание подключения..."
  };
  activeRooms.set(roomKey, roomState);

  const connect = () => {
    const hasViewers = Array.from(wss.clients).some(
      (c) => c.readyState === WebSocket.OPEN && c.roomKey === roomKey
    );
    if (!hasViewers && cleanUser !== DEFAULT_USERNAME.toLowerCase()) {
      activeRooms.delete(roomKey);
      return;
    }

    console.log(`🔄 Подключаемся к прямому эфиру @${cleanUser}${cleanRoomId ? ` (Room ID: ${cleanRoomId})` : ""}...`);
    getTikTokModule()
      .then(({ ConnectorClass, WebcastEvent, ControlEvent }) => {
        const options = {
          processInitialData: false,
          enableExtendedGiftInfo: false,
          // Если передан прямой roomId, отключаем fetchRoomInfoOnConnect, чтобы обойти блокировку IP
          fetchRoomInfoOnConnect: !cleanRoomId,
          webConfigOverrides: {
            DEFAULT_HTTP_CLIENT_PARAMS: {
              app_language: "ru-RU",
              device_platform: "web_pc"
            }
          }
        };

        // Если на Render добавлен бесплатный ключ SIGN_API_KEY (eulerstream.com), используем его
        if (process.env.SIGN_API_KEY) {
          options.apiKey = process.env.SIGN_API_KEY.trim();
        }

        const tiktokLive = new ConnectorClass(cleanUser, options);
        roomState.connection = tiktokLive;

        // Если передан cleanRoomId, connect(cleanRoomId) сразу входит в чат без поиска по HTML/API
        const connectPromise = cleanRoomId ? tiktokLive.connect(cleanRoomId) : tiktokLive.connect();

        connectPromise
          .then((state) => {
            roomState.connected = true;
            roomState.lastError = null;
            const resolvedId = state?.roomId || cleanRoomId || "ok";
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
            console.error(`❌ Ошибка подключения к @${cleanUser}:`, msg);
            let humanMsg = `Ошибка TikTok: ${msg.slice(0, 65)}`;
            if (msg.includes("offline") || msg.includes("LIVE") || msg.includes("UserOfflineError")) {
              humanMsg = `Стрим @${cleanUser} не в эфире`;
            } else if (msg.includes("SIGI_STATE") || msg.includes("fetchRoomIdRoute")) {
              humanMsg = "IP заблокирован TikTok. Добавь ?room=ID_СТРИМА в ссылку";
            }
            broadcastToRoom(roomKey, {
              event: "system",
              message: humanMsg
            });
            roomState.retryTimer = setTimeout(connect, 10000);
          });

        tiktokLive.on(WebcastEvent.CHAT || "chat", (data) => {
          // Поддержка полей как в v1.x, так и в v2.x библиотеки tiktok-live-connector
          const uniqueId = data?.user?.uniqueId || data?.uniqueId || "user";
          const nickname = data?.user?.nickname || data?.nickname || uniqueId;
          const comment = data?.comment || "";
          const avatar =
            data?.user?.profilePictureUrl ||
            data?.profilePictureUrl ||
            data?.user?.avatarThumb?.urlList?.[0] ||
            "";

          if (!comment) return;

          broadcastToRoom(roomKey, {
            event: "chat",
            data: {
              uniqueId,
              nickname,
              comment,
              profilePictureUrl: avatar
            }
          });
        });

        tiktokLive.on(ControlEvent.DISCONNECTED || "disconnected", () => {
          roomState.connected = false;
          console.log(`⚠️ Соединение с @${cleanUser} прервано. Переподключение через 5 сек...`);
          roomState.retryTimer = setTimeout(connect, 5000);
        });

        tiktokLive.on(ControlEvent.ERROR || "error", (err) => {
          console.error(`Ошибка потока @${cleanUser}:`, err?.message || err);
        });
      })
      .catch((loadErr) => {
        roomState.connected = false;
        roomState.lastError = loadErr?.message || String(loadErr);
        console.error("❌ Ошибка инициализации библиотеки:", roomState.lastError);
        roomState.retryTimer = setTimeout(connect, 10000);
      });
  };

// Когда открывается страница оверлея, привязываем её к нужному нику и roomId
wss.on("connection", (ws, req) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
    const targetUser = (url.searchParams.get("user") || DEFAULT_USERNAME).replace(/^@/, "").trim().toLowerCase();
    const targetRoomId = (url.searchParams.get("room") || (targetUser === DEFAULT_USERNAME.toLowerCase() ? DEFAULT_ROOM_ID : "")).trim();
    const roomKey = targetRoomId ? `${targetUser}:${targetRoomId}` : targetUser;

    ws.roomKey = roomKey;
    ensureTikTokListener(targetUser, targetRoomId);

    const room = activeRooms.get(roomKey);
    if (room) {
      ws.send(JSON.stringify({
        event: "system",
        message: room.connected
          ? `Чат @${targetUser} подключён`
          : (room.lastError || `Подключение к @${targetUser}...`)
      }));
    }
  } catch (e) {
    ws.roomKey = DEFAULT_USERNAME.toLowerCase();
    ensureTikTokListener(DEFAULT_USERNAME);
  }
});

server.listen(PORT, () => {
  console.log(`🚀 Публичный сервер игры запущен на порту ${PORT} (аккаунт по умолчанию: @${DEFAULT_USERNAME})`);
  ensureTikTokListener(DEFAULT_USERNAME);
});
