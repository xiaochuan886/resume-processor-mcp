#!/usr/bin/env node

// 手动移动邮件到测试文件夹
import dotenv from 'dotenv';
import Imap from 'imap';

// 加载环境变量
dotenv.config();

console.log('📧 开始手动移动邮件...');

const imapConfig = {
  user: process.env.IMAP_USER,
  password: process.env.IMAP_PASSWORD,
  host: process.env.IMAP_HOST || 'imap.qiye.163.com',
  port: parseInt(process.env.IMAP_PORT) || 993,
  tls: process.env.IMAP_SECURE !== 'false',
  tlsOptions: { rejectUnauthorized: false }
};

async function moveEmailsToTestFolder() {
  try {
    console.log('📥 连接IMAP...');
    
    const imap = new Imap(imapConfig);
    
    await new Promise((resolve, reject) => {
      imap.once('ready', async () => {
        try {
          // 打开收件箱
          console.log('📂 打开INBOX...');
          await new Promise((res, rej) => {
            imap.openBox('INBOX', false, (err, box) => {
              if (err) rej(err);
              else {
                console.log(`📊 INBOX统计: 总邮件 ${box.messages.total}, 未读 ${box.messages.new}`);
                res(box);
              }
            });
          });

          // 搜索最近的邮件
          console.log('🔍 搜索最近的邮件...');
          const results = await new Promise((res, rej) => {
            // 搜索最近1天的邮件
            const yesterday = new Date();
            yesterday.setDate(yesterday.getDate() - 1);
            
            imap.search([['SINCE', yesterday]], (err, results) => {
              if (err) rej(err);
              else res(results);
            });
          });

          console.log(`📧 找到 ${results.length} 封最近的邮件`);

          if (results.length > 0) {
            // 取前3封邮件移动到测试文件夹
            const emailsToMove = results.slice(0, Math.min(3, results.length));
            console.log(`📤 准备移动 ${emailsToMove.length} 封邮件到"未处理候选人"文件夹...`);
            
            // 移动到"未处理候选人"文件夹
            await new Promise((res, rej) => {
              imap.move(emailsToMove, '未处理候选人', (err) => {
                if (err) rej(err);
                else res();
              });
            });
            
            console.log('✅ 邮件已移动到"未处理候选人"文件夹');
          } else {
            console.log('⚠️ 未找到最近的邮件');
          }

          // 检查"未处理候选人"文件夹
          console.log('📂 检查"未处理候选人"文件夹...');
          await new Promise((res, rej) => {
            imap.openBox('未处理候选人', true, (err, box) => {
              if (err) rej(err);
              else {
                console.log(`📊 "未处理候选人"统计: 总邮件 ${box.messages.total}, 未读 ${box.messages.new}`);
                res(box);
              }
            });
          });

          imap.end();
          resolve();
        } catch (error) {
          reject(error);
        }
      });

      imap.once('error', reject);
      imap.connect();
    });

    console.log('🎉 邮件移动完成！');

  } catch (error) {
    console.error('❌ 移动邮件失败:', error);
  }
}

moveEmailsToTestFolder();