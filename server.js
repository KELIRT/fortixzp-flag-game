/**
 * =========================================================================
 * СЕРВЕР ИГРЫ «УГАДАЙ СТРАНУ» + ПРЯМОЕ ПОДКЛЮЧЕНИЕ К ЧАТУ TIKTOK LIVE
 * =========================================================================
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

// Настройки по умолчанию
const DEFAULT_USERNAME = (process.argv[2] || process.env.TIKTOK_USERNAME || "fortixzp").replace(/^@/, "").trim();
const DEFAULT_ROOM_ID = (process.env.ROOM_ID || "").trim();
const DEFAULT_API_KEY = (process.env.SIGN_API_KEY || "euler_BCRhpkxuVfjXwKcGZzLnJ9z44KWLzhTEiw545pAX2Ji").trim();
const PORT = process.env.PORT || 3000;

const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

// Активные подключения к комнатам TikTok (ключ = никнейм)
const activeRooms = new Map();
// Глобальный Room ID, заданный через панель /set-room (чтобы не менять ссылку в TikTok Live Studio)
let runtimeDefaultRoomId = DEFAULT_ROOM_ID;

app.use(express.json({ limit: "5mb" }));

// Раздаём index.html как полноценный сайт
app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

// Удобная страница для привязки текущего эфира в 1 клик (без смены ссылки в OBS / TikTok Live Studio)
app.get("/set-room", (req, res) => {
  res.send(`<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Привязка эфира @${DEFAULT_USERNAME}</title>
  <style>
    body { font-family: system-ui, sans-serif; background: #1b0517; color: #fff; display: flex; justify-content: center; padding: 30px 16px; }
    .box { max-width: 520px; width: 100%; background: #2d0b27; border: 1px solid #ff9ce355; border-radius: 20px; padding: 24px; }
    h2 { margin-top: 0; color: #ff9ce3; }
    p { font-size: 14px; line-height: 1.5; color: #e5cfe0; }
    textarea, input { width: 100%; box-sizing: border-box; background: #160412; border: 1px solid #ff9ce366; color: #fff; border-radius: 12px; padding: 12px; font-size: 14px; margin: 10px 0; }
    button { width: 100%; background: #ff9ce3; color: #26051f; font-weight: 800; border: none; border-radius: 12px; padding: 14px; font-size: 15px; cursor: pointer; }
    .status { margin-top: 14px; font-weight: 700; color: #6ee7b7; }
    code { background: #160412; padding: 2px 6px; border-radius: 6px; color: #ff9ce3; }
  </style>
</head>
<body>
  <div class="box">
    <h2>Подключение чата @${DEFAULT_USERNAME}</h2>
    <p>1. Открой в соседней вкладке браузера:<br>
       <code>view-source:https://www.tiktok.com/@${DEFAULT_USERNAME}/live</code></p>
    <p>2. Нажми <b>Ctrl + A</b> (выделить всё), затем <b>Ctrl + C</b> (скопировать) и вставь сюда (или впиши 19-значный <b>room_id</b>):</p>
    <textarea id="raw" rows="5" placeholder="Вставь сюда код страницы или номер room_id..."></textarea>
    <button onclick="applyRoom()">Подключить чат к оверлею</button>
    <div id="msg" class="status"></div>
  </div>
  <script>
    async function applyRoom() {
      const raw = document.getElementById('raw').value;
      const res = await fetch('/api/set-room', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ raw })
      });
      const data = await res.json();
      const msgEl = document.getElementById('msg');
      if (data.ok) {
        msgEl.style.color = '#6ee7b7';
        msgEl.textContent = '✅ Готово! Room ID ' + data.roomId + ' подключён. Оверлей https://' + location.host + ' уже читает чат!';
      } else {
        msgEl.style.color = '#fda4af';
        msgEl.textContent = '❌ ' + data.error;
      }
    }
  </script>
</body>
</html>`);
});

app.post("/api/set-room", (req, res) => {
  const raw = String(req.body?.raw || "");
  const match = raw.match(/"room_id"\s*:\s*"(\d{15,22})"/) ||
                raw.match(/room_id=(\d{15,22})/) ||
                raw.match(/(\d{18,21})/);
  if (!match) {
    return res.json({ ok: false, error: "Не удалось найти 19-значный room_id в тексте." });
  }
  runtimeDefaultRoomId = match[1];
  const defaultKey = DEFAULT_USERNAME.toLowerCase();
  const oldRoom = activeRooms.get(defaultKey);
  if (oldRoom) {
    clearTimeout(oldRoom.retryTimer);
    try { oldRoom.connection?.disconnect(); } catch (e) {}
    activeRooms.delete(defaultKey);
  }
  ensureTikTokListener(defaultKey, runtimeDefaultRoomId);
  res.json({ ok: true, roomId: runtimeDefaultRoomId });
});

// Проверка работоспособности и статуса подключения к TikTok
app.get("/health", (req, res) => {
  const rooms = {};
  activeRooms.forEach((val, key) => {
    rooms[key] = { connected: val.connected, lastError: val.lastError };
  });
  res.status(200).json({ status: "ok", defaultUser: DEFAULT_USERNAME, runtimeDefaultRoomId, rooms });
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
  const cleanRoomId = (explicitRoomId || (cleanUser === DEFAULT_USERNAME.toLowerCase() ? runtimeDefaultRoomId : "")).trim();
  const roomKey = explicitRoomId ? `${cleanUser}:${cleanRoomId}` : cleanUser;

  if (!cleanUser || activeRooms.has(roomKey)) return;

  // На облачных IP Render прямой запрос roomId без room_id часто блокируется TikTok.
  // Подключаемся автоматически только если задан явный Room ID (через /set-room, ?room= или ROOM_ID).
  if (!cleanRoomId) {
    return;
  }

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

  connect();
}

// Когда открывается страница оверлея, привязываем её к нужному нику и roomId
wss.on("connection", (ws, req) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
    const targetUser = (url.searchParams.get("user") || DEFAULT_USERNAME).replace(/^@/, "").trim().toLowerCase();
    const targetRoomId = (url.searchParams.get("room") || "").trim();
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
  if (runtimeDefaultRoomId) {
    ensureTikTokListener(DEFAULT_USERNAME, runtimeDefaultRoomId);
  }
});
