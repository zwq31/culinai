import { useState, useRef, useEffect } from 'react';
import axios from 'axios';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import ElementPlus from 'element-plus';
import 'element-plus/dist/index.css';
import { ElMessageBox } from 'element-plus';

function App() {
  const [sessions, setSessions] = useState([
    {
      id: Math.random().toString(36).substring(2, 15),
      title: '新会话',
      messages: []
    }
  ]);
  const [currentSessionId, setCurrentSessionId] = useState(() => sessions[0].id);
  const [inputText, setInputText] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef(null);

  // 获取当前会话
  const currentSession = sessions.find(session => session.id === currentSessionId) || sessions[0];
  const messages = currentSession.messages;

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  // 加载所有对话会话
  useEffect(() => {
    const fetchThreads = async () => {
      try {
        const response = await axios.get('http://122.226.69.234:3048/api/chat/threads');
        const threads = response.data.threads || [];
        
        // 将线程信息转换为前端session格式
        const newSessions = threads.map(thread => ({
          id: thread.thread_id,
          title: thread.title || '新对话',
          messages: [] // 初始为空，点击时再获取完整内容
        }));
        
        // 确保至少有一个会话
        if (newSessions.length === 0) {
          newSessions.push({
            id: Math.random().toString(36).substring(2, 15),
            title: '新会话',
            messages: []
          });
        }
        
        setSessions(newSessions);
        setCurrentSessionId(newSessions[0].id);
      } catch (error) {
        console.error('获取对话会话失败:', error);
        // 如果获取失败，确保至少有一个新会话
        if (sessions.length === 0) {
          const newSessionId = Math.random().toString(36).substring(2, 15);
          setSessions([{
            id: newSessionId,
            title: '新会话',
            messages: []
          }]);
          setCurrentSessionId(newSessionId);
        }
      }
    };
    
    fetchThreads();
  }, []);

  const handleImageUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setIsUploading(true);
    try {
      // 获取预签名URL
      const response = await axios.get('http://122.226.69.234:3048/api/oss/presign', {
        params: {
          filename: `${Date.now()}-${file.name}`
        }
      });

      const { uploadUrl, contentType, accessUrl } = response.data;

      // 上传图片到OSS
      await axios.put(uploadUrl, file, {
        headers: {
          'Content-Type': contentType
        }
      });

      setImageUrl(accessUrl);
    } catch (error) {
      console.error('图片上传失败:', error);
      alert('图片上传失败，请稍后重试');
    } finally {
      setIsUploading(false);
    }
  };

  const handleSendMessage = async () => {
    if (!inputText.trim() && !imageUrl) return;

    const newMessage = {
      role: 'user',
      content: inputText.trim(),
      image_url: imageUrl
    };

    // 更新当前会话的消息，同时添加一个空的AI消息占位符
    setSessions(prevSessions => prevSessions.map(session => {
      if (session.id === currentSessionId) {
        // 如果是新会话，使用第一条消息作为标题
        const newTitle = session.title === '新会话' && inputText.trim() 
          ? inputText.trim().substring(0, 30) + (inputText.length > 30 ? '...' : '')
          : session.title;
        
        return {
          ...session,
          title: newTitle,
          messages: [...session.messages, newMessage, { role: 'assistant', content: '' }]
        };
      }
      return session;
    }));

    setInputText('');
    setIsLoading(true);

    try {
      const response = await fetch('http://122.226.69.234:3048/api/chat/stream', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          message: inputText.trim(),
          image_url: imageUrl,
          thread_id: currentSessionId
        })
      });

      if (!response.ok) {
        throw new Error('请求失败');
      }

      const reader = response.body.getReader();
      let assistantMessage = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        
        const chunk = new TextDecoder('utf-8').decode(value);
        assistantMessage += chunk;
        
        setSessions(prevSessions => prevSessions.map(session => {
          if (session.id === currentSessionId) {
            const messages = [...session.messages];
            // 找到最后一个assistant消息并更新
            for (let i = messages.length - 1; i >= 0; i--) {
              if (messages[i].role === 'assistant') {
                messages[i] = { ...messages[i], content: assistantMessage };
                break;
              }
            }
            return {
              ...session,
              messages
            };
          }
          return session;
        }));
      }
    } catch (error) {
      console.error('发送消息失败:', error);
      setSessions(prevSessions => prevSessions.map(session => {
        if (session.id === currentSessionId) {
          const messages = [...session.messages];
          // 找到最后一个assistant消息并更新为错误信息
          for (let i = messages.length - 1; i >= 0; i--) {
            if (messages[i].role === 'assistant') {
              messages[i] = { ...messages[i], content: '抱歉，处理您的请求时出错了，请稍后重试。' };
              break;
            }
          }
          return {
            ...session,
            messages
          };
        }
        return session;
      }));
    } finally {
      setImageUrl('');
      setIsLoading(false);
    }
  };

  const handleNewSession = () => {
    // 检查当前会话是否是新对话（标题为"新会话"且没有消息）
    const isCurrentSessionNew = currentSession.title === '新会话' && currentSession.messages.length === 0;
    if (isCurrentSessionNew) {
      return; // 如果当前是新对话，不允许创建新对话
    }
    
    const newSessionId = Math.random().toString(36).substring(2, 15);
    const newSession = {
      id: newSessionId,
      title: '新会话',
      messages: []
    };
    
    setSessions(prevSessions => [newSession, ...prevSessions]);
    setCurrentSessionId(newSessionId);
    setImageUrl('');
  };

  const handleSessionChange = async (sessionId) => {
    setCurrentSessionId(sessionId);
    setImageUrl('');
    
    try {
      // 从后端获取该会话的完整消息内容
      const response = await axios.get('http://122.226.69.234:3048/api/chat/messages', {
        params: { thread_id: sessionId }
      });
      const messages = response.data.messages || [];
      
      // 更新会话的消息内容
      setSessions(prevSessions => prevSessions.map(session => {
        if (session.id === sessionId) {
          return {
            ...session,
            messages: messages.map(msg => {
              let content = msg.content;
              let imageUrl = msg.image_url;
              
              // 处理content为数组的情况（包含图片和文本）
              if (Array.isArray(content)) {
                // 提取文本内容
                const textContent = content
                  .filter(item => typeof item === 'object' && item.type === 'text')
                  .map(item => item.text)
                  .join(' ');
                
                // 提取图片URL
                const imageItem = content.find(item => typeof item === 'object' && item.type === 'image');
                if (imageItem && imageItem.url && !imageUrl) {
                  imageUrl = imageItem.url;
                }
                
                content = textContent;
              }
              
              return {
                role: msg.role,
                content: content || '',
                image_url: imageUrl
              };
            })
          };
        }
        return session;
      }));
    } catch (error) {
      console.error('获取会话消息失败:', error);
    }
  };

  const handleDeleteSession = async (id, e) => {
    e.stopPropagation(); // 阻止事件冒泡，避免触发会话切换
    
    // 检查是否是新会话
    const session = sessions.find(s => s.id === id);
    if (session && session.title === '新会话' && session.messages.length === 0) {
      ElMessageBox.alert('新会话不能删除', '提示', {
        confirmButtonText: '确定',
        type: 'info',
      });
      return;
    }
    
    ElMessageBox.confirm('确定要删除这个对话吗？', '提示', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning',
    })
    .then(async () => {
      try {
        // 调用后端API删除会话
        await fetch('http://122.226.69.234:3048/api/chat/messages', {
          method: 'DELETE',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ thread_id: id })
        });
        
        // 从状态中移除会话
        setSessions(prevSessions => prevSessions.filter(session => session.id !== id));
        
        // 如果删除的是当前会话，切换到第一个会话或创建新会话
        if (id === currentSessionId) {
          const remainingSessions = sessions.filter(session => session.id !== id);
          if (remainingSessions.length > 0) {
            setCurrentSessionId(remainingSessions[0].id);
          } else {
            // 如果没有会话了，创建一个新会话
            handleNewSession();
          }
        }
      } catch (error) {
        console.error('删除会话失败:', error);
      }
    })
    .catch(() => {
      // 取消删除
    });
  };

  return (
    <div className="min-h-screen bg-gray-50 flex">
      {/* 左侧会话列表 */}
      <div className="w-64 border-r border-gray-200 bg-white flex flex-col h-screen pb-4">
        {/* 顶部标题和新建会话按钮 */}
        <div className="p-3 border-b border-gray-200">
          <div className="flex items-center justify-center mb-3">
            <h1 className="text-lg font-bold bg-gradient-to-r from-orange-600 to-red-600 bg-clip-text text-transparent">AI 私人厨师</h1>
          </div>
          <button 
            onClick={handleNewSession}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 bg-orange-500 hover:bg-orange-600 text-white rounded-lg transition-colors mb-2"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-plus" aria-hidden="true">
              <path d="M5 12h14"></path>
              <path d="M12 5v14"></path>
            </svg>
            <span className="text-sm">开始新对话</span>
          </button>
        </div>

        {/* 会话列表 */}
        <div className="flex-1 overflow-y-auto scrollbar-thin scrollbar-thumb-gray-300 scrollbar-track-gray-100 pb-4">
          {sessions.map((session) => (
            <div 
              key={session.id}
              onClick={() => handleSessionChange(session.id)}
              className={`p-3 border-b border-gray-100 cursor-pointer hover:bg-gray-50 transition-colors ${currentSessionId === session.id ? 'bg-orange-50 border-l-4 border-orange-500' : ''} relative group`}
            >
              <div className="flex items-start justify-between">
                <h3 className="font-medium text-gray-900 text-sm truncate w-[70%]">{session.title}</h3>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-gray-400">今天</span>
                  <button 
                    onClick={(e) => handleDeleteSession(session.id, e)}
                    className="opacity-0 group-hover:opacity-100 transition-opacity text-gray-400 hover:text-red-500 transition-colors p-1 rounded-full hover:bg-gray-100"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-trash-2" aria-hidden="true">
                      <path d="M3 6h18"></path>
                      <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"></path>
                      <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"></path>
                    </svg>
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 右侧对话框 */}
      <div className="flex-1 flex flex-col h-screen">
        {/* 消息区域 */}
        <div className="flex-1 overflow-y-auto p-4 bg-gray-50">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-gray-400">
              <div className="p-3 bg-white rounded-full mb-3">
                <svg xmlns="http://www.w3.org/2000/svg" width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-utensils-crossed text-orange-400" aria-hidden="true">
                  <path d="m16 2-2.3 2.3a3 3 0 0 0 0 4.2l1.8 1.8a3 3 0 0 0 4.2 0L22 8"></path>
                  <path d="M15 15 3.3 3.3a4.2 4.2 0 0 0 0 6l7.3 7.3c.7.7 2 .7 2.8 0L15 15Zm0 0 7 7"></path>
                  <path d="m2.1 21.8 6.4-6.3"></path>
                  <path d="m19 5-7 7"></path>
                </svg>
              </div>
              <p className="text-base font-medium text-gray-600">上传食材图片开始吧</p>
              <p className="text-xs mt-1 text-gray-400">我会帮您识别食材并推荐食谱</p>
            </div>
          ) : (
            messages.map((message, index) => (
              <div key={index} className={`mb-4 ${message.role === 'user' ? 'flex justify-end' : 'flex'}`}>
                <div className={`flex items-start gap-2 max-w-[60%] ${message.role === 'user' ? 'flex-row-reverse' : ''}`}>
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center ${message.role === 'user' ? 'bg-orange-500' : 'bg-gray-200'}`} style={{ flexShrink: 0 }}>
                    {message.role === 'user' ? (
                      <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-user text-white" aria-hidden="true">
                        <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"></path>
                        <circle cx="12" cy="7" r="4"></circle>
                      </svg>
                    ) : (
                      <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-chef-hat text-gray-600" aria-hidden="true">
                        <path d="M17 21a1 1 0 0 0 1-1v-5.35c0-.457.316-.844.727-1.041a4 4 0 0 0-2.134-7.589 5 5 0 0 0-9.186 0 4 4 0 0 0-2.134 7.588c.411.198.727.585.727 1.041V20a1 1 0 0 0 1 1Z"></path>
                        <path d="M6 17h12"></path>
                      </svg>
                    )}
                  </div>
                  <div className={`p-2 rounded-xl ${message.role === 'user' ? 'bg-orange-100' : 'bg-white shadow-sm'}`}>
                    {message.image_url && (
                      <div className="mb-1">
                        <img src={message.image_url} alt="食材图片" className="max-w-[200px] h-auto rounded-lg" />
                      </div>
                    )}
                    {message.role === 'user' ? (
                      <p className="text-sm text-gray-900">{message.content}</p>
                    ) : message.content ? (
                      <ReactMarkdown
                        remarkPlugins={[remarkGfm]}
                        components={{
                          h1: ({children}) => <h1 className="text-lg font-bold mb-1 mt-2 text-gray-900">{children}</h1>,
                          h2: ({children}) => <h2 className="text-base font-bold mb-1 mt-2 text-gray-900">{children}</h2>,
                          h3: ({children}) => <h3 className="text-sm font-semibold mb-1 mt-1 text-gray-900">{children}</h3>,
                          p: ({children}) => <p className="mb-1 last:mb-0 text-sm text-gray-900">{children}</p>,
                          ul: ({children}) => <ul className="list-disc ml-3 mb-1 space-y-0.5 text-sm text-gray-900">{children}</ul>,
                          ol: ({children}) => <ol className="list-decimal ml-3 mb-1 space-y-0.5 text-sm text-gray-900">{children}</ol>,
                          li: ({children}) => <li className="mb-0.5 leading-relaxed text-sm text-gray-900">{children}</li>,
                          a: ({href, children}) => <a href={href} className="text-blue-600 hover:underline text-sm" target="_blank" rel="noopener noreferrer">{children}</a>,
                          strong: ({children}) => <strong className="font-semibold text-sm text-gray-900">{children}</strong>,
                          em: ({children}) => <em className="italic text-sm text-gray-900">{children}</em>,
                          code: ({children}) => <code className="bg-gray-100 px-1 py-0.25 rounded text-xs font-mono text-gray-900">{children}</code>,
                          pre: ({children}) => <pre className="bg-gray-100 p-2 rounded-lg overflow-x-auto mb-1 text-xs text-gray-900">{children}</pre>,
                          blockquote: ({children}) => <blockquote className="border-l-2 border-orange-300 pl-2 italic text-sm text-gray-600 mb-1">{children}</blockquote>,
                          table: ({children}) => <table className="w-full border-collapse border border-gray-300 mb-2 text-xs text-gray-900">{children}</table>,
                          thead: ({children}) => <thead className="bg-gray-50">{children}</thead>,
                          tbody: ({children}) => <tbody>{children}</tbody>,
                          tr: ({children}) => <tr className="border-b border-gray-200">{children}</tr>,
                          th: ({children}) => <th className="border border-gray-300 px-2 py-1 text-left font-semibold bg-gray-50 text-xs text-gray-900">{children}</th>,
                          td: ({children}) => <td className="border border-gray-300 px-2 py-1 text-xs text-gray-900">{children}</td>,
                        }}
                      >
                        {String(message.content)}
                      </ReactMarkdown>
                    ) : (
                      <div className="flex items-center py-1">
                        <div className="flex space-x-1">
                          <div className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></div>
                          <div className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></div>
                          <div className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* 底部输入区 */}
        <div className="border-t border-gray-200 bg-white">
          {imageUrl && (
            <div className="p-2 border-b border-gray-200">
              <div className="flex items-center gap-2">
                <img src={imageUrl} alt="已上传图片" className="w-12 h-12 object-cover rounded-lg" />
                <button 
                  onClick={() => setImageUrl('')}
                  className="text-gray-500 hover:text-red-500 p-1.5 rounded-full hover:bg-gray-100 transition-colors"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-x" aria-hidden="true">
                    <path d="M18 6 6 18"></path>
                    <path d="m6 6 12 12"></path>
                  </svg>
                </button>
              </div>
            </div>
          )}
          <div className="p-3">
            <div className="flex gap-2 items-center">
              <label className="p-2 text-gray-500 hover:text-orange-500 hover:bg-gray-100 rounded-full transition-colors cursor-pointer">
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-image" aria-hidden="true">
                  <rect width="18" height="18" x="3" y="3" rx="2" ry="2"></rect>
                  <circle cx="9" cy="9" r="2"></circle>
                  <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"></path>
                </svg>
                <input 
                  type="file" 
                  accept="image/*" 
                  className="hidden" 
                  onChange={handleImageUpload}
                  disabled={isUploading}
                />
              </label>
              <textarea 
                placeholder="描述你有的食材..." 
                className="flex-1 bg-gray-100 border-0 rounded-xl px-3 py-2 resize-none focus:outline-none focus:ring-2 focus:ring-orange-300 focus:bg-white transition-all text-sm max-h-16 overflow-y-auto min-h-8"
                rows="1"
                style={{ resize: 'none' }}
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                onKeyPress={(e) => e.key === 'Enter' && !e.shiftKey && handleSendMessage()}
              ></textarea>
              <button 
                onClick={handleSendMessage}
                disabled={(!inputText.trim() && !imageUrl) || isLoading || isUploading}
                className="p-2 bg-gradient-to-r from-orange-500 to-red-500 text-white rounded-full hover:from-orange-600 hover:to-red-600 disabled:from-gray-300 disabled:to-gray-300 disabled:cursor-not-allowed transition-all shadow-sm hover:shadow"
              >
                {isLoading ? (
                  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-loader animate-spin" aria-hidden="true">
                    <path d="M21 12a9 9 0 1 1-6.219-8.56"></path>
                  </svg>
                ) : (
                  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-send" aria-hidden="true">
                    <path d="M14.536 21.686a.5.5 0 0 0 .937-.024l6.5-19a.496.496 0 0 0-.635-.635l-19 6.5a.5.5 0 0 0-.024.937l7.93 3.18a2 2 0 0 1 1.112 1.11z"></path>
                    <path d="m21.854 2.147-10.94 10.939"></path>
                  </svg>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default App;
