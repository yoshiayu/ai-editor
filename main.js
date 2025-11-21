const { app, BrowserWindow, ipcMain, dialog } = require("electron");
const path = require("path");
const fs = require("fs").promises;

// ------------------------------
// ChatGPT API 呼び出し（Node 側で実行）
// ------------------------------
async function callChatGPTForUpdate(prompt, fileContent) {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
        throw new Error("OPENAI_API_KEY が環境変数に設定されていません。");
    }

    // Node 18 以降なら fetch が標準搭載されている
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
            "Authorization": `Bearer ${apiKey}`,
            "Content-Type": "application/json"
        },
        body: JSON.stringify({
            model: "gpt-4.1-mini",
            messages: [
                {
                    role: "system",
                    content: `
あなたはコードリファクタリングエンジンです。
与えられたファイル内容を、ユーザーの指示に従って修正した「ファイル全体」を出力してください。
- コード以外の説明は一切出力しないこと。
- コメントで説明を書かないこと（必要なコード上のコメントは OK）。
          `.trim()
                },
                {
                    role: "user",
                    content: `
# 指示:
${prompt}

# 対象ファイルの内容:
\`\`\`
${fileContent}
\`\`\`
          `.trim()
                }
            ],
            temperature: 0.2
        })
    });

    if (!res.ok) {
        const text = await res.text();
        throw new Error(`OpenAI API エラー: ${res.status} ${text}`);
    }

    const data = await res.json();
    const content = data.choices?.[0]?.message?.content;
    if (!content) {
        throw new Error("ChatGPT から有効な content が返りませんでした。");
    }
    return content;
}

// ------------------------------
// ファイル一覧（簡易・再帰）
// ------------------------------
async function listFilesRecursively(dir, baseDir) {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    const result = [];

    for (const entry of entries) {
        const fullPath = path.join(dir, entry.name);
        const relPath = path.relative(baseDir, fullPath);

        if (entry.isDirectory()) {
            // node_modules と .git は除外
            if (entry.name === "node_modules" || entry.name === ".git") continue;
            const child = await listFilesRecursively(fullPath, baseDir);
            result.push(...child);
        } else {
            // コードっぽい拡張子のみフィルタ（必要なら増やしてOK）
            if (
                /\.(js|ts|jsx|tsx|java|py|rb|go|cs|php|html|css|json|yml|yaml)$/i.test(
                    entry.name
                )
            ) {
                result.push({
                    name: entry.name,
                    path: relPath
                });
            }
        }
    }

    return result;
}

// ------------------------------
// ウィンドウ作成
// ------------------------------
function createWindow() {
    const win = new BrowserWindow({
        width: 1200,
        height: 800,
        webPreferences: {
            preload: path.join(__dirname, "preload.js"),
            contextIsolation: true,
            nodeIntegration: false
        }
    });

    win.loadFile(path.join(__dirname, "renderer", "index.html"));

    // 開発時に DevTools を開きたい場合
    // win.webContents.openDevTools();
}

// ------------------------------
// IPC ハンドラ
// ------------------------------
let currentWorkspace = null;

ipcMain.handle("select-folder", async () => {
    const result = await dialog.showOpenDialog({
        properties: ["openDirectory"]
    });
    if (result.canceled || result.filePaths.length === 0) {
        return { canceled: true };
    }

    const folderPath = result.filePaths[0];
    currentWorkspace = folderPath;
    const files = await listFilesRecursively(folderPath, folderPath);

    return {
        canceled: false,
        folderPath,
        files
    };
});

ipcMain.handle("open-file", async (_event, relPath) => {
    if (!currentWorkspace) {
        throw new Error("ワークスペースが選択されていません。");
    }
    const fullPath = path.join(currentWorkspace, relPath);
    const content = await fs.readFile(fullPath, "utf-8");
    return { content };
});

ipcMain.handle("save-file", async (_event, relPath, newContent) => {
    if (!currentWorkspace) {
        throw new Error("ワークスペースが選択されていません。");
    }
    const fullPath = path.join(currentWorkspace, relPath);
    await fs.writeFile(fullPath, newContent, "utf-8");
    return { ok: true };
});

ipcMain.handle("ai-update-file", async (_event, relPath, prompt) => {
    if (!currentWorkspace) {
        throw new Error("ワークスペースが選択されていません。");
    }
    const fullPath = path.join(currentWorkspace, relPath);
    const original = await fs.readFile(fullPath, "utf-8");

    const updated = await callChatGPTForUpdate(prompt, original);

    // そのまま上書き
    await fs.writeFile(fullPath, updated, "utf-8");

    return {
        ok: true,
        updatedContent: updated
    };
});

// ------------------------------
// Electron ライフサイクル
// ------------------------------
app.whenReady().then(() => {
    createWindow();

    app.on("activate", () => {
        if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
});

app.on("window-all-closed", () => {
    // macOS 以外ではウィンドウ全閉じで終了
    if (process.platform !== "darwin") {
        app.quit();
    }
});
