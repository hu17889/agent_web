const multer = require('multer');
const fs = require('fs');
const path = require('path');
const moment = require('moment');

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