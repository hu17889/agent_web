const mongoose = require('mongoose');
const { newsAgentDbConnection } = require('../../config/mongo');


// 定义数据模型
const StatImportSchema = new mongoose.Schema({
    curve_name:String,
    function: String,
    action: String,
    date: String,
    total_value: Number
}, { collection: 'stat_import' });

const StatImportModel = newsAgentDbConnection.model('StatImport', StatImportSchema);

module.exports = StatImportModel;


