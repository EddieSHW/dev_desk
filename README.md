# Dev Desk

**日本語** | [English](#dev-desk-english) | [繁體中文(台灣)](#dev-desk-繁體中文)

開発に必要な小さなツールをひとつにまとめた、Linux 向けオールインワンのデスクトップアプリ。
Tauri 2(Rust)+ React 19 + TypeScript で実装している。

## 機能

| ビュー | 内容 |
|---|---|
| 📝 スクラッチノート | 複数ノートを SQLite に自動保存(500ms デバウンス) |
| 📋 クリップボード履歴 | 常駐監視(800ms ポーリング)、ピン留め・再コピー・上限500件 |
| 🗂️ プロジェクト | 登録ディレクトリから Git リポジトリを走査し最終コミット順に一覧。ターミナル/エディタ/Git ビューへ連携 |
| 🔍 全文検索 | .gitignore を尊重した並列走査でテキスト/ファイル名を検索(上限500件) |
| 🌐 API テスター | HTTP リクエスト送信、レスポンス表示、履歴・名前付き保存 |
| 🐳 Docker | コンテナ一覧・起動/停止/再起動・ログ表示(tail+追従)・イメージ一覧 |
| 🌿 Git | ブランチ・ahead/behind・ステージ/未ステージ/未追跡・直近コミット20件(読み取り専用) |
| 💻 ターミナル | 検出したターミナルを指定ディレクトリで起動、履歴を記録 |
| 📄 Markdown | CodeMirror + リアルタイムプレビュー(GFM 対応)、ファイル開閉 |
| 🔑 JWT | header/payload のデコード、exp/iat/nbf の表示と期限切れ判定(署名は未検証) |

サイドバーまたは `Ctrl+1`〜`Ctrl+0` でビューを切り替える。一度開いたビューはマウントが維持され、状態が保持される。

## 必要環境

- Linux(Wayland/X11)
- Rust 1.93+ / Node.js 20+
- `webkit2gtk-4.1`(Arch 系: `sudo pacman -S --needed webkit2gtk-4.1 base-devel`)
- Docker 機能は Docker デーモン、ターミナル機能は `$TERMINAL` または既知のターミナル(kitty/alacritty/foot/wezterm/ghostty/konsole/gnome-terminal)が必要

## 開発

```bash
npm install
npm run tauri dev      # 開発起動
npm run tauri build    # リリースビルド(AppImage/deb)

npx tsc --noEmit                       # フロントの型チェック
cargo test --manifest-path src-tauri/Cargo.toml    # Rust ユニットテスト
cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets
```

## 構成

```
src/                  # React フロントエンド
├── features/<機能>/  # 1機能 = 1ディレクトリ
├── lib/ipc.ts        # Tauri コマンドの型付きラッパー(コマンド定義の一覧)
└── stores/           # Zustand ストア
src-tauri/src/
├── features/<機能>.rs  # 1機能 = 1モジュール。コマンドは「機能名_動詞」で命名
├── db.rs             # rusqlite 接続と PRAGMA user_version によるマイグレーション
└── error.rs          # コマンド共通エラー型
```

データは `~/.local/share/com.devdesk.app/devdesk.db`(SQLite, WAL)に保存される。

## 実装メモ

- **NVIDIA + Wayland**: WebKitGTK の DMA-BUF レンダラーがプロトコルエラーで落ちるため、起動時に `WEBKIT_DISABLE_DMABUF_RENDERER=1` を設定している(`src-tauri/src/lib.rs`)。外から同変数を設定した場合はそちらが優先される。
- **rusqlite は 0.39 に固定**: libsqlite3-sys 0.38 が unstable の `cfg_select!` を使っており Rust 1.93 でビルドできないため。Rust 1.94+ に更新後は最新へ戻せる。
- **クリップボード監視**: Wayland では data-control プロトコル(arboard の `wayland-data-control` feature)を使うため、フォーカスがなくても変更を検知できる。

---

# Dev Desk (English)

[日本語](#dev-desk) | **English** | [繁體中文(台灣)](#dev-desk-繁體中文)

An all-in-one desktop app for Linux that bundles the small tools you need for everyday development.
Built with Tauri 2 (Rust) + React 19 + TypeScript.

## Features

| View | Description |
|---|---|
| 📝 Scratch Notes | Multiple notes auto-saved to SQLite (500ms debounce) |
| 📋 Clipboard History | Background watcher (800ms polling), pinning, re-copy, capped at 500 entries |
| 🗂️ Projects | Scans registered directories for Git repositories, sorted by last commit. Links to Terminal / Editor / Git views |
| 🔍 Full-Text Search | Text and filename search with parallel, .gitignore-aware traversal (capped at 500 results) |
| 🌐 API Tester | Send HTTP requests, inspect responses, keep history and named saves |
| 🐳 Docker | List containers, start/stop/restart, view logs (tail + follow), list images |
| 🌿 Git | Branch, ahead/behind, staged/unstaged/untracked files, last 20 commits (read-only) |
| 💻 Terminal | Launch the detected terminal in a chosen directory, with usage history |
| 📄 Markdown | CodeMirror + live preview (GFM), open/save files |
| 🔑 JWT | Decode header/payload, show exp/iat/nbf with expiry check (signature not verified) |

Switch views via the sidebar or `Ctrl+1`–`Ctrl+0`. Views stay mounted once opened, so their state is preserved.

## Requirements

- Linux (Wayland/X11)
- Rust 1.93+ / Node.js 20+
- `webkit2gtk-4.1` (Arch-based: `sudo pacman -S --needed webkit2gtk-4.1 base-devel`)
- The Docker view needs a running Docker daemon; the Terminal view needs `$TERMINAL` or a known terminal (kitty/alacritty/foot/wezterm/ghostty/konsole/gnome-terminal)

## Development

```bash
npm install
npm run tauri dev      # run in development
npm run tauri build    # release build (AppImage/deb)

npx tsc --noEmit                       # frontend type check
cargo test --manifest-path src-tauri/Cargo.toml    # Rust unit tests
cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets
```

## Layout

```
src/                  # React frontend
├── features/<name>/  # one feature = one directory
├── lib/ipc.ts        # typed wrapper for Tauri commands (single source of command definitions)
└── stores/           # Zustand stores
src-tauri/src/
├── features/<name>.rs  # one feature = one module; commands named "<feature>_<verb>"
├── db.rs             # rusqlite connection and PRAGMA user_version migrations
└── error.rs          # shared command error type
```

Data is stored in `~/.local/share/com.devdesk.app/devdesk.db` (SQLite, WAL).

## Implementation notes

- **NVIDIA + Wayland**: WebKitGTK's DMA-BUF renderer crashes with a protocol error, so the app sets `WEBKIT_DISABLE_DMABUF_RENDERER=1` at startup (`src-tauri/src/lib.rs`). If the variable is already set externally, that value takes precedence.
- **rusqlite is pinned to 0.39**: libsqlite3-sys 0.38 uses the unstable `cfg_select!` macro and does not build on Rust 1.93. Once on Rust 1.94+, it can be bumped back to the latest.
- **Clipboard watcher**: On Wayland it uses the data-control protocol (arboard's `wayland-data-control` feature), so changes are detected even without window focus.

---

# Dev Desk (繁體中文)

[日本語](#dev-desk) | [English](#dev-desk-english) | **繁體中文(台灣)**

將日常開發所需的小工具整合在一起的 Linux 桌面應用程式。
使用 Tauri 2(Rust)+ React 19 + TypeScript 開發。

## 功能

| 檢視 | 說明 |
|---|---|
| 📝 隨手筆記 | 多筆筆記自動儲存至 SQLite(500ms 防抖動) |
| 📋 剪貼簿歷史 | 常駐監控(每 800ms 輪詢)、釘選、重新複製、上限 500 筆 |
| 🗂️ 專案 | 掃描已登錄的目錄,找出 Git 儲存庫並依最後提交時間排序。可連結至終端機/編輯器/Git 檢視 |
| 🔍 全文搜尋 | 尊重 .gitignore 的平行掃描,支援文字與檔名搜尋(上限 500 筆) |
| 🌐 API 測試器 | 傳送 HTTP 請求、檢視回應、保留歷史與具名儲存 |
| 🐳 Docker | 容器列表、啟動/停止/重新啟動、日誌檢視(tail + 追蹤)、映像檔列表 |
| 🌿 Git | 分支、ahead/behind、已暫存/未暫存/未追蹤檔案、最近 20 筆提交(唯讀) |
| 💻 終端機 | 在指定目錄啟動偵測到的終端機,並記錄使用歷史 |
| 📄 Markdown | CodeMirror + 即時預覽(支援 GFM)、開啟/儲存檔案 |
| 🔑 JWT | 解碼 header/payload,顯示 exp/iat/nbf 並判斷是否過期(不驗證簽章) |

可透過側邊欄或 `Ctrl+1`~`Ctrl+0` 切換檢視。開啟過的檢視會保持掛載,狀態不會遺失。

## 環境需求

- Linux(Wayland/X11)
- Rust 1.93+ / Node.js 20+
- `webkit2gtk-4.1`(Arch 系:`sudo pacman -S --needed webkit2gtk-4.1 base-devel`)
- Docker 功能需要執行中的 Docker daemon;終端機功能需要 `$TERMINAL` 或已知的終端機(kitty/alacritty/foot/wezterm/ghostty/konsole/gnome-terminal)

## 開發

```bash
npm install
npm run tauri dev      # 開發模式啟動
npm run tauri build    # 發行版建置(AppImage/deb)

npx tsc --noEmit                       # 前端型別檢查
cargo test --manifest-path src-tauri/Cargo.toml    # Rust 單元測試
cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets
```

## 專案結構

```
src/                  # React 前端
├── features/<功能>/  # 一個功能 = 一個目錄
├── lib/ipc.ts        # Tauri 命令的型別安全包裝(命令定義的唯一來源)
└── stores/           # Zustand 狀態管理
src-tauri/src/
├── features/<功能>.rs  # 一個功能 = 一個模組;命令以「功能名_動詞」命名
├── db.rs             # rusqlite 連線與 PRAGMA user_version 遷移
└── error.rs          # 命令共用的錯誤型別
```

資料儲存於 `~/.local/share/com.devdesk.app/devdesk.db`(SQLite, WAL)。

## 實作備註

- **NVIDIA + Wayland**:WebKitGTK 的 DMA-BUF 渲染器會因協定錯誤而崩潰,因此應用程式在啟動時設定 `WEBKIT_DISABLE_DMABUF_RENDERER=1`(`src-tauri/src/lib.rs`)。若外部已設定該變數,則以外部值優先。
- **rusqlite 固定在 0.39**:libsqlite3-sys 0.38 使用了尚未穩定的 `cfg_select!` 巨集,在 Rust 1.93 無法建置。升級至 Rust 1.94+ 後即可改回最新版本。
- **剪貼簿監控**:在 Wayland 上使用 data-control 協定(arboard 的 `wayland-data-control` feature),因此即使視窗沒有焦點也能偵測變更。
