#!/usr/bin/env node

// 简单的MCP工具测试
import { ResumeProcessor } from './index.js';

async function testMCPSimple() {
  console.log('🔧 简单MCP测试开始...');
  
  try {
    // 创建处理器实例
    console.log('\n1️⃣ 创建ResumeProcessor实例...');
    const processor = new ResumeProcessor();
    
    // 检查配置
    console.log('\n2️⃣ 检查IMAP配置...');
    console.log('IMAP配置:', {
      user: processor.imapConfig.user || '未设置',
      password: processor.imapConfig.password ? '已设置' : '未设置',
      host: processor.imapConfig.host || '未设置'
    });
    
    // 测试连接方法
    console.log('\n3️⃣ 测试connectImap方法...');
    if (typeof processor.connectImap === 'function') {
      console.log('✅ connectImap方法存在');
      
      // 直接调用方法
      console.log('\n4️⃣ 直接调用connectImap...');
      const result = await processor.connectImap();
      console.log('✅ 连接成功:', result);
      
      // 关闭连接
      if (processor.imap) {
        processor.imap.end();
        console.log('✅ 连接已关闭');
      }
      
    } else {
      console.error('❌ connectImap方法不存在');
    }
    
  } catch (error) {
    console.error('❌ 测试失败:', error.message);
    console.error('错误详情:', error);
  }
}

testMCPSimple();