/**
 * POS Expense Tracker - Core Logic
 */

// Initial State / Loading from Google Sheets
let state = {
    members: [], // { id, name, balance }
    transactions: [], // { id, type, amount, date, title, details }
    totalPool: 0
};

const GAS_URL = 'https://script.google.com/macros/s/AKfycbyDFzUOX6LRy0zCvyE7DbRd7p4mfQ3BL6ii1QiocR-M-aEG7lhx6VWNQrpWUNE-N3v-tw/exec';

let isLoading = false;

async function loadState() {
    showLoading(true);
    try {
        const response = await fetch(`${GAS_URL}?action=getState`);
        const result = await response.json();
        if (result.status === 'success') {
            state = result.data;
            updateUI();
        } else {
            showToast('讀取雲端資料失敗: ' + result.message, 'error');
        }
    } catch (e) {
        showToast('無法連線至雲端資料庫', 'error');
        console.error(e);
    }
    showLoading(false);
}

async function saveState() {
    showLoading(true);
    updateUI(); // optimistically update UI

    // Calculate total pool directly from members to ensure consistency before saving
    let newPool = 0;
    state.members.forEach(m => newPool += m.balance);
    state.totalPool = newPool;

    try {
        const response = await fetch(`${GAS_URL}?action=updateState`, {
            method: 'POST',
            body: JSON.stringify({
                members: state.members,
                transactions: state.transactions
            })
        });
        const result = await response.json();
        if (result.status !== 'success') {
            showToast('儲存失敗: ' + result.message, 'error');
        }
    } catch (e) {
        showToast('儲存至雲端失敗，請檢查網路連線', 'error');
        console.error(e);
    }
    showLoading(false);
}

function showLoading(show) {
    isLoading = show;
    let loader = document.getElementById('global-loader');
    if (!loader) {
        loader = document.createElement('div');
        loader.id = 'global-loader';
        loader.innerHTML = '<div class="spinner"><i class="fa-solid fa-circle-notch fa-spin"></i> 載入/同步中...</div>';
        loader.style = 'position:fixed;top:0;left:0;right:0;background:rgba(0,0,0,0.7);color:white;z-index:9999;display:flex;justify-content:center;align-items:center;padding:10px;font-size:1.2rem;backdrop-filter:blur(4px);';
        document.body.appendChild(loader);
    }
    loader.style.display = show ? 'flex' : 'none';
}

function generateId() {
    return Math.random().toString(36).substr(2, 9);
}

function formatMoney(amount) {
    return `NT$ ${amount.toLocaleString()}`;
}

function formatDate(dateStr) {
    const date = new Date(dateStr);
    return date.toLocaleString('zh-TW', {
        month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
    });
}

// ----------------------------------------------------
// UI Update Logic
// ----------------------------------------------------

function updateUI() {
    updateDashboard();
    updateExpenseMembersList();
    updateTopupMembersSelect();
    updateHistory();
    updateMembersManageList();
}

function updateDashboard() {
    // Total Pool
    document.getElementById('total-pool-balance').textContent = formatMoney(state.totalPool);
    document.getElementById('member-count-badge').textContent = `${state.members.length} 人`;

    // Member Cards
    const grid = document.getElementById('member-dashboard-grid');
    grid.innerHTML = '';

    if (state.members.length === 0) {
        grid.innerHTML = '<div style="color: var(--text-muted); padding: 1rem;">尚無成員，請前往「成員管理」新增。</div>';
        return;
    }

    state.members.forEach(member => {
        const isNegative = member.balance < 0;
        const cardClass = isNegative ? 'member-card glass-panel danger' : 'member-card glass-panel';
        const textClass = isNegative ? 'text-danger' : 'text-success';

        const card = document.createElement('div');
        card.className = cardClass;
        card.innerHTML = `
            <div class="member-info">
                <h3>${member.name}</h3>
                <p>${isNegative ? '⚠️ 餘額不足需儲值' : '餘額充足'}</p>
            </div>
            <div class="member-balance ${textClass}">
                ${formatMoney(member.balance)}
            </div>
        `;
        grid.appendChild(card);
    });
}

function updateExpenseMembersList() {
    const list = document.getElementById('expense-members-list');
    list.innerHTML = '';

    if (state.members.length === 0) {
        list.innerHTML = '<div style="color: var(--text-muted); padding: 1rem;">尚無成員可結帳。</div>';
        document.getElementById('expense-total-preview').textContent = 'NT$ 0';
        return;
    }

    state.members.forEach(member => {
        const item = document.createElement('div');
        item.className = 'expense-member-item';
        item.innerHTML = `
            <div class="expense-member-name">
                <i class="fa-solid fa-user-circle"></i> ${member.name}
            </div>
            <div class="numpad-input-wrapper expense-member-input">
                <input type="number" class="form-control expense-amount-input" data-id="${member.id}" placeholder="0" min="0">
            </div>
        `;
        list.appendChild(item);
    });

    const inputs = document.querySelectorAll('.expense-amount-input');
    inputs.forEach(input => {
        input.addEventListener('input', calculateExpenseTotal);
    });

    document.getElementById('expense-total-preview').textContent = 'NT$ 0';
}

function calculateExpenseTotal() {
    let total = 0;
    const inputs = document.querySelectorAll('.expense-amount-input');
    inputs.forEach(input => {
        const val = parseInt(input.value) || 0;
        total += val;
    });
    document.getElementById('expense-total-preview').textContent = formatMoney(total);
    return total;
}

function updateTopupMembersSelect() {
    const select = document.getElementById('topup-member-select');
    select.innerHTML = '<option value="" disabled selected>-- 選擇成員 --</option>';

    state.members.forEach(member => {
        const option = document.createElement('option');
        option.value = member.id;
        option.textContent = `${member.name} (目前: ${formatMoney(member.balance)})`;
        select.appendChild(option);
    });
}

function updateHistory() {
    const list = document.getElementById('history-list');
    list.innerHTML = '';

    if (state.transactions.length === 0) {
        list.innerHTML = '<li class="history-item"><div class="history-detail"><div class="history-title" style="color: var(--text-muted)">尚無交易紀錄</div></div></li>';
        return;
    }

    const sorted = [...state.transactions].sort((a, b) => new Date(b.date) - new Date(a.date));

    sorted.forEach(tx => {
        const isIncome = tx.type === 'topup';
        const sign = isIncome ? '+' : '-';
        const amountClass = isIncome ? 'history-amount positive' : 'history-amount negative';
        const icon = isIncome ? '<i class="fa-solid fa-arrow-down-to-bracket text-success"></i>' : '<i class="fa-solid fa-utensils text-danger"></i>';

        const li = document.createElement('li');
        li.className = 'history-item';
        li.innerHTML = `
            <div class="history-detail">
                <div class="history-title">${icon} ${tx.title}</div>
                <div class="history-time">${formatDate(tx.date)} ${tx.details ? ` · <span style="font-size:0.8rem; opacity:0.7;">${tx.details}</span>` : ''}</div>
            </div>
            <div class="${amountClass}">${sign}${formatMoney(tx.amount)}</div>
        `;
        list.appendChild(li);
    });
}

function updateMembersManageList() {
    const list = document.getElementById('member-manage-list');
    list.innerHTML = '';

    if (state.members.length === 0) {
        list.innerHTML = '<li class="member-manage-item" style="color: var(--text-muted)">尚無成員。</li>';
        return;
    }

    state.members.forEach(member => {
        const li = document.createElement('li');
        li.className = 'member-manage-item glass-panel';
        li.style.marginBottom = '10px';
        li.innerHTML = `
            <div class="member-name-display"><i class="fa-solid fa-user"></i> ${member.name}</div>
            <div style="display: flex; gap: 15px; align-items: center;">
                <span style="font-weight: bold; color: ${member.balance < 0 ? 'var(--danger)' : 'var(--text-main)'}">${formatMoney(member.balance)}</span>
                <button class="btn btn-danger-outline btn-delete-member" data-id="${member.id}" ${member.balance !== 0 ? 'disabled title="僅能刪除餘額為 0 的成員"' : ''} style="padding: 0.4rem 0.8rem;">
                    <i class="fa-solid fa-trash"></i>
                </button>
            </div>
        `;
        list.appendChild(li);
    });

    document.querySelectorAll('.btn-delete-member').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const id = e.currentTarget.getAttribute('data-id');
            deleteMember(id);
        });
    });
}

// ----------------------------------------------------
// Core Actions
// ----------------------------------------------------

async function addMember(name) {
    if (!name.trim()) {
        showToast('請輸入成員名稱！', 'error');
        return;
    }

    state.members.push({
        id: generateId(),
        name: name.trim(),
        balance: 0
    });

    await saveState();
    showToast(`成功新增成員：${name}`, 'success');
}

async function deleteMember(id) {
    const member = state.members.find(m => m.id === id);
    if (!member) return;

    if (member.balance !== 0) {
        showToast('無法刪除餘額不為 0 的成員！', 'error');
        return;
    }

    if (confirm(`確定要刪除成員 ${member.name} 嗎？`)) {
        state.members = state.members.filter(m => m.id !== id);
        await saveState();
        showToast(`已刪除成員：${member.name}`, 'info');
    }
}

async function topupMember(memberId, amount) {
    const member = state.members.find(m => m.id === memberId);
    if (!member) {
        showToast('請選擇儲值成員！', 'error');
        return;
    }

    if (isNaN(amount) || amount <= 0) {
        showToast('請輸入有效的儲值金額！', 'error');
        return;
    }

    member.balance += amount;
    state.totalPool += amount;

    state.transactions.push({
        id: generateId(),
        type: 'topup',
        amount: amount,
        title: `儲值 - ${member.name}`,
        date: new Date().toISOString(),
        details: ''
    });

    await saveState();
    showToast(`${member.name} 成功儲值 ${formatMoney(amount)}`, 'success');
}

async function processExpense(title) {
    const inputs = document.querySelectorAll('.expense-amount-input');
    const expenses = [];
    let totalAmount = 0;

    inputs.forEach(input => {
        const val = parseInt(input.value);
        if (val && val > 0) {
            const memberId = input.getAttribute('data-id');
            const member = state.members.find(m => m.id === memberId);
            if (member) {
                expenses.push({ member, amount: val });
                totalAmount += val;
            }
        }
    });

    if (expenses.length === 0) {
        showToast('請至少為一位成員輸入消費金額！', 'error');
        return;
    }

    const defaultTitle = `消費結帳 (${expenses.length}人參與)`;
    const finalTitle = title.trim() || defaultTitle;

    const detailsArr = expenses.map(e => `${e.member.name}: $${e.amount}`);

    expenses.forEach(e => {
        const m = state.members.find(memb => memb.id === e.member.id);
        if (m) {
            m.balance -= e.amount;
        }
    });
    state.totalPool -= totalAmount;

    state.transactions.push({
        id: generateId(),
        type: 'expense',
        amount: totalAmount,
        title: finalTitle,
        date: new Date().toISOString(),
        details: detailsArr.join(', ')
    });

    inputs.forEach(input => input.value = '');
    document.getElementById('expense-title').value = '';
    calculateExpenseTotal();

    await saveState();
    showToast(`成功結帳扣款 ${formatMoney(totalAmount)}`, 'success');
}

// ----------------------------------------------------
// UI Interactions & Event Listeners
// ----------------------------------------------------

function switchView(targetId) {
    document.querySelectorAll('.nav-btn').forEach(btn => {
        btn.classList.remove('active');
        if (btn.getAttribute('data-target') === targetId) {
            btn.classList.add('active');
        }
    });

    document.querySelectorAll('.view').forEach(view => {
        view.classList.remove('active');
    });
    document.getElementById(targetId).classList.add('active');
}

function showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;

    let icon = 'fa-info-circle';
    if (type === 'success') icon = 'fa-check-circle';
    if (type === 'error') icon = 'fa-exclamation-circle';

    toast.innerHTML = `<i class="fa-solid ${icon}"></i> <span>${message}</span>`;
    container.appendChild(toast);

    setTimeout(() => {
        if (toast.parentElement) {
            toast.remove();
        }
    }, 3000);
}

// ----------------------------------------------------
// Initialization
// ----------------------------------------------------

document.addEventListener('DOMContentLoaded', () => {
    // 進入時嘗試從雲端讀取
    loadState();

    // Navigation
    document.querySelectorAll('.nav-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const target = e.currentTarget.getAttribute('data-target');
            if (target === 'dashboard') {
                loadState(); // Refresh when entering dashboard
            }
            switchView(target);
        });
    });

    // Add explicit sync button in sidebar
    const navMenu = document.querySelector('.nav-menu');
    const syncBtn = document.createElement('button');
    syncBtn.className = 'nav-btn';
    syncBtn.innerHTML = '<i class="fa-solid fa-rotate"></i> 🔄 同步雲端';
    syncBtn.onclick = () => { loadState(); showToast('手動同步中...', 'info'); };
    navMenu.appendChild(syncBtn);

    // Member Management
    const addMemberBtn = document.getElementById('btn-add-member');
    const memberNameInput = document.getElementById('new-member-name');

    addMemberBtn.addEventListener('click', () => {
        addMember(memberNameInput.value);
        memberNameInput.value = '';
    });

    memberNameInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            addMember(memberNameInput.value);
            memberNameInput.value = '';
        }
    });

    // Topup Logic
    document.querySelectorAll('.quick-amount-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const amount = parseInt(e.currentTarget.getAttribute('data-amount'));
            const input = document.getElementById('topup-amount');
            const current = parseInt(input.value) || 0;
            input.value = current + amount;
        });
    });

    document.getElementById('btn-submit-topup').addEventListener('click', () => {
        const select = document.getElementById('topup-member-select');
        const amountInput = document.getElementById('topup-amount');

        topupMember(select.value, parseInt(amountInput.value));
        amountInput.value = '';
        select.value = '';
    });

    // Expense Logic
    document.getElementById('btn-submit-expense').addEventListener('click', async () => {
        const title = document.getElementById('expense-title').value;
        await processExpense(title);
        setTimeout(() => switchView('dashboard'), 500);
    });
});
