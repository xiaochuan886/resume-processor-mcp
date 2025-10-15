#!/usr/bin/env node

// 测试MCP IMAP工具
import dotenv from 'dotenv';
import Imap from 'imap';
import { simpleParser } from 'mailparser';

// 加载环境变量
dotenv.config();

console.log('🔧 开始测试MCP IMAP工具...');

// 直接创建ResumeProcessor类实例进行测试
class TestResumeProcessor {
  constructor() {
    this.imap = null;
    this.imapConfig = {
      user: process.env.IMAP_USER,
      password: process.env.IMAP_PASSWORD,
      host: process.env.IMAP_HOST || 'imap.qiye.163.com',
      port: parseInt(process.env.IMAP_PORT) || 993,
      tls: process.env.IMAP_SECURE !== 'false',
      tlsOptions: { rejectUnauthorized: false }
    };
  }

  async connectImap() {
    return new Promise((resolve, reject) => {
      if (!this.imapConfig.user || !this.imapConfig.password) {
        reject(new Error('IMAP配置不完整，请检查环境变量'));
        return;
      }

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

  async openImapFolder(folderName) {
    return new Promise((resolve, reject) => {
      this.imap.openBox(folderName, false, (err, box) => {
        if (err) {
          reject(err);
          return;
        }
        console.log(`[IMAP] 已打开文件夹: ${folderName}`);
        resolve(box);
      });
    });
  }

  async searchImapEmails(criteria) {
    return new Promise((resolve, reject) => {
      this.imap.search(criteria, (err, results) => {
        if (err) {
          reject(err);
          return;
        }
        console.log(`[IMAP] 搜索到 ${results.length} 封邮件`);
        resolve(results);
      });
    });
  }

  async disconnectImap() {
    if (this.imap) {
      this.imap.end();
      this.imap = null;
    }
  }
}

async function testImapTools() {
  const processor = new TestResumeProcessor();
  
  try {
    console.log('\n1️⃣ 测试IMAP连接...');
    await processor.connectImap();
    console.log('✅ IMAP连接成功');

    console.log('\n2️⃣ 测试打开"未处理候选人"文件夹...');
    const box = await processor.openImapFolder('未处理候选人');
    console.log(`📁 文件夹信息: 总邮件 ${box.messages.total}, 未读 ${box.messages.new}`);

    console.log('\n3️⃣ 测试搜索邮件...');
    const emailIds = await processor.searchImapEmails(['ALL']);
    console.log(`📧 找到 ${emailIds.length} 封邮件`);
    
    if (emailIds.length > 0) {
      console.log('📧 邮件UID列表:', emailIds.slice(0, 5)); // 只显示前5个
    }

    console.log('\n4️⃣ 断开IMAP连接...');
    await processor.disconnectImap();
    console.log('✅ IMAP连接已断开');

    console.log('\n🎉 所有测试完成！');

  } catch (error) {
    console.error('❌ 测试失败:', error);
    await processor.disconnectImap();
  }
}

testImapTools();