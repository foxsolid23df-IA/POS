const express = require('express');
const router = express.Router();
const offlineController = require('../controllers/offlineController');

// ========== PRODUCTOS ==========
router.get('/products', offlineController.getProducts);
router.get('/products/barcode/:barcode', offlineController.getProductByBarcode);
router.post('/products', offlineController.createProduct);
router.put('/products/:id', offlineController.updateProduct);
router.delete('/products/:id', offlineController.deleteProduct);
router.post('/products/bulk-sync', offlineController.bulkSyncProducts);

// ========== VENTAS ==========
router.post('/sales', offlineController.createSale);
router.get('/sales', offlineController.getSales);
router.get('/sales/pending', offlineController.getPendingSales);
router.get('/sales/since', offlineController.getSalesSince);
router.get('/sales/:id', offlineController.getSaleById);
router.patch('/sales/:id/sync', offlineController.updateSaleSyncStatus);

// ========== PERSONAL ==========
router.post('/staff/sync', offlineController.syncStaff);
router.post('/staff/validate-pin', offlineController.validateStaffPin);
router.get('/staff', offlineController.getStaff);
router.post('/staff/fingerprint', offlineController.getStaffByFingerprint);

// ========== SESIONES DE CAJA ==========
router.post('/cash-sessions', offlineController.openCashSession);
router.get('/cash-sessions/active', offlineController.getActiveCashSession);
router.patch('/cash-sessions/:id/close', offlineController.closeCashSession);

// ========== MOVIMIENTOS DE CAJA ==========
router.post('/cash-movements', offlineController.createCashMovement);
router.get('/cash-movements', offlineController.getCashMovements);

// ========== LICENCIA ==========
router.post('/license/cache', offlineController.cacheLicense);
router.get('/license/validate', offlineController.validateLicense);

// ========== FOLIOS ==========
router.post('/folios/next', offlineController.getNextFolio);

// ========== COLA DE SINCRONIZACION ==========
router.post('/queue', offlineController.addToQueue);
router.get('/queue/pending', offlineController.getPendingQueue);
router.get('/queue/stats', offlineController.getQueueStats);
router.patch('/queue/:id', offlineController.updateQueueItem);

// ========== STATUS GENERAL ==========
router.get('/status', offlineController.getStatus);

module.exports = router;
