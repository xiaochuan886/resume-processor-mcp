#!/usr/bin/env node

// 完整的MCP工具测试
import dotenv from 'dotenv';
import Imap from 'imap';
import { simpleParser } from 'mailparser';

// 加载环境变量
dotenv.config();

console.log('🔧 开始完整的MCP工具测试...');

const imapConfig = {
  user: process.env.IMAP_USER,
  password: process.env.IMAP_PASSWORD,
  host: process.env.IMAP_HOST || 'imap.qiye.163.com',
  port: parseInt(process.env.IMAP_PORT) || 993,
  tls: process.env.IMAP_SECURE !== 'false',
  tlsOptions: { rejectUnauthorized: false }
};

class TestResumeProcessor {
  constructor() {
    this.imap = null;
  }

  async connectImap() {
    return new Promise((resolve, reject) => {
      this.imap = new Imap(imapConfig);
      
      this.imap.once('ready', () => {
        console.log('[IMAP] 连接成功');
        resolve();
      });

      this.imap.once('error', (err) => {
        console.error('[IMAP] 连接错误:', err);
        reject(err);
      });

      this.imap.connect();
    });
  }

  async openFolder(folderName) {
    return new Promise((resolve, reject) => {
      this.imap.openBox(folderName, false, (err, box) => {
        if (err) {
          reject(err);
        } else {
          console.log(`[IMAP] 已打开文件夹: ${folderName}`);
          console.log(`📁 文件夹信息: 总邮件 ${box.messages.total}, 未读 ${box.messages.new}`);
          resolve(box);
        }
      });
    });
  }

  async searchEmails() {
    return new Promise((resolve, reject) => {
      // 搜索所有邮件
      this.imap.search(['ALL'], (err, results) => {
        if (err) {
          reject(err);
        } else {
          console.log(`[IMAP] 搜索到 ${results.length} 封邮件`);
          resolve(results);
        }
      });
    });
  }

  async extractResumeInfo(uid) {
    return new Promise((resolve, reject) => {
      const fetch = this.imap.fetch(uid, { 
        bodies: '',
        struct: true,
        envelope: true
      });

      let emailData = {};

      fetch.on('message', (msg, seqno) => {
        console.log(`📧 处理邮件 UID: ${uid}`);

        msg.on('body', (stream, info) => {
          let buffer = '';
          stream.on('data', (chunk) => {
            buffer += chunk.toString('utf8');
          });
          
          stream.once('end', async () => {
            try {
              const parsed = await simpleParser(buffer);
              
              emailData = {
                uid: uid,
                subject: parsed.subject || '无主题',
                from: parsed.from?.text || '未知发件人',
                date: parsed.date || new Date(),
                text: parsed.text || '',
                html: parsed.html || '',
                attachments: parsed.attachments?.map(att => ({
                  filename: att.filename,
                  contentType: att.contentType,
                  size: att.size
                })) || []
              };

              console.log(`📋 邮件信息:`);
              console.log(`   主题: ${emailData.subject}`);
              console.log(`   发件人: ${emailData.from}`);
              console.log(`   日期: ${emailData.date}`);
              console.log(`   附件数量: ${emailData.attachments.length}`);

              // 简单的简历信息提取
              const resumeInfo = this.extractResumeFromText(emailData.text + ' ' + emailData.html);
              console.log(`🎯 提取的简历信息:`, resumeInfo);

            } catch (error) {
              console.error('解析邮件失败:', error);
            }
          });
        });

        msg.once('attributes', (attrs) => {
          emailData.attributes = attrs;
        });

        msg.once('end', () => {
          resolve(emailData);
        });
      });

      fetch.once('error', (err) => {
        console.error('获取邮件失败:', err);
        reject(err);
      });

      fetch.once('end', () => {
        console.log('邮件获取完成');
      });
    });
  }

  extractResumeFromText(text) {
    const resumeInfo = {
      name: null,
      phone: null,
      email: null,
      skills: [],
      experience: null
    };

    // 提取姓名 (简单匹配)
    const nameMatch = text.match(/姓名[：:]\s*([^\s\n]+)/);
    if (nameMatch) resumeInfo.name = nameMatch[1];

    // 提取电话
    const phoneMatch = text.match(/(?:电话|手机|联系方式)[：:]\s*(\d{11})/);
    if (phoneMatch) resumeInfo.phone = phoneMatch[1];

    // 提取邮箱
    const emailMatch = text.match(/([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/);
    if (emailMatch) resumeInfo.email = emailMatch[1];

    // 提取技能
    const skillsMatch = text.match(/(?:技能|专业技能)[：:]([^。\n]+)/);
    if (skillsMatch) {
      resumeInfo.skills = skillsMatch[1].split(/[，,、]/).map(s => s.trim()).filter(s => s);
    }

    // 提取工作经验
    const expMatch = text.match(/(?:工作经验|经验)[：:]\s*(\d+)\s*年/);
    if (expMatch) resumeInfo.experience = expMatch[1] + '年';

    return resumeInfo;
  }

  async moveEmail(uid, targetFolder) {
    return new Promise((resolve, reject) => {
      this.imap.move([uid], targetFolder, (err) => {
        if (err) {
          console.error(`移动邮件失败:`, err);
          reject(err);
        } else {
          console.log(`✅ 邮件 ${uid} 已移动到 ${targetFolder}`);
          resolve();
        }
      });
    });
  }

  async disconnect() {
    if (this.imap) {
      this.imap.end();
      console.log('✅ IMAP连接已断开');
    }
  }
}

async function testFullMCPWorkflow() {
  const processor = new TestResumeProcessor();
  
  try {
    // 1. 连接IMAP
    console.log('\n1️⃣ 测试IMAP连接...');
    await processor.connectImap();

    // 2. 打开源文件夹
    console.log('\n2️⃣ 测试打开"未处理候选人"文件夹...');
    await processor.openFolder('未处理候选人');

    // 3. 搜索邮件
    console.log('\n3️⃣ 测试搜索邮件...');
    const emails = await processor.searchEmails();

    if (emails.length > 0) {
      // 4. 处理第一封邮件
      console.log('\n4️⃣ 测试简历信息提取...');
      const firstEmailUid = emails[0];
      await processor.extractResumeInfo(firstEmailUid);

      // 5. 移动邮件到目标文件夹
      console.log('\n5️⃣ 测试邮件移动...');
      await processor.moveEmail(firstEmailUid, '已处理候选人');

      console.log('\n✅ 完整工作流程测试成功！');
    } else {
      console.log('\n⚠️ 没有邮件可供测试');
    }

    // 6. 断开连接
    console.log('\n6️⃣ 断开IMAP连接...');
    await processor.disconnect();

    console.log('\n🎉 所有测试完成！');

  } catch (error) {
    console.error('\n❌ 测试失败:', error);
    await processor.disconnect();
  }
}

testFullMCPWorkflow();