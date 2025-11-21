const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("aiEditor", {
    selectFolder: async () => {
        return await ipcRenderer.invoke("select-folder");
    },
    openFile: async (relPath) => {
        return await ipcRenderer.invoke("open-file", relPath);
    },
    saveFile: async (relPath, content) => {
        return await ipcRenderer.invoke("save-file", relPath, content);
    },
    aiUpdateFile: async (relPath, prompt) => {
        return await ipcRenderer.invoke("ai-update-file", relPath, prompt);
    }
});
