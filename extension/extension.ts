import * as vscode from 'vscode'
import { JsonDescriptionEditorProvider } from './jsonDescriptionEditor'

export function activate(context: vscode.ExtensionContext) {
  context.subscriptions.push(
    vscode.window.registerCustomEditorProvider(
      JsonDescriptionEditorProvider.viewType,
      new JsonDescriptionEditorProvider(context),
      {
        webviewOptions: { retainContextWhenHidden: true },
        supportsMultipleEditorsPerDocument: false,
      },
    ),
  )
}

export function deactivate() {}
