#!/usr/bin/env node

// 调试MCP服务器的方法调用
import dotenv from 'dotenv';
import Imap from 'imap';

// 加载环境变量
dotenv.config();

// 导入ResumeProcessor类
import('./index.js').then(async (module) => {
  console.log('模块导入成功');
  console.log('可用的导出:', Object.keys(module));
}).catch(error => {
  console.error('模块导入失败:', error);
});

// 直接测试ResumeProcessor类
class TestResumeProcessor {
  constructor() {
    // 加载环境变量并添加调试信息
    dotenv.config();
    console.log('[DEBUG] 环境变量加载状态:');
    console.log('[DEBUG] IMAP_USER:', process.env.IMAP_USER ? '已设置' : '未设置');
    console.log('[DEBUG] IMAP_PASSWORD:', process.env.IMAP_PASSWORD ? '已设置' : '未设置');
    console.log('[DEBUG] IMAP_HOST:', process.env.IMAP_HOST || '使用默认值');
    
    // IMAP相关
    this.imap = null;
    this.imapConfig = {
      user: process.env.IMAP_USER,
      password: process.env.IMAP_PASSWORD,
      host: process.env.IMAP_HOST || 'imap.qiye.163.com',
      port: parseInt(process.env.IMAP_PORT) || 993,
      tls: process.env.IMAP_SECURE !== 'false',
      tlsOptions: { rejectUnauthorized: false }
    };
    
    console.log('[DEBUG] IMAP配置:', {
      user: this.imapConfig.user ? '已设置' : '未设置',
      password: this.imapConfig.password ? '已设置' : '未设置',
      host: this.imapConfig.host,
      port: this.imapConfig.port,
      tls: this.imapConfig.tls
    });
  }

  async connectImap() {
    console.log('[DEBUG] 开始连接IMAP...');
    return new Promise((resolve, reject) => {
      if (!this.imapConfig.user || !this.imapConfig.password) {
        console.log('[DEBUG] IMAP配置检查失败');
        reject(new Error('IMAP配置不完整，请检查环境变量'));
        return;
      }

      console.log('[DEBUG] IMAP配置检查通过，创建连接...');
      this.imap = new Imap(this.imapConfig);
      
      this.imap.once('ready', () => {
        console.log('[IMAP] 连接成功');
        resolve(true);
      });
      
      this.imap.once('error', (err) => {
        console.error('[IMAP] 连接错误:', err);
        reject(err);
      });
      
      this.imap.connect();
    });
  }
}

async function testProcessor() {
  console.log('🔧 开始测试ResumeProcessor...');
  
  const processor = new TestResumeProcessor();
  
  try {
    console.log('\n1️⃣ 测试connectImap方法...');
    await processor.connectImap();
    console.log('✅ connectImap方法测试成功');
    
    // 检查方法是否存在
    console.log('\n2️⃣ 检查方法存在性...');
    console.log('connectImap方法存在:', typeof processor.connectImap === 'function');
    
    if (processor.imap) {
      processor.imap.end();
      console.log('✅ IMAP连接已关闭');
    }
    
  } catch (error) {
    console.error('❌ 测试失败:', error);
  }
}

testProcessor();