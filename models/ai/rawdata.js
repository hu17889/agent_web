const mongoose = require('mongoose');
const { aiDbConnection } = require('../../config/mongo');

const AddrSchema = new mongoose.Schema({
    longitude: { type: Number, required: true }, // 经度
    latitude: { type: Number, required: true },  // 纬度
    addr: { type: String,required: true },
    city: { type: String,required: true },
    town: { type: String},
    business: { type: String },
    poi: { type: String },
});

const schama = {
    timestamp: { type: Number, required: true } ,
    addr: { type: AddrSchema, required: true }, // addr
    img_path_baidu: {type: String},
    query: { type: String },      // 文本内容
    inputtype: { type: Number, required: true }, // 0 语音，1 文本框
    response: { type: String},
    createTime: { type: String, required: true } 
};

// 定义数据模型
const RawdataSchema = new mongoose.Schema(schama, { collection: 'rawdata' });

const RawdataModel = aiDbConnection.model('Rawdata', RawdataSchema);

const RawdataTestSchema = new mongoose.Schema(schama, { collection: 'rawdata_test' }); // 关键：collection名称不同

const RawdataTestModel = aiDbConnection.model('RawdataTest', RawdataTestSchema);


module.exports = {
    RawdataModel,
    RawdataTestModel
};
