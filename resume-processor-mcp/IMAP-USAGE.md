# IMAP简历处理工具使用指南

## 概述

本MCP服务器现已集成IMAP协议支持，提供更稳定、高效的邮件处理能力。支持通过环境变量配置IMAP连接参数，无需浏览器自动化。

## 环境变量配置

### 1. 在 `.env` 文件中配置

```env
# IMAP配置
IMAP_HOST=imap.qiye.163.com
IMAP_PORT=993
IMAP_SECURE=true
IMAP_USER=your-email@company.com
IMAP_PASSWORD=your-password

# SMTP配置（可选）
SMTP_HOST=smtp.qiye.163.com
SMTP_PORT=465
SMTP_SECURE=true
SMTP_USER=your-email@company.com
SMTP_PASSWORD=your-password

# 简历处理配置
SOURCE_FOLDER=未处理候选人
TARGET_FOLDER=已处理候选人
SEARCH_DAYS=30
MAX_ATTACHMENTS=10

# 调试配置
DEBUG_MODE=false
LOG_LEVEL=info
```

### 2. 在 Claude Desktop 配置中设置

在 `claude_desktop_config.json` 中的 `env` 部分配置：

```json
{
  "mcpServers": {
    "resume-processor": {
      "command": "node",
      "args": ["index.js"],
      "cwd": "C:\\Users\\lujun\\ai-code\\resume-processor-mcp",
      "env": {
        "IMAP_HOST": "imap.qiye.163.com",
        "IMAP_PORT": "993",
        "IMAP_SECURE": "true",
        "IMAP_USER": "your-email@company.com",
        "IMAP_PASSWORD": "your-password",
        "SMTP_HOST": "smtp.qiye.163.com",
        "SMTP_PORT": "465",
        "SMTP_SECURE": "true",
        "SMTP_USER": "your-email@company.com",
        "SMTP_PASSWORD": "your-password",
        "SOURCE_FOLDER": "未处理候选人",
        "TARGET_FOLDER": "已处理候选人",
        "SEARCH_DAYS": "30",
        "MAX_ATTACHMENTS": "10",
        "DEBUG_MODE": "false",
        "LOG_LEVEL": "info"
      }
    }
  }
}
```

## 可用工具

### 1. IMAP连接工具
- **工具名**: `imap_connect`
- **描述**: 连接到IMAP邮箱服务器
- **参数**: 无（使用环境变量配置）

### 2. 文件夹列表工具
- **工具名**: `imap_folders`
- **描述**: 获取邮箱文件夹列表
- **参数**: 无

### 3. 邮件搜索工具
- **工具名**: `imap_search`
- **描述**: 搜索指定条件的邮件
- **参数**:
  - `folderName` (可选): 文件夹名称，默认为 "INBOX"
  - `criteria` (可选): 搜索条件数组，默认为 ["UNSEEN"]

### 4. 简历提取工具
- **工具名**: `imap_extract`
- **描述**: 从IMAP邮件中提取简历信息
- **参数**:
  - `uid` (必需): 邮件UID

### 4.1 获取完整邮件
- **工具名**: `imap_get_email`
- **描述**: 返回指定邮件的完整信息（主题、发件人、正文、HTML、附件元数据），不包含附件二进制内容，供LLM后处理。
- **参数**:
  - `uid` (必需): 邮件UID

### 4.2 PDF附件文本提取
- **工具名**: `imap_attachment_text`
- **描述**: 读取并解析指定邮件中的PDF附件文本。若不指定文件名，则解析该邮件的所有PDF附件。
- **参数**:
  - `uid` (必需): 邮件UID
  - `filename` (可选): PDF附件文件名

### 5. 邮件移动工具
- **工具名**: `imap_move`
- **描述**: 移动邮件到指定文件夹
- **参数**:
  - `uid` (必需): 邮件UID
  - `targetFolder` (必需): 目标文件夹名称

### 6. 流程编排工具
- **工具名**: `imap_orchestrate`
- **描述**: 一键完成IMAP简历处理流程
- **参数**:
  - `folderName` (可选): 源文件夹名称，默认使用环境变量 `SOURCE_FOLDER`
  - `targetFolder` (可选): 目标文件夹名称，默认使用环境变量 `TARGET_FOLDER`

## 使用示例

### 基本流程

1. **连接IMAP服务器**
   ```
   使用 imap_connect 工具连接到邮箱服务器
   ```

2. **查看文件夹列表**
   ```
   使用 imap_folders 工具获取所有可用文件夹
   ```

3. **搜索未读邮件**
   ```
   使用 imap_search 工具搜索未读邮件
   参数: {"folderName": "INBOX", "criteria": ["UNSEEN"]}
   ```

4. **提取简历信息**
   ```
   使用 imap_extract 工具提取特定邮件的简历信息
   参数: {"uid": "邮件UID"}
   ```

5. **移动已处理邮件**
   ```
   使用 imap_move 工具将处理完的邮件移动到指定文件夹
   参数: {"uid": "邮件UID", "targetFolder": "已处理简历"}
   ```

### 一键处理流程

```
使用 imap_orchestrate 工具一键完成整个处理流程

// 使用环境变量配置的默认文件夹
参数: {}

// 或指定特定文件夹
参数: {"folderName": "未处理候选人", "targetFolder": "已处理候选人"}
```

## 网易企业邮箱配置

### IMAP设置
- **服务器**: imap.qiye.163.com
- **端口**: 993
- **加密**: SSL/TLS

### SMTP设置
- **服务器**: smtp.qiye.163.com
- **端口**: 465
- **加密**: SSL/TLS

## 优势对比

| 特性 | IMAP协议 | 浏览器自动化 |
|------|----------|--------------|
| 稳定性 | ✅ 高 | ❌ 低 |
| 性能 | ✅ 快速 | ❌ 慢 |
| 维护成本 | ✅ 低 | ❌ 高 |
| 跨平台 | ✅ 支持 | ❌ 有限 |
| 安全性 | ✅ 高 | ❌ 中等 |
| 依赖性 | ✅ 少 | ❌ 多 |

## 注意事项

1. **邮箱权限**: 确保邮箱账户已开启IMAP服务
2. **网络连接**: 确保服务器能够访问邮箱服务器
3. **认证方式**: 某些邮箱可能需要应用专用密码
4. **文件夹名称**: 不同邮箱服务商的文件夹名称可能不同
5. **PDF解析**: 当前版本PDF解析功能简化，后续版本将完善

## 故障排除

### 连接失败
- 检查IMAP服务器地址和端口
- 验证用户名和密码
- 确认IMAP服务已启用

### 认证错误
- 检查是否需要应用专用密码
- 验证账户是否被锁定
- 确认双因素认证设置

### 文件夹不存在
- 使用 `imap_folders` 工具查看可用文件夹
- 检查文件夹名称拼写
- 确认文件夹权限

## 更新日志

### v2.0.0
- 集成IMAP协议支持
- 添加环境变量配置
- 新增6个IMAP专用工具
- 简化PDF处理逻辑
- 提升处理性能和稳定性