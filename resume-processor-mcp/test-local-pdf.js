/**
 * 测试本地PDF文件读取功能
 */

import fs from 'fs';
import path from 'path';

// 动态导入pdf-parse以避免初始化问题
async function loadPdfParse() {
  try {
    const pdfParse = await import('pdf-parse');
    return pdfParse.default;
  } catch (error) {
    console.error('[测试] 无法加载pdf-parse:', error.message);
    return null;
  }
}

async function testLocalPdfReading() {
  console.log('[测试] 开始测试本地PDF文件读取...');
  
  try {
    // 加载pdf-parse
    const pdfParse = await loadPdfParse();
    if (!pdfParse) {
      console.log('[测试] pdf-parse加载失败，跳过测试');
      return;
    }
    
    // 检查下载目录中的PDF文件
    const downloadDir = './downloads/pdfs';
    console.log(`[测试] 检查下载目录: ${downloadDir}`);
    
    if (!fs.existsSync(downloadDir)) {
      console.log('[测试] 下载目录不存在');
      return;
    }
    
    const files = fs.readdirSync(downloadDir);
    const pdfFiles = files.filter(file => file.toLowerCase().endsWith('.pdf'));
    
    console.log(`[测试] 找到 ${pdfFiles.length} 个PDF文件:`);
    pdfFiles.forEach((file, index) => {
      console.log(`  ${index + 1}. ${file}`);
    });
    
    if (pdfFiles.length === 0) {
      console.log('[测试] 没有找到PDF文件');
      return;
    }
    
    // 测试读取第一个PDF文件
    const testFile = pdfFiles[0];
    const filePath = path.join(downloadDir, testFile);
    
    console.log(`\n[测试] 测试读取文件: ${testFile}`);
    console.log(`[测试] 文件路径: ${filePath}`);
    
    // 检查文件大小
    const stats = fs.statSync(filePath);
    console.log(`[测试] 文件大小: ${stats.size} 字节`);
    
    // 读取PDF内容
    console.log('[测试] 开始解析PDF内容...');
    const dataBuffer = fs.readFileSync(filePath);
    
    const pdfData = await pdfParse(dataBuffer);
    
    console.log(`[测试] PDF解析成功!`);
    console.log(`[测试] 页数: ${pdfData.numpages}`);
    console.log(`[测试] 文本长度: ${pdfData.text.length} 字符`);
    console.log(`[测试] 前200个字符预览:`);
    console.log(pdfData.text.substring(0, 200));
    
    // 测试多个PDF文件（如果有的话）
    if (pdfFiles.length > 1) {
      console.log(`\n[测试] 测试其他PDF文件...`);
      for (let i = 1; i < Math.min(pdfFiles.length, 3); i++) {
        const file = pdfFiles[i];
        const filePath = path.join(downloadDir, file);
        
        try {
          console.log(`[测试] 读取文件: ${file}`);
          const dataBuffer = fs.readFileSync(filePath);
          const pdfData = await pdfParse(dataBuffer);
          console.log(`  - 页数: ${pdfData.numpages}, 文本长度: ${pdfData.text.length}`);
        } catch (err) {
          console.log(`  - 读取失败: ${err.message}`);
        }
      }
    }
    
    console.log('\n[测试] 本地PDF读取测试完成');
    
  } catch (error) {
    console.error('[测试] 测试失败:', error);
  }
}

// 运行测试
testLocalPdfReading().catch(console.error);