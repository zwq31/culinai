import os
import sys
from pathlib import Path

# 自动获取项目根目录并添加到系统路径
# 逻辑：当前文件(main.py) -> 父目录(app) -> 父目录(根目录 git)
project_root = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(project_root))

from fastapi import FastAPI
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware
from api import chat
from api import oss
from common.logger import setup_logging

# 初始化日志配置
setup_logging()

app = FastAPI(
    title="Personal Chief API",
    description="私厨",
    version="0.1.0"
)

# 1. 配置跨域资源共享 (CORS)
# 插件开发中，由于请求来自浏览器扩展环境，必须正确配置 CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # 生产环境建议指定插件的 ID 或具体域名
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# 2.挂载路由
app.include_router(chat.router, prefix="/api", tags=["对话"])
app.include_router(oss.router, prefix="/api", tags=["申请上传签名url"])

# 3.挂载前端资源
static_dir = os.path.join(os.path.dirname(__file__), "static")
if os.path.exists(static_dir):
    app.mount("/", StaticFiles(directory=static_dir, html=True), name="static")


if __name__ == "__main__":
    import sys
    from pathlib import Path
    
    # 【新增代码】自动获取项目根目录并添加到系统路径
    # 逻辑：当前文件(main.py) -> 父目录(app) -> 父目录(根目录 git)
    project_root = Path(__file__).resolve().parent.parent
    sys.path.insert(0, str(project_root))

    import uvicorn
    # 这里的 "backend.main:app" 保持不变
    uvicorn.run("backend.main:app", host="0.0.0.0", port=5000, reload=True)
