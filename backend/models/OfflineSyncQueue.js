const { DataTypes } = require('sequelize');
const sequelize = require('../db/conexion');

const OfflineSyncQueue = sequelize.define('OfflineSyncQueue', {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true
    },
    operation_type: {
        type: DataTypes.STRING,
        allowNull: false,
        comment: 'Tipo de operacion: create_sale, update_product, open_cash_session, etc.'
    },
    entity_type: {
        type: DataTypes.STRING,
        allowNull: false,
        comment: 'Entidad: sale, product, staff, cash_session, cash_movement, cash_cut'
    },
    entity_id: {
        type: DataTypes.INTEGER,
        allowNull: true,
        comment: 'ID local de la entidad afectada'
    },
    payload: {
        type: DataTypes.TEXT,
        allowNull: false,
        comment: 'JSON con los datos completos de la operacion'
    },
    status: {
        type: DataTypes.ENUM('pending', 'processing', 'completed', 'failed', 'conflict'),
        defaultValue: 'pending',
        allowNull: false
    },
    retry_count: {
        type: DataTypes.INTEGER,
        defaultValue: 0
    },
    max_retries: {
        type: DataTypes.INTEGER,
        defaultValue: 5
    },
    error_message: {
        type: DataTypes.TEXT,
        allowNull: true
    },
    created_at: {
        type: DataTypes.DATE,
        allowNull: false,
        defaultValue: DataTypes.NOW
    },
    processed_at: {
        type: DataTypes.DATE,
        allowNull: true
    }
}, {
    timestamps: false,
    freezeTableName: true,
    indexes: [
        { fields: ['status'] },
        { fields: ['entity_type'] },
        { fields: ['operation_type'] },
        { fields: ['created_at'] }
    ]
});

module.exports = { OfflineSyncQueue };
