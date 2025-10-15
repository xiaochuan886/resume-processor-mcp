import { ResumeProcessor } from './index.js';

const processor = new ResumeProcessor();

async function test() {
  try {
    console.log('开始测试PDF下载功能...');
    
    await processor.connectImap();
    console.log('IMAP连接成功');
    
    await processor.openImapFolder('INBOX');
    console.log('打开INBOX文件夹成功');
    
    console.log('调用extractPdfTextFromImap，模式: download');
    const result = await processor.extractPdfTextFromImap('1721122248', null, 'download');
    
    console.log('测试结果:');
    console.log(JSON.stringify(result, null, 2));
    
  } catch (error) {
    console.error('测试错误:', error);
    console.error('错误堆栈:', error.stack);
  }
}

test();