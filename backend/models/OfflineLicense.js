const { DataTypes } = require('sequelize');
const sequelize = require('../db/conexion');

const OfflineLicense = sequelize.define('OfflineLicense', {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true
    },
    user_id: {
        type: DataTypes.STRING,
        allowNull: false,
        unique: true
    },
    invitation_code_id: {
        type: DataTypes.INTEGER,
        allowNull: true
    },
    license_type: {
        type: DataTypes.STRING,
        defaultValue: 'monocaja'
    },
    max_registers: {
        type: DataTypes.INTEGER,
        defaultValue: 1
    },
    expires_at: {
        type: DataTypes.DATE,
        allowNull: true
    },
    offline_grace_days: {
        type: DataTypes.INTEGER,
        defaultValue: 30,
        comment: 'Dias de gracia para operar offline'
    },
    last_online_validation: {
        type: DataTypes.DATE,
        allowNull: true,
        comment: 'Ultima vez que se valido la licencia con Supabase'
    },
    is_valid: {
        type: DataTypes.BOOLEAN,
        defaultValue: true
    }
}, {
    timestamps: false,
    freezeTableName: true
});

module.exports = { OfflineLicense };
