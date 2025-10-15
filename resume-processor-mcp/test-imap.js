#!/usr/bin/env node

// 测试IMAP连接和功能
import dotenv from 'dotenv';
import Imap from 'imap';

// 加载环境变量
dotenv.config();

console.log('🔧 开始测试IMAP连接...');

const imapConfig = {
  user: process.env.IMAP_USER,
  password: process.env.IMAP_PASSWORD,
  host: process.env.IMAP_HOST || 'imap.qiye.163.com',
  port: parseInt(process.env.IMAP_PORT) || 993,
  tls: process.env.IMAP_SECURE !== 'false',
  tlsOptions: { rejectUnauthorized: false }
};

console.log('📧 IMAP配置:');
console.log(`  主机: ${imapConfig.host}:${imapConfig.port}`);
console.log(`  用户: ${imapConfig.user}`);
console.log(`  TLS: ${imapConfig.tls}`);

const imap = new Imap(imapConfig);

imap.once('ready', function() {
  console.log('✅ IMAP连接成功!');
  
  // 获取文件夹列表
  imap.getBoxes(function(err, boxes) {
    if (err) {
      console.error('❌ 获取文件夹失败:', err);
      return;
    }
    
    console.log('📁 可用文件夹:');
    function printBoxes(boxes, indent = '') {
      for (const name in boxes) {
        const box = boxes[name];
        console.log(`${indent}${name}${box.children ? '/' : ''}`);
        if (box.children) {
          printBoxes(box.children, indent + '  ');
        }
      }
    }
    printBoxes(boxes);
    
    // 测试打开INBOX
    imap.openBox('INBOX', true, function(err, box) {
      if (err) {
        console.error('❌ 打开INBOX失败:', err);
        imap.end();
        return;
      }
      
      console.log(`📬 INBOX信息:`);
      console.log(`  总邮件数: ${box.messages.total}`);
      console.log(`  未读邮件数: ${box.messages.new}`);
      
      imap.end();
    });
  });
});

imap.once('error', function(err) {
  console.error('❌ IMAP连接错误:', err);
});

imap.once('end', function() {
  console.log('🔚 IMAP连接已关闭');
  process.exit(0);
});

console.log('🚀 正在连接IMAP服务器...');
imap.connect();