// The module 'vscode' contains the VS Code extensibility API
// Import the module and reference it with the alias vscode in your code below
import * as vscode from 'vscode';

import { exportBib, flushBib } from './export-bib';
import { addCitation, addZoteroSelectedCitation } from './add-cite';
import { addCiteBib, addZoteroSelectedCiteBib } from './add-cite-bib';
import { addMdCiteBib } from './add-md-bib';
import { addHyperLinkCitation } from './add-link';
import { openInZotero } from './open-zotero';
import { setWorkspaceBibPath, showTexBibBindings, unbindCurrentTexBib } from './config';
import { cleanBib } from './clean-bib';

// This method is called when your extension is activated
// Your extension is activated the very first time the command is executed
export function activate(context: vscode.ExtensionContext) {

	// Use the console to output diagnostic information (console.log) and errors (console.error)
	// This line of code will only be executed once when your extension is activated
	console.log('Congratulations, your extension "zotex" is now active!');

	// The command has been defined in the package.json file
	// Now provide the implementation of the command with registerCommand
	// The commandId parameter must match the command field in package.json
	context.subscriptions.push(vscode.commands.registerCommand('zotex.exportBib', async () => {
		await exportBib(context);
	}));
	context.subscriptions.push(vscode.commands.registerCommand('zotex.flushBib', async () => {
		await flushBib(context);
	}));
	context.subscriptions.push(vscode.commands.registerCommand('zotex.cleanBib', async () => {
		await cleanBib(context);
	}));
	context.subscriptions.push(vscode.commands.registerCommand('zotex.addCiteBib', async () => {
		await addCiteBib(context);
	}));
	context.subscriptions.push(vscode.commands.registerCommand('zotex.addZoteroSelectedCitationAndBibliography', async () => {
		await addZoteroSelectedCiteBib(context);
	}));

	context.subscriptions.push(vscode.commands.registerCommand('zotex.addCitation', addCitation));
	context.subscriptions.push(vscode.commands.registerCommand('zotex.addZoteroSelectedCitation', addZoteroSelectedCitation));
	context.subscriptions.push(vscode.commands.registerCommand('zotex.addMdCiteBib', addMdCiteBib));
	context.subscriptions.push(vscode.commands.registerCommand('zotex.addHyperLinkCitation', addHyperLinkCitation));
	context.subscriptions.push(vscode.commands.registerCommand('zotex.openInZotero', openInZotero));
	for (const [command, action] of [
		['zotex.setWorkspaceBibPath', setWorkspaceBibPath],
		['zotex.showBibBindings', showTexBibBindings],
		['zotex.unbindCurrentTexBib', unbindCurrentTexBib],
	] as const) {
		context.subscriptions.push(vscode.commands.registerCommand(command, async () => {
			try {
				await action(context);
			} catch (error) {
				void vscode.window.showWarningMessage('Zotex：' + (error as Error).message);
			}
		}));
	}

}

// This method is called when your extension is deactivated
export function deactivate() {}
