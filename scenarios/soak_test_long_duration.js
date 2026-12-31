// scenarios/soak_test_long_duration.js
import http from 'k6/http';
import { check, sleep, group } from 'k6';
import { SharedArray } from 'k6/data';
import { BASE_URL } from '../config.js';

// === INIT STAGE ===

const users = new SharedArray('users', () => {
  const csv = open('../data/users.csv', 'r');
  const lines = csv.split('\n');
  return lines.slice(1).filter(l => l.trim()).map(l => {
    const [email, password] = l.split(',');
    return { email: email.trim(), password: password.trim() };
  });
});

// Используем medium.pptx — реалистичный размер (8–15 МБ)
const MEDIUM_FILE = open('../data/pptx_test_files/medium.pptx', 'b');

export const options = {
  vus: 10,
  duration: '30m', // Долгий тест — 30 минут
  thresholds: {
    // Фокус на стабильности, а не скорости
    'http_req_failed': ['rate<0.01'], // <1% ошибок
    'checks': ['rate>0.98'],          // >98% проверок успешны
    // Не ограничиваем время — файлы до 15 МБ могут обрабатываться долго
  },
};

// === ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ ===
function login(email, password) {
  const res = http.post(
    `${BASE_URL}/api/v1/auth/login`,
    JSON.stringify({ email, password }),
    { headers: { 'Content-Type': 'application/json' } }
  );

  check(res, {
    '✅ Auth: status 200': (r) => r.status === 200,
    '✅ Auth: success true': (r) => r.json().success === true,
  });

  if (!res.json().success) {
    return null;
  }
  return res.json().data.access_token;
}

// === ОСНОВНОЙ СЦЕНАРИЙ ===
export default function () {
  const user = users[(__VU - 1) % users.length];
  let token = login(user.email, user.password);
  if (!token) return;

  const authHeader = { Authorization: `Bearer ${token}` };

  // Конвертация выполняется только один раз на VU (реалистичное поведение)
  if (__ITER === 0) {
    let uid;
    group('Upload medium.pptx', () => {
      const res = http.post(
        `${BASE_URL}/pptx_to_web/api/convert`,
        MEDIUM_FILE,
        {
          headers: {
            ...authHeader,
            'Content-Type': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
            'x-title': 'soak-medium',
          },
          // Таймаут не устанавливаем — доверяем настройкам k6 по умолчанию (60s+)
        }
      );

      if (res.status === 200 && res.json().success) {
        uid = res.json().data.uid;
      } else {
        console.warn(`Upload failed for VU ${__VU}: ${res.status}`);
        return;
      }
    });

    // Ожидание конвертации (до 2 минут — достаточно для 10 МБ)
    if (uid) {
      let finalStatus = 'pending';
      const maxAttempts = 120; // 120 секунд

      for (let i = 0; i < maxAttempts; i++) {
        sleep(1);
        const statusRes = http.get(
          `${BASE_URL}/pptx_to_web/api/status`,
          { headers: { ...authHeader, 'x-upload-uid': uid } }
        );

        if (statusRes.status !== 200) {
          finalStatus = 'error';
          break;
        }

        const data = statusRes.json().data;
        finalStatus = data?.status || 'pending';

        if (finalStatus === 'done' || finalStatus === 'failed') {
          break;
        }
      }

      check(null, {
        '✅ Soak test: conversion completed': () => finalStatus === 'done',
      });

      // Подтверждение только при успехе
      if (finalStatus === 'done') {
        http.post(
          `${BASE_URL}/pptx_to_web/api/confirm-read`,
          null,
          { headers: { ...authHeader, 'x-upload-uid': uid } }
        );
      }
    }
  }

  // Периодическая проверка дашборда — имитация фоновой активности
  group('Dashboard check', () => {
    const dashRes = http.get(
      `${BASE_URL}/api/v1/dashboard/presentation?page=1&limit=5`,
      { headers: authHeader }
    );
    check(dashRes, {
      '✅ Dashboard: status 200': (r) => r.status === 200,
      '✅ Dashboard: success true': (r) => r.json().success === true,
    });
  });

  // Пауза между итерациями — 20 секунд (реалистичное поведение)
  sleep(20);
}