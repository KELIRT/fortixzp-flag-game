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
let cachedConnectorClass = null;
async function getTikTokConnectorClass() {
  if (cachedConnectorClass) return cachedConnectorClass;
  try {
    const mod = require("tiktok-live-connector");
    cachedConnectorClass = mod.TikTokLiveConnection || mod.WebcastPushConnection || mod.default?.TikTokLiveConnection || mod.default?.WebcastPushConnection;
  } catch (err) {
    const mod = await import("tiktok-live-connector");
    cachedConnectorClass = mod.TikTokLiveConnection || mod.WebcastPushConnection || mod.default?.TikTokLiveConnection || mod.default?.WebcastPushConnection;
  }
  if (!cachedConnectorClass) {
    throw new Error("Не удалось загрузить класс подключения из tiktok-live-connector");
  }
  return cachedConnectorClass;
}

// Никнейм по умолчанию — fortixzp
const DEFAULT_USERNAME = (process.argv[2] || process.env.TIKTOK_USERNAME || "fortixzp").replace(/^@/, "").trim();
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
function broadcastToRoom(username, payload) {
  const raw = JSON.stringify(payload);
  wss.clients.forEach((client) => {
    if (client.readyState === WebSocket.OPEN && client.tiktokUser === username) {
      client.send(raw);
    }
  });
}

// Подключение к живому чату TikTok по никнейму
function ensureTikTokListener(username) {
  const cleanUser = (username || DEFAULT_USERNAME).replace(/^@/, "").trim().toLowerCase();
  if (!cleanUser || activeRooms.has(cleanUser)) return;

  const roomState = {
    connection: null,
    retryTimer: null,
    connected: false,
    lastError: "Ожидание подключения..."
  };
  activeRooms.set(cleanUser, roomState);

  const connect = () => {
    const hasViewers = Array.from(wss.clients).some(
      (c) => c.readyState === WebSocket.OPEN && c.tiktokUser === cleanUser
    );
    if (!hasViewers && cleanUser !== DEFAULT_USERNAME.toLowerCase()) {
      activeRooms.delete(cleanUser);
      return;
    }

    console.log(`🔄 Подключаемся к прямому эфиру @${cleanUser}...`);
    getTikTokConnectorClass()
      .then((ConnectorClass) => {
        const tiktokLive = new ConnectorClass(cleanUser, {
          processInitialData: false,
          enableExtendedGiftInfo: false,
          fetchAvailableGifts: false,
          requestPollingIntervalMs: 1200,
          clientParams: {
            app_language: "ru-RU",
            device_platform: "web_pc"
          }
        });
        roomState.connection = tiktokLive;

        tiktokLive
          .connect()
          .then((state) => {
            roomState.connected = true;
            roomState.lastError = null;
            console.log(`✅ Успешно подключено к стриму @${cleanUser} (Room ID: ${state?.roomId || "ok"})`);
            broadcastToRoom(cleanUser, {
              event: "system",
              message: `Чат @${cleanUser} подключён`
            });
          })
          .catch((err) => {
            roomState.connected = false;
            const msg = err?.message || String(err);
            roomState.lastError = msg;
            console.error(`❌ Ошибка подключения к @${cleanUser}:`, msg);
            broadcastToRoom(cleanUser, {
              event: "system",
              message: msg.includes("offline") || msg.includes("LIVE")
                ? `Стрим @${cleanUser} не в эфире`
                : `Ошибка TikTok: ${msg.slice(0, 45)}`
            });
            roomState.retryTimer = setTimeout(connect, 10000);
          });

        tiktokLive.on("chat", (data) => {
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

          broadcastToRoom(cleanUser, {
            event: "chat",
            data: {
              uniqueId,
              nickname,
              comment,
              profilePictureUrl: avatar
            }
          });
        });

        tiktokLive.on("disconnected", () => {
          roomState.connected = false;
          console.log(`⚠️ Соединение с @${cleanUser} прервано. Переподключение через 5 сек...`);
          roomState.retryTimer = setTimeout(connect, 5000);
        });

        tiktokLive.on("error", (err) => {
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

  connect();
}

// Когда открывается страница оверлея, привязываем её к нужному нику
wss.on("connection", (ws, req) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
    const targetUser = (url.searchParams.get("user") || DEFAULT_USERNAME).replace(/^@/, "").trim().toLowerCase();
    ws.tiktokUser = targetUser;
    ensureTikTokListener(targetUser);

    const room = activeRooms.get(targetUser);
    if (room) {
      ws.send(JSON.stringify({
        event: "system",
        message: room.connected
          ? `Чат @${targetUser} подключён`
          : (room.lastError || `Подключение к @${targetUser}...`)
      }));
    }
  } catch (e) {
    ws.tiktokUser = DEFAULT_USERNAME.toLowerCase();
    ensureTikTokListener(DEFAULT_USERNAME);
  }
});

server.listen(PORT, () => {
  console.log(`🚀 Публичный сервер игры запущен на порту ${PORT} (аккаунт по умолчанию: @${DEFAULT_USERNAME})`);
  ensureTikTokListener(DEFAULT_USERNAME);
});
