import { localApi } from './localApi';
import { supabase } from '../supabase';
import { productService } from './productService';
import { salesService } from './salesService';
import { cashSessionService } from './cashSessionService';

let syncInProgress = false;

export const syncService = {
  isSyncing() {
    return syncInProgress;
  },

  async pushPendingOperations(onProgress) {
    if (syncInProgress) {
      console.log('[SyncService] Ya hay una sincronizacion en progreso');
      return { success: 0, failed: 0, conflicts: 0 };
    }

    syncInProgress = true;
    let successCount = 0;
    let failedCount = 0;
    let conflictCount = 0;

    try {
      const queue = await localApi.getPendingQueue();
      if (!queue || queue.length === 0) {
        console.log('[SyncService] Cola de sincronizacion vacia');
        return { success: 0, failed: 0, conflicts: 0 };
      }

      console.log(`[SyncService] ${queue.length} operaciones pendientes`);

      for (let i = 0; i < queue.length; i++) {
        const item = queue[i];
        if (onProgress) {
          onProgress({ current: i + 1, total: queue.length, operation: item.operation_type });
        }

        try {
          await processQueueItem(item);
          await localApi.updateQueueItem(item.id, {
            status: 'completed',
            processed_at: new Date().toISOString()
          });
          successCount++;
        } catch (error) {
          console.error(`[SyncService] Error procesando item ${item.id}:`, error.message);
          const newRetryCount = (item.retry_count || 0) + 1;
          const newStatus = newRetryCount >= item.max_retries ? 'failed' : 'pending';
          const conflict = error.message && (
            error.message.includes('conflict') ||
            error.message.includes('23505')
          );

          await localApi.updateQueueItem(item.id, {
            status: conflict ? 'conflict' : newStatus,
            retry_count: newRetryCount,
            error_message: error.message
          });

          if (conflict) conflictCount++;
          else if (newStatus === 'failed') failedCount++;
        }
      }
    } catch (error) {
      console.error('[SyncService] Error en pushPendingOperations:', error);
    } finally {
      syncInProgress = false;
    }

    return { success: successCount, failed: failedCount, conflicts: conflictCount };
  },

  async pullProductsFromCloud(userId) {
    try {
      console.log('[SyncService] Descargando productos de la nube...');
      const data = await productService.getProducts({ forceRefresh: true });
      if (data && data.length > 0) {
        await localApi.bulkSyncProducts(data, userId);
        console.log(`[SyncService] ${data.length} productos sincronizados localmente`);
      }
      return data;
    } catch (error) {
      console.error('[SyncService] Error pullProductsFromCloud:', error);
      throw error;
    }
  },

  async pullStaffFromCloud(userId) {
    try {
      console.log('[SyncService] Descargando personal de la nube...');
      const { data, error } = await supabase.from('staff').select('*');
      if (error) throw error;
      if (data && data.length > 0) {
        await localApi.syncStaff(data, userId);
        console.log(`[SyncService] ${data.length} empleados sincronizados localmente`);
      }
      return data;
    } catch (error) {
      console.error('[SyncService] Error pullStaffFromCloud:', error);
      throw error;
    }
  },

  async cacheLicenseData(userId) {
    try {
      const { data, error } = await supabase
        .from('invitation_codes')
        .select('id, expires_at, license_type, max_registers')
        .eq('used_by', userId)
        .maybeSingle();

      if (error) throw error;

      await localApi.cacheLicense({
        user_id: userId,
        invitation_code_id: data?.id || null,
        license_type: data?.license_type || 'monocaja',
        max_registers: data?.max_registers || 1,
        expires_at: data?.expires_at || null
      });

      return data;
    } catch (error) {
      console.error('[SyncService] Error cacheLicenseData:', error);
      throw error;
    }
  },

  async fullSync(userId, onProgress) {
    console.log('[SyncService] Iniciando sincronizacion completa...');

    const steps = [
      { label: 'Subiendo operaciones pendientes', fn: async () => {
        onProgress?.({ phase: 'push', detail: 'Enviando operaciones locales a la nube...' });
        return this.pushPendingOperations();
      }},
      { label: 'Descargando productos', fn: async () => {
        onProgress?.({ phase: 'pull_products', detail: 'Descargando catalogo de productos...' });
        return this.pullProductsFromCloud(userId);
      }},
      { label: 'Descargando personal', fn: async () => {
        onProgress?.({ phase: 'pull_staff', detail: 'Descargando lista de empleados...' });
        return this.pullStaffFromCloud(userId);
      }},
      { label: 'Actualizando licencia', fn: async () => {
        onProgress?.({ phase: 'license', detail: 'Verificando estado de licencia...' });
        return this.cacheLicenseData(userId);
      }}
    ];

    for (const step of steps) {
      try {
        console.log(`[SyncService] ${step.label}...`);
        await step.fn();
      } catch (error) {
        console.error(`[SyncService] Error en "${step.label}":`, error);
      }
    }

    console.log('[SyncService] Sincronizacion completa finalizada');
    return true;
  }
};

async function processQueueItem(item) {
  const payload = JSON.parse(item.payload);

  switch (item.operation_type) {
    case 'create_sale': {
      const result = await salesService.createSale(payload);
      if (item.entity_id && result) {
        await localApi.updateSaleSyncStatus(item.entity_id, {
          sync_status: 'synced',
          cloud_id: result.id || result.sale_id || null
        });
      }
      break;
    }

    case 'create_product': {
      await productService.createProduct(payload);
      break;
    }

    case 'update_product': {
      const cloudId = payload.cloud_id || payload.id;
      if (cloudId) {
        await productService.updateProduct(cloudId, payload);
      }
      break;
    }

    case 'delete_product': {
      if (payload.cloud_id) {
        await productService.deleteProduct(payload.cloud_id);
      } else if (payload.id) {
        const { error } = await supabase.rpc('delete_products_by_ids', { p_ids: [payload.id] });
        if (error) throw error;
      }
      break;
    }

    case 'open_cash_session': {
      await cashSessionService.openSession(
        payload.staff_name,
        payload.opening_fund,
        payload.staff_id,
        payload.session_scope || 'terminal'
      );
      break;
    }

    case 'close_cash_session': {
      if (payload.cloud_id) {
        await cashSessionService.closeSession(payload.cloud_id);
      }
      break;
    }

    case 'create_cash_movement': {
      const { error } = await supabase.from('cash_movements').insert([payload]);
      if (error) throw error;
      break;
    }

    default:
      console.warn(`[SyncService] Operacion desconocida: ${item.operation_type}`);
  }
}
