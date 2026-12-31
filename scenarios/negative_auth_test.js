// scenarios/negative_auth_test.js
import http from 'k6/http';
import { check, sleep } from 'k6';
import { SharedArray } from 'k6/data';
import { BASE_URL } from '../config.js';

// === INIT STAGE ===

// Загружаем невалидные учётные данные
const invalidUsers = new SharedArray('invalid_users', () => {
  const csv = open('../data/invalid_users.csv', 'r');
  const lines = csv.split('\n');
  const result = [];
  for (let i = 1; i < lines.length; i++) {
    if (lines[i].trim() === '') continue;
    const [email, password] = lines[i].split(',');
    result.push({
      email: email?.trim() || '',
      password: password?.trim() || '',
    });
  }
  return result;
});

// === OPTIONS ===
export const options = {
  vus: 5,
  duration: '1m',
  thresholds: {
    // Ошибки авторизации допустимы — фокус на отсутствии 5xx
    'http_req_duration{static:true}': ['p(95)<2000'],
    'checks': ['rate>0.95'], // 95% проверок должны пройти (ожидаем 4xx, а не 5xx)
  },
};

// === ОСНОВНОЙ СЦЕНАРИЙ ===
export default function () {
  const user = invalidUsers[__VU - 1];
  if (!user) return;

  const payload = JSON.stringify({
    email: user.email,
    password: user.password,
  });

  const res = http.post(
    `${BASE_URL}/api/v1/auth/login`,
    payload,
    { headers: { 'Content-Type': 'application/json' } }
  );

  // Проверяем: сервер НЕ должен падать
  check(res, {
    '✅ No 5xx errors': (r) => r.status < 500,
    '✅ Expected client error or rejection': (r) => {
      // Допустимые варианты:
      // - 400 (валидация)
      // - 401 (неверные данные)
      // - 200 + { success: false }
      return (
        (r.status >= 400 && r.status < 500) ||
        (r.status === 200 && r.json().success === false)
      );
    },
  });

  // Небольшая пауза между попытками
  sleep(0.5);
}