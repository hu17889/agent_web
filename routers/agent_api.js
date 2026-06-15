const express = require('express');
const moment = require('moment'); 
const path = require('path');
const router = express.Router();
const { uploadAudio,uploadImage,uploadFile } = require('../tools/upload');
const uploadFileTs  = require('../tools/mupload');


const AgentController = require('../controllers/agent/agent_controller');
const StatController = require('../controllers/agent/stat_controller');

// 文本接口
router.post('/say', AgentController.say);



router.post('/upload_audio', uploadAudio.single('audio'), AgentController.uploadAudio);
router.post('/upload_image', uploadImage.single('image'), AgentController.uploadImage);


router.post('/save_hw_push_token', AgentController.saveHWPushToken);

router.get('/baidu_authorize_redirect', AgentController.baiduAuthorizeRedirect);

router.get('/user_info', AgentController.userInfo);
router.get('/today', AgentController.today);
router.post('/save_inputtype4', AgentController.saveInputtype4);




// -----------app生产接口------------
// app生产页面
router.post('/delay_say', AgentController.delaySay); // 针对task的增删改
router.get('/fun', AgentController.fun);// task列表接口
router.post('/recommend_advice', AgentController.recommendAdvice); // 针对task的分析接口
router.post('/recommend_funcs', AgentController.recommendFuncs);


router.post('/upload_file', uploadFileTs().single('file'), AgentController.dealUploadFile);
router.get('/get_upload_file_list', AgentController.getTaskFileUrls);


// -----------报表接口------------
router.get('/get_model_stat', StatController.get_model_stat);// task列表接口

router.get('/get_task_stat', StatController.get_task_stat);// from producer页面，单独的task相关信息统计详情页，



// -----------app里面的功能接口------------
// 信息上传
router.post('/task_user_data', AgentController.taskUserData); // 数据收集接口
router.post('/deal_data_realtime', uploadFile.array('file', 10), AgentController.dealDataRealtime); // 后端接口
router.post('/web_error_info', AgentController.webErrorInfo); // 界面错误信息上传接口



module.exports = router;