# CulinAI 私厨项目说明

## 项目概述

CulinAI 是一个智能私厨系统，旨在为用户提供个性化的食谱推荐和烹饪助手服务。用户可以通过上传食材图片或输入文字描述，获取基于AI的食谱建议和烹饪指导。

## 项目结构

### 后端结构

```
culinai1/backend/
├── .env                    # 环境变量配置
├── __init__.py
├── __pycache__/
├── agents/                 # AI 代理模块
│   ├── agent.ipynb         # 代理开发笔记本
│   └── agent.py            # 核心代理实现
├── api/                    # API 路由
│   ├── __init__.py
│   ├── chat.py             # 对话相关接口
│   └── oss.py              # OSS 上传签名接口
├── common/                 # 通用模块
│   ├── __init__.py
│   └── logger.py           # 日志配置
├── db/                     # 数据库
│   └── culinai.db          # SQLite 数据库
├── main.py                 # 应用入口
├── models/                 # 数据模型
│   ├── __init__.py
│   └── schemas.py          # 数据模式定义
└── static/                 # 前端静态资源

```

### 前端结构

```
frontend/
├── .gitignore
├── README.md
├── eslint.config.js        # ESLint 配置
├── index.html              # 前端入口 HTML
├── package-lock.json
├── package.json            # 前端依赖配置
├── postcss.config.js       # PostCSS 配置
├── public/                 # 静态资源
│   ├── favicon.svg
│   └── icons.svg
├── src/                    # 源代码
│   ├── App.css             # 应用样式
│   ├── App.jsx             # 主应用组件
│   ├── assets/             # 资源文件
│   │   ├── hero.png
│   │   ├── react.svg
│   │   └── vite.svg
│   ├── index.css           # 全局样式
│   └── main.jsx            # 应用入口
├── tailwind.config.js      # Tailwind CSS 配置
└── vite.config.js          # Vite 配置
```

## 核心功能

### 后端功能

1. **流式对话** (`/api/chat/stream`)
   - 接收用户消息和图片，返回AI生成的食谱建议
   - 支持流式响应，提供实时反馈

2. **历史消息管理**
   - 获取历史消息 (`/api/chat/messages`)
   - 清空历史消息 (`/api/chat/messages` DELETE)

3. **会话管理**
   - 获取所有对话会话 (`/api/chat/threads`)

4. **OSS 上传签名** (`/api/oss/presign`)
   - 生成阿里云 OSS 上传签名 URL
   - 支持多种图片格式

### 前端功能

1. **会话管理**
   - 创建新会话
   - 切换会话
   - 删除会话

2. **消息交互**
   - 文本消息输入
   - 图片上传
   - 实时消息流式显示

3. **响应式布局**
   - 左侧会话列表
   - 右侧消息区域
   - 底部输入区域

4. **Markdown 渲染**
   - 支持食谱的富文本展示

## 技术栈

### 后端
- **Python 3.10+**
- **FastAPI** - 高性能 Web 框架
- **Alibaba Cloud OSS** - 对象存储服务
- **SQLite** - 轻量级数据库
- **uvicorn** - ASGI 服务器

### 前端
- **React 19.2.5** - 前端框架
- **Vite 8.0.10** - 构建工具
- **Tailwind CSS 3.4.19** - 实用优先的 CSS 框架
- **Element Plus 2.13.7** - UI 组件库
- **React Markdown 10.1.0** - Markdown 渲染

## 部署说明

### 1. 前端构建

在 `frontend` 目录下执行：

```bash
npm install
npm run build
```

构建完成后，前端文件会生成在 `frontend/dist` 目录。

### 2. 前端资源部署

将 `frontend/dist` 目录下的所有文件复制到 `culinai1/backend/static` 目录。

### 3. 后端配置

1. 在 `culinai1/backend` 目录下创建 `.env` 文件，配置以下环境变量：

```
# OSS 配置
OSS_ENDPOINT=oss-cn-shanghai.aliyuncs.com
OSS_BUCKET=your-bucket-name
ALIBABA_CLOUD_ACCESS_KEY_ID=your-access-key-id
ALIBABA_CLOUD_ACCESS_KEY_SECRET=your-access-key-secret

# 其他配置
# ...
```

### 4. 后端启动

在 `culinai1/backend` 目录下执行：

```bash
# 安装依赖
pip install -r requirements.txt

# 启动服务
python main.py
```

服务将在 `http://0.0.0.0:5000` 启动，同时提供前端静态资源和后端 API。

## API 文档

启动服务后，可以访问 `http://localhost:5000/docs` 查看自动生成的 API 文档。

## 注意事项

1. **生产环境配置**：
   - 生产环境应修改 CORS 配置，限制允许的来源
   - 应使用环境变量管理敏感信息，避免硬编码

2. **性能优化**：
   - 对于大量图片上传，建议配置 OSS CDN 加速
   - 可以考虑使用 Redis 缓存热点数据

3. **安全措施**：
   - 实现用户认证和授权
   - 对上传的图片进行安全检查
   - 限制 API 请求频率，防止滥用

## 项目特点

1. **智能食谱推荐**：基于 AI 技术，根据用户输入的食材或描述推荐个性化食谱
2. **实时交互**：采用流式响应，提供实时的 AI 对话体验
3. **多模态支持**：支持文本和图片输入，增强用户体验
4. **会话管理**：支持多会话并行，方便用户管理不同的烹饪需求
5. **响应式设计**：适配不同屏幕尺寸，提供良好的移动端体验

---

CulinAI 项目旨在为用户提供智能、便捷的烹饪助手服务，通过 AI 技术简化烹饪过程，让每个人都能享受美食的乐趣。