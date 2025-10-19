#!/usr/bin/env node

/**
 * Resume Processor MCP Server - Transport Manager
 *
 * 传输管理器 - 统一管理stdio和Streamable HTTP传输模式
 * 支持同时运行多种传输模式，提供灵活的部署选项
 *
 * 作者: 鲁班 - PromptX工具开发大师
 * 版本: 2.0.0
 */

import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { HttpTransportServer } from './http-transport.js';

/**
 * 传输管理器 - 统一管理多种传输模式
 */
class TransportManager {
  constructor(mcpServer, config = {}) {
    this.mcpServer = mcpServer;
    this.config = {
      transportMode: config.TRANSPORT_MODE || 'stdio', // stdio, http, both
      httpPort: config.HTTP_PORT || 3352,
      httpHost: config.HTTP_HOST || 'localhost',
      httpTimeout: config.HTTP_TIMEOUT || 5 * 60 * 1000,
      corsOrigin: config.CORS_ORIGIN || '*',
      sessionTimeout: config.SESSION_TIMEOUT || 30 * 60 * 1000,
      maxSessions: config.MAX_CONCURRENT_SESSIONS || 100,
      ...config
    };

    this.transports = new Map();
    this.isRunning = false;
    this.httpServer = null;
  }

  /**
   * 初始化传输层
   */
  async initialize() {
    console.log(`[Transport] 初始化传输模式: ${this.config.transportMode}`);

    switch (this.config.transportMode) {
      case 'stdio':
        await this.initializeStdio();
        break;
      case 'http':
        await this.initializeHttp();
        break;
      case 'both':
        await this.initializeBoth();
        break;
      default:
        throw new Error(`不支持的传输模式: ${this.config.transportMode}`);
    }

    this.isRunning = true;
    console.log('[Transport] 传输层初始化完成');
  }

  /**
   * 初始化stdio传输
   */
  async initializeStdio() {
    console.log('[Transport] 初始化 stdio 传输...');

    const transport = new StdioServerTransport();
    await this.mcpServer.connect(transport);

    this.transports.set('stdio', {
      type: 'stdio',
      transport,
      status: 'connected'
    });

    console.log('[Transport] stdio 传输已连接');
  }

  /**
   * 初始化HTTP传输
   */
  async initializeHttp() {
    console.log('[Transport] 初始化 HTTP 传输...');

    const httpOptions = {
      port: this.config.httpPort,
      host: this.config.httpHost,
      timeout: this.config.httpTimeout,
      allowedOrigins: this.config.corsOrigin === '*' ? true : [this.config.corsOrigin],
      sessionTimeout: this.config.sessionTimeout,
      maxSessions: this.config.maxSessions
    };

    this.httpServer = new HttpTransportServer(this.mcpServer, httpOptions);

    // 启动HTTP服务器
    await this.httpServer.start();

    this.transports.set('http', {
      type: 'http',
      server: this.httpServer,
      status: 'running',
      config: httpOptions
    });

    console.log(`[Transport] HTTP 传输已启动: http://${this.config.httpHost}:${this.config.httpPort}`);
  }

  /**
   * 初始化两种传输模式
   */
  async initializeBoth() {
    console.log('[Transport] 初始化 stdio + HTTP 双传输模式...');

    // 同时初始化stdio和HTTP
    await Promise.all([
      this.initializeStdio(),
      this.initializeHttp()
    ]);

    console.log('[Transport] 双传输模式已启动');
  }

  /**
   * 获取传输状态
   */
  getStatus() {
    const status = {
      mode: this.config.transportMode,
      isRunning: this.isRunning,
      transports: {},
      uptime: process.uptime()
    };

    for (const [name, transport] of this.transports) {
      status.transports[name] = {
        type: transport.type,
        status: transport.status,
        config: transport.config || {}
      };
    }

    return status;
  }

  /**
   * 检查特定传输是否可用
   */
  isTransportAvailable(type) {
    const transport = this.transports.get(type);
    return transport && (transport.status === 'connected' || transport.status === 'running');
  }

  /**
   * 获取活跃连接数
   */
  getActiveConnections() {
    let total = 0;

    for (const transport of this.transports.values()) {
      if (transport.type === 'http' && transport.server) {
        total += transport.server.sessionManager.sessions.size;
      } else if (transport.type === 'stdio') {
        total += 1; // stdio 只有一个连接
      }
    }

    return total;
  }

  /**
   * 优雅关闭所有传输
   */
  async shutdown() {
    console.log('[Transport] 开始关闭传输层...');

    const shutdownPromises = [];

    // 关闭HTTP传输
    if (this.httpServer) {
      shutdownPromises.push(
        this.httpServer.stop().catch(error => {
          console.error('[Transport] HTTP服务器关闭失败:', error);
        })
      );
    }

    // 关闭stdio传输
    const stdioTransport = this.transports.get('stdio');
    if (stdioTransport) {
      // stdio传输通常随进程结束而关闭
      console.log('[Transport] stdio传输将随进程结束');
    }

    try {
      await Promise.all(shutdownPromises);
      console.log('[Transport] 所有传输已关闭');
    } catch (error) {
      console.error('[Transport] 关闭传输时发生错误:', error);
    } finally {
      this.isRunning = false;
      this.transports.clear();
      this.httpServer = null;
    }
  }

  /**
   * 处理传输错误
   */
  handleTransportError(type, error) {
    console.error(`[Transport] ${type} 传输错误:`, error);

    const transport = this.transports.get(type);
    if (transport) {
      transport.status = 'error';
      transport.lastError = {
        timestamp: new Date(),
        message: error.message,
        stack: error.stack
      };
    }

    // 根据错误类型决定是否需要重启传输
    if (this.shouldRestartTransport(type, error)) {
      console.log(`[Transport] 尝试重启 ${type} 传输...`);
      this.restartTransport(type).catch(restartError => {
        console.error(`[Transport] 重启 ${type} 传输失败:`, restartError);
      });
    }
  }

  /**
   * 判断是否需要重启传输
   */
  shouldRestartTransport(type, error) {
    // 对于临时性错误，尝试重启
    const restartableErrors = [
      'ECONNRESET',
      'ETIMEDOUT',
      'ECONNREFUSED'
    ];

    return restartableErrors.some(code =>
      error.code === code || error.message.includes(code)
    );
  }

  /**
   * 重启特定传输
   */
  async restartTransport(type) {
    try {
      console.log(`[Transport] 重启 ${type} 传输...`);

      if (type === 'http' && this.httpServer) {
        await this.httpServer.stop();
        await this.httpServer.start();

        const transport = this.transports.get('http');
        if (transport) {
          transport.status = 'running';
          transport.lastError = null;
        }
      }

      console.log(`[Transport] ${type} 传输重启成功`);

    } catch (error) {
      console.error(`[Transport] ${type} 传输重启失败:`, error);
      throw error;
    }
  }

  /**
   * 获取传输统计信息
   */
  getStats() {
    const stats = {
      mode: this.config.transportMode,
      uptime: process.uptime(),
      memoryUsage: process.memoryUsage(),
      activeConnections: this.getActiveConnections(),
      transports: {}
    };

    for (const [name, transport] of this.transports) {
      stats.transports[name] = {
        type: transport.type,
        status: transport.status,
        uptime: transport.uptime || process.uptime()
      };

      if (name === 'http' && transport.server) {
        stats.transports[name].sessions = transport.server.sessionManager.sessions.size;
        stats.transports[name].maxSessions = this.config.maxSessions;
      }
    }

    return stats;
  }

  /**
   * 健康检查
   */
  async healthCheck() {
    const health = {
      status: 'healthy',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      transports: {}
    };

    let hasUnhealthy = false;

    for (const [name, transport] of this.transports) {
      const transportHealth = {
        status: transport.status,
        lastError: transport.lastError || null
      };

      if (transport.status !== 'connected' && transport.status !== 'running') {
        hasUnhealthy = true;
      }

      health.transports[name] = transportHealth;
    }

    if (hasUnhealthy) {
      health.status = 'degraded';
    }

    return health;
  }
}

export { TransportManager };