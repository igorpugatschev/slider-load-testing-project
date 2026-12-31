// utils/auth.js
import http from 'k6/http';
import { check, sleep } from 'k6';
import { BASE_URL } from '../config.js';

export function loginAndGetAccessToken(email, password) {
  const loginUrl = `${BASE_URL}/api/v1/auth/login`;
  const payload = JSON.stringify({ email, password });
  const params = { headers: { 'Content-Type': 'application/json' } };

  const res = http.post(loginUrl, payload, params);

  check(res, {
    'login successful': (r) => r.status === 200 && r.json().success === true,
  });

  if (res.status !== 200) {
    console.error('Login failed:', res.body);
    return null;
  }

  const accessToken = res.json().data.access_token;
  return accessToken;
}