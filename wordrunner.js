(function() { const _dp = JSON.parse(localStorage.getItem('draftPunkData') || '{}'); const _ok = _dp.activeProjectId && _dp.projects && _dp.projects[_dp.activeProjectId] && _dp.projects[_dp.activeProjectId].active; if (!_ok) window.location.replace('index.html'); })();
console.log("Wordrunner Script Loading...");

let wrState = JSON.parse(localStorage.getItem('wordRunnerData')) || {
    sprintsWon: 0,
    rescued: []
};
// Migrate old format
if (!Array.isArray(wrState.rescued)) wrState.rescued = [];

let sprint = {
    active: false,
    duration: 0,
    remaining: 0,
    target: 0,
    isCustom: false,
    intervalId: null
};

let selectedTierIdx = null;
let selectedBuddy = null;

function wrSave() { localStorage.setItem('wordRunnerData', JSON.stringify(wrState)); }

function countWords(text) {
    if (window.DPWordCount) return window.DPWordCount.countWordsText(text);
    if (!text.trim()) return 0;
    return text.trim().split(/\s+/).length;
}

function formatTime(s) {
    return `${Math.floor(s / 60).toString().padStart(2, '0')}:${(s % 60).toString().padStart(2, '0')}`;
}


function countRescuedInTier(tier) {
    let count = 0;
    for (let i = tier.buddyRange[0]; i <= tier.buddyRange[1]; i++) {
        if (wrState.rescued.includes(`buddy${i}.png`)) count++;
    }
    return count;
}

function getRandomBuddyForTier(tier) {
    const available = [];
    for (let i = tier.buddyRange[0]; i <= tier.buddyRange[1]; i++) {
        const f = `buddy${i}.png`;
        if (!wrState.rescued.includes(f)) available.push(f);
    }
    if (available.length === 0) return null;
    return available[Math.floor(Math.random() * available.length)];
}

function updateBuddyProgress(words) {
    const pct = sprint.target > 0 ? Math.min(1, words / sprint.target) : 0;
    document.getElementById('wrCaptivityBar').style.width = Math.max(0, 100 - pct * 100) + '%';
    const grayscale = Math.round((1 - pct) * 100);
    const brightness = 0.4 + pct * 0.6;
    const glow = Math.round(pct * 20);
    document.getElementById('wrBuddySprite').style.filter =
        `grayscale(${grayscale}%) brightness(${brightness}) drop-shadow(0 0 ${glow}px var(--neon))`;
}

function renderTierGrid() {
    const grid = document.getElementById('tierGrid');
    grid.innerHTML = WR_TIERS.map((tier, i) => {
        const rescued = countRescuedInTier(tier);
        const total = tier.buddyRange[1] - tier.buddyRange[0] + 1;
        const complete = rescued === total;
        const selected = selectedTierIdx === i;
        return `<div class="tier-card${selected ? ' selected' : ''}${complete ? ' complete' : ''}" onclick="selectTier(${i})">
            <div class="tier-duration">${tier.duration}<span style="font-size:0.75rem;color:var(--text-dim);"> MIN</span></div>
            <div class="tier-label">${tier.label.toUpperCase()}</div>
            <div class="tier-rescued">${rescued}/${total}</div>
        </div>`;
    }).join('');
}

window.selectTier = function(idx) {
    if (sprint.active) return;
    selectedTierIdx = idx;
    const tier = WR_TIERS[idx];
    selectedBuddy = getRandomBuddyForTier(tier);

    const rescued = countRescuedInTier(tier);
    const total = tier.buddyRange[1] - tier.buddyRange[0] + 1;
    const allDone = rescued === total;

    document.getElementById('wrMissionName').innerText = tier.label.toUpperCase();
    document.getElementById('challengeDuration').innerText = tier.duration;
    document.getElementById('challengeTarget').innerText = tier.target.toLocaleString();
    document.getElementById('tierInfo').classList.remove('hidden');
    document.getElementById('tierBuddyStatus').innerText = allDone
        ? `ALL ${total} BUDDIES RESCUED FROM THIS TIER`
        : `${rescued} of ${total} buddies rescued`;

    if (selectedBuddy) {
        document.getElementById('wrBuddySprite').src = `buddies/${selectedBuddy}`;
    }
    document.getElementById('wrBuddySprite').style.filter = 'grayscale(100%) brightness(0.4)';
    document.getElementById('wrCaptivityBar').style.width = '100%';

    const btn = document.getElementById('startBtn');
    btn.disabled = false;
    btn.innerText = 'START SPRINT';

    renderTierGrid();
};

// ── Unsaved sprint text ───────────────────────────────────────────────────────
// Sprint words live only in the box on this page until they're added to
// WRITE, so the page guards them: starting a new sprint or leaving asks first.
let sprintSaved = false;

function sprintTextEl() { return document.getElementById('sprintText'); }
function sprintWords()  { return countWords(sprintTextEl().value); }
function hasUnsavedSprint() { return !sprintSaved && sprintTextEl().value.trim().length > 0; }

window.addEventListener('beforeunload', function(e) {
    if (sprint.active || hasUnsavedSprint()) { e.preventDefault(); e.returnValue = ''; }
});

// Buttons under the box: FINISH/ABANDON while a sprint runs; ADD TO WRITE and
// COPY TEXT once it has ended (whether won, missed or stopped).
function showAfterSprintButtons() {
    document.getElementById('abandonBtn').classList.add('hidden');
    document.getElementById('copyBtn').classList.remove('hidden');
    document.getElementById('addBtn').classList.toggle('hidden', sprintSaved || sprintWords() === 0);
}

window.startSprint = function() {
    if (hasUnsavedSprint()) {
        const n = sprintWords();
        if (!confirm(`Your last sprint (${n.toLocaleString()} word${n === 1 ? '' : 's'}) hasn't been added to WRITE.\n\nStart a new sprint and clear it?`)) return;
    }
    sprint.isCustom = document.getElementById('customToggle').checked;

    if (sprint.isCustom) {
        sprint.duration = parseInt(document.getElementById('durationSelect').value) * 60;
        sprint.target = parseInt(document.getElementById('customTarget').value) || 0;
        if (sprint.target <= 0) { alert('Please set a word target.'); return; }
    } else {
        if (selectedTierIdx === null) { alert('Please select a mission tier.'); return; }
        const tier = WR_TIERS[selectedTierIdx];
        sprint.duration = tier.duration * 60;
        sprint.target = tier.target;
    }

    sprint.remaining = sprint.duration;
    sprint.reached = false;
    sprint.active = true;
    sprintSaved = false;

    const box = sprintTextEl();
    box.value = '';
    box.readOnly = false;
    sprintPastedChars = 0;
    document.getElementById('sprintTargetDisplay').innerText = sprint.target.toLocaleString();
    document.getElementById('sprintWordCount').innerText = '0';
    document.getElementById('sprintBar').style.width = '0%';
    document.getElementById('timerDisplay').innerText = formatTime(sprint.remaining);
    document.getElementById('sprintSavedNote').classList.add('hidden');
    document.getElementById('sprintReachedNote').classList.add('hidden');

    updateBuddyProgress(0);

    document.getElementById('challengeSetup').classList.add('hidden');
    document.getElementById('sprintControls').classList.remove('hidden');
    document.getElementById('textareaSection').classList.remove('hidden');
    const stopBtn = document.getElementById('abandonBtn');
    stopBtn.innerText = 'ABANDON SPRINT';
    stopBtn.className = 'btn-secondary';
    stopBtn.classList.remove('hidden');
    document.getElementById('copyBtn').classList.add('hidden');
    document.getElementById('addBtn').classList.add('hidden');

    sprint.intervalId = setInterval(tick, 1000);
    box.focus();
};

function tick() {
    sprint.remaining--;
    document.getElementById('timerDisplay').innerText = formatTime(sprint.remaining);

    if (sprint.remaining <= 0) {
        clearInterval(sprint.intervalId);
        sprint.active = false;
        endSprint(sprint.reached || sprintWords() >= sprint.target);
    } else if (sprint.remaining <= 5) {
        if (window.SFX) SFX.tick();
    }
}

window.onSprintInput = function() {
    if (!sprint.active) return;
    const words = sprintWords();
    document.getElementById('sprintWordCount').innerText = words;
    document.getElementById('sprintBar').style.width = Math.min(100, (words / sprint.target) * 100) + '%';
    updateBuddyProgress(words);

    // Reaching the target no longer ends the sprint mid-sentence: the writer
    // can keep going to the end of the timer or finish now. Once reached,
    // the rescue is safe even if they later cut words.
    if (sprint.target > 0 && words >= sprint.target && !sprint.reached) {
        sprint.reached = true;
        document.getElementById('sprintReachedNote').classList.remove('hidden');
        const stopBtn = document.getElementById('abandonBtn');
        stopBtn.innerText = 'FINISH SPRINT';
        stopBtn.className = 'btn-primary';
        if (window.SFX && SFX.addWords) SFX.addWords();
    }
};

function endSprint(won) {
    const words = sprintWords();

    document.getElementById('sprintControls').classList.add('hidden');
    document.getElementById('challengeSetup').classList.remove('hidden');
    showAfterSprintButtons();

    if (won) {
        wrState.sprintsWon++;

        let rescuedBuddy = null;
        if (!sprint.isCustom && selectedBuddy) {
            rescuedBuddy = selectedBuddy;
            if (!wrState.rescued.includes(rescuedBuddy)) {
                wrState.rescued.push(rescuedBuddy);
            }
            // Add to Draft Punk project inventory
            const dpState = JSON.parse(localStorage.getItem('draftPunkData') || '{}');
            const _projId = dpState.activeProjectId;
            const _proj   = _projId && dpState.projects && dpState.projects[_projId];
            if (_proj && !_proj.inventory.includes(rescuedBuddy)) {
                _proj.inventory.push(rescuedBuddy);
                localStorage.setItem('draftPunkData', JSON.stringify(dpState));
            }
        }

        wrSave();
        updateWRUI();

        document.getElementById('wrWinTitle').innerText = sprint.isCustom ? 'SPRINT COMPLETE!' : 'BUDDY RESCUED!';
        document.getElementById('wrRescuedSprite').src = rescuedBuddy ? `buddies/${rescuedBuddy}` : '';
        document.getElementById('wrRescuedSprite').style.display = rescuedBuddy ? 'block' : 'none';
        document.getElementById('wrWinMessage').innerText = sprint.isCustom
            ? `${words.toLocaleString()} words written!`
            : rescuedBuddy
                ? `${words.toLocaleString()} words written.`
                : `${words.toLocaleString()} words written.\nAll buddies in this tier already rescued!`;
        document.getElementById('wrAddToWriteBtn').style.display = words > 0 ? '' : 'none';
        document.getElementById('wrWinOverlay').style.display = 'flex';
        if (window.SFX) SFX.sprintWon();

        const app = document.querySelector('.app');
        app.classList.remove('app-shake');
        void app.offsetWidth;
        app.classList.add('app-shake');
    } else {
        // Missed the target: lead with what was written, and keep the way
        // into WRITE open so those words still count.
        const short = Math.max(0, sprint.target - words);
        const close = sprint.target > 0 && words >= sprint.target * 0.8;
        document.getElementById('wrFailTitle').innerText = close ? 'SO CLOSE' : "TIME'S UP";
        document.getElementById('wrFailWords').innerText = words.toLocaleString();
        document.getElementById('wrFailWordsLabel').innerText = words === 1 ? 'word' : 'words';
        document.getElementById('wrFailMessage').innerText = sprint.isCustom
            ? `${short.toLocaleString()} short of your target.`
            : `${short.toLocaleString()} short of the rescue. Your buddy will wait for you.`;
        document.getElementById('wrFailAddBtn').style.display = words > 0 ? '' : 'none';
        document.getElementById('wrFailOverlay').style.display = 'flex';
        if (window.SFX) SFX.sprintFailed();
        updateWRUI();
    }

    // Pick a fresh buddy preview for next sprint
    if (!sprint.isCustom && selectedTierIdx !== null) {
        selectedBuddy = getRandomBuddyForTier(WR_TIERS[selectedTierIdx]);
        renderTierGrid();
    }
}

window.copySprintText = function() {
    const text = sprintTextEl().value;
    navigator.clipboard.writeText(text).then(() => {
        const btn = document.getElementById('copyBtn');
        const original = btn.innerText;
        btn.innerText = 'COPIED!';
        setTimeout(() => { btn.innerText = original; }, 2000);
    });
};

// While running: ABANDON (asks first) or, once the target is reached,
// FINISH (ends as a win straight away). Either way the words stay in the box.
window.stopSprint = function() {
    if (!sprint.active) return;
    if (sprint.reached) {
        clearInterval(sprint.intervalId);
        sprint.active = false;
        endSprint(true);
        return;
    }
    if (!confirm('Stop this sprint?\n\nYour words stay here, and you can still add them to WRITE.')) return;
    clearInterval(sprint.intervalId);
    sprint.active = false;
    document.getElementById('sprintControls').classList.add('hidden');
    document.getElementById('challengeSetup').classList.remove('hidden');
    showAfterSprintButtons();
    updateWRUI();
};

window.toggleCustom = function() {
    const isCustom = document.getElementById('customToggle').checked;
    document.getElementById('customSprintConfig').classList.toggle('hidden', !isCustom);
    document.getElementById('tierGridWrapper').classList.toggle('hidden', isCustom);
    document.getElementById('tierInfo').classList.toggle('hidden', isCustom || selectedTierIdx === null);

    const btn = document.getElementById('startBtn');
    if (isCustom) {
        btn.disabled = false;
        btn.innerText = 'START SPRINT';
        document.getElementById('wrMissionName').innerText = 'CUSTOM SPRINT';
        document.getElementById('wrBuddySprite').style.filter = 'grayscale(100%) brightness(0.4)';
    } else {
        if (selectedTierIdx === null) {
            btn.disabled = true;
            btn.innerText = 'SELECT A MISSION TO START';
        }
    }
};

window.closeWinOverlay  = function() { document.getElementById('wrWinOverlay').style.display  = 'none'; };
window.closeFailOverlay = function() { document.getElementById('wrFailOverlay').style.display = 'none'; };

// ── Add the sprint to WRITE ───────────────────────────────────────────────────
// Always ADDS a new chapter at the end of the open project; nothing already
// written is changed. The words then wait in WRITE like any new writing and
// reach the tracker (XP, streak, leaderboard) at the next SYNC AND SAVE.
//
// This device keeps one project's chapters at a time. If the copy here
// belongs to a different project, it is left untouched: the chapter goes to
// a small inbox (and to the cloud when signed in), and WRITE adds it to the
// right project the next time that project is opened.
const SPRINT_INBOX_KEY = 'dpSprintInbox';

window.addSprintToWrite = function() {
    if (sprintSaved) return;
    const text = sprintTextEl().value.trim();
    if (!text) return;

    const dpData = JSON.parse(localStorage.getItem('draftPunkData') || '{}');
    const projId = dpData.activeProjectId;
    if (!projId) { alert('Open a project first, then add your sprint to WRITE.'); return; }

    const now     = new Date();
    const dateStr = now.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }).toUpperCase();
    const htmlContent = text.split('\n').map(line => {
        const safe = line.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        return safe ? `<p>${safe}</p>` : '<p><br></p>';
    }).join('');

    const wc = countWords(text);
    const ch = {
        id:        'ch_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
        title:     'Sprint — ' + dateStr,
        wordCount: wc,
        content:   htmlContent,
        updatedAt: Date.now()
    };

    let raw = null;
    try { raw = JSON.parse(localStorage.getItem('writingData') || 'null'); } catch (e) { raw = null; }
    const hereIsThisProject = raw && raw.projectId === projId && Array.isArray(raw.chapters);
    const hereIsEmpty       = !raw || !Array.isArray(raw.chapters) || raw.chapters.length === 0;

    try {
        if (hereIsThisProject || hereIsEmpty) {
            const writingData = hereIsThisProject ? raw : { projectId: projId, chapters: [] };
            ch.order = writingData.chapters.length;
            writingData.chapters.push(ch);
            localStorage.setItem('writingData', JSON.stringify(writingData));
        } else {
            ch.order = 9999;   // WRITE renumbers it to the end when it adds it
            let inbox = [];
            try { inbox = JSON.parse(localStorage.getItem(SPRINT_INBOX_KEY) || '[]'); } catch (e) { inbox = []; }
            if (!Array.isArray(inbox)) inbox = [];
            inbox.push({ projectId: projId, chapter: ch, addedAt: Date.now() });
            localStorage.setItem(SPRINT_INBOX_KEY, JSON.stringify(inbox));
        }
    } catch (e) {
        // Storage full or blocked: keep the words in the box so nothing is lost
        console.error('Sprint not added to WRITE:', e);
        alert("Draft Punk couldn't save this sprint on this device. Your words are still in the box: use COPY TEXT to keep them safe.");
        return;
    }

    // Writing Record: sprint text was typed here, apart from anything pasted in
    if (window.DPEvidence) {
        try { window.DPEvidence.recordNewChapter(ch.id, projId, text.replace(/\n/g, ''), 'sprint', sprintPastedChars); }
        catch (e) { console.warn('Writing Record:', e); }
    }
    // Push to cloud immediately — writingData is not in DATA_KEYS so the normal
    // schedulePush path won't do it, and sign-out before visiting Write would lose it.
    if (window.pushWritingChapterToCloud) {
        window.pushWritingChapterToCloud({ ...ch, projectId: projId })
            .catch(e => console.warn('Sprint chapter cloud push failed:', e));
    }

    sprintSaved = true;
    sprintTextEl().readOnly = true;
    const msg = `${wc.toLocaleString()} words added to WRITE as "${ch.title}". Press SYNC AND SAVE there to add them to your tracker.`;
    document.getElementById('wrWinMessage').innerText = msg;
    document.getElementById('wrFailMessage').innerText = msg;
    document.getElementById('wrAddToWriteBtn').style.display = 'none';
    document.getElementById('wrFailAddBtn').style.display = 'none';
    const note = document.getElementById('sprintSavedNote');
    note.innerText = `✓ Added to WRITE as "${ch.title}".`;
    note.classList.remove('hidden');
    showAfterSprintButtons();
};

function updateWRUI() {
    if (window.updateSidebar) window.updateSidebar();

    if (!sprint.active) {
        document.getElementById('wrCaptivityBar').style.width = '100%';
        if (!selectedTierIdx !== null) {
            document.getElementById('wrBuddySprite').style.filter = 'grayscale(100%) brightness(0.4)';
        }
    }

    renderTierGrid();
}

window.onload = function() { updateWRUI(); };

// ── Writing Record: count text pasted into the sprint box ─────────────────────
let sprintPastedChars = 0;
document.addEventListener('paste', function(e) {
    if (!e.target || e.target.id !== 'sprintText') return;
    const t = (e.clipboardData || window.clipboardData).getData('text/plain') || '';
    sprintPastedChars += t.replace(/\n/g, '').length;
}, true);
