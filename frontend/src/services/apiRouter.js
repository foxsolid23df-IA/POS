import { localApi } from './localApi';
import { supabase } from '../supabase';

let _isOnline = true;
let _connectivityListeners = [];

export function setConnectivityState(online) {
  const changed = _isOnline !== online;
  _isOnline = online;
  if (changed) {
    _connectivityListeners.forEach(fn => fn(online));
  }
}

export function isOnline() {
  return _isOnline;
}

export function onConnectivityChange(fn) {
  _connectivityListeners.push(fn);
  return () => {
    _connectivityListeners = _connectivityListeners.filter(f => f !== fn);
  };
}

export function removeConnectivityListener(fn) {
  _connectivityListeners = _connectivityListeners.filter(f => f !== fn);
}

const MAX_RETRIES = 2;
const RETRY_DELAY = 1000;

async function withRetry(fn, retries = MAX_RETRIES) {
  for (let i = 0; i <= retries; i++) {
    try {
      return await fn();
    } catch (error) {
      if (i === retries) throw error;
      await new Promise(r => setTimeout(r, RETRY_DELAY));
    }
  }
}

export const apiRouter = {
  // ===== PRODUCTOS =====
  async getProducts(userId) {
    if (!_isOnline) return localApi.getProducts(userId);
    try {
      const result = await withRetry(() => supabase.from('products').select('*').order('created_at', { ascending: false }));
      if (result.error) throw result.error;
      return result.data || [];
    } catch (err) {
      console.warn('[apiRouter] getProducts: fallback a local', err.message);
      return localApi.getProducts(userId);
    }
  },

  async createProduct(product) {
    if (!_isOnline) return localApi.createProduct(product);
    try {
      const { data, error } = await supabase.from('products').insert([product]).select().single();
      if (error) throw error;
      return data;
    } catch (err) {
      console.warn('[apiRouter] createProduct: fallback a local', err.message);
      return localApi.createProduct(product);
    }
  },

  async updateProduct(id, updates) {
    if (!_isOnline) return localApi.updateProduct(id, updates);
    try {
      const { data, error } = await supabase.from('products').update(updates).eq('id', id).select().single();
      if (error) throw error;
      return data;
    } catch (err) {
      console.warn('[apiRouter] updateProduct: fallback a local', err.message);
      return localApi.updateProduct(id, updates);
    }
  },

  async deleteProduct(id) {
    if (!_isOnline) return localApi.deleteProduct(id);
    try {
      const { data, error } = await supabase.rpc('delete_products_by_ids', { p_ids: [id] });
      if (error) throw error;
      return data;
    } catch (err) {
      console.warn('[apiRouter] deleteProduct: fallback a local', err.message);
      return localApi.deleteProduct(id);
    }
  },

  async getProductByBarcode(barcode) {
    if (!_isOnline) return localApi.getProductByBarcode(barcode);
    try {
      const { data, error } = await supabase.from('products')
        .select('*')
        .or(`barcode.eq.${barcode},box_barcode.eq.${barcode}`)
        .maybeSingle();
      if (error) throw error;
      return data;
    } catch (err) {
      console.warn('[apiRouter] getProductByBarcode: fallback a local', err.message);
      return localApi.getProductByBarcode(barcode);
    }
  },

  // ===== VENTAS =====
  async createSale(saleData) {
    if (!_isOnline) return localApi.createSale(saleData);
    try {
      const { salesService } = await import('./salesService');
      return await salesService.createSale(saleData);
    } catch (err) {
      console.warn('[apiRouter] createSale: fallback a local', err.message);
      return localApi.createSale(saleData);
    }
  },

  async getSalesSince(startTime, terminalId) {
    if (!_isOnline) return localApi.getSalesSince(startTime, terminalId);
    try {
      const { salesService } = await import('./salesService');
      return await salesService.getSalesSince(startTime, terminalId);
    } catch (err) {
      console.warn('[apiRouter] getSalesSince: fallback a local', err.message);
      return localApi.getSalesSince(startTime, terminalId);
    }
  },

  // ===== PERSONAL =====
  async validateStaffPin(pin, userId) {
    if (!_isOnline) return localApi.validateStaffPin(pin, userId);
    try {
      const { data, error } = await supabase.rpc('validate_staff_pin', { p_pin: String(pin || '').trim() });
      if (error || !data || data.length === 0) {
        throw new Error('PIN invalido o usuario inactivo');
      }
      return data[0];
    } catch (err) {
      console.warn('[apiRouter] validateStaffPin: fallback a local', err.message);
      return localApi.validateStaffPin(pin, userId);
    }
  },

  async getStaff(userId) {
    if (!_isOnline) return localApi.getStaff(userId);
    try {
      const { data, error } = await supabase.from('staff').select('*').order('created_at', { ascending: false });
      if (error) throw error;
      return data || [];
    } catch (err) {
      console.warn('[apiRouter] getStaff: fallback a local', err.message);
      return localApi.getStaff(userId);
    }
  },

  async syncStaffToLocal(staffList, userId) {
    return localApi.syncStaff(staffList, userId);
  },

  // ===== SESIONES DE CAJA =====
  async getActiveCashSession(terminalId, sessionScope) {
    if (!_isOnline) return localApi.getActiveCashSession(terminalId, sessionScope);
    try {
      const { cashSessionService } = await import('./cashSessionService');
      return await cashSessionService.getActiveSession(sessionScope || 'terminal');
    } catch (err) {
      console.warn('[apiRouter] getActiveCashSession: fallback a local', err.message);
      return localApi.getActiveCashSession(terminalId, sessionScope);
    }
  },

  async openCashSession(data) {
    if (!_isOnline) return localApi.openCashSession(data);
    try {
      const { cashSessionService } = await import('./cashSessionService');
      return await cashSessionService.openSession(data.staff_name, data.opening_fund, data.staff_id, data.session_scope || 'terminal');
    } catch (err) {
      console.warn('[apiRouter] openCashSession: fallback a local', err.message);
      return localApi.openCashSession(data);
    }
  },

  async closeCashSession(id) {
    if (!_isOnline) return localApi.closeCashSession(id);
    try {
      const { cashSessionService } = await import('./cashSessionService');
      return await cashSessionService.closeSession(id);
    } catch (err) {
      console.warn('[apiRouter] closeCashSession: fallback a local', err.message);
      return localApi.closeCashSession(id);
    }
  },

  // ===== MOVIMIENTOS DE CAJA =====
  async createCashMovement(data) {
    if (!_isOnline) return localApi.createCashMovement(data);
    try {
      const { error } = await supabase.from('cash_movements').insert([data]);
      if (error) throw error;
      return data;
    } catch (err) {
      console.warn('[apiRouter] createCashMovement: fallback a local', err.message);
      return localApi.createCashMovement(data);
    }
  },

  // ===== LICENCIA =====
  async cacheLicense(data) {
    return localApi.cacheLicense(data);
  },

  async validateLicenseOffline(userId) {
    return localApi.validateLicense(userId);
  },

  // ===== FOLIOS =====
  async getNextFolio(terminalName) {
    return localApi.getNextFolio(terminalName);
  },

  // ===== COLA DE SINCRONIZACION =====
  async getPendingQueue() {
    return localApi.getPendingQueue();
  },

  async getQueueStats() {
    return localApi.getQueueStats();
  },

  async updateQueueItem(id, data) {
    return localApi.updateQueueItem(id, data);
  },

  async updateSaleSyncStatus(id, data) {
    return localApi.updateSaleSyncStatus(id, data);
  },

  async bulkSyncProducts(products, userId) {
    return localApi.bulkSyncProducts(products, userId);
  },

  async getOfflineStatus(userId) {
    return localApi.getStatus(userId);
  },

  // ===== STOCK =====
  async updateProductStock(id, newStock) {
    if (!_isOnline) {
      return localApi.updateProduct(id, { stock: newStock });
    }
    try {
      const { data, error } = await supabase.from('products').update({ stock: newStock }).eq('id', id).select().single();
      if (error) throw error;
      return data;
    } catch (err) {
      console.warn('[apiRouter] updateProductStock: fallback a local', err.message);
      return localApi.updateProduct(id, { stock: newStock });
    }
  }
};
