const express = require('express');
const moment = require('moment'); 
const path = require('path');
const router = express.Router();
const { uploadAudio,uploadImage } = require('../tools/upload');


const AgentController = require('../controllers/agent/agent_controller');

// 文本接口
router.post('/say', AgentController.say);
router.post('/delay_say', AgentController.delaySay);


router.post('/upload_audio', uploadAudio.single('audio'), AgentController.uploadAudio);
router.post('/upload_image', uploadImage.single('image'), AgentController.uploadImage);

router.post('/save_hw_push_token', AgentController.saveHWPushToken);

router.get('/baidu_authorize_redirect', AgentController.baiduAuthorizeRedirect);



router.get('/user_info', AgentController.userInfo);
router.get('/today', AgentController.today);
router.post('/save_inputtype4', AgentController.saveInputtype4);


router.post('/task_user_data', AgentController.taskUserData);



module.exports = router;