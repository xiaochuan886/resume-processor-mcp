const fs = require('fs');
const path = require('path');

// 创建一个测试PDF文件
const testPdfContent = `%PDF-1.4
1 0 obj
<<
/Type /Catalog
/Pages 2 0 R
>>
endobj

2 0 obj
<<
/Type /Pages
/Kids [3 0 R]
/Count 1
>>
endobj

3 0 obj
<<
/Type /Page
/Parent 2 0 R
/MediaBox [0 0 612 792]
/Contents 4 0 R
>>
endobj

4 0 obj
<<
/Length 44
>>
stream
BT
/F1 12 Tf
72 720 Td
(Test Resume PDF) Tj
ET
endstream
endobj

xref
0 5
0000000000 65535 f 
0000000009 00000 n 
0000000058 00000 n 
0000000115 00000 n 
0000000204 00000 n 
trailer
<<
/Size 5
/Root 1 0 R
>>
startxref
297
%%EOF`;

// 确保下载目录存在
const downloadDir = path.join(__dirname, 'downloads', 'pdfs');
if (!fs.existsSync(downloadDir)) {
    fs.mkdirSync(downloadDir, { recursive: true });
}

// 创建测试PDF文件
const testPdfPath = path.join(downloadDir, 'test123_测试简历.pdf');
fs.writeFileSync(testPdfPath, testPdfContent);

console.log('测试PDF文件已创建:', testPdfPath);
console.log('文件大小:', fs.statSync(testPdfPath).size, 'bytes');

// 测试本地PDF读取功能
const ResumeProcessor = require('./src/ResumeProcessor');

async function testLocalPdfReading() {
    try {
        const processor = new ResumeProcessor();
        
        console.log('\n开始测试本地PDF读取功能...');
        
        // 测试读取刚创建的PDF文件
        const result = await processor.readLocalPdfText('test123', '测试简历.pdf');
        
        console.log('PDF读取结果:', result);
        
    } catch (error) {
        console.error('测试失败:', error);
    }
}

testLocalPdfReading();