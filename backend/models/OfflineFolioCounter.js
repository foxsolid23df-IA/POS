const { DataTypes } = require('sequelize');
const sequelize = require('../db/conexion');

const OfflineFolioCounter = sequelize.define('OfflineFolioCounter', {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true
    },
    terminal_name: {
        type: DataTypes.STRING,
        allowNull: false,
        unique: true,
        comment: 'Nombre de la terminal (ej: C1, C2)'
    },
    prefix: {
        type: DataTypes.STRING,
        allowNull: false,
        comment: 'Prefijo para folios (ej: C1-)'
    },
    current_counter: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 1,
        comment: 'Contador actual de folios emitidos'
    },
    last_synced_folio: {
        type: DataTypes.INTEGER,
        allowNull: true,
        comment: 'Ultimo folio reportado al cloud'
    }
}, {
    timestamps: false,
    freezeTableName: true
});

module.exports = { OfflineFolioCounter };
