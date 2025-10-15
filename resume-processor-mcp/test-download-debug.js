import { ResumeProcessor } from './index.js';

async function testDownload() {
  console.log('开始测试PDF下载功能...');
  
  const processor = new ResumeProcessor();
  
  try {
    // 连接IMAP
    console.log('1. 连接IMAP...');
    await processor.connectImap();
    console.log('IMAP连接成功');
    
    // 打开文件夹
    const folder = process.env.SOURCE_FOLDER || 'INBOX';
    console.log(`2. 打开文件夹: ${folder}...`);
    await processor.openImapFolder(folder);
    console.log('文件夹打开成功');
    
    // 测试下载
    console.log('3. 测试下载PDF附件...');
    let uid = process.env.TEST_UID;
    if (!uid) {
      const uids = await processor.searchImapEmails(['ALL']);
      if (!uids || uids.length === 0) {
        throw new Error('当前文件夹没有可用邮件');
      }
      // 选择最新的一封（最大UID）
      uid = String(Math.max(...uids));
      console.log(`未提供TEST_UID，使用最新UID: ${uid}`);
    }
    const result = await processor.downloadPdfAttachmentFromImap(uid);
    console.log('下载结果:', JSON.stringify(result, null, 2));
    
    // 检查文件是否真的存在
    if (result.success) {
      const fs = await import('fs');
      try {
        await fs.promises.access(result.data.filepath);
        console.log('✅ 文件确实存在:', result.data.filepath);
        
        const stats = await fs.promises.stat(result.data.filepath);
        console.log('文件大小:', stats.size, 'bytes');
      } catch (error) {
        console.log('❌ 文件不存在:', result.data.filepath);
        console.log('错误:', error.message);
      }
    }
    
  } catch (error) {
    console.error('测试失败:', error);
  } finally {
    if (processor.imap) {
      processor.imap.end();
    }
  }
}

testDownload();