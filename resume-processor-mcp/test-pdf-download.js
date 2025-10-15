/**
 * 测试PDF下载功能的本地脚本
 */

import { ResumeProcessor } from './index.js';
import fs from 'fs';
import path from 'path';

async function testPdfDownload() {
  console.log('[测试] 开始测试PDF下载功能...');
  
  try {
    // 创建ResumeProcessor实例
    const processor = new ResumeProcessor();
    
    // 连接IMAP
    console.log('[测试] 连接IMAP...');
    await processor.connectImap();
    
    // 打开未处理候选人文件夹
    console.log('[测试] 打开"未处理候选人"文件夹...');
    await processor.openImapFolder('未处理候选人');
    
    // 搜索所有邮件
    console.log('[测试] 搜索邮件...');
    const emails = await processor.searchImapEmails(['ALL']);
    console.log(`[测试] 找到 ${emails.length} 封邮件`);
    
    // 查找包含PDF附件的邮件
    for (const uid of emails) {
      console.log(`[测试] 检查邮件 UID: ${uid}`);
      
      try {
        // 获取邮件详情
        const emailData = await processor.getFullEmail(uid);
        
        console.log(`[测试] 邮件 ${uid} 获取结果:`, emailData ? '成功' : '失败');
        if (emailData && emailData.attachments) {
          console.log(`[测试] 邮件 ${uid} 附件数量: ${emailData.attachments.length}`);
          emailData.attachments.forEach((att, index) => {
            console.log(`  附件 ${index + 1}: ${att.filename || '无文件名'} (${att.contentType || '无类型'})`);
          });
        }
        
        if (emailData && emailData.attachments && emailData.attachments.length > 0) {
          const pdfAttachments = emailData.attachments.filter(att => 
            att.filename && att.filename.toLowerCase().endsWith('.pdf')
          );
          
          if (pdfAttachments.length > 0) {
            console.log(`[测试] 找到PDF附件: ${pdfAttachments[0].filename}`);
            
            // 测试PDF文本提取（下载模式）
            console.log('[测试] 测试PDF文本提取（下载模式）...');
            const result = await processor.extractPdfTextFromImap(uid, pdfAttachments[0].filename);
            
            if (result.success) {
              console.log('[测试] PDF文本提取成功');
              console.log(`[测试] 处理模式: ${result.data.processingMode}`);
              console.log(`[测试] 提取的文本长度: ${result.data.attachments[0].text.length} 字符`);
              
              // 检查下载目录
              const downloadDir = process.env.PDF_DOWNLOAD_PATH || './downloads/pdfs';
              console.log(`[测试] 检查下载目录: ${downloadDir}`);
              
              try {
                const files = await fs.promises.readdir(downloadDir);
                console.log(`[测试] 下载目录中的文件: ${files.length} 个`);
                files.forEach(file => {
                  console.log(`  - ${file}`);
                });
              } catch (err) {
                console.log(`[测试] 无法读取下载目录: ${err.message}`);
              }
              
            } else {
              console.log('[测试] PDF文本提取失败:', result.message);
            }
            
            // 只测试第一个PDF附件
            break;
          }
        }
      } catch (err) {
        console.log(`[测试] 处理邮件 ${uid} 时出错:`, err.message);
      }
    }
    
    // 关闭IMAP连接
    await processor.disconnectImap();
    console.log('[测试] 测试完成');
    
  } catch (error) {
    console.error('[测试] 测试失败:', error);
  }
}

// 运行测试
testPdfDownload().catch(console.error);