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

const BaiduPanFileSchema = new mongoose.Schema({
    path: { type: String,required: true },
    fs_id: { type: String,required: true },
    md5: { type: String,required: true },
});

const ResponseImgSchema = new mongoose.Schema({
    query: { type: String,required: true },
    netdist_fsid: { type: String,required: true },
    imgurl: { type: String,required: true },
});

const schama = {
    timestamp: { type: Number, required: true } ,
    addr: { type: AddrSchema}, // addr
    baidu_pan_file: {type: BaiduPanFileSchema},
    query: { type: String },      // 文本内容
    inputtype: { type: Number, required: true }, // 0 手机语音 1 手机文本框 2 手机拍照 3 测试页面文本框 4 everyday_task页面(需要task_name字段)
    inputuser:{ type: String},
    task_name:{ type: String},
    response: { type: String},
    response_img: { type: [ResponseImgSchema] },
    user_info: { type: String},
    createTime: { type: String, required: true } 
};


// 定义数据模型
const RawdataSchema = new mongoose.Schema(schama, { collection: 'rawdata' });
const RawdataModel = aiDbConnection.model('Rawdata', RawdataSchema);

const RawdataTestSchema = new mongoose.Schema(schama, { collection: 'rawdata_test' }); // 关键：collection名称不同
const RawdataTestModel = aiDbConnection.model('RawdataTest', RawdataTestSchema);

const env_schama = {
    sname:{ type: String, required: true },
    svalue:{ type: String, required: true }, 
    timestamp: { type: Number, required: true } ,
};
const EnvSchema = new mongoose.Schema(env_schama, { collection: 'env' }); // 关键：collection名称不同
const EnvModel = aiDbConnection.model('Env', EnvSchema);

const task_history_schama = {
    task:{ type: String, required: true },
    topic:{ type: String, required: true }, 
    cal_type:{ type: String, required: true }, 
    pre_result:{ type: String, required: true }, 
    result:{ type: String, required: true }, 
    timestamp: { type: Number, required: true },
    datetime: { type: Date, required: true }
};
const TaskHistorySchema = new mongoose.Schema(task_history_schama, { collection: 'task_history' }); // 关键：collection名称不同
const TaskHistoryModel = aiDbConnection.model('TaskHistory', TaskHistorySchema);


const TaskConfigSchema = new mongoose.Schema({
    task_name: { type: String,required: true },
    task_name_chi: { type: String,required: true },
    task_type: { type: String,required: true },
    query: { type: String,required: true }
});
const everyday_task_schama = {
    date:{ type: String, required: true },
    task_name:{ type: String, required: true }, 
    query:{ type: String, required: true }, 
    html:{ type: String, required: true }, 
    info:{ type: String, required: true },
    task_config:{ type: TaskConfigSchema}
};
const EverydayTaskSchema = new mongoose.Schema(everyday_task_schama, { collection: 'everyday_task' }); // 关键：collection名称不同
const EverydayTaskModel = aiDbConnection.model('EverydayTask', EverydayTaskSchema);


const task_user_data_schama = {
    task_name:{ type: String, required: true },
    user_data:{ type: Object, required: true }, 
    datetime: { type: Date, default: Date.now }
};
const TaskUserDataSchema = new mongoose.Schema(task_user_data_schama, { collection: 'task_user_data' }); // 关键：collection名称不同
const TaskUserDataModel = aiDbConnection.model('TaskUserData', TaskUserDataSchema);

module.exports = {
    RawdataModel,
    RawdataTestModel,
    EnvModel,
    TaskHistoryModel,
    EverydayTaskModel,
    TaskUserDataModel
};



