const API_BASE = 'http://localhost:5001';

function authHeaders(token) {
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export async function apiRegister({ name, email, password }) {
  const res = await fetch(`${API_BASE}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, email, password }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Register failed');
  return data;
}

export async function apiLogin({ email, password }) {
  const res = await fetch(`${API_BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Login failed');
  return data; // { token }
}

export async function apiMe(token) {
  const res = await fetch(`${API_BASE}/api/me`, {
    headers: { 'Content-Type': 'application/json', ...authHeaders(token) },
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Auth failed');
  return data;
}

export async function apiProducts({ search = '', category = '' } = {}) {
  const params = new URLSearchParams();
  if (search) params.set('search', search);
  if (category) params.set('category', category);

  const res = await fetch(`${API_BASE}/api/products?${params.toString()}`);
  const data = await res.json().catch(() => []);
  return data;
}

export async function apiProductById(id) {
  const res = await fetch(`${API_BASE}/api/products/${id}`);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Product not found');
  return data;
}

export async function apiOrders(token) {
  const res = await fetch(`${API_BASE}/api/orders`, {
    headers: { 'Content-Type': 'application/json', ...authHeaders(token) },
  });
  const data = await res.json().catch(() => []);
  if (!res.ok) throw new Error(data.error || 'Orders failed');
  return data;
}

export async function apiCreateOrder(token, items) {
  const res = await fetch(`${API_BASE}/api/orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders(token) },
    body: JSON.stringify({ items }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Create order failed');
  return data;
}
