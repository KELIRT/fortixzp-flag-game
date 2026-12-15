// ... existing code ...
// Активные подключения к комнатам TikTok
const activeRooms = new Map();
// Буфер последних сообщений чата для проверки и синхронизации
const recentChatMessages = [];
// Room ID, заданный через панель /set-room или /api/chat
let runtimeDefaultRoomId = DEFAULT_ROOM_ID;
// Отметка времени последнего успешного подключения к комнате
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
}

app.use(express.json({ limit: "5mb" }));
// ... existing code ...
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
    if (!clientUser || clientUser === baseUser || client.roomKey === roomKey) {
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

// Автоматическая попытка восстановления подключения при зависании или ошибке
async function attemptAutoHeal(reason = "diagnostic-check") {
  diagnostics.autoHealAttempts += 1;
  const cleanUser = DEFAULT_USERNAME.toLowerCase();
  const existing = activeRooms.get(cleanUser);
  const hasRoomId = Boolean(existing?.currentRoomId || runtimeDefaultRoomId || DEFAULT_ROOM_ID);

  if (!existing || !existing.connected || !hasRoomId) {
    if (existing) {
      clearTimeout(existing.retryTimer);
      try { existing.connection?.disconnect(); } catch (e) {}
      activeRooms.delete(cleanUser);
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

app.get("/api/diagnostics", async (req, res) => {
  if (req.query.heal === "1") {
    await attemptAutoHeal("manual-diagnostics");
  }
  res.status(200).json(buildDiagnosticsReport());
});

// Проверка состояния сервера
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

// ... existing code ...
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
          .then((state) => {
            roomState.connected = true;
            roomState.lastError = null;
            roomState.lastConnectedAt = Date.now();
            const resolvedId = state?.roomId || targetRoomId || "ok";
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
          const uniqueId = data?.user?.uniqueId || data?.uniqueId || "user";
          const nickname = data?.user?.nickname || data?.nickname || uniqueId;
          const comment = data?.comment || "";
          const avatar =
            data?.user?.profilePictureUrl ||
            data?.profilePictureUrl ||
            data?.user?.avatarThumb?.urlList?.[0] ||
            "";

          if (!comment) return;

          console.log(`💬 [${cleanUser}] ${nickname}: ${comment}`);

          const chatData = {
            uniqueId,
            nickname,
            comment,
            profilePictureUrl: avatar
          };
          pushRecentChat(cleanUser, chatData);

          broadcastToRoom(roomKey, {
            event: "chat",
            data: chatData
          });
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

    // Сразу отправляем свежий буфер сообщений новому клиенту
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

server.listen(PORT, () => {
  console.log(`🚀 Сервер запущен на порту ${PORT} (аккаунт по умолчанию: @${DEFAULT_USERNAME})`);
  ensureTikTokListener(DEFAULT_USERNAME, runtimeDefaultRoomId);
  refreshRoomIdAutomatically(DEFAULT_USERNAME).catch((err) => recordError("startup-refresh", err));

  setInterval(() => {
    lastRoomCheckTs = Date.now();
    refreshRoomIdAutomatically(DEFAULT_USERNAME).catch((err) => recordError("interval-refresh", err));
  }, 20000);
});
