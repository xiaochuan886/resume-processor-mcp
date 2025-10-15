/**
 * 简化的PDF读取测试
 */

const fs = require('fs');
const path = require('path');

async function testSimplePdfReading() {
  console.log('[测试] 开始简化PDF读取测试...');
  
  try {
    // 检查下载目录
    const downloadDir = './downloads/pdfs';
    console.log(`[测试] 检查目录: ${downloadDir}`);
    
    if (!fs.existsSync(downloadDir)) {
      console.log('[测试] 目录不存在');
      return;
    }
    
    const files = fs.readdirSync(downloadDir);
    const pdfFiles = files.filter(file => file.toLowerCase().endsWith('.pdf'));
    
    console.log(`[测试] 找到PDF文件: ${pdfFiles.length} 个`);
    pdfFiles.forEach(file => console.log(`  - ${file}`));
    
    if (pdfFiles.length === 0) {
      console.log('[测试] 没有PDF文件');
      return;
    }
    
    // 测试文件读取
    const testFile = pdfFiles[0];
    const filePath = path.join(downloadDir, testFile);
    
    console.log(`\n[测试] 测试文件: ${testFile}`);
    
    const stats = fs.statSync(filePath);
    console.log(`[测试] 文件大小: ${stats.size} 字节`);
    
    // 尝试加载pdf-parse
    try {
      const pdfParse = require('pdf-parse');
      console.log('[测试] pdf-parse加载成功');
      
      const dataBuffer = fs.readFileSync(filePath);
      console.log('[测试] 文件读取成功，开始解析...');
      
      const pdfData = await pdfParse(dataBuffer);
      
      console.log(`[测试] 解析成功!`);
      console.log(`[测试] 页数: ${pdfData.numpages}`);
      console.log(`[测试] 文本长度: ${pdfData.text.length}`);
      console.log(`[测试] 前100字符:`);
      console.log(pdfData.text.substring(0, 100));
      
    } catch (pdfError) {
      console.log('[测试] pdf-parse加载或解析失败:', pdfError.message);
    }
    
  } catch (error) {
    console.error('[测试] 测试失败:', error);
  }
}

testSimplePdfReading();