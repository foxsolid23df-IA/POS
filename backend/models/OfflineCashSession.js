const { DataTypes } = require('sequelize');
const sequelize = require('../db/conexion');

const OfflineCashSession = sequelize.define('OfflineCashSession', {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true
    },
    cloud_id: {
        type: DataTypes.STRING,
        allowNull: true,
        comment: 'UUID de la sesion en Supabase'
    },
    user_id: {
        type: DataTypes.STRING,
        allowNull: false
    },
    staff_id: {
        type: DataTypes.INTEGER,
        allowNull: true
    },
    staff_name: {
        type: DataTypes.STRING,
        allowNull: false
    },
    opening_fund: {
        type: DataTypes.FLOAT,
        allowNull: false
    },
    status: {
        type: DataTypes.STRING,
        defaultValue: 'open'
    },
    terminal_id: {
        type: DataTypes.STRING,
        allowNull: true
    },
    session_scope: {
        type: DataTypes.STRING,
        defaultValue: 'terminal'
    },
    opened_at: {
        type: DataTypes.DATE,
        allowNull: false
    },
    closed_at: {
        type: DataTypes.DATE,
        allowNull: true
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
        { fields: ['status'] },
        { fields: ['sync_status'] }
    ]
});

module.exports = { OfflineCashSession };
