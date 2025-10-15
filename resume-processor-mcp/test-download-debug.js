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
    console.log('2. 打开INBOX文件夹...');
    await processor.openImapFolder('INBOX');
    console.log('文件夹打开成功');
    
    // 测试下载
    console.log('3. 测试下载PDF附件...');
    const result = await processor.downloadPdfAttachmentFromImap('1721122248');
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