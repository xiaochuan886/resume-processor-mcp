#!/usr/bin/env node

// 创建测试邮件
import dotenv from 'dotenv';
import Imap from 'imap';
import { createTransport } from 'nodemailer';

// 加载环境变量
dotenv.config();

console.log('📧 开始创建测试邮件...');

const smtpConfig = {
  host: process.env.SMTP_HOST || 'smtphz.qiye.163.com',
  port: parseInt(process.env.SMTP_PORT) || 465,
  secure: process.env.SMTP_SECURE !== 'false',
  auth: {
    user: process.env.SMTP_USER || process.env.IMAP_USER,
    pass: process.env.SMTP_PASSWORD || process.env.IMAP_PASSWORD
  }
};

const imapConfig = {
  user: process.env.IMAP_USER,
  password: process.env.IMAP_PASSWORD,
  host: process.env.IMAP_HOST || 'imap.qiye.163.com',
  port: parseInt(process.env.IMAP_PORT) || 993,
  tls: process.env.IMAP_SECURE !== 'false',
  tlsOptions: { rejectUnauthorized: false }
};

async function createTestEmail() {
  try {
    console.log('📤 发送测试邮件...');
    
    const transporter = createTransport(smtpConfig);
    
    const mailOptions = {
      from: smtpConfig.auth.user,
      to: smtpConfig.auth.user, // 发送给自己
      subject: '测试简历 - 张三',
      html: `
        <h2>简历投递</h2>
        <p>尊敬的HR，</p>
        <p>我是张三，应聘前端开发工程师职位。</p>
        <p>个人信息：</p>
        <ul>
          <li>姓名：张三</li>
          <li>电话：13800138000</li>
          <li>邮箱：zhangsan@example.com</li>
          <li>工作经验：3年</li>
          <li>技能：JavaScript, React, Vue.js</li>
        </ul>
        <p>请查看附件中的详细简历。</p>
        <p>谢谢！</p>
      `,
      attachments: [
        {
          filename: '张三-前端开发-简历.txt',
          content: `
姓名：张三
性别：男
年龄：28
电话：13800138000
邮箱：zhangsan@example.com
地址：北京市朝阳区

教育背景：
2016-2020 北京大学 计算机科学与技术 本科

工作经验：
2020-2023 ABC科技有限公司 前端开发工程师
- 负责公司官网和管理系统的前端开发
- 使用React、Vue.js等技术栈
- 参与多个项目的架构设计和优化

技能特长：
- 熟练掌握JavaScript、HTML、CSS
- 熟悉React、Vue.js、Angular等前端框架
- 了解Node.js、Express等后端技术
- 熟悉Git版本控制和团队协作

项目经验：
1. 企业管理系统 (2022-2023)
   - 使用React + Ant Design开发
   - 实现了用户管理、权限控制等功能
   
2. 电商平台前端 (2021-2022)
   - 使用Vue.js + Element UI开发
   - 实现了商品展示、购物车、订单管理等功能

自我评价：
具有良好的学习能力和团队合作精神，对新技术有浓厚兴趣，
能够快速适应新环境和新挑战。
          `
        }
      ]
    };

    await transporter.sendMail(mailOptions);
    console.log('✅ 测试邮件发送成功');

    // 等待一下让邮件到达
    console.log('⏳ 等待邮件到达...');
    await new Promise(resolve => setTimeout(resolve, 3000));

    // 连接IMAP并移动邮件到"未处理候选人"文件夹
    console.log('📥 连接IMAP并移动邮件...');
    
    const imap = new Imap(imapConfig);
    
    await new Promise((resolve, reject) => {
      imap.once('ready', async () => {
        try {
          // 打开收件箱
          await new Promise((res, rej) => {
            imap.openBox('INBOX', false, (err, box) => {
              if (err) rej(err);
              else res(box);
            });
          });

          // 搜索刚发送的邮件
          const results = await new Promise((res, rej) => {
            imap.search([['SUBJECT', '测试简历 - 张三']], (err, results) => {
              if (err) rej(err);
              else res(results);
            });
          });

          if (results.length > 0) {
            console.log(`📧 找到 ${results.length} 封测试邮件`);
            
            // 移动到"未处理候选人"文件夹
            await new Promise((res, rej) => {
              imap.move(results, '未处理候选人', (err) => {
                if (err) rej(err);
                else res();
              });
            });
            
            console.log('✅ 邮件已移动到"未处理候选人"文件夹');
          } else {
            console.log('⚠️ 未找到测试邮件');
          }

          imap.end();
          resolve();
        } catch (error) {
          reject(error);
        }
      });

      imap.once('error', reject);
      imap.connect();
    });

    console.log('🎉 测试邮件创建完成！');

  } catch (error) {
    console.error('❌ 创建测试邮件失败:', error);
  }
}

createTestEmail();