const express = require('express');
const moment = require('moment'); 
const path = require('path');
const fs = require('fs');
const axios = require('axios');
const OpenAI = require('openai');
const dayjs = require('dayjs');



const {RawdataModel,RawdataTestModel,EnvModel,TaskHistoryModel,EverydayTaskModel,TaskUserDataModel} = require('../../models/ai/rawdata');

const baiduNetdiskTool = require('./baidu_netdisk_tool');
const BaiduMapService = require('./baidu_map_service');
const { diffMarkdownWithStyle } = require('../../tools/markdown');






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
      // 调用后端接口获取包含HTML的result
      /*
      const response = await axios.get('http://127.0.0.1:8000/today', {});
      const { code, message, result } = response.data; 

      // 核心修改：返回HTML文本而非JSON
      // 1. 设置响应头为text/html，确保客户端识别为HTML
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      // 2. 直接发送HTML内容（result）
      */
      const yesterday = dayjs().subtract(1, 'day').format('YYYY-MM-DD');
      console.log(yesterday)
      const dataList = await EverydayTaskModel.find({
        date:yesterday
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

exports.delaySay = async (req, res) => {
  try {
    // 1. 提取客户端传入的参数
    const { voicefrom, address,old_query, new_query } = req.body;
    const config = req.app.locals.config;
    console.log("输入参数:",req.body)

    // 初始化百度地图单例（首次调用传入AK，后续直接复用）
    const baiduMap = BaiduMapService.getInstance(config.get('baidu.map_ak'),config.get('baidu.map_sk'));
    const weatherResult = await baiduMap.getWeatherByLatLng(address['latitude'], address["longitude"]);


    const response = await axios.get('http://127.0.0.1:8000/delay_say', {
      params: {
        voicefrom:voicefrom,
        old_query:old_query,
        new_query:new_query,
        weather:JSON.stringify(weatherResult.now)
      }
    });
    const { code, message, query, result } = response.data; 
    console.log(response.data)
    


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
    sendResponse(res, 0, '指令执行成功', result, 200, null);
  } catch (error) {
    // 仅捕获服务器内部错误（如数据库连接失败），返回500
    console.error('【/say 接口服务器异常】:', error);
    sendResponse(
      res,
      -2,
      process.env.NODE_ENV === 'development' ? `服务器内部错误：${error.message}` : '服务器内部错误',
      process.env.NODE_ENV === 'development' ? error.stack : null,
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
      const response = await axios.get('http://127.0.0.1:8000/say', {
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
      process.env.NODE_ENV === 'development' ? `服务器内部错误：${error.message}` : '服务器内部错误',
      process.env.NODE_ENV === 'development' ? error.stack : null,
      500,
      null
    );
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
        console.log(uploadR)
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


// 注意：需确保项目已安装并配置 body-parser 中间件（Express框架）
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


