const { DataTypes } = require('sequelize');
const sequelize = require('../db/conexion');
const bcrypt = require('bcryptjs');

const OfflineStaff = sequelize.define('OfflineStaff', {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true
    },
    cloud_id: {
        type: DataTypes.INTEGER,
        allowNull: true,
        comment: 'ID del empleado en Supabase'
    },
    user_id: {
        type: DataTypes.STRING,
        allowNull: false
    },
    name: {
        type: DataTypes.STRING,
        allowNull: false
    },
    last_name: {
        type: DataTypes.STRING,
        defaultValue: ''
    },
    role: {
        type: DataTypes.STRING,
        defaultValue: 'cajero'
    },
    permissions: {
        type: DataTypes.TEXT,
        allowNull: true,
        comment: 'JSON con permisos'
    },
    auth_method: {
        type: DataTypes.STRING,
        defaultValue: 'pin'
    },
    pin_hash: {
        type: DataTypes.STRING,
        allowNull: true,
        comment: 'Hash bcrypt del PIN para validacion offline'
    },
    fingerprint_data: {
        type: DataTypes.TEXT,
        allowNull: true
    },
    active: {
        type: DataTypes.BOOLEAN,
        defaultValue: true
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
        { fields: ['user_id'] }
    ]
});

module.exports = { OfflineStaff };
