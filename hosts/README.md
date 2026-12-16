# 多宿主插件索引

本目录以 `git submodule` 索引 MineDesign 在不同 Agent 宿主中的插件仓库，便于在本仓库中统一查找与跨仓协作。

## 宿主插件清单

| 宿主 | 本仓库位置 | 插件目录 / 入口 | 上游仓库 | 接入形态 |
| --- | --- | --- | --- | --- |
| **Codex** | 仓库根目录 | [`.codex-plugin/plugin.json`](../.codex-plugin/plugin.json) | [`Vontean/MineDesign`](https://github.com/Vontean/MineDesign) | 原生内置（随 npm 包分发） |
| **Orca** | [`hosts/orca/`](orca/) | [`orca-plugin.json`](orca/orca-plugin.json) | [`Vontean/OrcaMDN`](https://github.com/Vontean/OrcaMDN) | 独立仓库（`main`） |
| **Antigravity (AGY)** | [`hosts/antigravity/`](antigravity/) | [`plugins/minedesign/`](antigravity/plugins/minedesign/) | [`Vontean/Agy-MineDesign`](https://github.com/Vontean/Agy-MineDesign) | 独立仓库（`main`） |
| **DeepSeek Harness (DSH)** | [`hosts/dsh/`](dsh/) | [`plugins/vt-minedesign/`](dsh/plugins/vt-minedesign/) | [`Vontean/vt-dsh-plugin`](https://github.com/Vontean/vt-dsh-plugin) | 插件合集仓库子目录（`main`） |

## 克隆与更新

首次克隆本仓库时一并拉取全部宿主插件：

```sh
git clone --recursive https://github.com/Vontean/MineDesign.git
```

已有本地仓库初始化或同步子模块：

```sh
# 按当前提交锁定的版本初始化/更新
git submodule update --init --recursive

# 拉取各子模块上游 main 的最新提交
git submodule update --remote
```

## 安装说明与边界

- 所有外部宿主插件均依赖本机已安装的 MineDesign 本体（`npm install -g @vontean/minedesign@latest` + `mdn plugin install`）。
- 当前 `npm` 包与 `mdn plugin install` 仍仅打包和注册 Codex 插件；Orca、Antigravity、DeepSeek Harness 插件请分别按对应子模块目录内的 `README.md` 完成安装。
