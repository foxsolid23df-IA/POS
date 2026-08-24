const { DataTypes } = require('sequelize');
const sequelize = require('../db/conexion');

const OfflineProduct = sequelize.define('OfflineProduct', {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true
    },
    cloud_id: {
        type: DataTypes.INTEGER,
        allowNull: true,
        comment: 'ID del producto en Supabase'
    },
    user_id: {
        type: DataTypes.STRING,
        allowNull: false
    },
    name: {
        type: DataTypes.STRING,
        allowNull: false
    },
    price: {
        type: DataTypes.FLOAT,
        allowNull: false
    },
    cost_price: {
        type: DataTypes.FLOAT,
        defaultValue: 0
    },
    wholesale_price: {
        type: DataTypes.FLOAT,
        defaultValue: 0
    },
    special_price: {
        type: DataTypes.FLOAT,
        defaultValue: 0
    },
    special_price_2: {
        type: DataTypes.FLOAT,
        defaultValue: 0
    },
    suggested_price: {
        type: DataTypes.FLOAT,
        defaultValue: 0
    },
    wholesale_from_qty: {
        type: DataTypes.FLOAT,
        allowNull: true
    },
    special_from_qty: {
        type: DataTypes.FLOAT,
        allowNull: true
    },
    stock: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0
    },
    min_stock: {
        type: DataTypes.INTEGER,
        defaultValue: 0
    },
    barcode: {
        type: DataTypes.STRING,
        allowNull: true
    },
    box_units: {
        type: DataTypes.INTEGER,
        allowNull: true
    },
    box_price: {
        type: DataTypes.FLOAT,
        allowNull: true
    },
    box_special_price: {
        type: DataTypes.FLOAT,
        allowNull: true
    },
    box_special_from_qty: {
        type: DataTypes.FLOAT,
        allowNull: true
    },
    box_barcode: {
        type: DataTypes.STRING,
        allowNull: true
    },
    sell_by_box_only: {
        type: DataTypes.BOOLEAN,
        defaultValue: false
    },
    image_url: {
        type: DataTypes.TEXT,
        allowNull: true
    },
    merma: {
        type: DataTypes.INTEGER,
        defaultValue: 0
    },
    unit: {
        type: DataTypes.STRING,
        defaultValue: 'PZA'
    },
    iva: {
        type: DataTypes.FLOAT,
        defaultValue: 0
    },
    wholesale_unit: {
        type: DataTypes.STRING,
        allowNull: true
    },
    brand: {
        type: DataTypes.STRING,
        allowNull: true
    },
    supplier: {
        type: DataTypes.STRING,
        allowNull: true
    },
    category: {
        type: DataTypes.STRING,
        allowNull: true
    },
    metadata: {
        type: DataTypes.TEXT,
        allowNull: true
    },
    notes: {
        type: DataTypes.TEXT,
        allowNull: true
    },
    sync_status: {
        type: DataTypes.ENUM('synced', 'pending_create', 'pending_update', 'pending_delete'),
        defaultValue: 'synced',
        allowNull: false
    },
    last_synced_at: {
        type: DataTypes.DATE,
        allowNull: true
    }
}, {
    timestamps: false,
    freezeTableName: true,
    indexes: [
        { fields: ['cloud_id'] },
        { fields: ['barcode'] },
        { fields: ['box_barcode'] },
        { fields: ['sync_status'] },
        { fields: ['user_id'] }
    ]
});

module.exports = { OfflineProduct };
