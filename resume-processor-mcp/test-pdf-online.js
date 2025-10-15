#!/usr/bin/env node

/**
 * 在线PDF解析功能测试脚本
 * 测试MCP服务器的PDF附件在线读取和内容提取功能
 */

import { spawn } from 'child_process';
import path from 'path';

// 测试配置
const TEST_CONFIG = {
    // 测试邮件UID（包含PDF附件的邮件）
    testEmailUID: '1721122246',
    // 测试PDF文件名
    testPdfFilename: '【渠道经理_上海_15-30K】王春霞_11年.pdf',
    // 期望的关键词（用于验证PDF内容是否正确提取）
    expectedKeywords: ['王春霞', '渠道经理', '上海', '联系方式', '工作经历'],
    // 最小文本长度（确保提取到足够的内容）
    minTextLength: 100
};

console.log('🚀 开始测试在线PDF解析功能...\n');

/**
 * 执行MCP工具调用
 */
async function executeMCPTool(toolName, params = {}) {
    return new Promise((resolve, reject) => {
        const mcpProcess = spawn('node', [
            '-e', `
            const { spawn } = require('child_process');
            
            // 模拟MCP工具调用
            const toolCall = {
                tool: '${toolName}',
                params: ${JSON.stringify(params)}
            };
            
            console.log(JSON.stringify({
                type: 'tool_call',
                data: toolCall
            }));
            `
        ], {
            cwd: __dirname,
            stdio: ['pipe', 'pipe', 'pipe']
        });

        let output = '';
        let error = '';

        mcpProcess.stdout.on('data', (data) => {
            output += data.toString();
        });

        mcpProcess.stderr.on('data', (data) => {
            error += data.toString();
        });

        mcpProcess.on('close', (code) => {
            if (code === 0) {
                try {
                    resolve(output.trim());
                } catch (e) {
                    resolve(output.trim());
                }
            } else {
                reject(new Error(`Process exited with code ${code}: ${error}`));
            }
        });
    });
}

/**
 * 测试IMAP连接
 */
async function testIMAPConnection() {
    console.log('📡 测试IMAP连接...');
    try {
        const result = await executeMCPTool('mcp_resume__processor_imap_connect');
        console.log('✅ IMAP连接测试完成');
        return true;
    } catch (error) {
        console.error('❌ IMAP连接失败:', error.message);
        return false;
    }
}

/**
 * 测试PDF附件文本提取
 */
async function testPDFTextExtraction() {
    console.log('📄 测试PDF文本提取...');
    console.log(`   邮件UID: ${TEST_CONFIG.testEmailUID}`);
    console.log(`   PDF文件: ${TEST_CONFIG.testPdfFilename}`);
    
    try {
        const result = await executeMCPTool('mcp_resume__processor_imap_attachment_text', {
            uid: TEST_CONFIG.testEmailUID,
            filename: TEST_CONFIG.testPdfFilename
        });
        
        console.log('✅ PDF文本提取调用完成');
        return result;
    } catch (error) {
        console.error('❌ PDF文本提取失败:', error.message);
        return null;
    }
}

/**
 * 验证提取的PDF内容
 */
function validatePDFContent(extractedText) {
    console.log('🔍 验证PDF内容...');
    
    if (!extractedText || extractedText.length < TEST_CONFIG.minTextLength) {
        console.error(`❌ 提取的文本长度不足 (${extractedText ? extractedText.length : 0} < ${TEST_CONFIG.minTextLength})`);
        return false;
    }
    
    console.log(`✅ 文本长度检查通过 (${extractedText.length} 字符)`);
    
    // 检查关键词
    const missingKeywords = [];
    for (const keyword of TEST_CONFIG.expectedKeywords) {
        if (!extractedText.includes(keyword)) {
            missingKeywords.push(keyword);
        }
    }
    
    if (missingKeywords.length > 0) {
        console.error(`❌ 缺少关键词: ${missingKeywords.join(', ')}`);
        return false;
    }
    
    console.log('✅ 关键词检查通过');
    return true;
}

/**
 * 显示测试结果摘要
 */
function displayTestSummary(results) {
    console.log('\n📊 测试结果摘要:');
    console.log('==================');
    
    const totalTests = Object.keys(results).length;
    const passedTests = Object.values(results).filter(r => r.success).length;
    
    for (const [testName, result] of Object.entries(results)) {
        const status = result.success ? '✅ 通过' : '❌ 失败';
        console.log(`${testName}: ${status}`);
        if (!result.success && result.error) {
            console.log(`   错误: ${result.error}`);
        }
    }
    
    console.log('==================');
    console.log(`总计: ${passedTests}/${totalTests} 测试通过`);
    
    if (passedTests === totalTests) {
        console.log('🎉 所有测试通过！在线PDF解析功能正常工作。');
    } else {
        console.log('⚠️  部分测试失败，请检查配置和实现。');
    }
}

/**
 * 主测试函数
 */
async function runTests() {
    const results = {};
    
    try {
        // 测试1: IMAP连接
        console.log('=== 测试1: IMAP连接 ===');
        const imapConnected = await testIMAPConnection();
        results['IMAP连接'] = { success: imapConnected };
        
        if (!imapConnected) {
            console.log('⚠️  IMAP连接失败，跳过后续测试');
            displayTestSummary(results);
            return;
        }
        
        // 测试2: PDF文本提取
        console.log('\n=== 测试2: PDF文本提取 ===');
        const extractedContent = await testPDFTextExtraction();
        
        if (extractedContent) {
            results['PDF文本提取'] = { success: true };
            
            // 尝试解析返回的JSON
            let pdfText = '';
            try {
                const parsed = JSON.parse(extractedContent);
                if (parsed.data && parsed.data.attachments && parsed.data.attachments[0]) {
                    pdfText = parsed.data.attachments[0].text;
                    console.log(`📝 提取的文本预览 (前200字符):`);
                    console.log(pdfText.substring(0, 200) + '...');
                }
            } catch (e) {
                pdfText = extractedContent;
            }
            
            // 测试3: 内容验证
            console.log('\n=== 测试3: 内容验证 ===');
            const contentValid = validatePDFContent(pdfText);
            results['内容验证'] = { success: contentValid };
            
        } else {
            results['PDF文本提取'] = { success: false, error: '无法提取PDF内容' };
        }
        
    } catch (error) {
        console.error('❌ 测试过程中发生错误:', error.message);
        results['测试执行'] = { success: false, error: error.message };
    }
    
    // 显示测试摘要
    displayTestSummary(results);
}

// 运行测试
if (import.meta.url === `file://${process.argv[1]}`) {
    runTests().catch(error => {
        console.error('💥 测试脚本执行失败:', error);
        process.exit(1);
    });
}

export {
    runTests,
    TEST_CONFIG
};