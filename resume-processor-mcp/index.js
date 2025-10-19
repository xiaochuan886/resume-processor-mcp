#!/usr/bin/env node

/**
 * Resume Processor MCP Server - 主入口文件
 *
 * 这是一个专业的简历处理自动化MCP服务器
 * 提供邮箱登录、文件夹导航、简历提取、邮件管理等功能
 * 专注于IMAP协议邮件处理和PDF简历解析
 *
 * 作者: 鲁班 - PromptX工具开发大师
 * 版本: 2.0.0
 */

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ErrorCode,
  ListToolsRequestSchema,
  McpError,
} from '@modelcontextprotocol/sdk/types.js';
import { TransportManager } from './transport-manager.js';
import Imap from 'imap';
import { simpleParser } from 'mailparser';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

// 加载环境变量
dotenv.config();

/**
 * 简历处理器类 - 核心业务逻辑
 * 专注于IMAP邮件处理和PDF简历解析
 */
class ResumeProcessor {
  constructor() {
    // 邮件处理相关
    this.sessionData = null;
    
    // 加载环境变量并添加调试信息
    dotenv.config();
    console.log('[DEBUG] 环境变量加载状态:');
    console.log('[DEBUG] IMAP_USER:', process.env.IMAP_USER ? '已设置' : '未设置');
    console.log('[DEBUG] IMAP_PASSWORD:', process.env.IMAP_PASSWORD ? '已设置' : '未设置');
    console.log('[DEBUG] IMAP_HOST:', process.env.IMAP_HOST || '使用默认值');
    
    // IMAP相关
    this.imap = null;
    this.imapConnected = false;
    this.currentFolder = null;
    this.imapConfig = {
      user: process.env.IMAP_USER,
      password: process.env.IMAP_PASSWORD,
      host: process.env.IMAP_HOST || 'imap.qiye.163.com',
      port: parseInt(process.env.IMAP_PORT) || 993,
      tls: process.env.IMAP_SECURE !== 'false',
      tlsOptions: { rejectUnauthorized: false }
    };
  }

  /**
   * 下载PDF附件到本地（MCP工具专用）
   */
  async downloadPdfAttachmentFromImap(uid, filename = null) {
    console.log(`[DEBUG] 开始下载PDF附件，UID: ${uid}, filename: ${filename}`);
    
    // 获取邮件详情 - 与extractPdfTextFromImap保持一致的错误处理
    const emailData = await this.getImapEmailDetails(uid);
    if (!emailData) {
      return {
        success: false,
        error: 'EMAIL_NOT_FOUND',
        message: '无法获取邮件数据'
      };
    }

    console.log(`[DEBUG] 邮件数据获取成功，附件数量: ${emailData.attachments ? emailData.attachments.length : 0}`);

    // 查找PDF附件
    const attachments = emailData.attachments || [];
    const pdfAttachments = attachments.filter(att => 
      att.filename && att.filename.toLowerCase().endsWith('.pdf')
    );

    console.log(`[DEBUG] 找到PDF附件数量: ${pdfAttachments.length}`);

    if (pdfAttachments.length === 0) {
      return {
        success: false,
        error: 'NO_PDF_ATTACHMENT',
        message: '未找到PDF附件'
      };
    }

    // 选择要下载的附件
    let targetAttachment;
    if (filename) {
      targetAttachment = pdfAttachments.find(att => att.filename === filename);
      if (!targetAttachment) {
        return {
          success: false,
          error: 'PDF_NOT_FOUND',
          message: `未找到指定的PDF附件: ${filename}`
        };
      }
    } else {
      targetAttachment = pdfAttachments[0]; // 默认选择第一个PDF附件
    }

    console.log(`[DEBUG] 选择的附件: ${targetAttachment.filename}, 内容大小: ${targetAttachment.content ? targetAttachment.content.length : 'undefined'}`);

    try {
      // 下载附件
      console.log(`[DEBUG] 开始调用downloadPdfAttachment方法`);
      const filepath = await this.downloadPdfAttachment(targetAttachment, uid);
      console.log(`[DEBUG] downloadPdfAttachment方法返回路径: ${filepath}`);
      
      return {
        success: true,
        data: {
          uid,
          filename: targetAttachment.filename,
          filepath,
          size: targetAttachment.content ? targetAttachment.content.length : 0,
          message: `PDF附件已成功下载到: ${filepath}`
        }
      };
    } catch (error) {
      console.error(`[ERROR] downloadPdfAttachment失败:`, error);
      return {
        success: false,
        error: 'DOWNLOAD_FAILED',
        message: `下载PDF附件失败: ${error.message || error}`
      };
    }
  }

  /**
   * 读取本地PDF文件内容
   */
  async readLocalPdfText(uid, filename) {
    const fs = await import('fs');
    const path = await import('path');
    const url = await import('url');
    const moduleDir = path.dirname(url.fileURLToPath(import.meta.url));
    
    console.log(`[DEBUG] 开始读取本地PDF文件，UID: ${uid}, filename: ${filename}`);
    
    try {
      // 使用传统的require方式导入pdf-parse
      const { createRequire } = await import('module');
      const require = createRequire(import.meta.url);
      const pdfParse = require('pdf-parse');
      
      // 获取下载路径（若为相对路径，则基于项目目录解析为绝对路径）
      const pdfPathEnv = process.env.PDF_DOWNLOAD_PATH;
      const downloadDir = pdfPathEnv
        ? (path.isAbsolute(pdfPathEnv) ? pdfPathEnv : path.resolve(moduleDir, pdfPathEnv))
        : path.resolve(moduleDir, './downloads/pdfs');
      
      // 生成文件路径（与下载时的命名规则一致）
      const safeFilename = filename.replace(/[^a-zA-Z0-9\u4e00-\u9fa5._-]/g, '_');
      const filepath = path.join(downloadDir, `${uid}_${safeFilename}`);
      
      console.log(`[DEBUG] 尝试读取文件: ${filepath}`);
      
      // 检查文件是否存在
      try {
        await fs.promises.access(filepath);
      } catch (error) {
        return {
          success: false,
          error: 'FILE_NOT_FOUND',
          message: `本地PDF文件不存在: ${filepath}`
        };
      }
      
      // 读取文件内容
      const pdfBuffer = await fs.promises.readFile(filepath);
      console.log(`[DEBUG] 文件读取成功，大小: ${pdfBuffer.length} bytes`);
      
      // 解析PDF内容
      const pdfData = await pdfParse(pdfBuffer);
      const text = pdfData.text;
      
      console.log(`[DEBUG] PDF解析成功，文本长度: ${text.length} 字符`);
      
      return {
        success: true,
        data: {
          uid,
          filename,
          filepath,
          text,
          pages: pdfData.numpages,
          size: pdfBuffer.length,
          message: `成功读取本地PDF文件: ${filename}`
        }
      };
    } catch (error) {
      console.error(`[ERROR] readLocalPdfText失败:`, error);
      return {
        success: false,
        error: 'READ_FAILED',
        message: `读取本地PDF文件失败: ${error.message || error}`
      };
    }
  }

  /**
   * IMAP连接方法
   */
  async connectImap() {
    return new Promise((resolve, reject) => {
      // 在每次连接时重新加载环境变量配置
      this.reloadImapConfig();

      console.log('[DEBUG] connectImap - 检查配置:', {
        user: this.imapConfig.user ? '已设置' : '未设置',
        password: this.imapConfig.password ? '已设置' : '未设置',
        host: this.imapConfig.host
      });

      if (!this.imapConfig.user || !this.imapConfig.password) {
        console.log('[DEBUG] connectImap - 配置检查失败');
        reject(new Error('IMAP配置不完整，请检查环境变量'));
        return;
      }

      this.imap = new Imap(this.imapConfig);

      this.imap.once('ready', () => {
        console.log('[IMAP] 连接成功');
        this.imapConnected = true;
        resolve(true);
      });

      this.imap.once('error', (err) => {
        console.error('[IMAP] 连接错误:', err);
        reject(err);
      });

      this.imap.connect();
    });
  }

  /**
   * 重新加载IMAP配置
   */
  reloadImapConfig() {
    console.log('[DEBUG] 重新加载IMAP配置');

    // 重新读取环境变量
    this.imapConfig = {
      user: process.env.IMAP_USER,
      password: process.env.IMAP_PASSWORD,
      host: process.env.IMAP_HOST || 'imaphz.qiye.163.com',
      port: parseInt(process.env.IMAP_PORT) || 993,
      tls: process.env.IMAP_SECURE !== 'false',
      tlsOptions: { rejectUnauthorized: false }
    };

    console.log('[DEBUG] IMAP配置已重新加载:', {
      user: this.imapConfig.user ? '已设置' : '未设置',
      password: this.imapConfig.password ? '已设置' : '未设置',
      host: this.imapConfig.host
    });
  }

  /**
   * IMAP断开连接
   */
  async disconnectImap() {
    if (this.imap) {
      this.imap.end();
      this.imap = null;
      this.imapConnected = false;
    }
  }

  /**
   * 确保IMAP处于连接状态
   */
  async ensureImapConnected() {
    if (!this.imap || !this.imapConnected) {
      await this.connectImap();
    }
  }

  /**
   * 获取IMAP文件夹列表
   */
  async getImapFolders() {
    return new Promise((resolve, reject) => {
      this.imap.getBoxes((err, boxes) => {
        if (err) {
          reject(err);
          return;
        }
        
        const folders = this.extractFolderNames(boxes);
        resolve(folders);
      });
    });
  }

  /**
   * 提取文件夹名称（递归）
   */
  extractFolderNames(boxes, prefix = '') {
    const folders = [];
    
    for (const [name, box] of Object.entries(boxes)) {
      const fullName = prefix ? `${prefix}${box.delimiter}${name}` : name;
      folders.push({
        name: fullName,
        displayName: name,
        hasChildren: box.children && Object.keys(box.children).length > 0
      });
      
      if (box.children) {
        folders.push(...this.extractFolderNames(box.children, fullName));
      }
    }
    
    return folders;
  }

  /**
   * 打开IMAP文件夹
   */
  async openImapFolder(folderName) {
    return new Promise((resolve, reject) => {
      // 优先以可写模式打开，如失败则回退为只读模式，提高兼容性
      this.imap.openBox(folderName, false, (err, box) => {
        if (err) {
          this.imap.openBox(folderName, true, (err2, box2) => {
            if (err2) {
              reject(err2);
              return;
            }
            this.currentFolder = folderName;
            resolve(box2);
          });
          return;
        }
        this.currentFolder = folderName;
        resolve(box);
      });
    });
  }

  /**
   * 搜索IMAP邮件
   */
  async searchImapEmails(criteria = ['UNSEEN']) {
    return new Promise((resolve, reject) => {
      // 返回UID，便于与 uid:true 的 fetch 保持一致
      this.imap.search(criteria, (err, results) => {
        if (err) {
          reject(err);
          return;
        }
        resolve(results || []);
      });
    });
  }

  /**
   * 获取IMAP邮件详情
   */
  async getImapEmailDetails(uid) {
    // 将UID规范化为数字，避免字符串导致匹配失败
    const uidNum = typeof uid === 'string' ? parseInt(uid, 10) : uid;

    return new Promise((resolve, reject) => {
      console.log(`[DEBUG] 开始获取邮件详情，UID: ${uidNum}`);
      
      try {
        // 使用最佳实践：bodies: '' 获取完整邮件，直接流处理
        const f = this.imap.fetch([String(uidNum)], { 
          bodies: '', 
          uid: true 
        });
        
        let resolved = false;
        let messageReceived = false;
        
        f.on('message', (msg, seqno) => {
          console.log(`[DEBUG] 收到消息，序列号: ${seqno}`);
          messageReceived = true;
          
          msg.on('body', (stream, info) => {
            console.log(`[DEBUG] 开始处理邮件体`);
            
            // 直接将流传递给simpleParser，这是最佳实践
            simpleParser(stream)
              .then(parsed => {
                console.log(`[DEBUG] 邮件解析成功，主题: ${parsed.subject}`);
                if (!resolved) {
                  resolved = true;
                  resolve({
                    uid: uidNum,
                    subject: parsed.subject,
                    from: parsed.from?.text,
                    to: parsed.to?.text,
                    date: parsed.date,
                    text: parsed.text,
                    html: parsed.html,
                    attachments: parsed.attachments || []
                  });
                }
              })
              .catch(parseErr => {
                console.error(`[ERROR] 邮件解析失败:`, parseErr);
                if (!resolved) {
                  resolved = true;
                  reject(new Error(`邮件解析失败: ${parseErr.message}`));
                }
              });
          });
          
          msg.once('attributes', (attrs) => {
            console.log(`[DEBUG] 邮件属性 UID: ${attrs.uid}`);
          });
        });
        
        f.once('error', (err) => {
          console.error(`[ERROR] Fetch错误:`, err);
          if (!resolved) {
            resolved = true;
            reject(new Error(`无法获取邮件数据: ${err.message}`));
          }
        });
        
        f.once('end', () => {
          console.log(`[DEBUG] Fetch操作完成`);
          // 如果没有收到任何消息，说明邮件不存在，立即失败
          if (!messageReceived && !resolved) {
            resolved = true;
            reject(new Error('邮件不存在'));
            return;
          }
          
          // 如果收到了消息但还没解析完成，给一个较短的超时时间
          setTimeout(() => {
            if (!resolved) {
              resolved = true;
              reject(new Error('邮件解析超时'));
            }
          }, 5000); // 5秒超时，比之前的10秒短
        });
        
      } catch (error) {
        console.error(`[ERROR] getImapEmailDetails异常:`, error);
        reject(new Error(`获取邮件详情失败: ${error.message}`));
      }
    });
  }

  /**
   * 获取完整邮件信息（供LLM后处理）
   */
  async getFullEmail(uid) {
    const email = await this.getImapEmailDetails(uid);
    if (!email) {
      throw new Error('无法获取邮件数据');
    }
    const attachments = (email.attachments || []).map(att => ({
      filename: att.filename,
      contentType: att.contentType,
      size: att.content ? att.content.length : 0
    }));
    return {
      uid: email.uid,
      subject: email.subject,
      from: email.from,
      to: email.to,
      date: email.date,
      text: email.text,
      html: email.html,
      attachments
    };
  }

  /**
   * 提取邮件的PDF附件文本（未指定文件名则解析所有PDF）
   */
  async extractPdfTextFromImap(uid, filename = null, processingMode = 'online') {
    let pdfParseFn;
    try {
      // 使用传统的require方式导入pdf-parse
      const { createRequire } = await import('module');
      const require = createRequire(import.meta.url);
      pdfParseFn = require('pdf-parse');
    } catch (e) {
      return {
        success: false,
        error: 'PDF_PARSE_NOT_INSTALLED',
        message: '未安装pdf-parse依赖，请运行 npm install pdf-parse'
      };
    }

    const emailData = await this.getImapEmailDetails(uid);
    if (!emailData) {
      return {
        success: false,
        error: 'EMAIL_NOT_FOUND',
        message: '无法获取邮件数据'
      };
    }

    const pdfs = (emailData.attachments || []).filter(att => att.contentType === 'application/pdf');
    const targetPdfs = filename ? pdfs.filter(att => att.filename === filename) : pdfs;

    if (targetPdfs.length === 0) {
      return {
        success: false,
        error: 'NO_PDF_ATTACHMENT',
        message: '未找到PDF附件'
      };
    }

    // 使用传入的processingMode参数，而不是环境变量
    console.log(`[DEBUG] PDF处理模式: ${processingMode}`);

    const results = [];
    for (const att of targetPdfs) {
      try {
        let pdfBuffer;
        
        if (processingMode === 'download') {
          // 下载模式：先保存到本地再读取
          console.log(`[DEBUG] 准备调用downloadPdfAttachment，附件: ${att.filename}, UID: ${uid}`);
          console.log(`[DEBUG] 附件内容类型: ${typeof att.content}, 大小: ${att.content ? att.content.length : 'undefined'}`);
          
          // 写入调试日志到文件
          const fs = await import('fs');
          const debugLog = `[${new Date().toISOString()}] 进入download模式，准备下载PDF: ${att.filename}, UID: ${uid}\n`;
          try {
            await fs.promises.appendFile('./debug.log', debugLog);
          } catch (e) {
            // 忽略日志写入错误
          }
          
          const downloadPath = await this.downloadPdfAttachment(att, uid);
          console.log(`[DEBUG] downloadPdfAttachment返回路径: ${downloadPath}`);
          
          pdfBuffer = await fs.promises.readFile(downloadPath);
          console.log(`[DEBUG] 从本地文件读取PDF成功: ${downloadPath}, 大小: ${pdfBuffer.length}`);
        } else {
          // 在线模式：直接从内存解析
          pdfBuffer = att.content;
          console.log(`[DEBUG] 直接从内存解析PDF: ${att.filename}`);
        }

        const parsed = await pdfParseFn(pdfBuffer);
        results.push({ 
          filename: att.filename, 
          text: parsed.text || '',
          processingMode: processingMode
        });
      } catch (err) {
        console.error(`[ERROR] PDF解析失败 ${att.filename}:`, err);
        results.push({ 
          filename: att.filename, 
          error: err.message,
          processingMode: processingMode
        });
      }
    }

    return {
      success: true,
      data: { uid, attachments: results, processingMode }
    };
  }

  /**
   * 下载PDF附件到本地
   */
  async downloadPdfAttachment(attachment, uid) {
    const fs = await import('fs');
    const path = await import('path');
    const url = await import('url');
    const moduleDir = path.dirname(url.fileURLToPath(import.meta.url));
    
    // 写入调试日志到文件
    const debugLog = `[${new Date().toISOString()}] downloadPdfAttachment called for UID: ${uid}, filename: ${attachment.filename}\n`;
    try {
      await fs.promises.appendFile('./debug.log', debugLog);
    } catch (e) {
      // 忽略日志写入错误
    }
    
    // 获取下载路径（若为相对路径，则基于项目目录解析为绝对路径）
    const pdfPathEnv = process.env.PDF_DOWNLOAD_PATH;
    const downloadDir = pdfPathEnv
      ? (path.isAbsolute(pdfPathEnv) ? pdfPathEnv : path.resolve(moduleDir, pdfPathEnv))
      : path.resolve(moduleDir, './downloads/pdfs');
    
    console.log(`[DEBUG] 准备下载PDF到目录: ${downloadDir}`);
    
    // 确保目录存在
    await fs.promises.mkdir(downloadDir, { recursive: true });
    console.log(`[DEBUG] 目录已创建或确认存在: ${downloadDir}`);
    
    // 生成文件名（包含UID以避免冲突）
    const safeFilename = attachment.filename.replace(/[^a-zA-Z0-9\u4e00-\u9fa5._-]/g, '_');
    const filepath = path.join(downloadDir, `${uid}_${safeFilename}`);
    
    console.log(`[DEBUG] 准备写入文件: ${filepath}`);
    console.log(`[DEBUG] 附件内容大小: ${attachment.content ? attachment.content.length : 'undefined'} bytes`);
    
    // 写入文件
    await fs.promises.writeFile(filepath, attachment.content);
    
    console.log(`[DEBUG] PDF附件已下载到: ${filepath}`);
    
    // 验证文件是否存在
    const exists = await fs.promises.access(filepath).then(() => true).catch(() => false);
    console.log(`[DEBUG] 文件存在验证: ${exists}`);
    
    // 写入成功日志到文件
    const successLog = `[${new Date().toISOString()}] PDF downloaded successfully to: ${filepath}, exists: ${exists}\n`;
    try {
      await fs.promises.appendFile('./debug.log', successLog);
    } catch (e) {
      // 忽略日志写入错误
    }
    
    return filepath;
  }

  /**
   * 提取关键信息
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
   * IMAP简历提取
   */
  async extractResumeFromImap(uid) {
    try {
      // 为兼容多进程/跨工具调用导致的文件夹上下文丢失，这里主动在若干候选文件夹中尝试获取邮件
      await this.ensureImapConnected();
      const allFolders = await this.getImapFolders().catch(() => []);
      const preferred = [this.currentFolder, process.env.SOURCE_FOLDER, 'INBOX'].filter(Boolean);
      const candidates = [...new Set([...preferred, ...allFolders])];

      let emailData = null;
      for (let folder of candidates) {
        // 兼容对象形式的文件夹项
        if (folder && typeof folder === 'object') folder = folder.name;
        try {
          await this.openImapFolder(folder);
          emailData = await this.getImapEmailDetails(uid);
          if (emailData) {
            break;
          }
        } catch (e) {
          // 忽略打开文件夹或解析失败，继续尝试下一个文件夹
        }
      }

      if (!emailData) {
        throw new Error('无法获取邮件数据');
      }

      const resumeInfo = {
        emailId: uid,
        subject: emailData.subject,
        sender: emailData.from,
        date: emailData.date,
        content: emailData.text || emailData.html,
        attachments: [],
        extractedInfo: {}
      };

      // 处理附件
      for (const attachment of emailData.attachments) {
        if (attachment.contentType === 'application/pdf') {
          try {
            // 暂时简化PDF处理，避免依赖问题
            resumeInfo.attachments.push({
              filename: attachment.filename,
              type: 'pdf',
              content: '简历PDF文件（解析功能待完善）',
              size: attachment.content ? attachment.content.length : 0
            });
          } catch (err) {
            console.error('[IMAP] PDF解析错误:', err);
          }
        }
      }

      // 提取关键信息
      const allText = [
        resumeInfo.content,
        ...resumeInfo.attachments.map(att => att.content)
      ].join('\n');

      resumeInfo.extractedInfo = this.extractKeyInfo(allText);

      return {
        success: true,
        data: resumeInfo
      };

    } catch (error) {
      console.error('[IMAP] 简历提取失败:', error);
      return {
        success: false,
        error: 'RESUME_EXTRACT_ERROR',
        message: error.message
      };
    }
  }

  /**
   * IMAP邮件移动
   */
  async moveImapEmail(uid, targetFolder) {
    return new Promise((resolve, reject) => {
      this.imap.move(uid, targetFolder, (err) => {
        if (err) {
          reject(err);
          return;
        }
        resolve(true);
      });
    });
  }

  /**
   * IMAP流程编排 - 一键处理
   */
  async processImapOrchestrate(folderName = null, targetFolder = null) {
    try {
      // 使用环境变量配置的默认值（优先环境变量）
      const sourceFolder = folderName || process.env.SOURCE_FOLDER || 'INBOX';
      const destFolder = targetFolder || process.env.TARGET_FOLDER || '已处理简历';
      console.log(`[IMAP] 开始流程编排(单封): ${sourceFolder} -> ${destFolder}`);

      // 1) 连接邮箱
      await this.connectImap();

      // 2) 打开 SOURCE_FOLDER
      await this.openImapFolder(sourceFolder);

      // 3) 搜索全部邮件并取首封（按UID升序）
      const emailIds = await this.searchImapEmails(['ALL']);
      console.log(`[IMAP] 在 ${sourceFolder} 中找到 ${emailIds.length} 封邮件`);
      if (!emailIds || emailIds.length === 0) {
        await this.disconnectImap();
        return {
          success: false,
          error: 'NO_EMAIL',
          message: `文件夹 ${sourceFolder} 中没有邮件`
        };
      }
      const sortedIds = emailIds
        .map(id => (typeof id === 'string' ? parseInt(id, 10) : id))
        .filter(n => !isNaN(n))
        .sort((a, b) => a - b);
      const uid = sortedIds[0];

      // 4) 获取完整邮件信息
      const fullEmail = await this.getFullEmail(uid);
      const hasAttachments = Array.isArray(fullEmail.attachments) && fullEmail.attachments.length > 0;

      // 5) 若存在附件，则在线解析PDF全文
      let pdfResult = null;
      if (hasAttachments) {
        const pdfExtract = await this.extractPdfTextFromImap(uid, null, 'online');
        pdfResult = pdfExtract.success
          ? pdfExtract.data
          : { error: pdfExtract.error, message: pdfExtract.message };
      }

      // 6) 断开连接
      await this.disconnectImap();

      // 7) 返回合并结果
      return {
        success: true,
        uid,
        sourceFolder,
        email: fullEmail,
        pdf: pdfResult
      };
    } catch (error) {
      console.error('[IMAP] 流程编排失败:', error);
      try { await this.disconnectImap(); } catch {}
      return {
        success: false,
        error: 'ORCHESTRATE_ERROR',
        message: error.message || String(error)
      };
    }
  }



  /**
   * 解析简历信息的核心方法
   */
  parseResumeInfo(content) {
    const info = {
      name: '',
      position: '',
      platform: '',
      content: content,
      contact: {
        phone: '',
        email: ''
      }
    };

    // 姓名提取
    const namePatterns = [
      /姓名[：:]\s*([^\s\n]+)/,
      /^([^\s\n]{2,4})\s*简历/m,
      /候选人[：:]\s*([^\s\n]+)/
    ];
    
    for (const pattern of namePatterns) {
      const match = content.match(pattern);
      if (match) {
        info.name = match[1].trim();
        break;
      }
    }

    // 应聘岗位提取
    const positionPatterns = [
      /应聘岗位[：:]\s*([^\n]+)/,
      /求职意向[：:]\s*([^\n]+)/,
      /岗位[：:]\s*([^\n]+)/
    ];
    
    for (const pattern of positionPatterns) {
      const match = content.match(pattern);
      if (match) {
        info.position = match[1].trim();
        break;
      }
    }

    // 招聘平台识别
    const platformPatterns = [
      { pattern: /BOSS直聘|boss直聘/i, name: 'BOSS直聘' },
      { pattern: /智联招聘|zhaopin/i, name: '智联招聘' },
      { pattern: /前程无忧|51job/i, name: '前程无忧' },
      { pattern: /拉勾网|lagou/i, name: '拉勾网' },
      { pattern: /猎聘网|liepin/i, name: '猎聘网' }
    ];
    
    for (const { pattern, name } of platformPatterns) {
      if (pattern.test(content)) {
        info.platform = name;
        break;
      }
    }

    // 联系方式提取
    const phoneMatch = content.match(/(?:电话|手机|联系方式)[：:\s]*(\d{11}|\d{3}-\d{8}|\d{4}-\d{7})/);
    if (phoneMatch) {
      info.contact.phone = phoneMatch[1];
    }

    const emailMatch = content.match(/([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/);
    if (emailMatch) {
      info.contact.email = emailMatch[1];
    }

    return info;
  }

  /**
   * 动态更新环境变量配置
   */
  updateConfig(envOverrides) {
    console.log('[ResumeProcessor] 更新配置:', Object.keys(envOverrides));

    // 更新IMAP配置
    if (envOverrides.IMAP_USER) {
      this.imapConfig.user = envOverrides.IMAP_USER;
      process.env.IMAP_USER = envOverrides.IMAP_USER;
    }
    if (envOverrides.IMAP_PASSWORD) {
      this.imapConfig.password = envOverrides.IMAP_PASSWORD;
      process.env.IMAP_PASSWORD = envOverrides.IMAP_PASSWORD;
    }
    if (envOverrides.IMAP_HOST) {
      this.imapConfig.host = envOverrides.IMAP_HOST;
      process.env.IMAP_HOST = envOverrides.IMAP_HOST;
    }
    if (envOverrides.IMAP_PORT) {
      this.imapConfig.port = parseInt(envOverrides.IMAP_PORT);
      process.env.IMAP_PORT = envOverrides.IMAP_PORT;
    }
    if (envOverrides.IMAP_SECURE) {
      this.imapConfig.tls = envOverrides.IMAP_SECURE !== 'false';
      process.env.IMAP_SECURE = envOverrides.IMAP_SECURE;
    }

    // 更新其他配置
    if (envOverrides.SOURCE_FOLDER) {
      process.env.SOURCE_FOLDER = envOverrides.SOURCE_FOLDER;
    }
    if (envOverrides.TARGET_FOLDER) {
      process.env.TARGET_FOLDER = envOverrides.TARGET_FOLDER;
    }
    if (envOverrides.PDF_DOWNLOAD_PATH) {
      process.env.PDF_DOWNLOAD_PATH = envOverrides.PDF_DOWNLOAD_PATH;
    }
    if (envOverrides.PDF_PROCESSING_MODE) {
      process.env.PDF_PROCESSING_MODE = envOverrides.PDF_PROCESSING_MODE;
    }

    console.log('[ResumeProcessor] 配置更新完成');

    // 如果当前有IMAP连接且更新了连接相关配置，需要重新连接
    const reconnectNeeded = ['IMAP_USER', 'IMAP_PASSWORD', 'IMAP_HOST', 'IMAP_PORT', 'IMAP_SECURE']
      .some(key => envOverrides[key]);

    if (reconnectNeeded && this.imapConnected) {
      console.log('[ResumeProcessor] 检测到IMAP配置变更，将重新连接');
      this.disconnectImap();
    }
  }

  /**
   * 清理资源
   */
  async cleanup() {
    // 清理会话数据
    this.sessionData = null;
  }
}

/**
 * MCP服务器实现
 */
class ResumeProcessorServer {
  constructor() {
    this.server = new Server(
      {
        name: 'resume-processor',
        version: '2.0.0',
      },
      {
        capabilities: {
          tools: {},
        },
      }
    );

    this.processor = new ResumeProcessor();
    this.transportManager = null;

    console.log('[DEBUG] MCP Server - ResumeProcessor实例创建完成');
    console.log('[DEBUG] MCP Server - IMAP配置详情:', {
      user: this.processor.imapConfig.user,
      password: this.processor.imapConfig.password ? '已设置' : '未设置',
      host: this.processor.imapConfig.host,
      userExists: !!this.processor.imapConfig.user,
      passwordExists: !!this.processor.imapConfig.password
    });

    // 获取传输配置
    this.transportConfig = {
      TRANSPORT_MODE: process.env.TRANSPORT_MODE || 'stdio',
      HTTP_PORT: parseInt(process.env.HTTP_PORT) || 3352,
      HTTP_HOST: process.env.HTTP_HOST || 'localhost',
      HTTP_TIMEOUT: parseInt(process.env.HTTP_TIMEOUT) || 5 * 60 * 1000,
      CORS_ORIGIN: process.env.CORS_ORIGIN || '*',
      SESSION_TIMEOUT: parseInt(process.env.SESSION_TIMEOUT) || 30 * 60 * 1000,
      MAX_CONCURRENT_SESSIONS: parseInt(process.env.MAX_CONCURRENT_SESSIONS) || 100
    };

    console.log('[DEBUG] MCP Server - 传输配置:', this.transportConfig);

    this.setupToolHandlers();

    // 优雅关闭处理
    process.on('SIGINT', async () => {
      await this.shutdown();
      process.exit(0);
    });

    process.on('SIGTERM', async () => {
      await this.shutdown();
      process.exit(0);
    });
  }

  setupToolHandlers() {
    // 工具列表处理器
    this.server.setRequestHandler(ListToolsRequestSchema, async () => {
      return {
        tools: [
          {
            name: 'imap_get_email',
            description: '获取完整邮件信息（供LLM后处理）',
            inputSchema: {
              type: 'object',
              properties: {
                uid: {
                  type: 'string',
                  description: '邮件UID'
                }
              },
              required: ['uid']
            }
          },
          {
            name: 'imap_attachment_text_online',
            description: '在线读取指定邮件的PDF附件文本内容（不下载到本地）',
            inputSchema: {
              type: 'object',
              properties: {
                uid: {
                  type: 'string',
                  description: '邮件UID'
                },
                filename: {
                  type: 'string',
                  description: '附件文件名（可选）'
                }
              },
              required: ['uid']
            }
          },
          {
            name: 'imap_attachment_download',
            description: '下载指定邮件的PDF附件到本地',
            inputSchema: {
              type: 'object',
              properties: {
                uid: {
                  type: 'string',
                  description: '邮件UID'
                },
                filename: {
                  type: 'string',
                  description: '附件文件名（可选）'
                }
              },
              required: ['uid']
            }
          },
          {
            name: 'imap_attachment_text_local',
            description: '读取本地已下载的PDF文件内容',
            inputSchema: {
              type: 'object',
              properties: {
                uid: {
                  type: 'string',
                  description: '邮件UID（用于定位文件）'
                },
                filename: {
                  type: 'string',
                  description: 'PDF文件名'
                }
              },
              required: ['uid', 'filename']
            }
          },

          // IMAP协议工具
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
          },
          {
            name: 'imap_extract',
            description: 'IMAP简历提取工具 - 从IMAP邮件中提取简历信息',
            inputSchema: {
              type: 'object',
              properties: {
                uid: {
                  type: 'string',
                  description: '邮件UID'
                }
              },
              required: ['uid']
            }
          },
          {
            name: 'imap_move',
            description: 'IMAP邮件移动工具 - 移动邮件到指定文件夹',
            inputSchema: {
              type: 'object',
              properties: {
                uid: {
                  type: 'string',
                  description: '邮件UID'
                },
                targetFolder: {
                  type: 'string',
                  description: '目标文件夹名称'
                }
              },
              required: ['uid', 'targetFolder']
            }
          },
          {
            name: 'imap_orchestrate',
            description: 'IMAP流程编排工具 - 一键完成IMAP简历处理流程',
            inputSchema: {
              type: 'object',
              properties: {
                folderName: {
                  type: 'string',
                  description: '源文件夹名称',
                  default: 'INBOX'
                },
                targetFolder: {
                  type: 'string',
                  description: '目标文件夹名称',
                  default: '已处理简历'
                }
              },
              required: []
            }
          }
        ]
      };
    });

    // 工具调用处理器
    this.server.setRequestHandler(CallToolRequestSchema, async (request) => {
      const { name, arguments: args } = request.params;

      try {
        let result;
        
        switch (name) {
          // IMAP协议工具处理
          case 'imap_connect':
            console.log('[DEBUG] MCP Server - 调用imap_connect工具');
            result = await this.processor.connectImap();
            break;

          case 'imap_folders':
            await this.processor.ensureImapConnected();
            result = await this.processor.getImapFolders();
            break;

          case 'imap_search':
            await this.processor.ensureImapConnected();
            if (args.folderName) {
              await this.processor.openImapFolder(args.folderName || 'INBOX');
            } else {
              // 默认选择 INBOX，避免未选择邮箱导致搜索失败
              await this.processor.openImapFolder('INBOX');
            }
            result = await this.processor.searchImapEmails(
              args.criteria || ['UNSEEN']
            );
            break;

          case 'imap_get_email':
            await this.processor.ensureImapConnected();
            try {
              const sourceFolder = this.processor.currentFolder || process.env.SOURCE_FOLDER || 'INBOX';
              await this.processor.openImapFolder(sourceFolder);
            } catch {}
            result = await this.processor.getFullEmail(args.uid);
            break;

          case 'imap_attachment_text_online':
            await this.processor.ensureImapConnected();
            try {
              const sourceFolder = this.processor.currentFolder || process.env.SOURCE_FOLDER || 'INBOX';
              await this.processor.openImapFolder(sourceFolder);
            } catch {}
            result = await this.processor.extractPdfTextFromImap(
              args.uid,
              args.filename,
              'online'
            );
            break;

          case 'imap_attachment_download':
            await this.processor.ensureImapConnected();
            try {
              const sourceFolder = this.processor.currentFolder || process.env.SOURCE_FOLDER || 'INBOX';
              await this.processor.openImapFolder(sourceFolder);
            } catch {}
            result = await this.processor.downloadPdfAttachmentFromImap(
              args.uid,
              args.filename
            );
            break;

          case 'imap_attachment_text_local':
            try {
              result = await this.processor.readLocalPdfText(
                args.uid,
                args.filename
              );
            } catch (error) {
              result = {
                success: false,
                error: 'TOOL_EXECUTION_ERROR',
                message: error.message || error
              };
            }
            break;

          case 'imap_extract':
            await this.processor.ensureImapConnected();
            // 在当前选择的文件夹中获取邮件详情；若未选择则回退到SOURCE_FOLDER或INBOX
            try {
              const sourceFolder = this.processor.currentFolder || process.env.SOURCE_FOLDER || 'INBOX';
              await this.processor.openImapFolder(sourceFolder);
            } catch {}
            result = await this.processor.extractResumeFromImap(args.uid);
            break;

          case 'imap_move':
            await this.processor.ensureImapConnected();
            // move需要选择源文件夹，优先当前文件夹其后SOURCE_FOLDER（否则INBOX）
            try {
              const sourceFolder = this.processor.currentFolder || process.env.SOURCE_FOLDER || 'INBOX';
              await this.processor.openImapFolder(sourceFolder);
            } catch {}
            result = await this.processor.moveImapEmail(
              args.uid,
              args.targetFolder
            );
            break;

          case 'imap_orchestrate':
            result = await this.processor.processImapOrchestrate(
              args.folderName,
              args.targetFolder
            );
            break;

          default:
            throw new McpError(
              ErrorCode.MethodNotFound,
              `未知工具: ${name}`
            );
        }

        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(result, null, 2)
            }
          ]
        };

      } catch (error) {
        console.error(`工具调用失败 [${name}]:`, error);
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify({
                success: false,
                error: 'TOOL_EXECUTION_ERROR',
                message: error.message
              }, null, 2)
            }
          ],
          isError: true
        };
      }
    });
  }

  /**
   * 启动服务器
   */
  async run() {
    try {
      console.log('[Server] 启动 Resume Processor MCP Server v2.0.0');
      console.log(`[Server] 传输模式: ${this.transportConfig.TRANSPORT_MODE}`);

      // 创建传输管理器
      this.transportManager = new TransportManager(this.server, this.transportConfig);

      // 初始化传输层
      await this.transportManager.initialize();

      // 显示启动信息
      const status = this.transportManager.getStatus();
      console.log('[Server] 传输层状态:', JSON.stringify(status, null, 2));

      // 显示连接信息
      if (status.transports.http) {
        console.log(`[Server] HTTP端点: http://${this.transportConfig.HTTP_HOST}:${this.transportConfig.HTTP_PORT}/mcp`);
        console.log(`[Server] 健康检查: http://${this.transportConfig.HTTP_HOST}:${this.transportConfig.HTTP_PORT}/health`);
        console.log(`[Server] 服务器信息: http://${this.transportConfig.HTTP_HOST}:${this.transportConfig.HTTP_PORT}/info`);
      }

      if (status.transports.stdio) {
        console.log('[Server] stdio传输已连接');
      }

      console.log('[Server] Resume Processor MCP Server 启动成功！');

      // 定期健康检查
      this.startHealthCheck();

    } catch (error) {
      console.error('[Server] 启动失败:', error);
      throw error;
    }
  }

  /**
   * 启动健康检查
   */
  startHealthCheck() {
    setInterval(async () => {
      try {
        if (this.transportManager) {
          const health = await this.transportManager.healthCheck();
          if (health.status === 'degraded') {
            console.warn('[Health] 服务器状态降级:', health);
          }
        }
      } catch (error) {
        console.error('[Health] 健康检查失败:', error);
      }
    }, 60000); // 每分钟检查一次
  }

  /**
   * 优雅关闭
   */
  async shutdown() {
    console.log('[Server] 开始关闭服务器...');

    try {
      // 清理处理器资源
      if (this.processor) {
        await this.processor.cleanup();
      }

      // 关闭传输管理器
      if (this.transportManager) {
        await this.transportManager.shutdown();
      }

      console.log('[Server] 服务器已关闭');
    } catch (error) {
      console.error('[Server] 关闭过程中发生错误:', error);
    }
  }

  /**
   * 获取服务器状态
   */
  async getStatus() {
    const status = {
      name: 'resume-processor',
      version: '2.0.0',
      uptime: process.uptime(),
      memoryUsage: process.memoryUsage(),
      processor: {
        imapConnected: this.processor.imapConnected
      }
    };

    if (this.transportManager) {
      status.transport = this.transportManager.getStatus();
      status.stats = this.transportManager.getStats();
    }

    return status;
  }
}

// 导出类供测试使用
export { ResumeProcessor, ResumeProcessorServer };

// 仅在作为主入口执行时启动服务器，避免被导入时产生副作用
try {
  const isMain = process.argv[1] === fileURLToPath(import.meta.url);
  if (isMain) {
    const server = new ResumeProcessorServer();
    server.run().catch(console.error);
  }
} catch (e) {
  // 在某些运行环境下可能无法准确判断，保持静默以避免影响导入者
}