// CONFIGURATION
const TIME_LIMIT = 10; // 10 seconds limit
const RESET_COOLDOWN = 60; // You must be away for 60 seconds for the timer to reset automatically
const LOGS_KEY = 'focus_guard_logs';

let overlayExists = false;

// --- 🎰 PROCEDURAL GRAMMAR ENGINE ---
// (Same as before, keeping the personality intact)
const VOCABULARY = {
    negative_adj: ["pathetic", "weak", "lazy", "flimsy", "transparent", "sad", "average", "mediocre"],
    negative_noun: ["dopamine addict", "consumer", "scroller", "procrastinator", "time-waster", "zombie"],
    reality_check: ["go touch grass", "your future self hates this", "you are losing time", "the algorithm owns you", "nothing here is real"],
    positive_adj: ["sharp", "focused", "disciplined", "relentless", "intentional"],
    positive_verb: ["execute", "conquer", "finish", "destroy", "complete"],
    transition: ["Seriously,", "Be honest,", "Look,", "Listen,", "Real talk:"],
};

const TEMPLATES = {
    dumb: [
        "You say you're {reason}, but you look like a {negative_adj} {negative_noun}. {transition} {reality_check}.",
        "Oh, '{reason}'? That is the most {negative_adj} excuse I've heard today.",
        "{transition} claiming you are {reason} while scrolling is {negative_adj}.",
        "Stop lying about {reason}. You are just being {negative_adj}. {reality_check}."
    ],
    neutral: [
        "I am skeptical about '{reason}'. It sounds {negative_adj}.",
        "You should be doing {alternative}. Don't get distracted.",
        "{transition} make sure '{reason}' isn't just a trap."
    ],
    valid: [
        "Accepted. Go {positive_verb} your {alternative}.",
        "You seem {positive_adj}. Don't lose that momentum.",
        "Fine. {positive_verb} the task. Don't let the feed trap you."
    ]
};

const LEXICON = {
    "work": 2, "job": 2, "study": 2, "research": 3, "project": 2, "code": 2, "debug": 2,
    "email": 1, "school": 2, "class": 2, "assignment": 2, "health": 2, "gym": 2, "read": 2,
    "bored": -3, "boring": -3, "tired": -1, "sleepy": -1, "whatever": -3, "idk": -4,
    "just": -1, "scroll": -2, "watch": -1, "funny": -1, "meme": -2, "kill": -2, "time": -1,
    "distract": -3, "procrastinate": -4, "lazy": -4, "doom": -3, "wait": -1
};

function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

function generateResponse(score, reason, alternative) {
    let category = 'neutral';
    if (score >= 3) category = 'valid';
    if (score < 0) category = 'dumb';

    let template = pick(TEMPLATES[category]);
    template = template.replace(/{reason}/g, reason);
    template = template.replace(/{alternative}/g, alternative);
    return template.replace(/{(\w+)}/g, (match, word) => VOCABULARY[word] ? pick(VOCABULARY[word]) : match);
}

function analyzeExcuse(reasonText, altText) {
    const combinedText = (reasonText + " " + altText).toLowerCase();
    const tokens = combinedText.split(/[\s,.!?]+/);
    let score = 0;
    tokens.forEach(word => { if (LEXICON[word]) score += LEXICON[word]; });
    
    if (altText.length > reasonText.length && score < 1) score -= 2;
    if (tokens.length < 3) score -= 1;

    const responseText = generateResponse(score, reasonText, altText);
    let category = 'neutral';
    if (score >= 3) category = 'valid';
    if (score < 0) category = 'dumb';

    return { category, aiResponse: responseText };
}

// --- UI & LOGIC ---

function updateTimerUI(timeLeft) {
    let timerDiv = document.getElementById('focus-timer-display');
    if (!timerDiv) {
        timerDiv = document.createElement('div');
        timerDiv.id = 'focus-timer-display';
        timerDiv.style.cssText = `
            position: fixed; top: 15px; right: 15px; 
            padding: 8px 12px;
            background-color: #000000; color: #ffffff;
            font-size: 14px; font-family: -apple-system, sans-serif;
            font-weight: 500; border-radius: 4px; z-index: 999998; pointer-events: none;
            opacity: 0.8; transition: background-color 0.3s;
        `;
        document.body.appendChild(timerDiv);
    }
    
    const cleanTime = Math.max(0, Math.floor(timeLeft));
    timerDiv.innerText = `${cleanTime}s remaining`;
    timerDiv.style.backgroundColor = cleanTime <= 5 ? '#d32f2f' : '#000000';
}

function saveLogInternal(reason, alternative, analysis) {
    const entry = {
        timestamp: new Date().toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'}),
        reason: reason,
        alternative: alternative,
        site: window.location.hostname,
        ai_verdict: analysis.category,
        ai_comment: analysis.aiResponse
    };

    chrome.storage.local.get({ [LOGS_KEY]: [] }, (result) => {
        const logs = result[LOGS_KEY];
        logs.push(entry);
        
        // IMPORTANT: RESET THE GLOBAL TIMER ONLY ON SUCCESSFUL LOG
        chrome.storage.local.set({ 
            [LOGS_KEY]: logs,
            'global_start_time': null 
        }, () => {
            unblockScreen();
        });
    });
}

function blockScreen() {
    if (overlayExists) return;

    chrome.storage.local.get({ [LOGS_KEY]: [] }, (result) => {
        const logs = result[LOGS_KEY];
        const recentLogs = logs.slice(-10).reverse(); 

        let historyHTML = '';
        let pastReminder = "Something productive"; 
        
        const validAlternatives = logs.filter(l => l.alternative && l.alternative.trim().length > 3);
        if (validAlternatives.length > 0) {
            pastReminder = validAlternatives[validAlternatives.length - 1].alternative;
        }

        if (recentLogs.length === 0) {
            historyHTML = '<div style="color: #555; font-style: italic;">No history yet.</div>';
        } else {
            recentLogs.forEach(log => {
                const color = log.ai_verdict === 'valid' ? '#4caf50' : (log.ai_verdict === 'dumb' ? '#f44336' : '#888');
                historyHTML += `
                    <div style="margin-bottom: 15px; border-bottom: 1px solid #222; padding-bottom: 10px;">
                        <div style="display:flex; justify-content:space-between; margin-bottom: 4px;">
                            <span style="font-size: 10px; color: #555; text-transform: uppercase;">${log.timestamp}</span>
                            <span style="font-size: 10px; color: ${color}; font-weight: bold; text-transform: uppercase;">${log.ai_verdict || 'NEUTRAL'}</span>
                        </div>
                        <div style="color: #e0e0e0; font-size: 14px; margin-bottom: 2px;">"${log.reason}"</div>
                         <div style="color: #777; font-size: 12px; margin-bottom: 6px;">(vs. ${log.alternative})</div>
                        <div style="color: ${color}; font-size: 12px; font-style: italic; opacity: 0.9;">› AI: ${log.ai_comment || '...'}</div>
                    </div>
                `;
            });
        }

        const overlay = document.createElement('div');
        overlay.id = "focus-overlay";
        overlay.style.cssText = `
            position: fixed; top: 0; left: 0; width: 100vw; height: 100vh;
            background-color: rgba(5, 5, 5, 0.98); 
            color: #e0e0e0; z-index: 999999;
            display: flex; justify-content: center; align-items: center;
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        `;

        overlay.innerHTML = `
            <div style="display: flex; width: 900px; max-width: 95vw; height: 550px; gap: 50px;">
                <div style="flex: 1; display: flex; flex-direction: column; justify-content: center;">
                    <h2 style="font-weight: 800; font-size: 32px; margin-bottom: 10px; color: #fff; letter-spacing: -0.5px;">Time limit reached.</h2>
                    
                    <div style="background: rgba(255,255,255,0.05); padding: 15px; border-left: 3px solid #ff9800; margin-bottom: 30px; border-radius: 0 4px 4px 0;">
                        <div style="font-size: 10px; color: #ff9800; text-transform: uppercase; font-weight:bold; margin-bottom: 4px;">REMINDER FROM YOUR PAST SELF</div>
                        <div style="font-size: 14px; color: #ddd; font-style: italic;">"I could be <strong>${pastReminder}</strong> right now."</div>
                    </div>
                    
                    <div style="margin-bottom: 25px;">
                        <label style="display:block; font-size: 11px; color: #666; margin-bottom: 8px; text-transform: uppercase; letter-spacing: 1px;">Why scroll more?</label>
                        <input type="text" id="reason-input" autocomplete="off" style="width: 100%; padding: 14px; background: #1a1a1a; border: 1px solid #333; color: white; border-radius: 4px; outline: none; font-size: 14px; transition: border 0.2s;">
                    </div>
                    
                    <div style="margin-bottom: 40px;">
                        <label style="display:block; font-size: 11px; color: #666; margin-bottom: 8px; text-transform: uppercase; letter-spacing: 1px;">Alternative Action</label>
                        <input type="text" id="alt-input" autocomplete="off" style="width: 100%; padding: 14px; background: #1a1a1a; border: 1px solid #333; color: white; border-radius: 4px; outline: none; font-size: 14px;">
                    </div>
                    
                    <button id="submit-btn" style="width: 100%; padding: 16px; background: #fff; color: #000; border: none; font-weight: 700; cursor: pointer; border-radius: 4px; letter-spacing: 0.5px;">LOG & CONTINUE</button>
                </div>

                <div style="flex: 0.8; border-left: 1px solid #222; padding-left: 40px; display: flex; flex-direction: column;">
                    <h3 style="font-size: 12px; color: #666; margin-bottom: 20px; text-transform: uppercase; letter-spacing: 1px;">Past Verdicts</h3>
                    <div style="overflow-y: auto; flex: 1; padding-right: 10px;">
                        ${historyHTML}
                    </div>
                </div>
            </div>
        `;

        document.body.appendChild(overlay);
        overlayExists = true;
        document.getElementById('reason-input').focus();

        document.getElementById('submit-btn').addEventListener('click', () => {
            const reason = document.getElementById('reason-input').value;
            const alternative = document.getElementById('alt-input').value;
            
            if(!reason.trim() || !alternative.trim()) {
                const btn = document.getElementById('submit-btn');
                btn.style.backgroundColor = '#d32f2f';
                setTimeout(() => btn.style.backgroundColor = '#fff', 300);
                return;
            }
            const analysis = analyzeExcuse(reason, alternative);
            saveLogInternal(reason, alternative, analysis);
        });
    });
}

function unblockScreen() {
    const overlay = document.getElementById("focus-overlay");
    if (overlay) {
        overlay.remove();
        overlayExists = false;
    }
}

// --- MAIN LOOP WITH GLOBAL STORAGE & COOLDOWN ---
setInterval(() => {
    const currentUrl = window.location.href;
    const isShorts = currentUrl.includes("youtube.com/shorts");
    const isReels = currentUrl.includes("instagram.com/reels");

    if (isShorts || isReels) {
        const now = Date.now();

        // Use Extension Storage (Global) instead of LocalStorage (Tab-Specific)
        chrome.storage.local.get(['global_start_time', 'last_active_time'], (result) => {
            let startTime = result.global_start_time;
            const lastActive = result.last_active_time || 0;

            // CHECK COOLDOWN: 
            // If user was away for more than RESET_COOLDOWN seconds, reset the timer.
            if (!startTime || (now - lastActive > RESET_COOLDOWN * 1000)) {
                startTime = now;
                chrome.storage.local.set({ global_start_time: startTime });
            }

            // Always update "Last Active" while scrolling
            chrome.storage.local.set({ last_active_time: now });

            const elapsedSeconds = (now - startTime) / 1000;
            const timeLeft = TIME_LIMIT - elapsedSeconds;

            updateTimerUI(timeLeft);

            if (timeLeft <= 0) {
                blockScreen();
            }
        });
    } else {
        // IMPORTANT: We do NOT clear the timer here.
        // We only hide the UI. The timer logic in storage remains intact.
        unblockScreen();
        const timerDiv = document.getElementById('focus-timer-display');
        if (timerDiv) timerDiv.style.display = 'none';
    }
}, 1000);