const express = require('express');
const moment = require('moment'); 
const path = require('path');
const fs = require('fs');
const axios = require('axios');
const OpenAI = require('openai');
const dayjs = require('dayjs');
const mongoose = require('mongoose');
const fsp = require('fs/promises');




const {RawdataModel,RawdataTestModel,EnvModel,TaskHistoryModel,EverydayTaskModel,TaskUserDataModel,CommandHistoryModel,TaskUrlQueueModel} = require('../../models/ai/rawdata');
const TaskRawdata = require('../../models/ai/task_rawdata');

const baiduNetdiskTool = require('./baidu_netdisk_tool');
const BaiduMapService = require('./baidu_map_service');
const { diffMarkdownWithStyle } = require('../../tools/markdown');
const { fileTypeConfig, getFileType, moveFileToTaskDir } = require('../../tools/upload');

const GlobalVars = require('../..//config/global_vars');






/**
 * 校验 BaiduStructuredAddress 结构的对象
 * @param {Object} address - 客户端传入的 address 对象
 * @throws {Error} 校验失败抛出具体错误
 */
function validateAddress(address) {
  // 第一步：校验 address 本身是合法对象
  if (!address || typeof address !== 'object' || Array.isArray(address)) {
    throw new Error('address 必须是非数组的合法对象');
  }

  // 第二步：定义 address 内部必填字段及类型
  const requiredFields = [
    { key: 'latitude', type: 'number', desc: '纬度' },
    { key: 'longitude', type: 'number', desc: '经度' },
    { key: 'formatted_address', type: 'string', desc: '格式化地址' },
    { key: 'country', type: 'string', desc: '国家' },
    { key: 'province', type: 'string', desc: '省份' },
    { key: 'city', type: 'string', desc: '城市' },
    { key: 'district', type: 'string', desc: '区县' }
  ];

  // 第三步：校验必填字段的存在性、类型、非空
  for (const { key, type, desc } of requiredFields) {
    // 检查字段是否存在
    if (!(key in address)) {
      throw new Error(`address 缺失必填字段：${desc}（字段名：${key}）`);
    }
    // 检查字段类型
    if (typeof address[key] !== type) {
      throw new Error(`address.${key} 类型错误：${desc}需为${type}类型，实际为${typeof address[key]}类型`);
    }
    // 检查字符串非空、数字有效
    if (type === 'string' && address[key].trim() === '') {
      throw new Error(`address.${key} 不能为空：${desc}不能是空字符串`);
    }
    if (type === 'number' && (isNaN(address[key]) || !isFinite(address[key]))) {
      throw new Error(`address.${key} 无效：${desc}需为有效数字`);
    }
  }


}

/**
 * 统一业务响应格式
 * @param {Response} res Express响应对象
 * @param {number} code 业务码（0成功，非0失败）
 * @param {string} message 提示信息
 * @param {any} data 附加数据
 * @param {number} status HTTP状态码
 */
const sendResponse = (res, code, message, data = null, status = 200,position=null,imgs=[]) => {
  res.status(status).json({
    code,
    message,
    data: data ?? undefined,
    position: position ?? undefined,
    imgs: imgs
  });
};

const saveRawData = async (body, baiduMapResult, uploadR=null,response='',userinfo=null,imgs=[]) => {
  console.log(userinfo)
// 写入超时配置（适配MongoDB排队/CPU抢占场景）
  const WRITE_TIMEOUT = 10000; // 超时10秒，避免无限等待

  // 构造数据（优化空对象问题：无uploadR则不存储该字段）
  const inputdata = {
    createTime: moment().format('YYYY-MM-DD HH:mm:ss'),
    addr: {
      longitude: body.address.longitude,
      latitude: body.address.latitude,
      addr: body.address.formatted_address,
      city: body.address.city,
      town: baiduMapResult.town || '',
      business: baiduMapResult.businessCircle || '',
      poi: baiduMapResult.poiName || ''
    },
    baidu_pan_file: uploadR ? {
      path: uploadR.finalNetdiskPath,
      fs_id: uploadR.fs_id,
      md5: uploadR.md5
    } : undefined, // 无数据则设为undefined，MongoDB不存储该字段
    query: (body?.text?.trim() ?? ''),
    inputtype: body.inputtype,
    response: response,
    response_img: imgs,
    user_info: userinfo,
    timestamp: Math.floor(Date.now() / 1000)
  };

  console.log("body.istest:",body.istest)
  /*
  let Model;
  if(body.istest) Model=RawdataTestModel;
  else Model=RawdataModel;
  */

  // 选择模型
  const Model = body.istest=='true' ? RawdataTestModel : RawdataModel;
  //console.log("type of Model:",Object.prototype.toString.call(body.istest))

  try {
    const newData = new Model(inputdata);
    // 核心：配置writeConcern，强制关注写入成功+超时控制
    const savedData = await newData.save({
      writeConcern: {
        w: 1, // 主节点确认（适配你的MongoDB部署）
        wtimeout: WRITE_TIMEOUT // 超时10秒，超时直接抛错
      }
    });

    // 校验写入结果有效性（确保真的写入成功）
    if (!savedData || !savedData._id) {
      throw new Error('写入成功但返回无效文档（无主键）');
    }

    // 写入成功：返回结构化结果
    return {
      success: true,
      data: savedData,
      message: '数据保存成功'
    };
  } catch (err) {
    // 捕获所有写入失败场景（超时/连接错误/校验错误等）
    let errorMsg = '';
    let errorCode = '';

    // 区分错误类型，便于调用方排查
    if (err.name === 'ValidationError') {
      errorMsg = `数据校验失败：${err.message}`;
      errorCode = 'VALIDATION_ERROR';
    } else if (err.name === 'MongoServerError' && err.message.includes('timeout')) {
      errorMsg = `写入超时（${WRITE_TIMEOUT/1000}秒）：${err.message}`;
      errorCode = 'WRITE_TIMEOUT';
    } else if (err.name === 'MongoNetworkError') {
      errorMsg = `MongoDB连接异常：${err.message}`;
      errorCode = 'NETWORK_ERROR';
    } else {
      errorMsg = `数据保存失败：${err.message}`;
      errorCode = 'SAVE_FAILED';
    }

    // 写入失败：返回明确的失败结果（不再重试）
    console.error(`[${moment().format()}] 原始数据保存失败：`, errorMsg);
    return {
      success: false,
      error: errorMsg,
      code: errorCode,
      originalError: err // 可选：返回原始错误对象，便于深度排查
    };
  }
};



exports.today = async (req, res, next) => {
    try {

      const yesterday = dayjs().subtract(1, 'day').format('YYYY-MM-DD');
      console.log(yesterday)
      const dataList = await EverydayTaskModel.find({
        date:yesterday,
        task_type:"everyday"
      });

      const resData = dataList.map(item => ({
        task_name: item.task_name, // 拼接 topic 和 task
        query:item.query,
        html: item.html
      }));
      console.log(resData)
      res.status(200).json({
        code:0,
        message:"success",
        data: resData
      })

    } catch (error) {
        // 保持原有错误处理逻辑
        next(error);
    }
};





exports.recommendFuncs = async (req, res, next) => {
  try {
    const { query } = req.body;
    console.log(req.body)
    const url = `${GlobalVars.get('innerBaseUrl')}:${GlobalVars.get('calServerPort')}`;
    const response = await axios.post(url+'/recommend_funcs', {
      query: query
    });
    const { code, message, result } = response.data; 
    res.status(200).json({
      code:0,
      message:"success",
      data: result
    })
  } catch (error) {
    // 保持原有错误处理逻辑
    next(error);
  }
};

/**
 * @desc 日常任务列表查询接口 - 支持动态字段筛选、关联任务查询、版本信息关联
 * @param {Request} req - 请求对象
 *   @query {string} [task_name] - 任务名称（精确查询单任务，优先级最高）
 *   @query {string} [target_type] - 目标类型，值为app_set时查询app_set类型任务，否则查询app类型
 *   @query {string} [fields] - 需返回的字段列表，逗号分隔，不传/空则返回全部字段；task_name、target_type,state为必返字段
 *     可选字段：show_name,version_info,process_info,state,thought,error_info,father_task_info,child_task_info,query,tech_doc,html,html_show_info,backend_show_info
 * @param {Response} res - 响应对象
 * @param {NextFunction} next - 异常捕获中间件
 * @return {JSON} 统一响应格式
 *   code: 0-成功, 非0-失败
 *   message: 响应描述
 *   data: Array<Object> 任务列表数据，字段根据fields参数动态返回
 *     必返字段：
 *       task_name {string} - 任务唯一标识名称
 *       target_type {string} - 目标类型，默认app
 *     可选返回字段：
 *       show_name {string} - 任务展示中文名
 *       version_info {string} - 版本信息
 *       process_info {"raw":string,"is_open":boolen} - 任务流程信息
 *       state {string} - 任务状态
 *       thought {string} - 任务思路说明
 *       error_info {string} - 拼接后的错误提示信息
 *       father_task_info {Array<Object>} - 父任务关联信息数组
 *       child_task_info {Array<Object>} - 子任务关联信息数组
 *       query {any} - 任务查询配置
 *       tech_doc {string} - 技术文档地址/内容
 *       html {any} - html相关数据
 *       html_show_info {any} - 前端展示信息
 *       backend_show_info {any} - 后端展示信息
 */
exports.fun = async (req, res, next) => {
  try {
    // ===================== 1. 入参解构 & 基础配置 =====================
    // 解构请求参数：fields 前端传入的需要返回的字段列表（逗号分隔）
    const { 
      task_name, 
      target_type, 
      fields,
      father_task_name,
      uid
    } = req.query;



    

    // 固定配置：强制必返回的字段（不受前端参数控制）
    const REQUIRED_FIELDS = ['task_name', 'target_type','state'];
    // 所有支持的返回字段（与接口返回结构完全一致）
    const ALL_ALLOWED_FIELDS = [
      'task_name','target_type','show_name','version_info','process_info','state',
      'thought','error_info','warn_info','father_task_info','child_task_info','query',
      'tech_doc','html','html_show_info','backend_show_info'
    ];

    // 【核心映射】前端返回字段 → 对应需要从数据库查询的字段
    // 作用：根据前端需要的字段，仅查询数据库必要字段，减少IO
    const FIELD_TO_DB_FIELD = {
      task_name: 'task_name',
      target_type: 'target_type',
      show_name: 'show_chi_name',
      version_info: 'last_id',        // 版本信息依赖 last_id 关联查询
      process_info: 'process_info',
      state: 'state',
      thought: 'thought',
      error_info: 'code_info',        // 错误信息依赖 code_info 字段
      warn_info:'code_info',
      father_task_info: 'father_task_set', // 父任务依赖 father_task_set
      child_task_info: 'task_set',    // 子任务依赖 task_set
      query: 'query',
      tech_doc: 'tech_doc',
      html: 'html',
      html_show_info: 'code_info',
      backend_show_info: 'code_info',
    };

    // 【新增】target_type 到 task_type 的映射关系配置
    const TARGET_TYPE_TO_TASK_TYPE = {
      app: 'fun',
      app_set: 'html',
      // 可扩展其他映射关系
      // other_target: 'other_task_type'
    };

    // ===================== 2. 解析前端需要的最终字段 =====================
    let userSelectedFields = [];
    if (fields?.trim()) {
      // 处理前端传入的字段：去空格、过滤无效字段
      userSelectedFields = fields.split(',')
        .map(field => field.trim())
        .filter(field => field && ALL_ALLOWED_FIELDS.includes(field));
    }

    // 最终返回字段：无传参则返回全部，有传参则 必选字段+用户选中字段（去重）
    const finalReturnFields = userSelectedFields.length === 0
      ? ALL_ALLOWED_FIELDS
      : [...new Set([...REQUIRED_FIELDS, ...userSelectedFields])];

    // ===================== 3. 生成数据库查询字段（性能核心） =====================
    // 根据最终返回字段，提取需要从MongoDB查询的最小字段集合
    const dbSelectFields = [
      ...new Set(finalReturnFields.map(field => FIELD_TO_DB_FIELD[field]).filter(Boolean))
    ];
    // 必须添加更新时间（用于排序）
    dbSelectFields.push('update_time');

    // ===================== 4. 构建业务查询条件（原有逻辑不变） =====================
    const query = {};
    if (task_name && task_name.trim() !== "") {
      // 查单个task, 
      query.task_name = task_name;
    } 

    if (target_type && target_type.trim() !== "") {
      // 查单类task,app or app_set
      delete query.task_name;
      query.target_type = target_type;
      // 【核心修改1】解析逗号分隔的target_type为数组
      const targetTypes = target_type.split(',')
        .map(type => type.trim())
        .filter(type => type && Object.keys(TARGET_TYPE_TO_TASK_TYPE).includes(type));
      
      if (targetTypes.length > 0) {
        // 【核心修改2】根据target_type数组映射为task_type数组
        const taskTypes = targetTypes.map(type => TARGET_TYPE_TO_TASK_TYPE[type]);
        
        // 【核心修改3】使用$in操作符实现多task_type匹配
        query.target_type = { $in: targetTypes };
        query.task_type = { $in: taskTypes };
      }
    } 

    // ===================== 5. 查询主数据：仅查询需要的字段 =====================
    const dataList = await EverydayTaskModel.find(query)
      .sort({ update_time: -1 })
      .select(dbSelectFields.join(' ')) // 只查必要字段，大幅提升查询速度
      .lean();

    // ===================== 6. 按需查询：关联任务（父/子任务） =====================
    // 优化：只有前端需要 父/子任务 字段时，才执行关联查询
    const needTaskRelation = finalReturnFields.includes('father_task_info') || finalReturnFields.includes('child_task_info');
    const taskMap = new Map();
    if (needTaskRelation) {
      const allTaskIds = [];
      dataList.forEach((item) => {
        if (Array.isArray(item.father_task_set) && item.father_task_set.length) {
          allTaskIds.push(...item.father_task_set);
        }
        if (Array.isArray(item.task_set) && item.task_set.length) {
          allTaskIds.push(...item.task_set);
        }
      });
      // 去重+过滤空值
      const uniqueTaskIds = [...new Set(allTaskIds)].filter(Boolean);
      if (uniqueTaskIds.length) {
        const taskList = await EverydayTaskModel.find({ _id: { $in: uniqueTaskIds } })
          .select("show_chi_name task_name state");
        taskList.forEach((item) => {
          taskMap.set(item._id.toString(), {
            _id: item._id.toString(),
            task_name: item.task_name,
            show_chi_name: item.show_chi_name || "",
            state: item.state || "空闲",
          });
        });
      }
    }

    // ===================== 7. 按需查询：版本关联数据 =====================
    // 优化：只有前端需要 version_info 时，才查询版本表
    const lastDataMap = new Map();
    if (finalReturnFields.includes('version_info')) {
      const validLastIds = dataList
        .map((item) => item.last_id)
        .filter(id => id && typeof id === "string" && id.trim() !== "");
      if (validLastIds.length > 0) {
        const lastDataList = await CommandHistoryModel.find({ _id: { $in: validLastIds } })
          .select("task_name version_info");
        lastDataList.forEach((item) => {
          lastDataMap.set(item._id.toString(), item);
        });
      }
    }

    // ===================== 8. 按需组装返回数据（动态字段过滤） =====================
    let resData = dataList.map((item) => {
      // 1. 按需计算：版本信息（仅需要时计算）
      let version_info = "";
      if (finalReturnFields.includes('version_info')) {
        try {
          const lastData = lastDataMap.get(item.last_id);
          if (lastData && lastData.task_name === item.task_name) {
            version_info = lastData.version_info || "";
          }
        } catch (err) { version_info = ""; }
      }

      // 2. 按需计算：错误信息（仅需要时执行函数计算）
      let error_info = "";
      if (finalReturnFields.includes('error_info')) {
        const mainInfo = item?.code_info?.html_ana?.modify_requirement
          ? `html错误：\n${item?.code_info?.html_ana?.modify_requirement}`
          : "";
        const backCodeAnas = item?.code_info?.back_code_anas || {};
        const backInfoList = [];
        Object.entries(backCodeAnas).forEach(([apiName, ana]) => {
          const req = ana?.modify_requirement;
          if (req) backInfoList.push(`${apiName}接口错误：\n${req}`);
        });
        error_info = [mainInfo, ...backInfoList].filter(Boolean).join("\n");
      }
      let warn_info = "";
      if (finalReturnFields.includes('warn_info')) {
        warn_info = item?.code_info?.html_ana?.useful_advice
          ? `\n${item?.code_info?.html_ana?.useful_advice}`
          : "";
        }

      // 3. 按需组装：父任务信息（仅需要时组装）
      let father_task_info = [];
      if (finalReturnFields.includes('father_task_info')) {
        father_task_info = Array.isArray(item.father_task_set)
          ? item.father_task_set.map(taskId => taskMap.get(taskId) || { _id: taskId, show_chi_name: "", task_name: "", state: "空闲" })
          : [];
      }

      // 4. 按需组装：子任务信息（仅需要时组装）
      let child_task_info = [];
      if (finalReturnFields.includes('child_task_info')) {
        child_task_info = Array.isArray(item.task_set)
          ? item.task_set.map(taskId => taskMap.get(taskId) || { _id: taskId, show_chi_name: "", task_name: "", state: "空闲" })
          : [];
      }

      // 5. 完整数据对象
      const fullResult = {
        task_name: item.task_name,
        target_type: item.target_type ?? "app",
        show_name: item.show_chi_name ?? "",

        // producer页面左侧栏
        query: item.query, // 产品功能文档
        version_info: version_info, // 上一个版本修改
        error_info: error_info, // 必须修改的错误信息
        warn_info:warn_info, // 非必须修改问题
        html_show_info: item?.code_info?.show_info, // 生成结果分析
        tech_doc: item.tech_doc ?? "", // 技术文档

        process_info: item.process_info,
        state: item.state ?? "空闲",
        thought: item.thought,
        
        father_task_info: father_task_info,
        child_task_info: child_task_info,
        
        html: item.html,
        
        backend_show_info: item?.code_info?.show_info,
      };

      // 6. 动态过滤：只返回前端指定的字段
      const filteredResult = {};
      finalReturnFields.forEach(field => {
        filteredResult[field] = fullResult[field];
      });
      return filteredResult;
    });



    // 规则：仅保留 father_task_info 中包含指定task_name的任务
    const filterFatherName = father_task_name?.trim();
    if (filterFatherName) {
      // 过滤逻辑：遍历数据，检查父任务列表中是否有匹配的task_name
      resData = resData.filter(item => {
        // 确保father_task_info是数组，且至少有一个父任务匹配
        return Array.isArray(item.father_task_info) && 
          item.father_task_info.some(father => father.task_name === filterFatherName);
      });
    }

    // ===================== 9. 返回最终结果 =====================
    res.status(200).json({
      code: 0,
      message: "success",
      data: resData,
    });
  } catch (error) {
    next(error);
  }
};

exports.recommendAdvice = async (req, res, next) => {
  try {
    const { task_name,newest_prd,advice_contend,advice_command,voicefrom } = req.body;
    const uid = req.query.uid;
    console.log("输入post参数",req.body)
    console.log("输入gett参数",req.query)
    const url = `${GlobalVars.get('innerBaseUrl')}:${GlobalVars.get('calServerPort')}`;
    const response = await axios.post(url+'/recommend_advice', {
      uid:uid,
      voicefrom:voicefrom,
      task_name:task_name,
      newest_prd: newest_prd,
      advice_contend: advice_contend,
      advice_command:advice_command
    });
    const { code, message, result } = response.data; 
    const ret = {
      code:0,
      message:"success",
      data: result
    };
    //console.log(ret);
    res.status(200).json(ret);
  } catch (error) {
    // 保持原有错误处理逻辑
    next(error);
  }
};

/**
 * @desc 延迟播报接口处理函数
 * @param {Object} req - Express请求对象
 * @param {Object} req.body - 请求体参数
 * @param {string} req.body.voicefrom - 语音来源标识
 * @param {string} req.body.target_type - 目标类型
 * @param {string|number} req.body.target_id - 目标ID
 * @param {Object} req.body.address - 地址经纬度对象
 * @param {number} req.body.address.latitude - 纬度
 * @param {number} req.body.address.longitude - 经度
 * @param {string} req.body.old_query - 原始查询内容
 * @param {string} req.body.new_query - 新查询内容
 * @param {Object} req.app.locals.config - 应用全局配置
 * @param {Object} res - Express响应对象
 * @return {void} 直接通过res返回JSON响应
 * @response {Object} JSON响应
 * @response {number} code - 响应码(0成功/-1失败/-2服务器异常)
 * @response {string} message - 响应信息
 * @response {any} result - 业务返回数据

输入参数示例：
{ "voicefrom": "pcweb.producer.{组件英文名}", "address": { "latitude": 116.3911, "longitude": 39.9062 }, "target_type": 当前{taskName}对应fun接口返回数据的target_type, "target_id": "{taskName}", "old_query": "文本框内容", "new_query": "模仿" }
*/
exports.delaySay = async (req, res) => {
  try {
    // 1. 提取客户端传入的参数
    const { voicefrom, target_type,target_id,address,old_query, new_query } = req.body;
    const config = req.app.locals.config;
    console.log("输入post参数:",req.body)
    console.log("输入get参数:",req.query)
    const uid = req.query.uid;

    // 初始化百度地图单例（首次调用传入AK，后续直接复用）
    //const baiduMap = BaiduMapService.getInstance(config.get('baidu.map_ak'),config.get('baidu.map_sk'));
    //const weatherResult = await baiduMap.getWeatherByLatLng(address['latitude'], address["longitude"]);

    const url = `${GlobalVars.get('innerBaseUrl')}:${GlobalVars.get('calServerPort')}`;
    const response = await axios.post(url+'/delay_say', {
      uid:uid,
      voicefrom: voicefrom,
      target_type:target_type,
      target_id:target_id,
      old_query: old_query,
      new_query: new_query,
      addr: JSON.stringify({
        latitude: address.latitude,
        longitude: address.longitude
      })
    });
    const { code, message, result } = response.data; 
    console.log(response.data);
    const rescode = [0,200].includes(code) ? 0 : -1;

    

    // 3. 校验 address 对象
    /*
    try {
      validateAddress(address);
    } catch (addrErr) {
      return res.status(400).json({
        code: -1,
        message: `地址参数错误：${addrErr.message}`
      });
    }

    // 初始化百度地图单例（首次调用传入AK，后续直接复用）
    const baiduMap = BaiduMapService.getInstance(config.get('baidu.map_ak'),config.get('baidu.map_sk'));
    const baiduMapResult = await baiduMap.reverseGeocode(address['latitude'], address["longitude"]);
    console.log(baiduMapResult);
    position=`${baiduMapResult.city}.${baiduMapResult.district}.${baiduMapResult.town}.${baiduMapResult.poiName}`
    */

    // 4. 返回成功响应
    sendResponse(res, rescode, '指令执行成功', result, 200, null);
  } catch (error) {
    // 仅捕获服务器内部错误（如数据库连接失败），返回500
    console.error('【/say 接口服务器异常】:', error);
    sendResponse(
      res,
      -2,
      process.env.NODE_ENV === 'test' ? `服务器内部错误：${error.message}` : '服务器内部错误',
      process.env.NODE_ENV === 'test' ? error.stack : null,
      500,
      null
    );
  }
};



exports.say = async (req, res) => {
  try {
    // 1. 提取客户端传入的参数
    const { voicefrom,address, text, inputtype, istest } = req.body;
    const config = req.app.locals.config;
    console.log("输入参数:",req.body)

    // 2. 校验顶层参数
    if (!text || typeof text !== 'string' || text.trim() === '') {
      return res.status(400).json({
        code: -1,
        message: 'text 必须是非空字符串'
      });
    }

    const baiduMap = BaiduMapService.getInstance(config.get('baidu.map_ak'),config.get('baidu.map_sk'));
    const weatherResult = await baiduMap.getWeatherByLatLng(address['latitude'], address["longitude"]);


    let result='';
    let is_command=false;
    let userinfo="";
    let imgs=[];
    if(inputtype==0) {
      const url = `${GlobalVars.get('innerBaseUrl')}:${GlobalVars.get('calServerPort')}`;
      const response = await axios.get(url+'/say', {
        params: {
          voicefrom:voicefrom,
          query: text,
          weather:JSON.stringify(weatherResult.now)
        }
      });
      const { code, message, query, result: resResult,is_command:isc,user_info:ui, imgs:im } = response.data; // 重命名避免冲突
      result = resResult; // 拼接形式（推荐）
      is_command = isc;
      userinfo=ui;
      imgs=im;
      console.log(response.data)
    }

    if (is_command) {
      sendResponse(res, 0, '数据入库成功', result, 200, null);
      return;
    }
    

    // 3. 校验 address 对象
    try {
      validateAddress(address);
    } catch (addrErr) {
      return res.status(400).json({
        code: -1,
        message: `地址参数错误：${addrErr.message}`
      });
    }

    // 初始化百度地图单例（首次调用传入AK，后续直接复用）
    
    const baiduMapResult = await baiduMap.reverseGeocode(address['latitude'], address["longitude"]);
    //console.log(baiduMapResult);
    position=`${baiduMapResult.city}.${baiduMapResult.district}.${baiduMapResult.town}.${baiduMapResult.poiName}`


    
    const savedData = await saveRawData(req.body, baiduMapResult, null, result, userinfo, imgs);
    console.log(savedData);


    // 4. 返回成功响应
    sendResponse(res, 0, '数据入库成功', result, 200, position, imgs);
  } catch (error) {
    // 仅捕获服务器内部错误（如数据库连接失败），返回500
    console.error('【/say 接口服务器异常】:', error);
    sendResponse(
      res,
      -2,
      process.env.NODE_ENV === 'test' ? `服务器内部错误：${error.message}` : '服务器内部错误',
      process.env.NODE_ENV === 'test' ? error.stack : null,
      500,
      null
    );
  }
};


// task_url_queue 查询接口（参照你提供的接口风格编写）
// 按新Schema + 你的排序/分页需求重写的查询接口
exports.getTaskFileUrls = async (req, res, next) => {
  try {
    const { task_name } = req.query;

    // ===================== 1. whole 队列：查所有记录 → update_ts 倒序 → 前10条 =====================
    const wholeQueue = await TaskUrlQueueModel.find()
      .sort({ update_ts: -1 })  // 时间戳倒序（最新在前）
      .limit(10)                // 取前10条
      .lean();

    // ===================== 2. task 队列：按 task_name 过滤 → 同样排序前10条 =====================
    let taskQueue = [];
    if (task_name?.trim()) {
      taskQueue = await TaskUrlQueueModel.find({
        task_name: task_name.trim()
      })
        .sort({ update_ts: -1 })
        .limit(10)
        .lean();
    }

    // ===================== 3. 格式化返回结构（保持前端兼容） =====================
    const formatList = (list) => {
      if (!Array.isArray(list)) return [];
      return list.map(item => ({
        url: item.url,
        filename: item.filename,
        file_type: item.file_type,
        file_size: item.file_size,
        expire_time: item.expire_time,
        update_ts: item.update_ts,
        create_ts: item.create_ts
      }));
    };

    const data = {
      whole_list: formatList(wholeQueue),  // 所有数据最新10条
      task_list: formatList(taskQueue)    // 当前task_name最新10条
    };

    // 返回
    res.status(200).json({
      code: 0,
      message: "success",
      data: data
    });

  } catch (error) {
    next(error);
  }
};

/**
 * 单文件上传控制器，文件在python接口中上传到oss获取其他路径
 * 路由示例：
 *   router.post('/upload', uploadFile.single('file'), AgentController.dealUploadFile);
 *
 * 流程：multer 已将文件落盘 -> 取 req.file.path 传给后端 /upload 接口
 *      -> 返回 url -> 清除临时文件
 */
exports.dealUploadFile = async (req, res, next) => {
  const { save_type,task_name,voicefrom } = req.body || {};
  const uid = req.query.uid;
  const saveType = (save_type || 'local').trim(); // oss
  let tempFilePath = null;

  try {
    console.log(req.file);

    // 1. 检查是否有文件上传
    if (!req.file) {
      return res.status(400).json({
        code: 400,
        message: '请选择要上传的文件'
      });
    }

    // 2. 直接复用 multer 已落盘的临时文件路径
    tempFilePath = req.file.path;
    console.log('临时文件路径:', tempFilePath);

    // 3. 将临时文件路径传给后端 upload 接口
    const url = `${GlobalVars.get('innerBaseUrl')}:${GlobalVars.get('calServerPort')}`;
    const response = await axios.post(url + '/upload', {
      uid:uid,
      voicefrom:voicefrom,
      save_type: saveType,
      file_path: tempFilePath,
      task_name: task_name
    });

    const { code, message, result } = response.data;
    console.log('upload 接口返回:', response.data);

    const rescode = [0, 200].includes(code) ? 0 : -1;

    // 4. 提取 upload 返回的 url
    const fileUrl = result && (result.url || result);

    if (rescode !== 0) {
      return sendResponse(res, rescode, message || '文件上传失败', null, 200, null);
    }

    // 5. 返回成功响应
    sendResponse(res, rescode, '文件上传成功', { url: fileUrl }, 200, null);
  } catch (error) {
    // 仅捕获服务器内部错误，返回 500
    console.error('【/upload 接口服务器异常】:', error);
    sendResponse(
      res,
      -2,
      process.env.NODE_ENV === 'test' ? `服务器内部错误：${error.message}` : '服务器内部错误',
      process.env.NODE_ENV === 'test' ? error.stack : null,
      500,
      null
    );
  } finally {
    // 6. 无论成功或失败，清除临时文件
    if (tempFilePath) {
      try {
        await fsp.unlink(tempFilePath);
        console.log('临时文件已清除:', tempFilePath);
      } catch (cleanupErr) {
        console.warn('临时文件清除失败（可忽略）:', cleanupErr.message);
      }
    }
  }
};


exports.uploadAudio = async (req, res, next) => {
  // 处理上传逻辑...
  try {
    console.log(req.file)
    // 如果没有文件被上传
    if (!req.file) {
      return res.status(400).json({
        code: 400,
        message: '请选择要上传的音频文件'
      });
    }

    // 上传成功，返回文件信息
    res.status(200).json({
      code: 200,
      message: '音频上传成功',
      data: {
        fileName: req.file.filename, // 存储的文件名
        originalName: req.file.originalname, // 原始文件名
        fileSize: req.file.size, // 文件大小（字节）
        mimeType: req.file.mimetype, // MIME类型
        filePath: `/root/news_agent/web_stat_show/uploads/audio/${req.file.filename}`, // 访问路径（需配合静态资源托管）
        uploadTime: moment().format('YYYY-MM-DD HH:mm:ss') // 上传时间
      }
    });
  } catch (error) {
  // 处理错误（如文件类型错误、大小超限等）
  next(error);
  }
};


/**
 * 调用大模型API（直接用内存Buffer，避免fs.readFile）
 * @param {Buffer} imageBuffer 图片二进制Buffer（req.file.buffer）
 * @param {string} mimeType 图片MIME类型（如image/png）
 * @param {string} promptText 提问文本
 * @param {string} arkApiKey ARK API密钥
 * @returns {Promise<Object>} 大模型响应结果
 */
async function callLargeModelWithImage(filePath, mimeType, promptText, arkApiKey) {
  try {
    // 直接从内存Buffer转Base64（核心优化：无本地IO）
    const imageBuffer = fs.readFileSync(filePath);
    const base64Image = imageBuffer.toString('base64');
    const imageUrl = `data:${mimeType};base64,${base64Image}`;

    const client = new OpenAI({
      apiKey: arkApiKey,
      baseURL: "https://ark.cn-beijing.volces.com/api/v3" // 火山方舟 Responses API 端点
    });
    // 发起请求
    const response = await client.responses.create({
      model: "ep-20251018201933-4vh7x",
      input: [
        {
          role: "user",
          content: [
            {
              type: "input_image", // 图片类型标识
              image_url: imageUrl // Base64 编码的图片
            },
            {
              type: "input_text", // 文本类型标识
              text: promptText // 用户问题
            }
          ]
        }
      ],
      // 可选：开启流式输出（stream: true）
      stream: false
    });
    const output = response.output.find(item => item.type === "message");
    console.log("模型响应：", output.content[0].text);


    return {
      success: true,
      data: response.output
    };
  } catch (error) {
    const errorDetail = {
      message: error.message,
      statusCode: error.response?.status,
      errorData: error.response?.data,
      requestUrl: error.config?.url
    };
    console.error("【大模型API调用失败】", JSON.stringify(errorDetail, null, 2));
    
    return {
      success: false,
      error: error.message,
      detail: errorDetail
    };
  }
}


exports.uploadImage = async (req, res, next) => {
  try {
    console.log(req.file);
    // 检查是否有文件上传
    if (!req.file) {
      return res.status(400).json({
        code: 400,
        message: '请选择要上传的图片文件'
      });
    }

    // 构造文件访问路径（与音频逻辑一致，可根据静态资源托管配置调整）
    const dfilename = `${moment().format('YYYYMMDDHHmmss')}_${req.file.filename}`;
    const absoluteDir = path.join(__dirname, '../../uploads/images');
    const filePath = path.join(absoluteDir, req.file.filename); // 相对路径（推荐）
    //const uploadR = await baiduNetdiskTool.uploadImage(filePath,"/ai_video/img/",dfilename);
    //console.log(uploadR)

    //console.log(JSON.stringify(req.file))
    const reqData = {
      // 配置信息
      config: req.app.locals.config,
      // 请求体参数
      body: {
        ...req.body, // 复制整个body
      },
      dfilename: dfilename,
      filePath: filePath, // 给百度网盘上传用的本地路径
      mimeType: req.file.mimetype,
    };
    console.log(reqData)


    const dealimg = async (reqData) => {
      try {
        const config = reqData.config;
        const body = reqData.body;
        body.address = JSON.parse(body.address);


        const uploadR = await baiduNetdiskTool.uploadImage(
          reqData.filePath,
          "/ai_video/img/",
          reqData.dfilename
        );
        //console.log(uploadR)
        // 初始化百度地图单例（首次调用传入AK，后续直接复用）
        const baiduMap = BaiduMapService.getInstance(config.get('baidu.map_ak'),config.get('baidu.map_sk'));
        const baiduMapResult = await baiduMap.reverseGeocode(body.address['latitude'], body.address["longitude"]);
        console.log(baiduMapResult);

        /*
        const modelResult = await callLargeModelWithImage(
          reqData.filePath, // 直接传内存Buffer，无本地IO
          reqData.mimeType,
          "总结图片内容",
          "f2919275-8c8a-4ca5-9cc7-f677affced3d"
        );
        console.log("大模型响应结果：", modelResult);
        */
        
        const result = await saveRawData(body, baiduMapResult, uploadR);
        console.log(result)
        if (!result.success) {
          // 写入失败：记录日志+可选降级处理
          console.error(`数据保存失败，错误码：${result.code}，原因：${result.error}`);
        }
        // 可选：记录上传成功日志/更新数据库状态
      } catch (uploadError) {
        console.error(`【网盘上传失败】，错误：`, uploadError.message);
        // 可选：失败重试/告警/记录错误日志
      }
    };
    // 执行异步函数（无 await，不阻塞响应）
    dealimg(reqData);

    // 上传成功返回数据
    res.status(200).json({
      code: 200,
      message: '图片上传成功',
      data: {
        fileName: req.file.filename,
        originalName: req.file.originalname,
        fileSize: req.file.size,
        mimeType: req.file.mimetype,
        filePath: filePath, // 存储/访问路径
        uploadTime: moment().format('YYYY-MM-DD HH:mm:ss')
      }
    });
  } catch (error) {
    next(error); // 传递错误到全局错误处理中间件
  }
};


exports.dealDataRealtime = async (req, res, next) => {
  try {
    // 1. 适配无文件场景（不再强制校验文件存在）
    const files = req.files; // single是req.file，array是req.files
    console.log(files, req.body);

    const { task_name, api_name, data_process_requirements,user_trigger, ...restFields } = req.body || {};
    const taskName = (task_name || '').trim();
    const restFieldsJson = JSON.stringify(restFields, (key, value) => {
      // 排除undefined值，避免JSON.stringify转为null
      return value === undefined ? null : value;
    });

    if(api_name=="save_user_interaction_data") {
      const taskApi = new TaskRawdata(task_name);
      await taskApi.saveOne({
        'task_name':task_name,
        'api_name':api_name,
        'user_data':restFields
      });
      res.status(200).json({
        code: 200,
        message: `success`,
        data: {}
      });
      return;

    }

    // 有文件时才执行文件移动和校验逻辑
    const image_file_paths = {};
    const video_file_paths = {};
    const audio_file_paths = {};
    const doc_file_paths = {};
    if (files && files.length > 0) {
      moveFileToTaskDir(req);

      // 2. 批量处理文件（校验大小+构造返回数据）
      for (const file of files) {
        // 2.1 校验文件类型（避免fileType为null）
        const fileType = getFileType(file.mimetype);
        if (!fileType || !fileTypeConfig[fileType]) {
          // 删除非法文件
          fs.unlinkSync(file.path);
          return res.status(400).json({
            code: 400,
            message: `不支持的文件类型：${file.mimetype}`,
            data: null
          });
        }

        // 2.2 校验文件大小
        const sizeLimit = fileTypeConfig[fileType].sizeLimit;
        if (file.size > sizeLimit) {
          fs.unlinkSync(file.path);
          return res.status(400).json({
            code: 400,
            message: `${fileType}类型文件大小限制为${sizeLimit / 1024 / 1024}MB`,
            data: null
          });
        }

        const parsed = path.parse(file.originalname);
        if (fileType === "image") {
          image_file_paths[parsed.name] = file.urlpath;
        } else if (fileType === "video") {
          video_file_paths[parsed.name] = file.urlpath;
        } else if (fileType === "audio") {
          audio_file_paths[parsed.name] = file.urlpath;
        } else if (fileType === "document") {
          doc_file_paths[parsed.name] = file.urlpath;
        }
      }
    }

    // 3. 调用后端接口（无论有无文件都执行）
    const url = `${GlobalVars.get('innerBaseUrl')}:${GlobalVars.get('calServerPort')}`;
    const response = await axios.post(url+'/deal_data_realtime', {
      task_name: taskName,
      api_name: api_name,
      user_trigger: user_trigger,
      data_process_requirements: data_process_requirements,
      image_file_paths: JSON.stringify(image_file_paths),
      video_file_paths: JSON.stringify(video_file_paths),
      audio_file_paths: JSON.stringify(audio_file_paths),
      doc_file_paths: JSON.stringify(doc_file_paths),
      datas: restFieldsJson
    });
    const { code, message, result } = response.data;

    // 4. 返回结果（统一返回逻辑）
    res.status(200).json({
      code: 200,
      message: `success`,
      data: result
    });
  } catch (error) {
    // 优化：打印完整错误栈，方便排查
    console.error('文件/表单上传异常：', error.stack);
    // 尝试清理已上传的文件（避免垃圾文件）
    if (req.files) {
      req.files.forEach(file => {
        try {
          fs.unlinkSync(file.path); // 恢复文件清理逻辑（原代码注释掉了，建议开启）
        } catch (e) {
          console.error('清理文件失败：', e.message);
        }
      });
    }
    res.status(500).json({
      code: 500,
      message: '上传失败：' + error.message,
      data: null
    });
  }
};

exports.webErrorInfo = async (req, res, next) => {
  try {
    const { task_name, error_info } = req.body;
    console.log("post data of webErrorInfo:",req.body)

    // 1. 【取出数据】从数据库查询出来
    const data = await EverydayTaskModel.findOne({ task_name });

    if (!data) {
      return res.status(404).json({ code: -1, message: "未找到对应任务" });
    }

    // 2. 【关键】如果 code_info 子文档不存在，手动初始化（适配你的Schema）
    if (!data.code_info) {
      // 初始化子文档，符合Mongoose规范，不报错
      data.code_info = {};
    }

    // 3. 【内存中拼接】不存在赋值，存在拼接换行
    if (!data.code_info.web_error_info_from_app) {
      data.code_info.web_error_info_from_app = error_info;
    } else {
      data.code_info.web_error_info_from_app += "\n" + error_info;
    }

    // 4. 【必须加】标记嵌套字段已修改（解决save不生效/报错）
    data.markModified('code_info.web_error_info_from_app');

    // 5. 【写回数据库】保存
    await data.save();

    // 返回成功
    res.status(200).json({
      code: 0,
      message: "错误信息拼接并保存成功",
      data: data
    });

  } catch (err) {
    console.error("错误详情：", err);
    next(err);
  }
};


// 注意：需确保项目已安装并配置 body-parser 中间件（Express框架）
// 页面提交数据接口
exports.saveInputtype4 = async (req, res, next) => {
  try {
    // 关键修改：从 req.body 获取POST请求的JSON参数（替代原来的 req.query）
    const { task_name, query, inputtype, istest,from, text } = req.body;
    console.log(req.body)

    let retData;
    // 关键修改：判断text是否存在时，从req.body中检查
    if (req.body.hasOwnProperty('text')) {
      const inputdata = {
        createTime: moment().format('YYYY-MM-DD HH:mm:ss'), // 统一用moment格式化
        query: "背景：\n"+query + "\n以下是新增进展：\n"+text.trim(), // 存储去除空格后的文本
        inputtype: inputtype,
        inputuser: from,
        task_name: task_name,
        response: "",
        timestamp: Math.floor(Date.now() / 1000)
      };

      const newData = new (istest === "1" ? RawdataTestModel : RawdataModel)(inputdata);
      retData = await newData.save(); 
    }

    console.log(retData);
    const result = retData ? JSON.stringify(retData) : JSON.stringify({});

    res.status(200).json({
      code: 0,
      message: "success",
    });
  } catch (err) {
    next(err);
  }
};



// GET /chat：仅渲染表单页面，不处理数据
exports.getChat = async (req, res, next) => {
  try {
    // 渲染页面，result 默认为空（首次访问无提交结果）
    res.render('chat', { 
      result: JSON.stringify({}),
      title: 'chat'
    });
  } catch (err) {
    next(err);
  }
};

// POST /chat：处理表单提交，保存数据并渲染结果
exports.postChat = async (req, res, next) => {
  try {
    // POST 请求从 req.body 获取参数（而非 req.query）
    const { text, inputtype, istest } = req.body;

    let retData;
    if (text) { // 检查是否有提交的文本内容
      const inputdata = {
        createTime: moment().format('YYYY-MM-DD HH:mm:ss'),
        query: text.trim(),
        inputtype: inputtype,
        response: "",
        timestamp: Math.floor(Date.now() / 1000)
      };

      // 根据 istest 选择对应的模型
      const Model = istest === "1" ? RawdataTestModel : RawdataModel;
      const newData = new Model(inputdata);
      retData = await newData.save(); 
    }

    console.log(retData);
    const result = retData ? JSON.stringify(retData) : JSON.stringify({});

    // 渲染页面，返回提交结果
    res.render('chat', { 
      result: result,
      title: 'chat'
    });
  } catch (err) {
    next(err);
  }
};


exports.userInfo = async (req, res, next) => {
    try {
      const topics = ["待办事项","家庭资产","食品"];
      const dataList = await TaskHistoryModel.find({
        topic:{ $in: topics }
      });


      const resData = dataList.map(item => ({
        name: `${item.topic}.${item.task}`, // 拼接 topic 和 task
        result: item.result,
        result_style: item.result//diffMarkdownWithStyle(item.pre_result, item.result)
      }));
      
      res.status(200).json({
        code:0,
        message:"success",
        data: resData
      });
    } catch (error) {
        next(error);
    }
};


exports.saveHWPushToken = async (req, res, next) => {
    try {
      const token = req.body.token;
      console.log(token)
      const data = {
        sname: 'hw_push_token',
        svalue: token,
        timestamp: Math.floor(Date.now() / 1000)
      };
      await EnvModel.updateOne(
        { sname: 'hw_push_token' },
        { $set: data },
        { upsert: true }
      );
      
      res.send('success');
    } catch (error) {
        next(error);
    }
};


exports.baiduAuthorizeRedirect = async (req, res, next) => {
    try {
      const code = req.query.code;
      console.log(req.query)
      //await baiduNetdiskTool.checkAndRefreshToken();
      await baiduNetdiskTool.getAccessTokenByCode(code);
      res.send('success');
    } catch (error) {
        next(error);
    }
};


exports.taskUserData = async (req, res, next) => {
  try {
    // 1. 校验必选参数
    const { task_name, user_data } = req.body;
    if (!task_name || !user_data) {
      return res.status(400).json({
        code: 400,
        msg: '参数错误：task_name和user_data为必传字段'
      });
    }

    // 2. 构造数据并保存到MongoDB
    const userData = new TaskUserDataModel({
      task_name,
      user_data
    });
    await userData.save(); // 异步保存到数据库

    // 3. 返回成功响应
    res.status(200).json({
      code: 200,
      msg: '数据提交成功',
      data: {
        id: userData._id, // 返回数据ID（方便后续查询）
        datetime: userData.datetime
      }
    });

  } catch (error) {
    // 捕获异常并返回错误信息
    console.error('数据提交失败：', error);
    res.status(500).json({
      code: 500,
      msg: '服务器内部错误：' + error.message
    });
  }
};


