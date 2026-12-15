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
const { WebcastPushConnection } = require("tiktok-live-connector");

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

// Проверка работоспособности сервера (для облачного хостинга)
app.get("/health", (req, res) => {
  res.status(200).json({ status: "ok", defaultUser: DEFAULT_USERNAME });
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
    retryTimer: null
  };
  activeRooms.set(cleanUser, roomState);

  const connect = () => {
    // Если больше никто не открыл оверлей для этого ника — останавливаем попытки
    const hasViewers = Array.from(wss.clients).some(
      (c) => c.readyState === WebSocket.OPEN && c.tiktokUser === cleanUser
    );
    if (!hasViewers && cleanUser !== DEFAULT_USERNAME.toLowerCase()) {
      activeRooms.delete(cleanUser);
      return;
    }

    console.log(`🔄 Подключаемся к прямому эфиру @${cleanUser}...`);
    const tiktokLive = new WebcastPushConnection(cleanUser, {
      processInitialData: false,
      enableExtendedGiftInfo: false,
      requestPollingIntervalMs: 1000
    });
    roomState.connection = tiktokLive;

    tiktokLive
      .connect()
      .then((state) => {
        console.log(`✅ Успешно подключено к стриму @${cleanUser} (Room ID: ${state.roomId})`);
      })
      .catch((err) => {
        console.error(`❌ Стрим @${cleanUser} пока не в эфире или недоступен:`, err.message || err);
        roomState.retryTimer = setTimeout(connect, 10000);
      });

    tiktokLive.on("chat", (data) => {
      broadcastToRoom(cleanUser, {
        event: "chat",
        data: {
          uniqueId: data.uniqueId,
          nickname: data.nickname || data.uniqueId,
          comment: data.comment,
          profilePictureUrl: data.profilePictureUrl
        }
      });
    });

    tiktokLive.on("disconnected", () => {
      console.log(`⚠️ Соединение с @${cleanUser} прервано. Переподключение через 5 сек...`);
      roomState.retryTimer = setTimeout(connect, 5000);
    });

    tiktokLive.on("error", (err) => {
      console.error(`Ошибка потока @${cleanUser}:`, err.message || err);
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
  } catch (e) {
    ws.tiktokUser = DEFAULT_USERNAME.toLowerCase();
    ensureTikTokListener(DEFAULT_USERNAME);
  }
});

server.listen(PORT, () => {
  console.log(`🚀 Публичный сервер игры запущен на порту ${PORT} (аккаунт по умолчанию: @${DEFAULT_USERNAME})`);
  ensureTikTokListener(DEFAULT_USERNAME);
});