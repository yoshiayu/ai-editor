const $ = (id) => document.getElementById(id);

const btnSelectFolder = $("btn-select-folder");
const workspaceLabel = $("workspace-label");
const fileListEl = $("file-list");
const currentFileLabel = $("current-file-label");
const editorEl = $("editor");
const btnSaveFile = $("btn-save-file");
const aiPromptEl = $("ai-prompt");
const btnAiUpdate = $("btn-ai-update");
const statusLabel = $("status-label");

let currentWorkspace = null;
let currentFilePath = null;
let currentFiles = [];

// ファイルリスト描画
function renderFileList() {
    fileListEl.innerHTML = "";
    currentFiles.forEach((file) => {
        const li = document.createElement("li");
        li.textContent = file.path;
        li.dataset.path = file.path;
        if (file.path === currentFilePath) {
            li.classList.add("active");
        }
        li.addEventListener("click", async () => {
            await openFile(file.path);
        });
        fileListEl.appendChild(li);
    });
}

// ファイルを開く
async function openFile(relPath) {
    try {
        const res = await window.aiEditor.openFile(relPath);
        currentFilePath = relPath;
        editorEl.value = res.content;
        currentFileLabel.textContent = relPath;

        // active 更新
        renderFileList();
        statusLabel.textContent = "";
    } catch (err) {
        console.error(err);
        statusLabel.textContent = "ファイルを開けませんでした。コンソールを確認してください。";
    }
}

// フォルダを選択
btnSelectFolder.addEventListener("click", async () => {
    try {
        const res = await window.aiEditor.selectFolder();
        if (res.canceled) {
            statusLabel.textContent = "フォルダ選択がキャンセルされました。";
            return;
        }
        currentWorkspace = res.folderPath;
        currentFiles = res.files;
        workspaceLabel.textContent = res.folderPath;
        currentFilePath = null;
        editorEl.value = "";
        currentFileLabel.textContent = "ファイル未選択";
        renderFileList();
        statusLabel.textContent = `ファイル数: ${currentFiles.length}`;
    } catch (err) {
        console.error(err);
        statusLabel.textContent = "フォルダ選択でエラーが発生しました。";
    }
});

// 保存ボタン
btnSaveFile.addEventListener("click", async () => {
    if (!currentFilePath) {
        statusLabel.textContent = "ファイルが選択されていません。";
        return;
    }
    try {
        const content = editorEl.value;
        await window.aiEditor.saveFile(currentFilePath, content);
        statusLabel.textContent = "保存しました。";
    } catch (err) {
        console.error(err);
        statusLabel.textContent = "保存に失敗しました。";
    }
});

// AI でファイル書き換え
btnAiUpdate.addEventListener("click", async () => {
    if (!currentFilePath) {
        statusLabel.textContent = "ファイルが選択されていません。";
        return;
    }
    const prompt = aiPromptEl.value.trim();
    if (!prompt) {
        statusLabel.textContent = "AIへの指示文を入力してください。";
        return;
    }

    statusLabel.textContent = "AI に問い合わせ中...";
    btnAiUpdate.disabled = true;
    btnAiUpdate.textContent = "🤖 処理中...";

    try {
        const res = await window.aiEditor.aiUpdateFile(currentFilePath, prompt);
        editorEl.value = res.updatedContent;
        statusLabel.textContent = "AI による更新が完了しました。（保存済み）";
    } catch (err) {
        console.error(err);
        statusLabel.textContent = "AI 更新でエラーが発生しました。";
    } finally {
        btnAiUpdate.disabled = false;
        btnAiUpdate.textContent = "🤖 このファイルを AI で書き換え";
    }
});
