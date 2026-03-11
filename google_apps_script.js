// ==========================================
// POS Expense Tracker - Google Sheets Backend
// ==========================================

const SCRIPT_PROP = PropertiesService.getScriptProperties();

// 初次設定：請在上方選單選擇此 setup 函數並點選「執行」
function setup() {
    const doc = SpreadsheetApp.getActiveSpreadsheet();
    SCRIPT_PROP.setProperty("key", doc.getId());

    if (!doc.getSheetByName("Members")) {
        const sheet = doc.insertSheet("Members");
        sheet.appendRow(["id", "name", "balance"]);
    }
    if (!doc.getSheetByName("Transactions")) {
        const sheet = doc.insertSheet("Transactions");
        // { id, type, amount, date, title, details }
        sheet.appendRow(["id", "type", "amount", "date", "title", "details"]);
    }
}

// 接收 GET 請求 (抓取資料)
function doGet(e) {
    return handleResponse(e);
}

// 接收 POST 請求 (寫入資料)
function doPost(e) {
    return handleResponse(e);
}

function handleResponse(e) {
    try {
        const docId = SCRIPT_PROP.getProperty("key");
        const doc = docId ? SpreadsheetApp.openById(docId) : SpreadsheetApp.getActiveSpreadsheet();

        // 從 URL 參數判斷要執行的動作
        const action = e.parameter.action;

        if (action === "getState") {
            const state = getState(doc);
            return ContentService.createTextOutput(JSON.stringify({ status: "success", data: state }))
                .setMimeType(ContentService.MimeType.JSON);
        }
        else if (action === "updateState") {
            const payload = JSON.parse(e.postData.contents);
            updateState(doc, payload);
            return ContentService.createTextOutput(JSON.stringify({ status: "success" }))
                .setMimeType(ContentService.MimeType.JSON);
        }
        else {
            return ContentService.createTextOutput(JSON.stringify({ status: "error", message: "Unknown action" }))
                .setMimeType(ContentService.MimeType.JSON);
        }
    } catch (err) {
        return ContentService.createTextOutput(JSON.stringify({ status: "error", message: err.toString(), stack: err.stack }))
            .setMimeType(ContentService.MimeType.JSON);
    }
}

function getState(doc) {
    const membersSheet = doc.getSheetByName("Members");
    const txSheet = doc.getSheetByName("Transactions");

    if (!membersSheet || !txSheet) {
        return { members: [], transactions: [], totalPool: 0 };
    }

    const mData = membersSheet.getDataRange().getValues();
    const members = [];
    let totalPool = 0;

    for (let i = 1; i < mData.length; i++) {
        const row = mData[i];
        if (row[0]) {
            const bal = Number(row[2]) || 0;
            members.push({ id: row[0], name: row[1], balance: bal });
            totalPool += bal;
        }
    }

    const tData = txSheet.getDataRange().getValues();
    const transactions = [];

    for (let i = 1; i < tData.length; i++) {
        const row = tData[i];
        if (row[0]) {
            transactions.push({
                id: row[0],
                type: row[1],
                amount: Number(row[2]) || 0,
                date: row[3],
                title: row[4],
                details: row[5]
            });
        }
    }

    return { members, transactions, totalPool };
}

function updateState(doc, payload) {
    const membersSheet = doc.getSheetByName("Members");
    if (membersSheet) {
        // 清空並覆寫 Members
        membersSheet.clearContents();
        const mRows = [["id", "name", "balance"]];
        payload.members.forEach(m => {
            mRows.push([m.id, m.name, m.balance]);
        });
        membersSheet.getRange(1, 1, mRows.length, mRows[0].length).setValues(mRows);
    }

    const txSheet = doc.getSheetByName("Transactions");
    if (txSheet) {
        // 清空並覆寫 Transactions
        txSheet.clearContents();
        const tRows = [["id", "type", "amount", "date", "title", "details"]];
        payload.transactions.forEach(t => {
            tRows.push([t.id, t.type, t.amount, t.date, t.title, t.details]);
        });
        txSheet.getRange(1, 1, tRows.length, tRows[0].length).setValues(tRows);
    }
}
