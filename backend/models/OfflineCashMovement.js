const { DataTypes } = require('sequelize');
const sequelize = require('../db/conexion');

const OfflineCashMovement = sequelize.define('OfflineCashMovement', {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true
    },
    cloud_id: {
        type: DataTypes.INTEGER,
        allowNull: true
    },
    user_id: {
        type: DataTypes.STRING,
        allowNull: false
    },
    cash_session_id: {
        type: DataTypes.INTEGER,
        allowNull: true,
        comment: 'ID local de la sesion de caja'
    },
    static_session_id: {
        type: DataTypes.STRING,
        allowNull: true,
        comment: 'UUID cloud de la sesion de caja'
    },
    staff_name: {
        type: DataTypes.STRING,
        allowNull: true
    },
    movement_type: {
        type: DataTypes.STRING,
        allowNull: false,
        comment: 'entrada, salida'
    },
    amount: {
        type: DataTypes.FLOAT,
        allowNull: false
    },
    concept: {
        type: DataTypes.TEXT,
        allowNull: true
    },
    is_expense: {
        type: DataTypes.BOOLEAN,
        defaultValue: false
    },
    category: {
        type: DataTypes.STRING,
        allowNull: true
    },
    cancelled: {
        type: DataTypes.BOOLEAN,
        defaultValue: false
    },
    created_at_local: {
        type: DataTypes.DATE,
        allowNull: false,
        defaultValue: DataTypes.NOW
    },
    sync_status: {
        type: DataTypes.ENUM('pending', 'synced', 'conflict'),
        defaultValue: 'pending',
        allowNull: false
    }
}, {
    timestamps: false,
    freezeTableName: true,
    indexes: [
        { fields: ['user_id'] },
        { fields: ['sync_status'] },
        { fields: ['created_at_local'] }
    ]
});

module.exports = { OfflineCashMovement };
