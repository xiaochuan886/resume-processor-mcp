import { ResumeProcessor } from './index.js';
import fs from 'fs';

async function testDirectDownload() {
  console.log('开始直接测试PDF下载功能...');
  
  try {
    const processor = new ResumeProcessor();
    
    // 模拟PDF附件数据
    const mockAttachment = {
      filename: '测试简历.pdf',
      content: Buffer.from('这是一个测试PDF内容')
    };
    
    const uid = 'test123';
    
    console.log('调用downloadPdfAttachment方法...');
    const downloadPath = await processor.downloadPdfAttachment(mockAttachment, uid);
    
    console.log(`下载路径: ${downloadPath}`);
    
    // 检查文件是否存在
    const exists = fs.existsSync(downloadPath);
    console.log(`文件是否存在: ${exists}`);
    
    if (exists) {
      const stats = fs.statSync(downloadPath);
      console.log(`文件大小: ${stats.size} bytes`);
    }
    
  } catch (error) {
    console.error('测试失败:', error);
  }
}

testDirectDownload();