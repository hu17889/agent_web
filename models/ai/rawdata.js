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
    baidu_pan_file: {type: BaiduPanFileSchema}, // 输入内容：保存的内容是文件的话，在百度网盘的存储信息
    query: { type: String },      // 输入内容：来自于手动输入,网页抽取或者图片识别，问答的问题或者待保存的文本内容
    inputtype: { type: Number, required: true }, // 0 手机语音 1 手机文本框 2 图片(手机拍照/上传照片) 3 测试页面文本框 4 everyday_task页面(需要task_name字段)
    inputuser:{ type: String}, // 对应inputtype=4或者5的情况，输入用户是谁，用于区分自己以外的人
    task_name:{ type: String}, // 对应inputtype=4或者5的情况
    response: { type: String}, // 问答文本结果
    response_img: { type: [ResponseImgSchema] }, // 问答图片结果
    user_info: { type: String}, // 问答文本rag计算的中间结果，算出来的用户画像 
    createTime: { type: String, required: true },  // `'2025-12-12 19:55:59'`
    info_slice: {type: Object }, // query的数据分块处理结果 
    tags: {type: Object } // query的打标签处理结果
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
    task_type: { type: String },
    query: { type: String,required: true }
});
const CodeInfoElementSchema = new mongoose.Schema({
    code_len: { type: Number },
    code_len_change_rate: { type: Number },
    analyse_result: { type: String }, // 按标准分析当前代码情况
    modify_requirement:{ type: String },  // 生成当前代码的修改需求
    diff_with_previous_code:{ type: String } // 和上一次生成代码的差异
});
const CodeInfoSchema = new mongoose.Schema({
    show_info: { type: String }, // 展示到app上的页面代码和后端代码分析详情
    html_ana: { type: CodeInfoElementSchema }, 
    back_code_anas:{ type: [CodeInfoElementSchema] }, 
    web_error_info_from_app:{ type: String } // 来自于app webview的html错误信息
});
const HtmlInfoSchema = new mongoose.Schema({
    html_fix_query: { type: String }, // 最近一次页面修改需求
});

/* 未写进来的字段
addr app获取的经纬度
back_code 后端代码和对应的生成需求，包括gen_pre_data
*/ 
const everyday_task_schama = {
    date:{ type: String, required: true }, // 创建日期
    update_time:{type:Number}, // 更新时间戳
    task_name:{ type: String, required: true }, 
    show_eng_name:{ type: String }, 
    show_chi_name:{ type: String }, 
    show_product_desc:{ type: String }, 
    process_info:{ type: String }, 
    state:{ type: String },  // 空闲，修改中，稳定版本
    task_set: { type: [String] },
    father_task_set: { type: [String] },
    target_type:{ type: String },  // app代表task，app_set代表task集合
    task_type:{type:String}, // task下面的类型everyday老版本，页面每天更新 or fun页面第一次修改，后续进行微调 or ic 无限画布
    task_config:{ type: TaskConfigSchema},  // 任务设置，主要for人工任务写配置，自动创建的任务主要用默认配置
    query:{ type: String, required: true },  // 用户需求,用户可改
    thought:{ type: String }, // 记录todo和开发想法等零散想法
    tech_doc:{ type: String},
    html:{ type: String, required: true },  // 页面
    html_info:{ type: HtmlInfoSchema },  // 最近一次页面修改需求
    user_info: {type:String}, // info依赖的用户原始数据的累积
    user_info_update_time: {type:Number},
    info:{ type: String },  // 页面生成前的数据predata，第一次的info可以是创建任务的时候搜索的，也可以是问答的结果，每次更改页面会基于user_info和最新的原始数据再计算
    code_info:{type:CodeInfoSchema}, // 后端接口代码，包括predata和表单请求deal_data_realtime
    last_id:{type:String} // 上游任务的doc_id //不是mongo原生id，是自己生成的
};
const EverydayTaskSchema = new mongoose.Schema(everyday_task_schama, { collection: 'everyday_task' }); // 关键：collection名称不同
const EverydayTaskModel = aiDbConnection.model('EverydayTask', EverydayTaskSchema);


const everyday_task_online_schama = {
    online_timestamp:{type:Number,required: true}, // 更新时间戳
    create_timestamp:{type:Number,required: true}, 
    task_name:{ type: String, required: true }, 
    html:{ type: String, required: true },  // 页面
    creator_id:{ type: String, required: true }, 
    offline_task_id:{ type: String, required: true }, 
};
const EverydayTaskOnlineSchema = new mongoose.Schema(everyday_task_online_schama, { collection: 'everyday_task_online' }); // 关键：collection名称不同
const EverydayTaskOnlineModel = aiDbConnection.model('EverydayTaskOnline', EverydayTaskOnlineSchema);




const game_task_schama = {
    date:{ type: String, required: true }, // 创建日期
    update_time:{type:Number,required: true}, // 更新时间戳
    task_name:{ type: String, required: true }, 
    query:{ type: String, required: true },  // 用户需求,用户可改
    html:{ type: String, required: true },  // 页面
    html_fix_query:{ type: String },
    last_id:{type:String} // 上游任务的doc_id
};
const GameTaskSchema = new mongoose.Schema(game_task_schama, { collection: 'game_task' }); // 关键：collection名称不同
const GameTaskModel = aiDbConnection.model('GameTask', GameTaskSchema);


const task_user_data_schama = {
    task_name:{ type: String, required: true },
    user_data:{ type: Object, required: true }, 
    datetime: { type: Date, default: Date.now }
};
const TaskUserDataSchema = new mongoose.Schema(task_user_data_schama, { collection: 'task_user_data' }); // 关键：collection名称不同
const TaskUserDataModel = aiDbConnection.model('TaskUserData', TaskUserDataSchema);

const task_rawdata_schama = {
    task_name:{ type: String, required: true },
    api_name:{ type: String, required: true },
    user_data:{ type: Object, required: true }, 
    create_date: { type: String, required: true },
    update_time: { type: Number, required: true },
};
const TaskRawdataSchema = new mongoose.Schema(task_rawdata_schama, { collection: 'task_rawdata' }); // 关键：collection名称不同
const TaskRawdataModel = aiDbConnection.model('TaskRawdata', TaskRawdataSchema);

const command_history_schama = {
    _id: { type: String, required: true },
    task_name:{ type: String, required: true },
    last_id:{ type: String, required: true }, //不是mongo原生id，是自己生成的
    version_info:{ type: Object }
};
const CommandHistorySchema = new mongoose.Schema(command_history_schama, { collection: 'command_history' }); // 关键：collection名称不同
const CommandHistoryModel = aiDbConnection.model('CommandHistorydata', CommandHistorySchema);


const task_url_queue_schema = {
    _id: { type: String, required: true },
    create_ts: { type: Number, required: true },        // 创建时间戳
    update_ts: { type: Number, required: true },        // 更新时间戳
    task_name: { type: String, required: true }, 
    url: { type: String, required: true },              // 对应你的 url 字段
    filename: { type: String, required: true },         // 文件名
    file_type: { type: String, required: true },        // 文件类型
    file_size: { type: String, required: true },
    expire_time: { type: Number, required: true }       // 过期时间戳
};
const TaskUrlQueueSchema = new mongoose.Schema(task_url_queue_schema, { collection: 'task_url_queue' });
const TaskUrlQueueModel = aiDbConnection.model('TaskUrlQueue', TaskUrlQueueSchema);


module.exports = {
    RawdataModel,
    RawdataTestModel,
    EnvModel,
    TaskHistoryModel,
    EverydayTaskModel,
    EverydayTaskOnlineModel,
    GameTaskModel,
    TaskUserDataModel,
    TaskRawdataModel,
    CommandHistoryModel,
    TaskUrlQueueModel
};



