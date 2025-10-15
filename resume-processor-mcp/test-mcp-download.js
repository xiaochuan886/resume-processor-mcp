import { ResumeProcessor } from './index.js';

async function testMcpDownload() {
  console.log('开始测试MCP工具的PDF下载功能...');
  
  try {
    const processor = new ResumeProcessor();
    
    // 测试extractPdfTextFromImap方法，使用download模式
    console.log('调用extractPdfTextFromImap方法，使用download模式...');
    
    const result = await processor.extractPdfTextFromImap('1721122248', null, 'download');
    
    console.log('MCP工具调用结果:');
    console.log(JSON.stringify(result, null, 2));
    
  } catch (error) {
    console.error('测试失败:', error);
  }
}

testMcpDownload();