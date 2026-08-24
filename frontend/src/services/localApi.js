import { config } from '../config';

const BASE_URL = config.api.baseUrl.replace(/\/+$/, '');
const OFFLINE_API = `${BASE_URL}/api/offline`;

async function request(path, options = {}) {
  const url = `${OFFLINE_API}${path}`;
  const response = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...options.headers },
    ...options
  });
  if (!response.ok) {
    const error = await response.json().catch(() => ({ message: response.statusText }));
    throw new Error(error.message || `Error ${response.status}`);
  }
  const text = await response.text();
  return text ? JSON.parse(text) : null;
}

export const localApi = {
  // ===== PRODUCTOS =====
  getProducts: (user_id) =>
    request(`/products${user_id ? `?user_id=${encodeURIComponent(user_id)}` : ''}`),

  getProductByBarcode: (barcode) =>
    request(`/products/barcode/${encodeURIComponent(barcode)}`),

  createProduct: (product) =>
    request('/products', { method: 'POST', body: JSON.stringify(product) }),

  updateProduct: (id, updates) =>
    request(`/products/${id}`, { method: 'PUT', body: JSON.stringify(updates) }),

  deleteProduct: (id) =>
    request(`/products/${id}`, { method: 'DELETE' }),

  bulkSyncProducts: (products, user_id) =>
    request('/products/bulk-sync', { method: 'POST', body: JSON.stringify({ products, user_id }) }),

  // ===== VENTAS =====
  createSale: (saleData) =>
    request('/sales', { method: 'POST', body: JSON.stringify(saleData) }),

  getSales: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/sales${qs ? `?${qs}` : ''}`);
  },

  getSaleById: (id) =>
    request(`/sales/${id}`),

  getSalesSince: (startTime, terminalId) => {
    const qs = new URLSearchParams();
    if (startTime) qs.set('startTime', startTime);
    if (terminalId) qs.set('terminal_id', terminalId);
    return request(`/sales/since?${qs.toString()}`);
  },

  getPendingSales: () =>
    request('/sales/pending'),

  updateSaleSyncStatus: (id, data) =>
    request(`/sales/${id}/sync`, { method: 'PATCH', body: JSON.stringify(data) }),

  // ===== PERSONAL =====
  syncStaff: (staffList, user_id) =>
    request('/staff/sync', { method: 'POST', body: JSON.stringify({ staffList, user_id }) }),

  validateStaffPin: (pin, user_id) =>
    request('/staff/validate-pin', { method: 'POST', body: JSON.stringify({ pin, user_id }) }),

  getStaff: (user_id) =>
    request(`/staff?user_id=${encodeURIComponent(user_id)}`),

  getStaffByFingerprint: (fingerprint_data) =>
    request('/staff/fingerprint', { method: 'POST', body: JSON.stringify({ fingerprint_data }) }),

  // ===== SESIONES DE CAJA =====
  openCashSession: (data) =>
    request('/cash-sessions', { method: 'POST', body: JSON.stringify(data) }),

  getActiveCashSession: (terminalId, sessionScope) => {
    const qs = new URLSearchParams();
    if (terminalId) qs.set('terminal_id', terminalId);
    if (sessionScope) qs.set('session_scope', sessionScope);
    return request(`/cash-sessions/active?${qs.toString()}`);
  },

  closeCashSession: (id) =>
    request(`/cash-sessions/${id}/close`, { method: 'PATCH' }),

  // ===== MOVIMIENTOS DE CAJA =====
  createCashMovement: (data) =>
    request('/cash-movements', { method: 'POST', body: JSON.stringify(data) }),

  getCashMovements: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/cash-movements${qs ? `?${qs}` : ''}`);
  },

  // ===== LICENCIA =====
  cacheLicense: (data) =>
    request('/license/cache', { method: 'POST', body: JSON.stringify(data) }),

  validateLicense: (user_id) =>
    request(`/license/validate?user_id=${encodeURIComponent(user_id)}`),

  // ===== FOLIOS =====
  getNextFolio: (terminalName) =>
    request('/folios/next', { method: 'POST', body: JSON.stringify({ terminal_name: terminalName }) }),

  // ===== COLA DE SINCRONIZACION =====
  getPendingQueue: () =>
    request('/queue/pending'),

  getQueueStats: () =>
    request('/queue/stats'),

  updateQueueItem: (id, data) =>
    request(`/queue/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),

  // ===== STATUS =====
  getStatus: (user_id) =>
    request(`/status${user_id ? `?user_id=${encodeURIComponent(user_id)}` : ''}`),
};
