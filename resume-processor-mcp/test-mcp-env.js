#!/usr/bin/env node

// 测试MCP服务器环境变量加载
import dotenv from 'dotenv';
import { ResumeProcessor } from './index.js';

console.log('🔧 测试MCP服务器环境变量加载...');

// 手动加载环境变量
dotenv.config();

console.log('\n📋 当前进程环境变量:');
console.log('IMAP_USER:', process.env.IMAP_USER || '未设置');
console.log('IMAP_PASSWORD:', process.env.IMAP_PASSWORD ? '已设置' : '未设置');
console.log('IMAP_HOST:', process.env.IMAP_HOST || '未设置');
console.log('IMAP_PORT:', process.env.IMAP_PORT || '未设置');

console.log('\n🏗️ 创建ResumeProcessor实例...');
const processor = new ResumeProcessor();

console.log('\n📊 ResumeProcessor IMAP配置:');
console.log('user:', processor.imapConfig.user || '未设置');
console.log('password:', processor.imapConfig.password ? '已设置' : '未设置');
console.log('host:', processor.imapConfig.host || '未设置');
console.log('port:', processor.imapConfig.port || '未设置');

console.log('\n🔍 配置完整性检查:');
const isComplete = processor.imapConfig.user && processor.imapConfig.password;
console.log('配置完整:', isComplete ? '是' : '否');

if (!isComplete) {
  console.log('\n❌ 配置不完整的原因:');
  if (!processor.imapConfig.user) console.log('- IMAP_USER 未设置');
  if (!processor.imapConfig.password) console.log('- IMAP_PASSWORD 未设置');
}

console.log('\n✅ 测试完成');