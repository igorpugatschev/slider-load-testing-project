// scenarios/rate_limit_test.js
import http from 'k6/http';
import { check, sleep, fail } from 'k6';
import { BASE_URL, LOGIN_EMAIL, LOGIN_PASSWORD } from '../config.js';

const PPTX_DATA = open('../data/pptx_test_files/small.pptx', 'b');

export const options = {
  vus: 1, // Один пользователь
  duration: '2m',
  thresholds: {
    // Ожидаем 429 после N попыток
    'http_req_duration{static:true}': ['p(95)<1000'],
  },
};

export default function () {
  // Авторизация один раз
  if (__ITER === 0) {
    const loginRes = http.post(`${BASE_URL}/api/v1/auth/login`, JSON.stringify({ email: LOGIN_EMAIL, password: LOGIN_PASSWORD }), { headers: { 'Content-Type': 'application/json' } });
    if (!loginRes.json().success) fail('Login failed');
    __ENV.TOKEN = loginRes.json().data.access_token;
  }

  const authHeader = { Authorization: `Bearer ${__ENV.TOKEN}` };

  // Спамим конвертацией
  const res = http.post(`${BASE_URL}/pptx_to_web/api/convert`, PPTX_DATA, {
    headers: { ...authHeader, 'Content-Type': 'application/vnd.openxmlformats-officedocument.presentationml.presentation', 'x-title': 'abuse' }
  });

  // Ожидаем: первые 2–3 запроса — 200, далее — 429
  if (res.status !== 200 && res.status !== 429) {
    console.warn(`Unexpected status: ${res.status}`);
  }

  sleep(1); // Быстрый цикл
}