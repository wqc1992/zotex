import { window } from "vscode"
import { getBibliography, pickCiteKeys } from "./api"
import { getBibliographyKeyFromFile, insertCiteKeys } from "./utils"
import { writeFileSync } from "fs"
import * as vscode from 'vscode';
import { getLatestBibName } from "./config";

/**
 * 给pandoc以及latex添加citation以及bibliography
 */
export async function addCiteBib(
  context: vscode.ExtensionContext,
  _selected: boolean = false
) {
  try {
    const editor = window.activeTextEditor
    if (editor === undefined) {
      throw new Error("No editor is active.")
    }
    // Current file tab is not saved.
    if (editor.document.isUntitled) {
      throw new Error("Please SAVE Current Tab.")
    }

    // Capture the target before the binding prompt or Zotero picker can change focus.
    let bibName = await getLatestBibName(context, editor.document);
    if (!bibName) {
      return;
    }

    // get selected keys
    var citeKeys = await pickCiteKeys(_selected)
    if (window.activeTextEditor?.document !== editor.document) {
      throw new Error('插入目标文档已切换，请回到原文档后重试。Bib 文件未修改。');
    }
    insertCiteKeys(citeKeys)

    // 根据bib文件，而不是cite去获取keys。
    var bibKeys = getBibliographyKeyFromFile(bibName)

    // 过滤已经包含的引用
    var uniqueKeys = citeKeys.filter((v, i) => !bibKeys.includes(v))

    // 如果为空，代表不需要添加内容的bib文件里边
    if (uniqueKeys.length === 0) {
      return bibName
    }

    const res = await getBibliography(uniqueKeys)

    writeFileSync(bibName, res, {
      flag: "a",
      encoding: "utf8",
    })
    return bibName
  } catch (err: Error | any) {
    window.showWarningMessage(err.message)
  }
}

export async function addZoteroSelectedCiteBib(
  context: vscode.ExtensionContext
) {
  return addCiteBib(context, true)
}
