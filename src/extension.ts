import * as vscode from 'vscode';
import { addCitation } from './add-cite';

export function activate(context: vscode.ExtensionContext) {
  context.subscriptions.push(
    vscode.commands.registerCommand('zotex.addCitation', () => addCitation(false)),
    vscode.commands.registerCommand('zotex.addZoteroSelectedCitation', () => addCitation(true)),
  );
}
