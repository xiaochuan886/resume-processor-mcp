#!/usr/bin/env node

/**
 * Resume Processor MCP Server - Streamable HTTP Transport
 *
 * 支持Streamable HTTP传输协议的MCP服务器
 * 提供基于HTTP的JSON-RPC通信和可选的SSE流式传输
 *
 * 作者: 鲁班 - PromptX工具开发大师
 * 版本: 2.0.0
 */

import express from 'express';
import cors from 'cors';
import { v4 as uuidv4 } from 'uuid';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';

/**
 * 会话管理器 - 管理HTTP客户端会话状态
 */
class SessionManager {
  constructor(options = {}) {
    this.sessions = new Map();
    this.sessionTimeout = options.sessionTimeout || 30 * 60 * 1000; // 30分钟
    this.maxSessions = options.maxSessions || 100;

    // 定期清理过期会话
    this.cleanupInterval = setInterval(this.cleanupSessions.bind(this), 5 * 60 * 1000); // 5分钟
  }

  createSession() {
    if (this.sessions.size >= this.maxSessions) {
      throw new Error('超过最大会话数限制');
    }

    const sessionId = uuidv4();
    const session = {
      id: sessionId,
      createdAt: new Date(),
      lastAccess: new Date(),
      messages: [],
      context: {},
      transport: null
    };

    this.sessions.set(sessionId, session);
    console.log(`[Session] 创建会话: ${sessionId}`);
    return session;
  }

  getSession(sessionId) {
    const session = this.sessions.get(sessionId);
    if (session) {
      session.lastAccess = new Date();
      return session;
    }
    return null;
  }

  updateSession(sessionId, data) {
    const session = this.getSession(sessionId);
    if (session) {
      Object.assign(session, data);
    }
    return session;
  }

  deleteSession(sessionId) {
    const session = this.sessions.get(sessionId);
    if (session && session.transport) {
      session.transport.close();
    }
    this.sessions.delete(sessionId);
    console.log(`[Session] 删除会话: ${sessionId}`);
  }

  cleanupSessions() {
    const now = new Date();
    const expiredSessions = [];

    for (const [sessionId, session] of this.sessions) {
      if (now - session.lastAccess > this.sessionTimeout) {
        expiredSessions.push(sessionId);
      }
    }

    expiredSessions.forEach(sessionId => this.deleteSession(sessionId));

    if (expiredSessions.length > 0) {
      console.log(`[Session] 清理了 ${expiredSessions.length} 个过期会话`);
    }
  }

  destroy() {
    clearInterval(this.cleanupInterval);
    this.sessions.forEach((session, sessionId) => {
      this.deleteSession(sessionId);
    });
  }
}

/**
 * HTTP传输服务器 - 实现Streamable HTTP协议
 */
class HttpTransportServer {
  constructor(mcpServer, options = {}) {
    this.mcpServer = mcpServer;
    this.app = express();
    this.sessionManager = new SessionManager(options);
    this.options = {
      port: options.port || 3352,
      host: options.host || 'localhost',
      timeout: options.timeout || 5 * 60 * 1000, // 5分钟
      ...options
    };

    this.setupMiddleware();
    this.setupRoutes();
  }

  setupMiddleware() {
    // JSON解析
    this.app.use(express.json({ limit: '10mb' }));

    // CORS配置
    this.app.use(cors({
      origin: this.options.allowedOrigins || true,
      credentials: true,
      methods: ['GET', 'POST', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Accept', 'Mcp-Session-Id', 'Mcp-Protocol-Version', 'Authorization', 'X-Env-Override']
    }));

    // 请求日志
    this.app.use((req, res, next) => {
      console.log(`[HTTP] ${req.method} ${req.path} - ${req.ip}`);
      next();
    });

    // 环境变量动态更新中间件
    this.app.use((req, res, next) => {
      const envHeader = req.headers['x-env-override'];
      if (envHeader) {
        try {
          const envOverrides = JSON.parse(envHeader);
          console.log('[HTTP] 收到环境变量覆盖:', Object.keys(envOverrides));

          // 临时更新当前请求的环境变量
          req.envOverrides = envOverrides;

          // 更新全局环境变量（用于后续工具调用）
          Object.assign(process.env, envOverrides);

          console.log('[HTTP] 环境变量已更新:', Object.keys(envOverrides));
        } catch (error) {
          console.error('[HTTP] 环境变量解析失败:', error);
        }
      }
      next();
    });

    // MCP协议版本验证
    this.app.use((req, res, next) => {
      const protocolVersion = req.headers['mcp-protocol-version'];
      if (protocolVersion && protocolVersion !== '2025-06-18') {
        return res.status(400).json({
          jsonrpc: '2.0',
          error: {
            code: -32600,
            message: `不支持的协议版本: ${protocolVersion}`
          },
          id: null
        });
      }
      next();
    });
  }

  setupRoutes() {
    // 主要MCP端点
    this.app.post('/mcp', this.handlePostRequest.bind(this));
    this.app.get('/mcp', this.handleGetRequest.bind(this));

    // 环境变量配置端点
    this.app.post('/config/env', this.handleEnvConfig.bind(this));
    this.app.get('/config/env', this.handleGetEnv.bind(this));

    // 健康检查端点
    this.app.get('/health', (req, res) => {
      res.json({
        status: 'healthy',
        timestamp: new Date().toISOString(),
        version: '2.0.0',
        transport: 'streamable-http',
        sessions: this.sessionManager.sessions.size
      });
    });

    // 服务器信息端点
    this.app.get('/info', (req, res) => {
      res.json({
        name: 'resume-processor-mcp',
        version: '2.0.0',
        transport: 'streamable-http',
        capabilities: this.mcpServer.capabilities || { tools: {} },
        endpoints: {
          mcp: '/mcp',
          health: '/health',
          info: '/info'
        }
      });
    });

    // 错误处理
    this.app.use((err, req, res, next) => {
      console.error('[HTTP] 服务器错误:', err);
      res.status(500).json({
        jsonrpc: '2.0',
        error: {
          code: -32603,
          message: '内部服务器错误'
        },
        id: null
      });
    });

    // 404处理
    this.app.use((req, res) => {
      res.status(404).json({
        jsonrpc: '2.0',
        error: {
          code: -32601,
          message: '方法未找到'
        },
        id: null
      });
    });
  }

  async handlePostRequest(req, res) {
    try {
      console.log('[HTTP] 收到MCP请求:', req.body);

      // 在处理MCP请求之前，检查并处理环境变量
      const envHeader = req.headers['x-env-override'];
      if (envHeader) {
        try {
          const envOverrides = JSON.parse(envHeader);
          console.log('[HTTP] 收到环境变量覆盖:', Object.keys(envOverrides));

          // 更新全局环境变量
          Object.assign(process.env, envOverrides);

          // 更新MCP服务器的配置
          if (this.mcpServer && this.mcpServer.processor) {
            this.mcpServer.processor.updateConfig(envOverrides);
            console.log('[HTTP] MCP服务器配置已更新');
          }

          console.log('[HTTP] 环境变量已更新:', Object.keys(envOverrides));
        } catch (error) {
          console.error('[HTTP] 环境变量解析失败:', error);
        }
      }

      // 使用标准的MCP StreamableHTTPServerTransport
      const transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: undefined // 让SDK自动处理会话
      });

      // 连接MCP服务器
      await this.mcpServer.connect(transport);

      // 处理请求
      await transport.handleRequest(req, res, req.body);

      // 监听请求结束
      res.on('close', () => {
        console.log('[HTTP] 请求关闭');
        transport.close();
      });

    } catch (error) {
      console.error('[HTTP] POST请求处理失败:', error);
      if (!res.headersSent) {
        res.status(500).json({
          jsonrpc: '2.0',
          error: {
            code: -32603,
            message: '内部服务器错误'
          },
          id: req.body?.id || null
        });
      }
    }
  }

  async handleGetRequest(req, res) {
    try {
      // GET请求返回服务器信息，不建立SSE连接
      // MCP HTTP传输使用POST请求进行JSON-RPC通信
      res.json({
        jsonrpc: '2.0',
        result: {
          name: 'resume-processor-mcp',
          version: '2.0.0',
          transport: 'http',
          protocol: 'JSON-RPC over HTTP',
          endpoints: {
            mcp: '/mcp',
            health: '/health',
            info: '/info',
            envConfig: '/config/env'
          },
          message: '请使用POST请求发送JSON-RPC调用到 /mcp 端点'
        },
        id: null
      });

    } catch (error) {
      console.error('[HTTP] GET请求处理失败:', error);
      res.status(500).json({
        jsonrpc: '2.0',
        error: {
          code: -32603,
          message: '请求处理失败'
        },
        id: null
      });
    }
  }

  /**
   * 处理环境变量配置请求
   */
  async handleEnvConfig(req, res) {
    try {
      const { env, merge = true } = req.body;

      if (!env || typeof env !== 'object') {
        return res.status(400).json({
          success: false,
          error: 'INVALID_ENV',
          message: '环境变量必须是对象格式'
        });
      }

      console.log('[HTTP] 收到环境变量配置请求:', Object.keys(env));

      if (merge) {
        // 合并模式：只更新指定的环境变量
        Object.assign(process.env, env);
      } else {
        // 替换模式：清空现有环境变量（保留系统变量）
        const systemVars = ['PATH', 'HOME', 'USER', 'SHELL', 'LANG', 'NODE_ENV'];
        const preserved = {};
        systemVars.forEach(key => {
          if (process.env[key]) {
            preserved[key] = process.env[key];
          }
        });

        process.env = { ...preserved, ...env };
      }

      // 更新MCP服务器的配置
      if (this.mcpServer && this.mcpServer.processor) {
        // 使用新的updateConfig方法
        this.mcpServer.processor.updateConfig(env);
        console.log('[HTTP] MCP服务器配置已更新');
      }

      res.json({
        success: true,
        message: '环境变量配置成功',
        updated: Object.keys(env),
        current: this.getSafeEnvVars()
      });

    } catch (error) {
      console.error('[HTTP] 环境变量配置失败:', error);
      res.status(500).json({
        success: false,
        error: 'CONFIG_FAILED',
        message: error.message
      });
    }
  }

  /**
   * 获取当前环境变量（安全模式）
   */
  async handleGetEnv(req, res) {
    try {
      res.json({
        success: true,
        env: this.getSafeEnvVars(),
        timestamp: new Date().toISOString()
      });
    } catch (error) {
      console.error('[HTTP] 获取环境变量失败:', error);
      res.status(500).json({
        success: false,
        error: 'GET_ENV_FAILED',
        message: error.message
      });
    }
  }

  /**
   * 获取安全的环境变量（隐藏敏感信息）
   */
  getSafeEnvVars() {
    const safeVars = {};
    const sensitiveKeys = ['PASSWORD', 'SECRET', 'TOKEN', 'KEY'];

    Object.keys(process.env).forEach(key => {
      const isSensitive = sensitiveKeys.some(sensitive =>
        key.toUpperCase().includes(sensitive)
      );

      safeVars[key] = isSensitive ? '***已设置***' : process.env[key];
    });

    return safeVars;
  }

  async processJsonRpcRequest(request, session) {
    try {
      // 验证JSON-RPC格式
      if (!request || typeof request !== 'object') {
        throw new Error('无效的JSON-RPC请求');
      }

      const { jsonrpc, method, params, id } = request;

      if (jsonrpc !== '2.0') {
        throw new Error('不支持的JSON-RPC版本');
      }

      // 处理会话相关方法
      if (method === 'session/create') {
        const newSession = this.sessionManager.createSession();
        return {
          jsonrpc: '2.0',
          result: {
            sessionId: newSession.id,
            createdAt: newSession.createdAt
          },
          id,
          sessionId: newSession.id
        };
      }

      if (method === 'session/close') {
        if (session) {
          this.sessionManager.deleteSession(session.id);
        }
        return {
          jsonrpc: '2.0',
          result: { success: true },
          id
        };
      }

      // 验证会话（除会话管理方法外）
      if (!session) {
        return {
          jsonrpc: '2.0',
          error: {
            code: -32000,
            message: '需要有效的会话ID'
          },
          id
        };
      }

      // 将HTTP请求转发给MCP服务器处理
      // 这里需要模拟MCP服务器的请求处理
      const result = await this.forwardToMcpServer(method, params, session);

      return {
        jsonrpc: '2.0',
        result,
        id,
        sessionId: session.id
      };

    } catch (error) {
      console.error('[HTTP] JSON-RPC处理失败:', error);
      return {
        jsonrpc: '2.0',
        error: {
          code: -32603,
          message: error.message || '内部错误'
        },
        id: request?.id || null
      };
    }
  }

  async forwardToMcpServer(method, params, session) {
    // 这里需要将请求转发给实际的MCP服务器
    // 由于MCP服务器的架构限制，我们需要一个适配器

    try {
      // 根据方法名调用相应的处理器
      if (method === 'tools/list') {
        return await this.listTools();
      } else if (method === 'tools/call') {
        return await this.callTool(params, session);
      } else {
        throw new Error(`未知方法: ${method}`);
      }
    } catch (error) {
      throw error;
    }
  }

  async listTools() {
    // 这里应该从MCP服务器获取工具列表
    // 为了演示，返回静态列表
    return {
      tools: [
        {
          name: 'imap_connect',
          description: 'IMAP连接工具 - 连接到IMAP邮箱服务器',
          inputSchema: {
            type: 'object',
            properties: {},
            required: []
          }
        },
        {
          name: 'imap_folders',
          description: 'IMAP文件夹列表工具 - 获取邮箱文件夹列表',
          inputSchema: {
            type: 'object',
            properties: {},
            required: []
          }
        },
        {
          name: 'imap_search',
          description: 'IMAP邮件搜索工具 - 搜索指定条件的邮件',
          inputSchema: {
            type: 'object',
            properties: {
              folderName: {
                type: 'string',
                description: '文件夹名称',
                default: 'INBOX'
              },
              criteria: {
                type: 'array',
                description: '搜索条件',
                items: { type: 'string' },
                default: ['UNSEEN']
              }
            },
            required: []
          }
        }
        // 可以继续添加其他工具...
      ]
    };
  }

  async callTool(params, session) {
    // 这里应该调用实际的MCP服务器工具
    // 为了演示，返回模拟响应
    const { name, arguments: args } = params;

    console.log(`[HTTP] 调用工具: ${name}`, args);

    // 模拟工具调用
    return {
      success: true,
      message: `工具 ${name} 调用成功（HTTP模式）`,
      args
    };
  }

  async start() {
    return new Promise((resolve, reject) => {
      try {
        const server = this.app.listen(this.options.port, this.options.host, () => {
          console.log(`[HTTP] Streamable HTTP服务器启动成功`);
          console.log(`[HTTP] 地址: http://${this.options.host}:${this.options.port}`);
          console.log(`[HTTP] MCP端点: http://${this.options.host}:${this.options.port}/mcp`);
          resolve(server);
        });

        server.on('error', (error) => {
          console.error('[HTTP] 服务器启动失败:', error);
          reject(error);
        });

        // 设置超时
        server.timeout = this.options.timeout;

      } catch (error) {
        reject(error);
      }
    });
  }

  async stop() {
    this.sessionManager.destroy();
    console.log('[HTTP] Streamable HTTP服务器已停止');
  }
}

export { HttpTransportServer, SessionManager };