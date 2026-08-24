const { OfflineProduct } = require('../models/OfflineProduct');
const { OfflineSale } = require('../models/OfflineSale');
const { OfflineSaleItem } = require('../models/OfflineSaleItem');
const { OfflineSalePayment } = require('../models/OfflineSalePayment');
const { OfflineStaff } = require('../models/OfflineStaff');
const { OfflineCashSession } = require('../models/OfflineCashSession');
const { OfflineCashMovement } = require('../models/OfflineCashMovement');
const { OfflineLicense } = require('../models/OfflineLicense');
const { OfflineFolioCounter } = require('../models/OfflineFolioCounter');
const { OfflineSyncQueue } = require('../models/OfflineSyncQueue');
const bcrypt = require('bcryptjs');

const offlineController = {
    // ========== PRODUCTOS ==========
    async getProducts(req, res) {
        try {
            const { user_id } = req.query;
            const where = {};
            if (user_id) where.user_id = user_id;
            const products = await OfflineProduct.findAll({ where, order: [['id', 'DESC']] });
            res.json(products);
        } catch (error) {
            console.error('[Offline] Error getProducts:', error);
            res.status(500).json({ message: error.message });
        }
    },

    async getProductByBarcode(req, res) {
        try {
            const { barcode } = req.params;
            const product = await OfflineProduct.findOne({
                where: {
                    $or: [
                        { barcode: barcode },
                        { box_barcode: barcode }
                    ]
                }
            });
            res.json(product);
        } catch (error) {
            console.error('[Offline] Error getProductByBarcode:', error);
            res.status(500).json({ message: error.message });
        }
    },

    async createProduct(req, res) {
        try {
            const product = await OfflineProduct.create({
                ...req.body,
                sync_status: 'pending_create'
            });
            await addToSyncQueue('create_product', 'product', product.id, req.body);
            res.status(201).json(product);
        } catch (error) {
            console.error('[Offline] Error createProduct:', error);
            res.status(400).json({ message: error.message });
        }
    },

    async updateProduct(req, res) {
        try {
            const { id } = req.params;
            const product = await OfflineProduct.findByPk(id);
            if (!product) return res.status(404).json({ message: 'Producto no encontrado' });
            await product.update({
                ...req.body,
                sync_status: 'pending_update'
            });
            await addToSyncQueue('update_product', 'product', id, req.body);
            res.json(product);
        } catch (error) {
            console.error('[Offline] Error updateProduct:', error);
            res.status(400).json({ message: error.message });
        }
    },

    async deleteProduct(req, res) {
        try {
            const { id } = req.params;
            const product = await OfflineProduct.findByPk(id);
            if (!product) return res.status(404).json({ message: 'Producto no encontrado' });
            await product.update({ sync_status: 'pending_delete' });
            await addToSyncQueue('delete_product', 'product', id, { id });
            res.json({ message: 'Producto marcado para eliminacion' });
        } catch (error) {
            console.error('[Offline] Error deleteProduct:', error);
            res.status(400).json({ message: error.message });
        }
    },

    async bulkSyncProducts(req, res) {
        try {
            const { products, user_id } = req.body;
            let created = 0, updated = 0;
            for (const p of products) {
                const existing = await OfflineProduct.findOne({ where: { cloud_id: p.id } });
                const data = {
                    cloud_id: p.id,
                    user_id: user_id,
                    name: p.name,
                    price: p.price,
                    cost_price: p.cost_price || 0,
                    wholesale_price: p.wholesale_price || 0,
                    special_price: p.special_price || 0,
                    special_price_2: p.special_price_2 || 0,
                    suggested_price: p.suggested_price || 0,
                    wholesale_from_qty: p.wholesale_from_qty || null,
                    special_from_qty: p.special_from_qty || null,
                    stock: p.stock || 0,
                    min_stock: p.min_stock || 0,
                    barcode: p.barcode || null,
                    box_units: p.box_units || null,
                    box_price: p.box_price || null,
                    box_special_price: p.box_special_price || null,
                    box_special_from_qty: p.box_special_from_qty || null,
                    box_barcode: p.box_barcode || null,
                    sell_by_box_only: p.sell_by_box_only || false,
                    image_url: p.image_url || null,
                    merma: p.merma || 0,
                    unit: p.unit || 'PZA',
                    iva: p.iva || 0,
                    wholesale_unit: p.wholesale_unit || null,
                    brand: p.brand || null,
                    supplier: p.supplier || null,
                    category: p.category || null,
                    notes: p.notes || null,
                    sync_status: 'synced',
                    last_synced_at: new Date()
                };
                if (existing) {
                    await existing.update(data);
                    updated++;
                } else {
                    await OfflineProduct.create(data);
                    created++;
                }
            }
            res.json({ created, updated });
        } catch (error) {
            console.error('[Offline] Error bulkSyncProducts:', error);
            res.status(500).json({ message: error.message });
        }
    },

    // ========== VENTAS ==========
    async createSale(req, res) {
        try {
            const { items, payments, ...saleData } = req.body;

            const sale = await OfflineSale.create({
                ...saleData,
                sync_status: 'pending'
            });

            if (items && items.length > 0) {
                const saleItems = items.map(item => ({
                    ...item,
                    offline_sale_id: sale.id
                }));
                await OfflineSaleItem.bulkCreate(saleItems);
            }

            if (payments && payments.length > 0) {
                const salePayments = payments.map(p => ({
                    ...p,
                    offline_sale_id: sale.id
                }));
                await OfflineSalePayment.bulkCreate(salePayments);
            }

            await addToSyncQueue('create_sale', 'sale', sale.id, req.body);

            res.status(201).json(sale);
        } catch (error) {
            console.error('[Offline] Error createSale:', error);
            res.status(400).json({ message: error.message });
        }
    },

    async getSales(req, res) {
        try {
            const { user_id, limit = 100, offset = 0 } = req.query;
            const where = {};
            if (user_id) where.user_id = user_id;
            const sales = await OfflineSale.findAll({
                where,
                order: [['created_at_local', 'DESC']],
                limit: parseInt(limit),
                offset: parseInt(offset)
            });
            res.json(sales);
        } catch (error) {
            console.error('[Offline] Error getSales:', error);
            res.status(500).json({ message: error.message });
        }
    },

    async getSaleById(req, res) {
        try {
            const { id } = req.params;
            const sale = await OfflineSale.findByPk(id, {
                include: [
                    { model: OfflineSaleItem, as: 'items' },
                    { model: OfflineSalePayment, as: 'payments' }
                ]
            });
            if (!sale) return res.status(404).json({ message: 'Venta no encontrada' });
            res.json(sale);
        } catch (error) {
            console.error('[Offline] Error getSaleById:', error);
            res.status(500).json({ message: error.message });
        }
    },

    async getSalesSince(req, res) {
        try {
            const { startTime, terminal_id } = req.query;
            const where = {};
            if (startTime) {
                where.created_at_local = {};
                where.created_at_local.$gte = new Date(startTime);
            }
            if (terminal_id) {
                where.terminal_id = terminal_id;
            }
            const sales = await OfflineSale.findAll({
                where,
                order: [['created_at_local', 'DESC']]
            });
            res.json(sales);
        } catch (error) {
            console.error('[Offline] Error getSalesSince:', error);
            res.status(500).json({ message: error.message });
        }
    },

    async getPendingSales(req, res) {
        try {
            const sales = await OfflineSale.findAll({
                where: { sync_status: 'pending' },
                order: [['created_at_local', 'ASC']]
            });
            res.json(sales);
        } catch (error) {
            console.error('[Offline] Error getPendingSales:', error);
            res.status(500).json({ message: error.message });
        }
    },

    async updateSaleSyncStatus(req, res) {
        try {
            const { id } = req.params;
            const { sync_status, cloud_id, sync_error } = req.body;
            const sale = await OfflineSale.findByPk(id);
            if (!sale) return res.status(404).json({ message: 'Venta no encontrada' });
            await sale.update({
                sync_status,
                cloud_id: cloud_id || sale.cloud_id,
                sync_error: sync_error || null,
                retry_count: sync_status === 'failed' ? (sale.retry_count + 1) : sale.retry_count,
                last_sync_attempt: new Date()
            });
            res.json(sale);
        } catch (error) {
            console.error('[Offline] Error updateSaleSyncStatus:', error);
            res.status(500).json({ message: error.message });
        }
    },

    // ========== PERSONAL / STAFF ==========
    async syncStaff(req, res) {
        try {
            const { staffList, user_id } = req.body;
            let created = 0, updated = 0;
            for (const s of staffList) {
                const existing = await OfflineStaff.findOne({ where: { cloud_id: s.id } });
                const data = {
                    cloud_id: s.id,
                    user_id: user_id,
                    name: s.name,
                    last_name: s.last_name || '',
                    role: s.role || 'cajero',
                    permissions: s.permissions ? JSON.stringify(s.permissions) : null,
                    auth_method: s.auth_method || 'pin',
                    fingerprint_data: s.fingerprint_data || null,
                    active: s.active !== undefined ? s.active : true,
                    last_synced_at: new Date()
                };
                if (existing) {
                    await existing.update(data);
                    updated++;
                } else {
                    await OfflineStaff.create(data);
                    created++;
                }
            }
            res.json({ created, updated });
        } catch (error) {
            console.error('[Offline] Error syncStaff:', error);
            res.status(500).json({ message: error.message });
        }
    },

    async validateStaffPin(req, res) {
        try {
            const { pin, user_id } = req.body;
            const staffList = await OfflineStaff.findAll({
                where: { user_id, active: true }
            });

            for (const staff of staffList) {
                if (!staff.pin_hash) continue;
                const match = await bcrypt.compare(String(pin).trim(), staff.pin_hash);
                if (match) {
                    return res.json({
                        id: staff.cloud_id,
                        name: staff.name,
                        last_name: staff.last_name,
                        role: staff.role,
                        permissions: staff.permissions ? JSON.parse(staff.permissions) : {},
                        auth_method: staff.auth_method,
                        active: staff.active
                    });
                }
            }

            res.status(401).json({ message: 'PIN invalido o empleado inactivo' });
        } catch (error) {
            console.error('[Offline] Error validateStaffPin:', error);
            res.status(500).json({ message: error.message });
        }
    },

    async getStaff(req, res) {
        try {
            const { user_id } = req.query;
            const where = {};
            if (user_id) where.user_id = user_id;
            const staff = await OfflineStaff.findAll({ where });
            res.json(staff);
        } catch (error) {
            console.error('[Offline] Error getStaff:', error);
            res.status(500).json({ message: error.message });
        }
    },

    async getStaffByFingerprint(req, res) {
        try {
            const { fingerprint_data } = req.body;
            const staff = await OfflineStaff.findOne({
                where: { fingerprint_data, active: true }
            });
            if (!staff) return res.status(404).json({ message: 'Huella no registrada' });
            res.json(staff);
        } catch (error) {
            console.error('[Offline] Error getStaffByFingerprint:', error);
            res.status(500).json({ message: error.message });
        }
    },

    // ========== SESIONES DE CAJA ==========
    async openCashSession(req, res) {
        try {
            const session = await OfflineCashSession.create({
                ...req.body,
                sync_status: 'pending'
            });
            await addToSyncQueue('open_cash_session', 'cash_session', session.id, req.body);
            res.status(201).json(session);
        } catch (error) {
            console.error('[Offline] Error openCashSession:', error);
            res.status(400).json({ message: error.message });
        }
    },

    async getActiveCashSession(req, res) {
        try {
            const { terminal_id, session_scope } = req.query;
            const where = { status: 'open' };
            if (terminal_id) where.terminal_id = terminal_id;
            if (session_scope) where.session_scope = session_scope;
            const session = await OfflineCashSession.findOne({
                where,
                order: [['opened_at', 'DESC']]
            });
            res.json(session);
        } catch (error) {
            console.error('[Offline] Error getActiveCashSession:', error);
            res.status(500).json({ message: error.message });
        }
    },

    async closeCashSession(req, res) {
        try {
            const { id } = req.params;
            const session = await OfflineCashSession.findByPk(id);
            if (!session) return res.status(404).json({ message: 'Sesion no encontrada' });
            await session.update({
                status: 'closed',
                closed_at: new Date().toISOString(),
                sync_status: 'pending'
            });
            await addToSyncQueue('close_cash_session', 'cash_session', id, { closed_at: new Date().toISOString() });
            res.json(session);
        } catch (error) {
            console.error('[Offline] Error closeCashSession:', error);
            res.status(500).json({ message: error.message });
        }
    },

    // ========== MOVIMIENTOS DE CAJA ==========
    async createCashMovement(req, res) {
        try {
            const movement = await OfflineCashMovement.create({
                ...req.body,
                sync_status: 'pending'
            });
            await addToSyncQueue('create_cash_movement', 'cash_movement', movement.id, req.body);
            res.status(201).json(movement);
        } catch (error) {
            console.error('[Offline] Error createCashMovement:', error);
            res.status(400).json({ message: error.message });
        }
    },

    async getCashMovements(req, res) {
        try {
            const { user_id, cash_session_id } = req.query;
            const where = {};
            if (user_id) where.user_id = user_id;
            if (cash_session_id) where.cash_session_id = cash_session_id;
            const movements = await OfflineCashMovement.findAll({
                where,
                order: [['created_at_local', 'DESC']]
            });
            res.json(movements);
        } catch (error) {
            console.error('[Offline] Error getCashMovements:', error);
            res.status(500).json({ message: error.message });
        }
    },

    // ========== LICENCIA ==========
    async cacheLicense(req, res) {
        try {
            const { user_id, invitation_code_id, license_type, max_registers, expires_at } = req.body;
            const [license, created] = await OfflineLicense.upsert({
                user_id,
                invitation_code_id,
                license_type: license_type || 'monocaja',
                max_registers: max_registers || 1,
                expires_at: expires_at || null,
                last_online_validation: new Date(),
                is_valid: true
            });
            res.json(license);
        } catch (error) {
            console.error('[Offline] Error cacheLicense:', error);
            res.status(500).json({ message: error.message });
        }
    },

    async validateLicense(req, res) {
        try {
            const { user_id } = req.query;
            const license = await OfflineLicense.findOne({ where: { user_id } });
            if (!license) {
                return res.json({ valid: false, reason: 'no_license', graceRemaining: 0 });
            }
            if (!license.is_valid) {
                return res.json({ valid: false, reason: 'invalid', graceRemaining: 0 });
            }
            const now = new Date();
            if (license.expires_at && now > new Date(license.expires_at)) {
                const graceEnd = new Date(license.last_online_validation);
                graceEnd.setDate(graceEnd.getDate() + license.offline_grace_days);
                if (now > graceEnd) {
                    return res.json({ valid: false, reason: 'expired_grace', graceRemaining: 0 });
                }
                const remaining = Math.ceil((graceEnd - now) / (1000 * 60 * 60 * 24));
                return res.json({ valid: true, reason: 'grace_period', graceRemaining: remaining });
            }
            return res.json({ valid: true, reason: 'valid', graceRemaining: license.offline_grace_days });
        } catch (error) {
            console.error('[Offline] Error validateLicense:', error);
            res.status(500).json({ message: error.message });
        }
    },

    // ========== FOLIOS ==========
    async getNextFolio(req, res) {
        try {
            const { terminal_name } = req.body;
            if (!terminal_name) return res.status(400).json({ message: 'terminal_name requerido' });

            let counter = await OfflineFolioCounter.findOne({ where: { terminal_name } });
            if (!counter) {
                const prefix = terminal_name.replace(/[^a-zA-Z0-9]/g, '') + '-';
                counter = await OfflineFolioCounter.create({
                    terminal_name,
                    prefix,
                    current_counter: 1
                });
            }

            const folio = counter.prefix + String(counter.current_counter).padStart(5, '0');
            await counter.increment('current_counter');
            res.json({ folio, counter: counter.current_counter - 1 });
        } catch (error) {
            console.error('[Offline] Error getNextFolio:', error);
            res.status(500).json({ message: error.message });
        }
    },

    // ========== COLA DE SINCRONIZACION ==========
    async addToQueue(req, res) {
        try {
            const item = await addToSyncQueue(
                req.body.operation_type,
                req.body.entity_type,
                req.body.entity_id,
                req.body.payload
            );
            res.status(201).json(item);
        } catch (error) {
            console.error('[Offline] Error addToQueue:', error);
            res.status(500).json({ message: error.message });
        }
    },

    async getPendingQueue(req, res) {
        try {
            const items = await OfflineSyncQueue.findAll({
                where: { status: ['pending', 'failed'] },
                order: [['created_at', 'ASC']]
            });
            res.json(items);
        } catch (error) {
            console.error('[Offline] Error getPendingQueue:', error);
            res.status(500).json({ message: error.message });
        }
    },

    async updateQueueItem(req, res) {
        try {
            const { id } = req.params;
            const item = await OfflineSyncQueue.findByPk(id);
            if (!item) return res.status(404).json({ message: 'Item no encontrado' });
            await item.update(req.body);
            res.json(item);
        } catch (error) {
            console.error('[Offline] Error updateQueueItem:', error);
            res.status(500).json({ message: error.message });
        }
    },

    async getQueueStats(req, res) {
        try {
            const pending = await OfflineSyncQueue.count({ where: { status: ['pending', 'failed'] } });
            const completed = await OfflineSyncQueue.count({ where: { status: 'completed' } });
            const conflicts = await OfflineSyncQueue.count({ where: { status: 'conflict' } });
            res.json({ pending, completed, conflicts, total: pending + completed + conflicts });
        } catch (error) {
            console.error('[Offline] Error getQueueStats:', error);
            res.status(500).json({ message: error.message });
        }
    },

    // ========== STATUS ==========
    async getStatus(req, res) {
        try {
            const { user_id } = req.query;
            const where = user_id ? { user_id } : {};
            const [pendingSales, pendingProducts, pendingQueue, productCount, saleCount] = await Promise.all([
                OfflineSale.count({ where: { ...where, sync_status: 'pending' } }),
                OfflineProduct.count({ where: { ...where, sync_status: ['pending_create', 'pending_update', 'pending_delete'] } }),
                OfflineSyncQueue.count({ where: { status: ['pending', 'failed'] } }),
                OfflineProduct.count({ where }),
                OfflineSale.count({ where })
            ]);
            res.json({
                pendingSales,
                pendingProducts,
                pendingQueue,
                totalProducts: productCount,
                totalSales: saleCount,
                canOperate: true
            });
        } catch (error) {
            console.error('[Offline] Error getStatus:', error);
            res.status(500).json({ message: error.message });
        }
    }
};

async function addToSyncQueue(operationType, entityType, entityId, payload) {
    return await OfflineSyncQueue.create({
        operation_type: operationType,
        entity_type: entityType,
        entity_id: entityId,
        payload: JSON.stringify(payload),
        status: 'pending'
    });
}

module.exports = offlineController;
