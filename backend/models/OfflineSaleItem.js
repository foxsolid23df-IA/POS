const { DataTypes } = require('sequelize');
const sequelize = require('../db/conexion');

const OfflineSaleItem = sequelize.define('OfflineSaleItem', {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true
    },
    offline_sale_id: {
        type: DataTypes.INTEGER,
        allowNull: false,
        references: {
            model: 'OfflineSale',
            key: 'id'
        }
    },
    product_id: {
        type: DataTypes.INTEGER,
        allowNull: true
    },
    product_name: {
        type: DataTypes.STRING,
        allowNull: false
    },
    quantity: {
        type: DataTypes.FLOAT,
        allowNull: false
    },
    price: {
        type: DataTypes.FLOAT,
        allowNull: false
    },
    total: {
        type: DataTypes.FLOAT,
        allowNull: false
    },
    unit_sold: {
        type: DataTypes.STRING,
        defaultValue: 'PZA'
    },
    conversion_factor: {
        type: DataTypes.INTEGER,
        defaultValue: 1
    },
    base_quantity: {
        type: DataTypes.FLOAT,
        allowNull: true
    }
}, {
    timestamps: false,
    freezeTableName: true,
    indexes: [
        { fields: ['offline_sale_id'] },
        { fields: ['product_id'] }
    ]
});

module.exports = { OfflineSaleItem };
