const { DataTypes } = require('sequelize');
const sequelize = require('../db/conexion');

const OfflineSale = sequelize.define('OfflineSale', {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true
    },
    cloud_id: {
        type: DataTypes.INTEGER,
        allowNull: true,
        comment: 'ID de la venta en Supabase (se asigna al sincronizar)'
    },
    user_id: {
        type: DataTypes.STRING,
        allowNull: false
    },
    folio: {
        type: DataTypes.STRING,
        allowNull: false,
        comment: 'Folio local (ej: C1-00042)'
    },
    total: {
        type: DataTypes.FLOAT,
        allowNull: false
    },
    subtotal: {
        type: DataTypes.FLOAT,
        defaultValue: 0
    },
    tax_amount: {
        type: DataTypes.FLOAT,
        defaultValue: 0
    },
    currency: {
        type: DataTypes.STRING,
        defaultValue: 'MXN'
    },
    exchange_rate: {
        type: DataTypes.FLOAT,
        allowNull: true
    },
    amount_usd: {
        type: DataTypes.FLOAT,
        allowNull: true
    },
    payment_method: {
        type: DataTypes.STRING,
        allowNull: true
    },
    terminal_id: {
        type: DataTypes.STRING,
        allowNull: true
    },
    terminal_name: {
        type: DataTypes.STRING,
        allowNull: true
    },
    staff_name: {
        type: DataTypes.STRING,
        allowNull: true
    },
    sale_type: {
        type: DataTypes.ENUM('contado', 'credito', 'pedido'),
        defaultValue: 'contado'
    },
    sale_status: {
        type: DataTypes.STRING,
        defaultValue: 'completed'
    },
    customer_id: {
        type: DataTypes.INTEGER,
        allowNull: true
    },
    customer_name: {
        type: DataTypes.STRING,
        allowNull: true
    },
    paid_amount: {
        type: DataTypes.FLOAT,
        defaultValue: 0
    },
    balance: {
        type: DataTypes.FLOAT,
        defaultValue: 0
    },
    due_date: {
        type: DataTypes.DATEONLY,
        allowNull: true
    },
    billing_issuer_id: {
        type: DataTypes.INTEGER,
        allowNull: true
    },
    pin_facturacion: {
        type: DataTypes.STRING,
        allowNull: true
    },
    affect_inventory: {
        type: DataTypes.BOOLEAN,
        defaultValue: true
    },
    replacement_sale_id: {
        type: DataTypes.INTEGER,
        allowNull: true
    },
    replacement_reason: {
        type: DataTypes.TEXT,
        allowNull: true
    },
    sync_status: {
        type: DataTypes.ENUM('pending', 'synced', 'conflict', 'failed'),
        defaultValue: 'pending',
        allowNull: false,
        comment: 'Estado de sincronizacion: pending=pendiente, synced=subida, conflict=conflicto, failed=error'
    },
    sync_error: {
        type: DataTypes.TEXT,
        allowNull: true,
        comment: 'Mensaje de error si fallo la sincronizacion'
    },
    retry_count: {
        type: DataTypes.INTEGER,
        defaultValue: 0
    },
    last_sync_attempt: {
        type: DataTypes.DATE,
        allowNull: true
    },
    created_at_local: {
        type: DataTypes.DATE,
        allowNull: false,
        defaultValue: DataTypes.NOW
    }
}, {
    timestamps: false,
    freezeTableName: true,
    indexes: [
        { fields: ['folio'] },
        { fields: ['sync_status'] },
        { fields: ['user_id'] },
        { fields: ['terminal_id'] },
        { fields: ['created_at_local'] }
    ]
});

module.exports = { OfflineSale };
