const express = require('express');
const moment = require('moment'); 
const path = require('path');
const router = express.Router();
const { uploadAudio,uploadImage } = require('../tools/upload');

const {RawdataModel,RawdataTestModel} = require('../models/ai/rawdata');
const baiduNetdiskTool = require('../controllers/agent/baidu_netdisk_tool');
const BaiduMapService = require('../controllers/agent/baidu_map_service');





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
const sendResponse = (res, code, message, data = null, status = 200) => {
  res.status(status).json({
    code,
    message,
    data: data ?? undefined
  });
};

const saveRawData = async (body, baiduMapResult, uploadR=null) => {

  const inputdata = {
    createTime: moment().format('YYYY-MM-DD HH:mm:ss'), // 统一用moment格式化
    addr: {
      longitude: body.address["longitude"],
      latitude: body.address['latitude'],
      addr: body.address['formatted_address'],
      city: body.address['city'],
      town: baiduMapResult.town,
      business: baiduMapResult.businessCircle,
      poi: baiduMapResult.poiName
    },
    img_path_baidu: uploadR?.finalNetdiskPath ?? "",
    query: body?.text?.trim() ?? '', // 存储去除空格后的文本
    inputtype: body.inputtype,
    response: "",
    timestamp: Math.floor(Date.now() / 1000)
  };

  const newData = new (body.istest ? RawdataTestModel : RawdataModel)(inputdata);
  
  return await newData.save();
};

// 文本接口
router.post('/say', async (req, res) => {
  try {
    // 1. 提取客户端传入的参数
    const { address, text, inputtype, istest } = req.body;
    const config = req.app.locals.config;

    // 2. 校验顶层参数
    if (!text || typeof text !== 'string' || text.trim() === '') {
      return res.status(400).json({
        code: -1,
        message: 'text 必须是非空字符串'
      });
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
    const baiduMap = BaiduMapService.getInstance(config.get('baidu.map_ak'),config.get('baidu.map_sk'));
    const baiduMapResult = await baiduMap.reverseGeocode(address['latitude'], address["longitude"]);
    console.log(baiduMapResult);


    const savedData = await saveRawData(req.body, baiduMapResult);


    // 4. 返回成功响应
    sendResponse(res, 0, '数据入库成功', savedData);
  } catch (error) {
    // 仅捕获服务器内部错误（如数据库连接失败），返回500
    console.error('【/say 接口服务器异常】:', error);
    sendResponse(
      res,
      -2,
      process.env.NODE_ENV === 'development' ? `服务器内部错误：${error.message}` : '服务器内部错误',
      process.env.NODE_ENV === 'development' ? error.stack : null,
      500
    );
  }
});


router.post('/upload_audio', uploadAudio.single('audio'), async (req, res, next) => {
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
});

router.post('/upload_image', uploadImage.single('image'), async (req, res, next) => {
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
    const absoluteDir = path.join(__dirname, '../uploads/images');
    const filePath = path.join(absoluteDir, req.file.filename); // 相对路径（推荐）
    //const uploadR = await baiduNetdiskTool.uploadImage(filePath,"/ai_video/img/",dfilename);
    //console.log(uploadR)

    const reqData = {
      // 配置信息
      config: req.app.locals.config,
      // 请求体参数
      body: {
        ...req.body, // 复制整个body
      },
      dfilename: dfilename,
      filePath: filePath,
    }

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

        
        const savedData = await saveRawData(body, baiduMapResult, uploadR);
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
});

router.get('/baidu_authorize_redirect', async (req, res, next) => {
    try {
      const code = req.query.code;
      //await baiduNetdiskTool.checkAndRefreshToken();
      await baiduNetdiskTool.getAccessTokenByCode(code);
      res.send('授权成功！');
    } catch (error) {
        next(error);
    }
});


module.exports = router;