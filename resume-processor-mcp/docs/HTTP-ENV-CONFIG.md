# MCP HTTP模式环境变量配置指南

## 问题描述

在MCP HTTP模式下，客户端配置文件中的环境变量(`env`)不会自动传递给服务器进程，导致IMAP等依赖环境变量的功能无法正常工作。

## 解决方案

本项目提供了3种方式来配置HTTP模式下的环境变量：

### 1. 动态API配置（推荐）

通过HTTP API动态设置环境变量：

```bash
# 配置环境变量
curl -X POST http://localhost:3352/config/env \
  -H "Content-Type: application/json" \
  -d '{
    "env": {
      "IMAP_USER": "xiaochuan@massifbio.cn",
      "IMAP_PASSWORD": "w6bhRymdqUb11N5n",
      "IMAP_HOST": "imap.qiye.163.com",
      "SOURCE_FOLDER": "未处理候选人",
      "TARGET_FOLDER": "已处理候选人"
    },
    "merge": true
  }'

# 查看当前环境变量
curl http://localhost:3352/config/env
```

### 2. 配置同步脚本

使用脚本自动从MCP客户端配置文件同步环境变量：

```bash
# 同步默认配置文件
npm run sync-env

# 同步指定配置文件
npm run sync-config ~/.config/claude/claude_desktop_config.json

# 一键设置环境变量
npm run setup-env
```

### 3. HTTP头传递（高级）

在每次MCP请求时通过HTTP头传递环境变量：

```bash
curl -X POST http://localhost:3352/mcp \
  -H "Content-Type: application/json" \
  -H "X-Env-Override: '{\"IMAP_USER\":\"test@example.com\"}'" \
  -d '{
    "jsonrpc": "2.0",
    "method": "tools/call",
    "params": {
      "name": "imap_connect",
      "arguments": {}
    },
    "id": 1
  }'
```

## 使用步骤

### 首次配置

1. **启动MCP服务器**
   ```bash
   npm start
   ```

2. **同步客户端配置**
   ```bash
   npm run setup-env
   ```

3. **验证配置**
   ```bash
   curl http://localhost:3352/config/env
   ```

### 日常使用

1. **启动服务器**
   ```bash
   npm start
   ```

2. **（可选）更新配置**
   ```bash
   npm run sync-env
   ```

3. **使用MCP工具**
   - 环境变量已自动加载，可以直接使用IMAP相关工具

## API端点

### POST /config/env
设置或更新环境变量

**请求体：**
```json
{
  "env": {
    "IMAP_USER": "user@example.com",
    "IMAP_PASSWORD": "password",
    "IMAP_HOST": "imap.example.com"
  },
  "merge": true
}
```

**响应：**
```json
{
  "success": true,
  "message": "环境变量配置成功",
  "updated": ["IMAP_USER", "IMAP_PASSWORD", "IMAP_HOST"],
  "current": {
    "IMAP_USER": "user@example.com",
    "IMAP_PASSWORD": "***已设置***",
    "IMAP_HOST": "imap.example.com"
  }
}
```

### GET /config/env
获取当前环境变量（敏感信息已隐藏）

**响应：**
```json
{
  "success": true,
  "env": {
    "IMAP_USER": "user@example.com",
    "IMAP_PASSWORD": "***已设置***",
    "IMAP_HOST": "imap.example.com"
  },
  "timestamp": "2025-01-17T10:30:00.000Z"
}
```

## 配置文件示例

MCP客户端配置文件 (`claude_desktop_config.json`)：

```json
{
  "mcpServers": {
    "resume-processor": {
      "env": {
        "IMAP_USER": "xiaochuan@massifbio.cn",
        "IMAP_PASSWORD": "w6bhRymdqUb11N5n",
        "IMAP_HOST": "imap.qiye.163.com",
        "SOURCE_FOLDER": "未处理候选人",
        "TARGET_FOLDER": "已处理候选人"
      },
      "url": "http://114.55.176.230:3352/mcp"
    }
  }
}
```

## 注意事项

1. **安全性**：敏感环境变量（密码、密钥等）在API响应中会被隐藏
2. **持久性**：通过API设置的环境变量只在服务器运行期间有效，重启后需要重新设置
3. **优先级**：
   - HTTP头传递的环境变量优先级最高
   - API配置次之
   - 本地.env文件优先级最低
4. **IMAP连接**：如果更新了IMAP相关配置，现有连接会自动断开并重连

## 故障排除

### 问题：环境变量未生效
1. 检查服务器是否运行：`npm run health`
2. 查看当前环境变量：`curl http://localhost:3352/config/env`
3. 重新同步配置：`npm run sync-env`

### 问题：IMAP连接失败
1. 检查IMAP配置是否正确设置
2. 查看服务器日志中的错误信息
3. 确认邮箱服务器地址和端口正确

### 问题：配置同步失败
1. 检查配置文件路径是否正确
2. 确认配置文件格式正确
3. 检查网络连接是否正常