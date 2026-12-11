import * as vscode from 'vscode'

export class JsonDescriptionEditorProvider implements vscode.CustomTextEditorProvider {
  static readonly viewType = 'jsonDescriptionManager.editor'

  constructor(private readonly context: vscode.ExtensionContext) {}

  async resolveCustomTextEditor(
    document: vscode.TextDocument,
    panel: vscode.WebviewPanel,
    _token: vscode.CancellationToken,
  ): Promise<void> {
    const distUri = vscode.Uri.joinPath(this.context.extensionUri, 'dist')
    panel.webview.options = {
      enableScripts: true,
      localResourceRoots: [distUri],
    }
    panel.webview.html = this.getHtml(panel.webview, distUri)

    const sendDocument = () => panel.webview.postMessage({
      type: 'document',
      text: document.getText(),
      fileName: document.fileName.split(/[\\/]/).pop() ?? 'JSON',
    })

    const messageSubscription = panel.webview.onDidReceiveMessage(async (message: { type?: string; text?: string }) => {
      if (message.type === 'ready') {
        sendDocument()
        return
      }

      if (message.type !== 'edit' || typeof message.text !== 'string') return

      try {
        JSON.parse(message.text)
      } catch {
        vscode.window.setStatusBarMessage('JSON Description Manager: modifica non valida.', 3000)
        return
      }

      if (message.text === document.getText()) return

      const edit = new vscode.WorkspaceEdit()
      const fullRange = new vscode.Range(
        document.positionAt(0),
        document.positionAt(document.getText().length),
      )
      edit.replace(document.uri, fullRange, message.text)
      await vscode.workspace.applyEdit(edit)
    })

    const documentSubscription = vscode.workspace.onDidChangeTextDocument((event) => {
      if (event.document.uri.toString() === document.uri.toString()) sendDocument()
    })

    panel.onDidDispose(() => {
      messageSubscription.dispose()
      documentSubscription.dispose()
    })

    sendDocument()
  }

  private getHtml(webview: vscode.Webview, distUri: vscode.Uri): string {
    const indexUri = vscode.Uri.joinPath(distUri, 'index.html')
    const fs = require('fs') as typeof import('fs')
    let html = fs.readFileSync(indexUri.fsPath, 'utf8')
    const assetUri = vscode.Uri.joinPath(distUri, 'assets')
    const assetBase = webview.asWebviewUri(assetUri).toString()

    html = html.replace(/(["'])\.\/assets\//g, `$1${assetBase}/`)
    html = html.replace('<head>', `<head>
      <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src ${webview.cspSource} data:; style-src ${webview.cspSource} 'unsafe-inline'; script-src ${webview.cspSource}; font-src ${webview.cspSource} data:;">
    `)
    return html
  }
}
