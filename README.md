<div align="center">

# 元欣 AI - 在线图片生成

![License](https://img.shields.io/badge/license-MIT-blue.svg)
![HTML5](https://img.shields.io/badge/HTML5-E34F26?logo=html5&logoColor=white)
![CSS3](https://img.shields.io/badge/CSS3-1572B6?logo=css3&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?logo=javascript&logoColor=black)

> 元欣 AI 的 iframe 嵌入式图片生成工具
> 无需配置，嵌入即用

[元欣 AI](https://image.yuanxinai.xyz/) · [相关项目](https://github.com/Wei-Shaw/sub2api)

</div>

---

## 目录

- [项目简介](#项目简介)
- [界面展示](#界面展示)
- [功能特性](#功能特性)
- [技术架构](#技术架构)
- [使用方法](#使用方法)
- [项目结构](#项目结构)
- [工作原理](#工作原理)
- [支持的模型](#支持的模型)
- [许可证](#许可证)

---

## 项目简介

本项目是一个轻量级的 AI 图片生成前端页面，通过元欣 AI 的自定义菜单嵌入 Sub2API 后台，使用 OpenAI 图片生成接口。

---

## 界面展示

### 主页面

![主页面](img/1.png)

---

## 功能特性

| 功能 | 说明 |
|:-----|:-----|
| **文生图** | 输入描述性提示词，AI 自动生成对应图片 |
| **图生图** | 上传参考图，基于参考图进行二次创作 |
| **多种分辨率** | 支持 1:1、16:9、4:3、3:4、9:16 等画面比例 |
| **多档质量** | 支持自动、低、中、高质量选择 |
| **批量生成** | 单次可生成 1-5 张图片 |
| **历史记录** | 自动保存最近 30 条生成记录 |
| **费用预估** | 实时显示生成费用 |

---

## 技术架构

```
┌─────────────────────────────────────────────────────────┐
│                      浏览器前端                          │
├─────────────────────────────────────────────────────────┤
│  HTML5  │    CSS3     │    JavaScript (原生)             │
├─────────────────────────────────────────────────────────┤
│                  iframe 通信协议                         │
├─────────────────────────────────────────────────────────┤
│                    sub2api 后台                          │
└─────────────────────────────────────────────────────────┘
```

- **纯前端实现**：HTML + CSS + JavaScript，无任何外部依赖
- **开箱即用**：无需安装，直接部署即可使用
- **无缝集成**：完美适配 sub2api 的 iframe 通信协议

---

## 使用方法

### 方式一：嵌入到 sub2api（推荐）

在元欣 AI 的系统设置中打开 **通用设置**，添加自定义菜单并填写以下页面 URL：

```
https://image.yuanxinai.xyz/
```

菜单页面通过 iframe 加载。API 请求使用图片站同源路径，并由服务器转发至本机 Sub2API 服务。

### 方式二：本地部署

将项目文件部署到任意静态服务器：

```bash
# 使用 Node.js 的 http-server
npx http-server -p 8080

# 或使用 Python
python -m http.server 8080

# 或使用 PHP
php -S localhost:8080
```

---

## 项目结构

```
.
├── index.html      # 主页面
├── main.js         # 核心逻辑
├── styles.css      # 样式文件
├── img/1.png       # 主页面截图
├── deploy/         # Caddy 配置示例
└── yuanxin-logo.png # 元欣 AI Logo 和站点图标
```

---

## 工作原理

Sub2API 自定义菜单会向 iframe URL 附加认证和嵌入参数：

| 参数 | 说明 |
|:-----|:-----|
| `token` | 用户认证令牌 |
| `user_id` | 用户 ID。图片页面不使用此值 |
| `src_host` | Sub2API 来源地址。图片页面不使用它选择 API 目标 |
| `src_url` | Sub2API 来源页面地址。图片页面不使用此值 |
| `theme` | 嵌入页面主题 |
| `lang` | 界面语言 |
| `ui_mode` | 界面模式（embedded） |

页面保留 Sub2API 写入 iframe URL 的参数，并使用其中的 `token` 和 `ui_mode` 完成嵌入鉴权判断。API 密钥列表从同源 `/api/v1/keys` 获取，文生图和图生图请求发往同源 `/v1/` 路径。部署时由 Caddy 将 `/api/` 和 `/v1/` 转发至 `127.0.0.1:8080`，浏览器不需要跨域访问 Sub2API。

---

## 支持的模型

| 模型 | 状态 | 说明 |
|:-----|:----:|:-----|
| `gpt-image-2` | 推荐 | 最新模型，效果最佳 |
| `gpt-image-1.5` | 稳定 | 稳定版本，兼容性好 |
| `gpt-image-1` | 基础 | 早期版本，基础功能 |

---

## 相关项目

- [sub2api](https://github.com/Wei-Shaw/sub2api) - API 密钥管理与中转服务

---

<div align="center">

## 许可证

上游项目说明采用 MIT License。上游版权声明保留在 [NOTICE.md](NOTICE.md)。

</div>
