# ==============================================================================
# 1. 依赖导入 (Imports)
# ==============================================================================

# 环境变量管理
from dotenv import load_dotenv

# LangChain 核心组件
from langchain.chat_models import init_chat_model  # 通用模型初始化
from langchain.agents import create_agent         # 代理工厂
from langchain_tavily import TavilySearch        # 搜索工具
from langgraph.checkpoint.sqlite import SqliteSaver # 记忆检查点
from langchain.messages import HumanMessage      # 消息格式

# 标准库与系统工具
import os
import sqlite3
import base64

# 日志和消息类型
from common.logger import logger
from langchain.messages import AIMessage, AIMessageChunk


# ==============================================================================
# 2. 环境初始化
# ==============================================================================

# 加载 .env 文件中的 API 密钥
load_dotenv()


# ==============================================================================
# 3. 模型配置 (Model)
# ==============================================================================

# 初始化 DashScope 上的 Qwen3.5-Plus 模型
model = init_chat_model(
    model="qwen3.5-plus",
    model_provider="openai",
    base_url=os.getenv("DASHSCOPE_BASE_URL"),
    api_key=os.getenv("DASHSCOPE_API_KEY")
)


# ==============================================================================
# 4. 工具集成 (Tools)
# ==============================================================================

# 初始化网络搜索工具，用于查找食谱
web_search = TavilySearch(
    max_results=5,   # 搜索返回的最大结果数
    topic="general"  # 搜索主题
)


# ==============================================================================
# 5. 记忆管理 (Memory)
# ==============================================================================

# 创建数据库连接
# check_same_thread=False 允许在多线程环境中使用（如 Web 应用）
import os
from pathlib import Path

# 使用绝对路径连接数据库
db_path = Path(__file__).resolve().parent.parent / "db" / "culinai.db"
connection = sqlite3.connect(str(db_path), check_same_thread=False)

# 初始化检查点保存器
checkpointer = SqliteSaver(connection)

# 自动创建所需的数据库表结构
checkpointer.setup()


# ==============================================================================
# 6. 智能体构建 (Agent)
# ==============================================================================

# 定义系统提示词 (System Prompt)
# 设定 AI 的角色为“私人厨师”，并规定了严格的处理流程
system_prompt = """
你是一名私人厨师。收到用户提供的食材照片或清单后，请按以下流程操作:
1. 识别和评估食材: 若用户提供照片，首先辨识所有可见食材。基于食材的外观状态评估其新鲜度与可用量，整理出一份“当前可用食材清单”。
2. 智能食谱检索: 优先调用 web search 工具，以"可用食材清单"为核心关键词，查找可行菜谱。
3. 多维度评估与排序: 从营养价值和制作难度两个维度对检索到的候选食谱进行量化打分，并根据得分排序，制作简单且营养丰富的排名靠前。
4. 结构化方案输出: 把排序后的食谱整理为一份结构清晰的建议报告，要包含食谱信息、得分、推荐理由、食谱的参考图片，帮助用户快速做出决策。

请严格按照流程，优先调用 web_search 工具搜索食谱，搜索不到的情况下才能自己发挥。
"""

# 创建智能体实例
agent = create_agent(
    model=model,
    tools=[web_search],       # 注入搜索工具
    system_prompt=system_prompt,
    checkpointer=checkpointer # 注入记忆功能
)

# ==============================================================================
# 7. 接口函数实现
# ==============================================================================
#流式对话
async def search_recipes(text:str, image: str,thread_id: str):
    """调用agent搜索食谱"""
    logger.info(f"[用户]----text: {text}, image: {image}, thread_id: {thread_id}")
    try:
        #判断是否有图片，封装不同格式的消息         
        if not image or image.strip() == "":
            message = HumanMessage(content=text)  
        else:
            message = HumanMessage(content=[
                {"type":"image","url":image},
                {"type":"text","text":text} 
            ])

        #流式调用Agent
        for chunk,matedata in agent.stream(
            {"messages":[message]},
            {"configurable": {"thread_id": thread_id}},
            stream_mode="messages"
        ):
            if isinstance(chunk,AIMessageChunk) and chunk.content:
                yield chunk.content
    
    except Exception as e:
        # 记录异常信息到日志文件
        logger.error(f"\n[错误]: {e}")
        yield f"信息检索失败，试试看手动输入食物列表？"

#清空记忆
async def clear_messages(thread_id: str):
    """清空指定线程的记忆"""
    logger.info(f"清空历史消息----thread_id: {thread_id}")
    checkpointer.delete(thread_id)

#查询记忆
async def get_messages(thread_id: str):
    """查询指定线程的记忆"""
    logger.info(f"查询历史消息----thread_id: {thread_id}")
    
    #根据thread_id查询checkpoint
    checkpoint = checkpointer.get({"configurable":{"thread_id":thread_id}})

    #如果不存在，返回列表
    if not checkpoint:
        return []
        
    #安全获取messages
    channel_values = checkpoint.get("channel_values")
    if not channel_values:
        return []
    
    messages = channel_values.get("messages",[])
    if not messages:
        return []
    
    #转换消息格式
    result = []
    for msg in messages:
        if not msg.content:
            continue

        if isinstance(msg,HumanMessage):
            result.append({"role":"user","content":msg.content})
        elif isinstance(msg,AIMessage):
            result.append({"role":"assistant","content":msg.content})

    return result

def list_all_threads():
    """返回所有 thread_id 及其第一条用户消息（使用 checkpointer.get）"""
    import sqlite3
    from common.logger import logger
    from langchain.messages import HumanMessage

    cursor = connection.cursor()
    # 获取所有不同的 thread_id
    try:
        cursor.execute("SELECT DISTINCT thread_id FROM checkpoints")
    except sqlite3.OperationalError as e:
        logger.warning(f"checkpoints 表不存在或查询失败: {e}")
        return []

    threads = []
    for (thread_id,) in cursor.fetchall():
        config = {"configurable": {"thread_id": thread_id}}
        checkpoint = checkpointer.get(config)  # 直接使用全局 checkpointer
        if not checkpoint:
            continue

        # 提取消息列表
        messages = checkpoint.get("channel_values", {}).get("messages", [])

        # 找到第一条用户消息作为标题
        title = "新对话"
        for msg in messages:
            if isinstance(msg, HumanMessage):
                content = msg.content
                if isinstance(content, str):
                    title = content[:50]
                elif isinstance(content, list):
                    # 处理多模态消息（如 [{"type":"text","text":"..."}]）
                    for part in content:
                        if isinstance(part, dict) and part.get("type") == "text":
                            title = part.get("text", "")[:50]
                            break
                break  # 找到第一条用户消息后退出

        threads.append({"thread_id": thread_id, "title": title})

    return threads