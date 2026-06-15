const multer = require('multer');
const fs = require('fs');
const path = require('path');
const moment = require('moment');


// ===================== 通用工具函数（新增） =====================
/**
 * 安全创建目录（带错误捕获）
 * @param {string} dir - 要创建的目录路径
 * @returns {boolean} - 创建成功/失败
 */
const safeMkdir = (dir) => {
  try {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
      console.log(`目录创建成功：${dir}`);
    }
    return true;
  } catch (error) {
    console.error(`目录创建失败：${dir}，错误：${error.message}`);
    return false;
  }
};

/**
 * 从req中安全获取表单字段（兼容multer解析顺序问题）
 * @param {Request} req - Express请求对象
 * @param {string} fieldName - 字段名
 * @returns {string} - 字段值（去空）
 */
const getFormField = (req, fieldName) => {
  // 兼容multer解析顺序：先看req.body，再看req.params/req.query（兜底）
  const value = (req.body?.[fieldName] || req.params?.[fieldName] || req.query?.[fieldName] || '').trim();
  console.log(`获取字段 [${fieldName}]：${value || '空'}`);
  return value;
};

// ===================== 音频上传配置 =====================
// 音频上传配置
const audioStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    // 拼接存储目录路径：当前文件所在目录的上一级 -> uploads -> audio
    const dir = path.join(__dirname, '../uploads/audio');
    // 检查目录是否存在，不存在则递归创建（确保父目录不存在时也能创建成功）
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    // 通过回调函数 cb 确认目录（第一个参数为错误信息，null 表示无错误）
    cb(null, dir);
  },
  filename: (req, file, cb) => {
    // 从请求体中获取 userId 和 deviceId（处理空值和空格）
    const userId = (req.body.userId || '').trim(); // 若不存在则为空字符串
    const deviceId = (req.body.deviceId || '').trim(); // 若不存在则为空字符串

    // 生成参数前缀（仅包含非空参数，避免多余下划线）
    const params = [];
    if (userId) params.push(userId);
    if (deviceId) params.push(deviceId);
    console.log(req.body)
    const paramPrefix = params.length > 0 ? `${params.join('_')}_` : '';

    // 原文件名扩展名
    const ext = path.extname(file.originalname);
    // 生成最终文件名：参数前缀 + 时间戳 + 随机字符串 + 扩展名
    const fileName = `${paramPrefix}${moment().format('YYYYMMDDHHmmss')}_${Math.random().toString(36).slice(2, 8)}${ext}`;
    cb(null, fileName);
  }
});

const audioFilter = (req, file, cb) => {
  // 允许上传的音频 MIME 类型（对应常见音频格式）
  const allowedTypes = ['audio/mpeg', 'audio/wav', 'audio/ogg'];
  // 检查文件的 MIME 类型是否在允许列表中
  if (allowedTypes.includes(file.mimetype)) {
    cb(null, true); // 允许上传（第二个参数为 true）
  } else {
    cb(new Error('仅支持音频文件'), false); // 拒绝上传，返回错误信息
  }
};

// 导出音频上传中间件
exports.uploadAudio = multer({
  storage: audioStorage,
  limits: { fileSize: 50 * 1024 * 1024 },
  fileFilter: audioFilter
});

// ===================== 图片上传配置 =====================
const imageStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    const dir = path.join(__dirname, '../uploads/images'); // 图片独立目录
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: (req, file, cb) => {
    // 复用音频的文件名生成逻辑（保持userId/deviceId前缀、时间戳+随机字符串）
    const userId = (req.body.userId || '').trim();
    const deviceId = (req.body.deviceId || '').trim();
    const params = [];
    if (userId) params.push(userId);
    if (deviceId) params.push(deviceId);
    const paramPrefix = params.length > 0 ? `${params.join('_')}_` : '';
    const ext = path.extname(file.originalname);
    //const fileName = `${paramPrefix}${moment().format('YYYYMMDDHHmmss')}_${Math.random().toString(36).slice(2, 8)}${ext}`;
    const fileName = `pic${ext}`;
    cb(null, fileName);
  }
});

const imageFilter = (req, file, cb) => {
  // 允许的图片MIME类型（JPG/PNG/GIF/WEBP）
  const allowedTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
  if (allowedTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error('仅支持图片文件（JPG/PNG/GIF/WEBP）'), false);
  }
};

exports.uploadImage = multer({
  storage: imageStorage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 5MB图片限制（可按需调整）
  fileFilter: imageFilter
});



// ===================== 通用文件配置 =====================
const fileTypeConfig = {
  image: {
    mimeTypes: ['image/jpeg', 'image/png', 'image/gif', 'image/webp'],
    dir: 'images',
    sizeLimit: 10 * 1024 * 1024
  },
  audio: {
    mimeTypes: ['audio/mpeg', 'audio/wav', 'audio/ogg', 'audio/mp3', 'audio/aac'],
    dir: 'audio',
    sizeLimit: 50 * 1024 * 1024
  },
  video: {
    mimeTypes: ['video/mp4', 'video/mpeg', 'video/avi', 'video/mov', 'video/wmv'],
    dir: 'video',
    sizeLimit: 200 * 1024 * 1024
  },
  document: {
    mimeTypes: ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 
                'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                'text/plain', 'application/json'],
    dir: 'docs',
    sizeLimit: 20 * 1024 * 1024
  }
};

const getFileType = (mimeType) => {
  for (const type in fileTypeConfig) {
    if (fileTypeConfig[type].mimeTypes.includes(mimeType)) {
      return type;
    }
  }
  return null;
};

const universalStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    // 关键修改：校验task_name是否存在
    /*
    const taskName = getFormField(req, 'task_name');
    console.log(taskName)
    if (!taskName) {
      return cb(new Error('任务名称（task_name）不能为空'), null);
    }
    */

    const fileType = getFileType(file.mimetype);
    if (!fileType) {
      return cb(new Error('不支持的文件类型'), null);
    }

    // 拼接路径时确保参数合法
    const dir = path.join(__dirname, `../public/task/temp/`, fileTypeConfig[fileType].dir);
    if (!safeMkdir(dir)) {
      return cb(new Error(`无法创建通用文件存储目录：${dir}`), null);
    }
    console.log(dir);
    cb(null, dir);
  },
  filename: (req, file, cb) => {
    console.log(file.originalname);
    cb(null, file.originalname);
  }
});

const universalFileFilter = (req, file, cb) => {
  //console.log("universalFileFilter");
  const fileType = getFileType(file.mimetype);
  if (!fileType) {
    return cb(new Error('仅支持图片、音频、视频、文档类型文件'), false);
  }
  cb(null, true);
};

const maxSize = Math.max(...Object.values(fileTypeConfig).map(item => item.sizeLimit));

exports.uploadFile = multer({
  storage: universalStorage,
  limits: { fileSize: maxSize },
  fileFilter: universalFileFilter
});

// 导出工具函数，方便Controller中处理文件
exports.moveFileToTaskDir = (req) => {
  // 从 req.body 中获取 task_name（此时已解析完成）
  const taskName = (req.body.task_name || '').trim();
  if (!taskName) {
    throw new Error('任务名称（task_name）不能为空');
  }
  // 遍历文件，迁移到目标目录
  req.files.forEach(file => {
    const fileType = getFileType(file.mimetype);
    const url=`/task/${taskName}/${fileTypeConfig[fileType].dir}`;
    const targetDir = path.join(__dirname, `../public${url}`);

    if (!fs.existsSync(targetDir)) {
      fs.mkdirSync(targetDir, { recursive: true });
    }
    // 源路径 → 目标路径
    const sourcePath = file.path;
    const targetPath = path.join(targetDir, file.originalname);
    const urlPath = path.join(url, file.originalname);
    //console.log(sourcePath,targetPath,urlPath)
    // 移动文件（覆盖已存在的同名文件）
    if (!fs.existsSync(sourcePath)) {
      throw new Error(`${sourcePath}文件不存在`);
    }
    fs.renameSync(sourcePath, targetPath);
    // 更新 file.path 为目标路径
    file.path = targetPath;
    file.urlpath=urlPath;
  });
};

exports.fileTypeConfig = fileTypeConfig;
exports.getFileType = getFileType;