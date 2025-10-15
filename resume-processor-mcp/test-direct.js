#!/usr/bin/env node

// 直接测试MCP工具调用
import dotenv from 'dotenv';
import { ResumeProcessor } from './index.js';

// 加载环境变量
dotenv.config();

async function testMCPTools() {
  console.log('🔧 开始直接测试MCP工具...');
  
  const processor = new ResumeProcessor();
  
  try {
    console.log('\n1️⃣ 测试connectImap方法...');
    console.log('方法存在性检查:', typeof processor.connectImap === 'function');
    
    if (typeof processor.connectImap === 'function') {
      console.log('✅ connectImap方法存在');
      
      // 测试连接
      console.log('\n2️⃣ 测试IMAP连接...');
      await processor.connectImap();
      console.log('✅ IMAP连接成功');
      
      // 测试获取文件夹
      console.log('\n3️⃣ 测试获取IMAP文件夹...');
      const folders = await processor.getImapFolders();
      console.log('✅ 获取文件夹成功:', folders.length, '个文件夹');
      
      // 断开连接
      if (processor.imap) {
        processor.imap.end();
        console.log('✅ IMAP连接已关闭');
      }
      
    } else {
      console.error('❌ connectImap方法不存在');
    }
    
  } catch (error) {
    console.error('❌ 测试失败:', error.message);
  }
}

testMCPTools();