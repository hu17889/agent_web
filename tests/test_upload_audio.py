import requests
import json
from typing import Optional, Dict, Any


# 配置常量（对应ArkTS中的HttpConfig）
class HttpConfig:
    UPLOAD_URL = "http://47.76.123.95:3000/agent/api/upload_audio"  # 替换为实际接口URL
    REQUEST_TIMEOUT = (10, 30)  # (连接超时, 读取超时)，单位：秒
    HEADERS = {}  # 基础请求头（requests会自动处理multipart/form-data的Content-Type）


# 错误码枚举（对应ArkTS中的ErrorCodeEnum）
class ErrorCodeEnum:
    HTTP_REQUEST_FAILED = 1001
    HTTP_RESPONSE_PARSE_FAILED = 1002
    HTTP_BUSINESS_FAILED = 1003


# 业务异常类（对应ArkTS中的BusinessErrorImpl）
class BusinessError(Exception):
    def __init__(self, error_code: int, message: str, detail: str):
        self.error_code = error_code
        self.message = message
        self.detail = detail
        super().__init__(f"{message} (code: {error_code}, detail: {detail})")


def upload_audio(
    audio_buffer: bytes,  # 音频文件二进制数据
    file_name: str,       # 上传到服务器的文件名
    content_type: str,    # 音频文件MIME类型（如"audio/mpeg"）
    extra_params: Optional[Dict[str, str]] = None  # 可选参数：userId和deviceId
) -> Dict[str, Any]:
    """
    上传音频文件到指定接口，模拟ArkTS中的上传逻辑
    :param audio_buffer: 音频文件二进制数据
    :param file_name: 服务器保存的文件名
    :param content_type: 音频MIME类型
    :param extra_params: 可选参数字典，包含userId和deviceId
    :return: 接口返回的业务数据（解析后的JSON）
    """
    # 构造multipart/form-data数据（对应ArkTS的multiFormDataList）
    files = {}
    

    
    # 2. 添加可选参数（userId和deviceId）
    if extra_params:
        # 添加userId（非空校验）
        user_id = extra_params.get("userId")
        if user_id and user_id.strip():
            files["userId"] = (
                None,               # 非文件参数，remoteFileName留空
                user_id.strip(),    # 参数值（data）
                "text/plain"        # MIME类型
            )
        
        # 添加deviceId（非空校验）
        device_id = extra_params.get("deviceId")
        if device_id and device_id.strip():
            files["deviceId"] = (
                None,               # 非文件参数，remoteFileName留空
                device_id.strip(),  # 参数值（data）
                "text/plain"        # MIME类型
            )
    # 1. 添加音频文件参数（name: "audioFile"）
    files["audio"] = (
        file_name,          # 服务器保存的文件名（remoteFileName）
        audio_buffer,       # 文件二进制数据（buffer）
        content_type        # MIME类型（contentType）
    )
    
    try:
        # 发送POST请求（对应ArkTS的httpRequest.request）
        response = requests.post(
            url=HttpConfig.UPLOAD_URL,
            headers=HttpConfig.HEADERS,
            files=files,
            timeout=HttpConfig.REQUEST_TIMEOUT
        )
        
        # 校验HTTP状态码（对应ArkTS的response.responseCode !== 200）
        if response.status_code != 200:
            raise BusinessError(
                error_code=ErrorCodeEnum.HTTP_REQUEST_FAILED,
                message="HTTP请求失败",
                detail=f"接口地址：{HttpConfig.UPLOAD_URL}，状态码：{response.status_code}，响应内容：{response.text}"
            )
        
        # 解析响应JSON（对应ArkTS的JSON.parse）
        try:
            upload_response = response.json()
        except json.JSONDecodeError as parse_err:
            raise BusinessError(
                error_code=ErrorCodeEnum.HTTP_RESPONSE_PARSE_FAILED,
                message="后端响应JSON解析失败",
                detail=f"接口地址：{HttpConfig.UPLOAD_URL}，响应内容：{response.text}，解析错误：{str(parse_err)}"
            )
        
        # 校验后端业务状态码（对应ArkTS的uploadResponse.code !== 200）
        if upload_response.get("code") != 200:
            raise BusinessError(
                error_code=ErrorCodeEnum.HTTP_BUSINESS_FAILED,
                message="后端业务处理失败",
                detail=f"接口地址：{HttpConfig.UPLOAD_URL}，业务码：{upload_response.get('code')}，描述：{upload_response.get('message')}"
            )
        
        return upload_response

    except requests.exceptions.Timeout:
        # 处理超时异常
        raise BusinessError(
            error_code=ErrorCodeEnum.HTTP_REQUEST_FAILED,
            message="请求超时",
            detail=f"接口地址：{HttpConfig.UPLOAD_URL}，超时时间：{HttpConfig.REQUEST_TIMEOUT}秒"
        )
    except requests.exceptions.RequestException as e:
        # 处理其他请求异常（如连接失败）
        raise BusinessError(
            error_code=ErrorCodeEnum.HTTP_REQUEST_FAILED,
            message="请求发生异常",
            detail=f"接口地址：{HttpConfig.UPLOAD_URL}，异常信息：{str(e)}"
        )


# -------------------------- 用法示例 --------------------------
if __name__ == "__main__":
    try:
        # 1. 读取本地音频文件作为二进制数据（模拟ArkTS中的buffer）
        with open("test_audio.mp3", "rb") as f:
            audio_buffer = f.read()
        
        # 2. 配置上传参数
        file_name = "test_upload.mp3"  # 服务器保存的文件名
        content_type = "audio/mpeg"    # 音频MIME类型（根据实际文件类型修改）
        extra_params = {
            "userId": "user_123",      # 可选参数
            "deviceId": "device_456"   # 可选参数
        }
        
        # 3. 调用上传函数
        result = upload_audio(
            audio_buffer=audio_buffer,
            file_name=file_name,
            content_type=content_type,
            extra_params=extra_params
        )
        
        print("上传成功，响应数据：", result)

    except BusinessError as e:
        print("上传失败：", e)