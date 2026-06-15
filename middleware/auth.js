// 白名单：允许的 uid（你可以随便加）
const ALLOW_UIDS = ['hu17889'];

// 白名单：不需要验证 uid 的接口
const WHITE_LIST = [
  '/app',  // 访问 /agent/app → req.path = /app
  '/everyday_task/edu_say_tiantian',
  '/api/baidu_authorize_redirect'
];

// 验证 uid
exports.checkUid = (req, res, next) => {
  // 1. 如果是白名单接口，直接放行，不验证 uid
  //console.log(req.path)
  if (WHITE_LIST.includes(req.path)) {
    return next();
  }

  // 2. 其他接口继续验证 uid（只从 URL 获取，兼容上传）
  const uid = req.query.uid;

  if (!uid || uid.trim() === '') {
    return res.status(403).json({
      code: 403,
      msg: '去哪'
    });
  }

  if (!ALLOW_UIDS.includes(uid.trim())) {
    return res.status(403).json({
      code: 403,
      msg: '去哪'
    });
  }

  next();
};