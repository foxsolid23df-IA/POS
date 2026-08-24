const { DataTypes } = require('sequelize');
const sequelize = require('../db/conexion');

const OfflineSalePayment = sequelize.define('OfflineSalePayment', {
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
    payment_method: {
        type: DataTypes.STRING,
        allowNull: false
    },
    amount: {
        type: DataTypes.FLOAT,
        allowNull: false
    },
    amount_received: {
        type: DataTypes.FLOAT,
        allowNull: false
    },
    change_amount: {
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
    }
}, {
    timestamps: false,
    freezeTableName: true,
    indexes: [
        { fields: ['offline_sale_id'] }
    ]
});

module.exports = { OfflineSalePayment };
