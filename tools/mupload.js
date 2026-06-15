// middlewares/uploadFileTs.js
// =============================================================================
// 独立的文件上传 multer 组件，文件落盘始终使用「毫秒时间戳」命名，保证并发唯一。
// 不依赖、不修改现有的 upload.js，可与旧的 uploadFile / uploadImage 共存。
//
// -----------------------------------------------------------------------------
// 【快速开始】
// -----------------------------------------------------------------------------
//   const uploadFileTs = require('../middlewares/uploadFileTs');
//
//   // 1) 单文件上传，字段名 file -> 结果在 req.file
//   router.post('/upload',
//     uploadFileTs().single('file'),
//     AgentController.dealUploadFile);
//
//   // 2) 多文件上传，同字段名 file，最多 10 个 -> 结果在 req.files（数组）
//   router.post('/deal_data_realtime',
//     uploadFileTs().array('file', 10),
//     AgentController.dealDataRealtime);
//
//   // 3) 不同字段名各自的文件 -> 结果在 req.files.avatar / req.files.attach
//   router.post('/profile',
//     uploadFileTs().fields([
//       { name: 'avatar', maxCount: 1 },
//       { name: 'attach', maxCount: 5 }
//     ]),
//     AgentController.updateProfile);
//
//   // 4) 不限字段名的任意文件 -> 结果在 req.files（数组）
//   router.post('/anything',
//     uploadFileTs().any(),
//     AgentController.anyUpload);
//
//   // 5) 纯表单、不接收文件（只解析 multipart 文本字段）
//   router.post('/form-only',
//     uploadFileTs().none(),
//     AgentController.formOnly);
//
// -----------------------------------------------------------------------------
// 【带选项的用法】 —— uploadFileTs(options)
// -----------------------------------------------------------------------------
//   // a) 只允许上传图片，其它类型会被拒绝
//   router.post('/img',
//     uploadFileTs({ allowTypes: ['image'] }).single('file'),
//     AgentController.uploadImg);
//
//   // b) 允许图片 + 文档两类
//   router.post('/material',
//     uploadFileTs({ allowTypes: ['image', 'document'] }).array('file', 20),
//     AgentController.uploadMaterial);
//
//   // c) 自定义临时存储根目录（默认 ../public/task/temp）
//   router.post('/upload',
//     uploadFileTs({ tempRoot: '/root/ai_agent_backend_bak/static/files' }).single('file'),
//     AgentController.dealUploadFile);
//
//   // d) 选项组合使用
//   router.post('/upload',
//     uploadFileTs({
//       allowTypes: ['image', 'video'],
//       tempRoot:   '/data/upload_tmp'
//     }).array('file', 5),
//     AgentController.dealUploadFile);
//
// -----------------------------------------------------------------------------
// 【在控制器中读取结果】
// -----------------------------------------------------------------------------
//   // 单文件（.single）
//   exports.dealUploadFile = async (req, res) => {
//     if (!req.file) return res.status(400).json({ code: 400, message: '请选择文件' });
//     const tempPath = req.file.path;           // 落盘绝对路径（时间戳命名，唯一）
//     const original = req.file.originalname;   // 用户上传时的原始文件名
//     // ... 传给后端 / 用完 fs.unlink 清理
//   };
//
//   // 多文件（.array / .any）
//   exports.dealDataRealtime = async (req, res) => {
//     if (!req.files || req.files.length === 0)
//       return res.status(400).json({ code: 400, message: '请选择文件' });
//     req.files.forEach(f => {
//       console.log(f.path, f.originalname, f.mimetype, f.size);
//     });
//   };
//
//   // 分字段（.fields）
//   exports.updateProfile = async (req, res) => {
//     const avatar = req.files?.avatar?.[0];    // 可能为 undefined
//     const attachList = req.files?.attach || [];
//   };
//
// -----------------------------------------------------------------------------
// 【配套错误处理】
// -----------------------------------------------------------------------------
//   multer 在「类型不支持 / 超出大小 / 超出数量 / 字段名不符」时会抛错。
//   建议在路由之后挂一个错误中间件统一捕获，否则会被当成 500：
//
//   const multer = require('multer');
//   app.use((err, req, res, next) => {
//     if (err instanceof multer.MulterError) {
//       // err.code 例：LIMIT_FILE_SIZE / LIMIT_FILE_COUNT / LIMIT_UNEXPECTED_FILE
//       return res.status(400).json({ code: 400, message: `上传失败：${err.message}` });
//     }
//     if (err) {
//       // fileFilter 里 cb(new Error(...)) 抛出的错误（如「不支持的文件类型」）
//       return res.status(400).json({ code: 400, message: err.message });
//     }
//     next();
//   });
//
// -----------------------------------------------------------------------------
// 【命名规则】
// -----------------------------------------------------------------------------
//   落盘文件名格式： {毫秒时间戳}_{8位随机hex}{扩展名}
//   例：1747900800123_a3f9c1d0.jpg
//   - 毫秒时间戳：便于排查、按时间排序
//   - 随机 hex  ：兜住「同毫秒并发」撞名，保证并发唯一
//   原始文件名不丢失，仍可通过 req.file.originalname 获取。
//
// -----------------------------------------------------------------------------
// 【导出的附加工具】
// -----------------------------------------------------------------------------
//   const uploadFileTs = require('../middlewares/uploadFileTs');
//   uploadFileTs.fileTypeConfig          // 文件类型配置表
//   uploadFileTs.getFileType(mime)       // mime -> 'image'|'audio'|'video'|'document'|null
//   uploadFileTs.buildTimestampName(name)// 生成一个时间戳文件名
//   uploadFileTs.safeMkdir(dir)          // 安全递归建目录
// =============================================================================

const multer = require('multer');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

// ===================== 文件类型配置 =====================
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
    mimeTypes: [
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'text/plain',
      'application/json'
    ],
    dir: 'docs',
    sizeLimit: 20 * 1024 * 1024
  }
};

/**
 * 根据 MIME 类型返回大类名
 * @param {string} mimeType
 * @returns {('image'|'audio'|'video'|'document'|null)}
 *
 * 示例：
 *   getFileType('image/png')        -> 'image'
 *   getFileType('application/pdf')  -> 'document'
 *   getFileType('application/x-xx') -> null
 */
const getFileType = (mimeType) => {
  for (const type in fileTypeConfig) {
    if (fileTypeConfig[type].mimeTypes.includes(mimeType)) {
      return type;
    }
  }
  return null;
};

// ===================== 工具函数 =====================
/**
 * 安全创建目录（递归，带错误捕获）
 * @param {string} dir
 * @returns {boolean} 成功 true / 失败 false
 *
 * 示例：
 *   if (!safeMkdir('/data/tmp/images')) throw new Error('建目录失败');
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
 * 生成毫秒时间戳文件名：{时间戳}_{8位随机hex}{扩展名}
 * @param {string} originalname 原始文件名（用于提取扩展名）
 * @returns {string}
 *
 * 示例：
 *   buildTimestampName('我的照片.JPG') -> '1747900800123_a3f9c1d0.JPG'
 *   buildTimestampName('noext')        -> '1747900800123_a3f9c1d0'
 */
const buildTimestampName = (originalname) => {
  const ext = path.extname(originalname);
  return `${Date.now()}_${crypto.randomBytes(4).toString('hex')}${ext}`;
};

// ===================== 默认临时存储目录 =====================
// 所有文件先按类型落到 temp 下的子目录（images / audio / video / docs）
const DEFAULT_TEMP_ROOT = path.join(__dirname, '../public/task/temp');

// ===================== 组件工厂 =====================
/**
 * 创建文件上传中间件
 * @param {Object}   [options]
 * @param {string}   [options.tempRoot]   - 临时存储根目录，默认 ../public/task/temp
 * @param {string[]} [options.allowTypes] - 允许的大类，如 ['image','document']；
 *                                          不传 = 四类全部允许
 * @returns multer 实例（再在路由处调用 .single() / .array() / .fields() / .any() / .none()）
 *
 * 示例：
 *   uploadFileTs()                                  // 全类型，默认目录
 *   uploadFileTs({ allowTypes: ['image'] })         // 仅图片
 *   uploadFileTs({ tempRoot: '/data/tmp' })         // 自定义临时目录
 *   uploadFileTs({ allowTypes: ['image','video'], tempRoot: '/data/tmp' })
 */
const createUploadFileTs = (options = {}) => {
  const tempRoot = options.tempRoot || DEFAULT_TEMP_ROOT;
  const allowTypes = options.allowTypes || null; // null = 全部允许

  const storage = multer.diskStorage({
    destination: (req, file, cb) => {
      const fileType = getFileType(file.mimetype);
      if (!fileType) {
        return cb(new Error(`不支持的文件类型：${file.mimetype}`), null);
      }
      if (allowTypes && !allowTypes.includes(fileType)) {
        return cb(new Error(`该接口不允许上传 ${fileType} 类型文件`), null);
      }
      const dir = path.join(tempRoot, fileTypeConfig[fileType].dir);
      if (!safeMkdir(dir)) {
        return cb(new Error(`无法创建文件存储目录：${dir}`), null);
      }
      cb(null, dir);
    },
    filename: (req, file, cb) => {
      // 始终使用毫秒时间戳命名，避免并发同名覆盖
      const fileName = buildTimestampName(file.originalname);
      console.log(`文件落盘命名：${file.originalname} -> ${fileName}`);
      cb(null, fileName);
    }
  });

  const fileFilter = (req, file, cb) => {
    const fileType = getFileType(file.mimetype);
    if (!fileType) {
      return cb(new Error('仅支持图片、音频、视频、文档类型文件'), false);
    }
    if (allowTypes && !allowTypes.includes(fileType)) {
      return cb(new Error(`该接口不允许上传 ${fileType} 类型文件`), false);
    }
    cb(null, true);
  };

  // 取允许类型中的最大体积上限；未限制类型则取全局最大
  const candidates = allowTypes
    ? allowTypes.map((t) => fileTypeConfig[t]?.sizeLimit).filter(Boolean)
    : Object.values(fileTypeConfig).map((item) => item.sizeLimit);
  const maxSize = Math.max(...candidates);

  return multer({
    storage,
    limits: { fileSize: maxSize },
    fileFilter
  });
};

// ===================== 导出 =====================
module.exports = createUploadFileTs;
module.exports.fileTypeConfig = fileTypeConfig;
module.exports.getFileType = getFileType;
module.exports.buildTimestampName = buildTimestampName;
module.exports.safeMkdir = safeMkdir;