#!/usr/bin/env node

/**
 * 基于IMAP协议的简历处理器
 * 替代浏览器自动化方案，提供更稳定和高效的邮件处理能力
 */

const Imap = require('imap');
const { simpleParser } = require('mailparser');
const fs = require('fs').promises;
const path = require('path');

class IMAPResumeProcessor {
  constructor(config) {
    this.config = config;
    this.imap = new Imap({
      user: config.user,
      password: config.password,
      host: config.host,
      port: config.port || 993,
      tls: true,
      tlsOptions: { rejectUnauthorized: false }
    });
    
    this.connected = false;
  }

  /**
   * 连接到IMAP服务器
   */
  async connect() {
    return new Promise((resolve, reject) => {
      this.imap.once('ready', () => {
        console.log('[IMAP] 连接成功');
        this.connected = true;
        resolve();
      });
      
      this.imap.once('error', (err) => {
        console.error('[IMAP] 连接失败:', err);
        reject(err);
      });
      
      this.imap.once('end', () => {
        console.log('[IMAP] 连接结束');
        this.connected = false;
      });
      
      this.imap.connect();
    });
  }

  /**
   * 断开连接
   */
  async disconnect() {
    if (this.connected) {
      this.imap.end();
    }
  }

  /**
   * 获取邮箱文件夹列表
   */
  async getFolders() {
    return new Promise((resolve, reject) => {
      this.imap.getBoxes((err, boxes) => {
        if (err) {
          reject(err);
          return;
        }
        
        const folders = this.extractFolderNames(boxes);
        console.log('[IMAP] 找到文件夹:', folders);
        resolve(folders);
      });
    });
  }

  /**
   * 提取文件夹名称
   */
  extractFolderNames(boxes, prefix = '') {
    const folders = [];
    
    for (const [name, box] of Object.entries(boxes)) {
      const fullName = prefix ? `${prefix}/${name}` : name;
      folders.push(fullName);
      
      if (box.children) {
        folders.push(...this.extractFolderNames(box.children, fullName));
      }
    }
    
    return folders;
  }

  /**
   * 打开指定文件夹
   */
  async openFolder(folderName = 'INBOX') {
    return new Promise((resolve, reject) => {
      this.imap.openBox(folderName, false, (err, box) => {
        if (err) {
          reject(err);
          return;
        }
        
        console.log(`[IMAP] 打开文件夹: ${folderName}, 邮件数量: ${box.messages.total}`);
        resolve(box);
      });
    });
  }

  /**
   * 搜索邮件
   */
  async searchEmails(criteria = ['UNSEEN']) {
    return new Promise((resolve, reject) => {
      this.imap.search(criteria, (err, results) => {
        if (err) {
          reject(err);
          return;
        }
        
        console.log(`[IMAP] 找到 ${results.length} 封邮件`);
        resolve(results);
      });
    });
  }

  /**
   * 获取邮件详情
   */
  async getEmailDetails(uid) {
    return new Promise((resolve, reject) => {
      const fetch = this.imap.fetch(uid, {
        bodies: '',
        struct: true
      });
      
      let emailData = null;
      
      fetch.on('message', (msg, seqno) => {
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
                subject: parsed.subject,
                from: parsed.from,
                date: parsed.date,
                text: parsed.text,
                html: parsed.html,
                attachments: parsed.attachments || []
              };
            } catch (parseErr) {
              console.error('[IMAP] 邮件解析失败:', parseErr);
            }
          });
        });
      });
      
      fetch.once('error', reject);
      
      fetch.once('end', () => {
        resolve(emailData);
      });
    });
  }

  /**
   * 提取简历信息
   */
  async extractResume(uid) {
    try {
      console.log(`[简历提取] 开始处理邮件: ${uid}`);
      
      const emailData = await this.getEmailDetails(uid);
      if (!emailData) {
        throw new Error('无法获取邮件数据');
      }
      
      const resumeInfo = {
        emailId: uid,
        subject: emailData.subject,
        sender: emailData.from?.text || '',
        date: emailData.date,
        content: emailData.text || '',
        attachments: [],
        extractedInfo: {}
      };
      
      // 处理附件（特别是PDF简历）
      if (emailData.attachments && emailData.attachments.length > 0) {
        console.log(`[简历提取] 发现 ${emailData.attachments.length} 个附件`);
        
        for (const attachment of emailData.attachments) {
          if (attachment.contentType === 'application/pdf') {
            // 保存PDF附件
            const filename = attachment.filename || `resume_${uid}.pdf`;
            const filepath = path.join(__dirname, 'temp', filename);
            
            await fs.mkdir(path.dirname(filepath), { recursive: true });
            await fs.writeFile(filepath, attachment.content);
            
            resumeInfo.attachments.push({
              filename: filename,
              filepath: filepath,
              type: 'pdf',
              size: attachment.size
            });
            
            console.log(`[简历提取] 保存PDF附件: ${filename}`);
            
            // TODO: 集成PDF解析库提取文本内容
            // const pdfText = await this.extractPDFText(filepath);
            // resumeInfo.extractedInfo.pdfContent = pdfText;
          }
        }
      }
      
      // 从邮件正文提取关键信息
      resumeInfo.extractedInfo = this.extractKeyInfo(emailData.text || '');
      
      console.log(`[简历提取] 完成处理: ${emailData.subject}`);
      return {
        success: true,
        data: resumeInfo
      };
      
    } catch (error) {
      console.error(`[简历提取] 处理失败:`, error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * 从文本中提取关键信息
   */
  extractKeyInfo(text) {
    const info = {};
    
    // 提取邮箱地址
    const emailRegex = /[\w\.-]+@[\w\.-]+\.\w+/g;
    const emails = text.match(emailRegex);
    if (emails) {
      info.emails = [...new Set(emails)];
    }
    
    // 提取手机号码
    const phoneRegex = /1[3-9]\d{9}/g;
    const phones = text.match(phoneRegex);
    if (phones) {
      info.phones = [...new Set(phones)];
    }
    
    // 提取姓名（简单规则）
    const nameRegex = /姓名[：:]\s*([^\s\n]+)/;
    const nameMatch = text.match(nameRegex);
    if (nameMatch) {
      info.name = nameMatch[1];
    }
    
    // 提取工作经验年限
    const expRegex = /(\d+)年.*?经验/;
    const expMatch = text.match(expRegex);
    if (expMatch) {
      info.experience = expMatch[1] + '年';
    }
    
    return info;
  }

  /**
   * 移动邮件到指定文件夹
   */
  async moveEmail(uid, targetFolder) {
    return new Promise((resolve, reject) => {
      this.imap.move(uid, targetFolder, (err) => {
        if (err) {
          console.error(`[邮件移动] 移动失败:`, err);
          reject(err);
          return;
        }
        
        console.log(`[邮件移动] 成功移动邮件 ${uid} 到 ${targetFolder}`);
        resolve();
      });
    });
  }

  /**
   * 一键处理流程
   */
  async processOrchestrate(folderName = 'INBOX', targetFolder = 'Processed') {
    try {
      console.log('[流程编排] 开始一键处理流程');
      
      // 1. 连接邮箱
      await this.connect();
      
      // 2. 打开源文件夹
      await this.openFolder(folderName);
      
      // 3. 搜索未读邮件
      const emailIds = await this.searchEmails(['UNSEEN']);
      
      if (emailIds.length === 0) {
        console.log('[流程编排] 没有找到未读邮件');
        return {
          success: true,
          message: '没有需要处理的邮件',
          processed: 0
        };
      }
      
      const results = [];
      
      // 4. 逐个处理邮件
      for (const uid of emailIds) {
        try {
          // 提取简历信息
          const resumeResult = await this.extractResume(uid);
          results.push(resumeResult);
          
          // 移动到目标文件夹
          if (resumeResult.success && targetFolder) {
            await this.moveEmail(uid, targetFolder);
          }
          
        } catch (emailError) {
          console.error(`[流程编排] 处理邮件 ${uid} 失败:`, emailError);
          results.push({
            success: false,
            emailId: uid,
            error: emailError.message
          });
        }
      }
      
      // 5. 断开连接
      await this.disconnect();
      
      const successCount = results.filter(r => r.success).length;
      
      console.log(`[流程编排] 处理完成: ${successCount}/${results.length} 成功`);
      
      return {
        success: true,
        message: `成功处理 ${successCount} 封邮件`,
        processed: successCount,
        total: results.length,
        results: results
      };
      
    } catch (error) {
      console.error('[流程编排] 处理失败:', error);
      await this.disconnect();
      
      return {
        success: false,
        error: error.message
      };
    }
  }
}

// 导出类
module.exports = IMAPResumeProcessor;

// 如果直接运行此文件，执行测试
if (require.main === module) {
  async function test() {
    const processor = new IMAPResumeProcessor({
      user: 'xiaochuan@massifbio.cn',
      password: 'Massif2024',
      host: 'imap.qiye.163.com',
      port: 993
    });
    
    try {
      const result = await processor.processOrchestrate('INBOX', 'Processed');
      console.log('测试结果:', JSON.stringify(result, null, 2));
    } catch (error) {
      console.error('测试失败:', error);
    }
  }
  
  test();
}