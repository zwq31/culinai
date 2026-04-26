from fastapi import APIRouter
from models.schemas import ChatRequest
from fastapi.responses import StreamingResponse
from agents.agent import get_messages,clear_messages,search_recipes
from agents.agent import list_all_threads

router = APIRouter()


@router.post("/chat/stream")
async def chat_endpoint(request: ChatRequest):
    """流式对话"""
    return StreamingResponse(
        search_recipes(request.message,request.image_url,request.thread_id),
        media_type="text/event-stream"
    )


@router.get("/chat/messages")
async def get_chat_messages(thread_id: str):
    """获取历史消息"""
    messages = await get_messages(thread_id)
    return {"messages":messages}


@router.delete("/chat/messages")
async def clear_chat_messages(thread_id: str):
    """清空历史消息"""
    clear_messages(thread_id)
    return {"success":True}



@router.get("/chat/threads")
async def get_all_threads():
    """获取所有对话会话（thread_id + 第一条用户消息）"""
    threads = list_all_threads()  # 如果是异步函数
    return {"threads": threads}