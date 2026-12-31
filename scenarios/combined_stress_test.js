// scenarios/combined_stress_test.js
import http from 'k6/http';
import { check, sleep, group, fail } from 'k6';
import { SharedArray } from 'k6/data';
import { BASE_URL } from '../config.js';

// === INIT STAGE ===

const validUsers = new SharedArray('valid_users', () => {
  const csv = open('../data/users.csv', 'r');
  return csv.split('\n').slice(1).filter(l => l.trim()).map(l => {
    const [email, password] = l.split(',');
    return { email: email.trim(), password: password.trim() };
  });
});

const invalidUsers = new SharedArray('invalid_users', () => {
  const csv = open('../data/invalid_users.csv', 'r');
  return csv.split('\n').slice(1).filter(l => l.trim()).map(l => {
    const parts = l.split(',');
    return {
      email: (parts[0] || '').trim(),
      password: (parts[1] || '').trim(),
    };
  });
});

const TEST_FILES = {
  small: open('../data/pptx_test_files/small.pptx', 'b'),
  dummy: open('../data/pptx_test_files/dummy.pptx', 'b'),
  medium: open('../data/pptx_test_files/medium.pptx', 'b'),
  large: open('../data/pptx_test_files/large.pptx', 'b'),
  oversized: open('../data/pptx_test_files/oversized.pptx', 'b'),
  corrupted_tiny: open('../data/pptx_test_files/corrupted_tiny.pptx', 'b'),
};

const FILE_KEYS = Object.keys(TEST_FILES);

// Роли: 0 - негативная авторизация, 1 - позитивная работа, 2 - неавторизованные
function getRole(vuId) {
  return (vuId - 1) % 3;
}

// === OPTIONS: постепенный рост нагрузки ===
export const options = {
  // Этапы: каждые 10 минут +30 VU
  stages: [
    { duration: '10m', target: 30 },   // 0 → 30 VU
    { duration: '10m', target: 60 },   // 30 → 60
    { duration: '10m', target: 90 },   // 60 → 90
    { duration: '10m', target: 120 },  // 90 → 120
    { duration: '10m', target: 150 },  // 120 → 150
    { duration: '10m', target: 180 },  // 150 → 180
    { duration: '10m', target: 210 },  // 180 → 210
    { duration: '10m', target: 240 },  // 210 → 240
    { duration: '10m', target: 270 },  // 240 → 270
    { duration: '10m', target: 300 },  // 270 → 300
    // Удержание пика 10 минут (опционально)
    // { duration: '10m', target: 300 },
  ],
  thresholds: {
    // 🔴 КРИТИЧЕСКИЕ ПРОВЕРКИ — только логика
    'checks{critical:true}': ['rate>0.99'],
  },
};

// === ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ ===

function login(email, password) {
  const res = http.post(
    `${BASE_URL}/api/v1/auth/login`,
    JSON.stringify({ email, password }),
    { headers: { 'Content-Type': 'application/json' } }
  );
  return res;
}

// === ОСНОВНОЙ СЦЕНАРИЙ ===
export default function () {
  const role = getRole(__VU);
  const userIndex = Math.floor((__VU - 1) / 3) % validUsers.length;

  if (role === 0) {
    // === НЕГАТИВНАЯ АВТОРИЗАЦИЯ ===
    const user = invalidUsers[userIndex % invalidUsers.length];
    if (!user) return;

    const res = login(user.email, user.password);
    check(res, {
      '🔴 No 5xx on invalid login': (r) => r.status < 500,
      '🔴 Invalid user must NOT log in': (r) =>
        (r.status >= 400 && r.status < 500) || (r.status === 200 && r.json().success === false),
    }, { critical: true });

  } else if (role === 1) {
    // === ПОЗИТИВНАЯ РАБОТА ===
    const user = validUsers[userIndex];
    let token = null;

    // 1. Авторизация (быстрая операция)
    const loginRes = login(user.email, user.password);
    check(loginRes, {
      '🔴 Valid user MUST log in': (r) => r.status === 200 && r.json().success === true,
    }, { critical: true });

    if (!(loginRes.status === 200 && loginRes.json().success)) {
      return;
    }
    token = loginRes.json().data.access_token;
    const authHeader = { Authorization: `Bearer ${token}` };

    // 2. Загрузка файла (ждём ЛЮБОЕ время)
    const fileKey = FILE_KEYS[userIndex % FILE_KEYS.length];
    const fileData = TEST_FILES[fileKey];

    const uploadRes = http.post(
      `${BASE_URL}/pptx_to_web/api/convert`,
      fileData,
      {
        headers: {
          ...authHeader,
          'Content-Type': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
          'x-title': fileKey,
        },
        // ⏳ НЕ ограничиваем timeout — ждём ответ сколь угодно долго
        timeout: '1200s', // 20 минут — максимум
      }
    );

    const isValidFile = !['oversized', 'corrupted_tiny'].includes(fileKey);

    if (isValidFile) {
      // Для валидных файлов ожидаем УСПЕХ
      if (uploadRes.status !== 200 || !uploadRes.json().success) {
        console.warn(`VALID FILE FAIL: ${fileKey}, status=${uploadRes.status}`);
        check(uploadRes, {
          '🔴 Valid file MUST get UID': () => false,
        }, { critical: true });
        return;
      }

      const uid = uploadRes.json().data.uid;
      if (!uid) {
        check(null, { '🔴 Valid file MUST return UID': () => false }, { critical: true });
        return;
      }

      // 3. Опрос статуса — ждём ДО УСПЕХА или ОШИБКИ (макс 20 мин)
      let finalStatus = 'pending';
      let attempts = 0;
      const maxAttempts = 1200; // 20 минут

      while (finalStatus === 'pending' || finalStatus === 'processing') {
        sleep(1);
        attempts++;
        if (attempts > maxAttempts) {
          console.warn(`TIMEOUT: ${fileKey} after 20 min`);
          break;
        }

        const statusRes = http.get(
          `${BASE_URL}/pptx_to_web/api/status`,
          { headers: { ...authHeader, 'x-upload-uid': uid } }
        );

        if (statusRes.status !== 200) {
          finalStatus = 'error';
          break;
        }

        finalStatus = statusRes.json().data?.status || 'pending';
      }

      // Даже если статус не "done" — это НЕ критично, если сервер не упал
      // Критично — только если валидный файл НЕ загрузился (не получил uid)

      // 4. Подтверждение прочтения
      const confirmRes = http.post(
        `${BASE_URL}/pptx_to_web/api/confirm-read`,
        null,
        { headers: { ...authHeader, 'x-upload-uid': uid } }
      );

      check(confirmRes, {
        '🔴 Confirm-read must succeed': (r) => r.status === 200 && r.json().success === true,
      }, { critical: true });

    } else {
      // Для невалидных файлов ожидаем ОТКАЗ
      if (uploadRes.status === 200 && uploadRes.json().success === true) {
        check(uploadRes, {
          '🔴 Oversized/corrupted MUST be rejected': () => false,
        }, { critical: true });
      }
      // Иначе — всё ок (4xx или success:false)
    }

  } else if (role === 2) {
    // === НЕАВТОРИЗОВАННЫЕ ЗАПРОСЫ ===
    const fileData = TEST_FILES.small;
    const uploadRes = http.post(
      `${BASE_URL}/pptx_to_web/api/convert`,
      fileData,
      {
        headers: {
          'Content-Type': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
          'x-title': 'unauth-test',
        },
      }
    );

    const dashRes = http.get(`${BASE_URL}/api/v1/dashboard/presentation?page=1&limit=5`);

    check(uploadRes, {
      '🔴 Unauthorized upload MUST be rejected': (r) => r.status === 401 || r.status === 403,
    }, { critical: true });

    check(dashRes, {
      '🔴 Unauthorized dashboard MUST be rejected': (r) => r.status === 401 || r.status === 403,
    }, { critical: true });
  }

  sleep(1);
}