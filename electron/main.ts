import path from 'path'
import { fileURLToPath } from 'url'
import { app, BrowserWindow } from 'electron'
import { startLocalServer, type LocalServerHandle } from './localServer.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

let serverHandle: LocalServerHandle | null = null

function getIndexHtmlPath() {
  return path.join(__dirname, '..', 'dist', 'index.html')
}

async function createWindow() {
  const win = new BrowserWindow({
    width: 1200,
    height: 800,
    show: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
    },
  })

  if (app.isPackaged) {
    await win.loadFile(getIndexHtmlPath())
  } else {
    await win.loadURL('http://127.0.0.1:5173/')
    win.webContents.openDevTools({ mode: 'detach' })
  }
}

async function boot() {
  serverHandle = await startLocalServer({
    dataDir: app.getPath('userData'),
    host: '127.0.0.1',
    port: 17890,
  })

  await createWindow()
}

app.whenReady().then(boot)

app.on('window-all-closed', async () => {
  if (process.platform !== 'darwin') {
    try {
      await serverHandle?.close()
    } catch {}
    app.quit()
  }
})

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow()
  }
})
