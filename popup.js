const LOGS_KEY = 'focus_guard_logs';

document.addEventListener('DOMContentLoaded', () => {
    const container = document.getElementById('log-container');
    const clearBtn = document.getElementById('clear-btn');

    // Load Logs
    chrome.storage.local.get({ [LOGS_KEY]: [] }, (result) => {
        const logs = result[LOGS_KEY];
        
        if (logs.length === 0) {
            container.innerHTML = '<div class="empty">No entries yet.</div>';
            return;
        }

        // Show newest first
        logs.reverse().forEach(log => {
            const div = document.createElement('div');
            div.className = 'entry';
            div.innerHTML = `
                <div class="date">${log.timestamp} • ${log.site}</div>
                <div class="label">Reason</div>
                <div class="text">${log.reason}</div>
                <div class="label">Alternative</div>
                <div class="text">${log.alternative}</div>
            `;
            container.appendChild(div);
        });
    });

    // Clear Logs Logic
    clearBtn.addEventListener('click', () => {
        if(confirm('Clear all logs?')) {
            chrome.storage.local.remove(LOGS_KEY, () => {
                container.innerHTML = '<div class="empty">No entries yet.</div>';
            });
        }
    });
});