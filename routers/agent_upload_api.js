const express = require('express');
const moment = require('moment'); 
const path = require('path');
const router = express.Router();
const { uploadAudio,uploadImage,uploadFile } = require('../tools/upload');


const AgentController = require('../controllers/agent/agent_controller');

router.post('/upload_audio', uploadAudio.single('audio'), AgentController.uploadAudio);
router.post('/upload_image', uploadImage.single('image'), AgentController.uploadImage);
router.post('/deal_data_realtime', uploadFile.array('file', 10), AgentController.dealDataRealtime);



module.exports = router;