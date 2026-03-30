// ══════════════════════════════════════
//  SPAMSHIELD — script.js
//  Phase 1: Full UI with demo prediction
//  Phase 2: Replace demoPredict() with
//           fetch('/predict', {...}) API call
// ══════════════════════════════════════

// ── State ──
let uploadedFile     = null
let uploadType       = null
let totalChecked     = 0
let totalSpam        = 0
let totalSafe        = 0
let checkHistory     = []   // stores full chat sessions
let currentSession   = []
let isProcessing     = false
let activeHistoryIdx = null

// ── On load ──
window.onload = () => { updateStats() }

// ══════════════════════════════════════
//  UTILITY
// ══════════════════════════════════════

function $(id) { return document.getElementById(id) }

function autoResize(el) {
    el.style.height = 'auto'
    el.style.height = Math.min(el.scrollHeight, 200) + 'px'
}

function updateSendBtn() {
    const msg = $('msgInput').value.trim()
    $('sendBtn').disabled = (msg.length === 0 && !uploadedFile) || isProcessing
}

function fillExample(text) {
    $('msgInput').value = text
    autoResize($('msgInput'))
    updateSendBtn()
    $('msgInput').focus()
}

function handleKey(e) {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault()
        sendMessage()
    }
}

function scrollBottom() {
    const cw = $('chatWindow')
    setTimeout(() => { cw.scrollTop = cw.scrollHeight }, 50)
}

function escapeHtml(text) {
    const map = { '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;' }
    return text.replace(/[&<>"']/g, m => map[m])
}

function updateStats() {
    $('totalChecked').textContent = totalChecked
    $('totalSpam').textContent    = totalSpam
    $('totalSafe').textContent    = totalSafe
}

// ══════════════════════════════════════
//  NEW CHAT
// ══════════════════════════════════════

function newChat() {
    currentSession   = []
    activeHistoryIdx = null

    document.querySelectorAll('.history-item').forEach(i => i.classList.remove('active'))

    $('messages').innerHTML       = ''
    $('welcomeScreen').style.display = 'flex'
    $('msgInput').value           = ''
    autoResize($('msgInput'))
    removeFile()
    updateSendBtn()
}

// ══════════════════════════════════════
//  HISTORY — Save & Restore (like Claude!)
// ══════════════════════════════════════

function addHistory(text, verdict) {
    const empty = document.querySelector('.history-empty')
    if (empty) empty.remove()

    // Save full messages HTML snapshot
    const snapshot = $('messages').innerHTML
    const sessionIdx = checkHistory.length

    checkHistory.push({
        text      : text,
        verdict   : verdict,
        snapshot  : snapshot,
        time      : new Date().toLocaleTimeString('en-IN', { hour:'2-digit', minute:'2-digit' })
    })

    const item       = document.createElement('div')
    item.className   = 'history-item'
    item.dataset.idx = sessionIdx

    const dotClass  = verdict === 'spam' ? 'spam' : verdict === 'override' ? 'override' : 'genuine'
    const badgeText = verdict === 'spam' ? 'SPAM' : verdict === 'override' ? 'SAFE' : 'HAM'
    const shortText = text.length > 24 ? text.slice(0, 24) + '…' : text

    item.innerHTML = `
        <span class="history-dot ${dotClass}"></span>
        <span class="history-text">${shortText}</span>
        <span class="history-badge ${dotClass}">${badgeText}</span>
    `

    // ── Click → restore that full chat ──
    item.addEventListener('click', () => {
        restoreSession(sessionIdx, item)
    })

    $('historyList').insertBefore(item, $('historyList').firstChild)

    // Max 10 items in sidebar
    const allItems = $('historyList').querySelectorAll('.history-item')
    if (allItems.length > 10) allItems[allItems.length - 1].remove()

    // Highlight active
    document.querySelectorAll('.history-item').forEach(i => i.classList.remove('active'))
    item.classList.add('active')
    activeHistoryIdx = sessionIdx
}

function restoreSession(idx, itemEl) {
    const session = checkHistory[idx]
    if (!session) return

    // Highlight in sidebar
    document.querySelectorAll('.history-item').forEach(i => i.classList.remove('active'))
    itemEl.classList.add('active')
    activeHistoryIdx = idx

    // Restore chat
    $('welcomeScreen').style.display = 'none'
    $('messages').innerHTML = session.snapshot

    // Re-trigger confidence bar animations
    setTimeout(() => {
        $('messages').querySelectorAll('.conf-fill[data-width]').forEach(f => {
            f.style.width = f.dataset.width + '%'
        })
    }, 80)

    scrollBottom()
}

// ══════════════════════════════════════
//  FILE UPLOAD
// ══════════════════════════════════════

function handleUpload(event, type) {
    const file = event.target.files[0]
    if (!file) return

    uploadedFile = file
    uploadType   = type

    $('uploadBar').style.display = 'flex'
    $('upbarName').textContent   = file.name
    $('upbarSize').textContent   = (file.size / 1024).toFixed(1) + ' KB'

    const thumbEl = $('upbarThumb')
    if (type === 'image') {
        const reader = new FileReader()
        reader.onload = ev => { thumbEl.innerHTML = `<img src="${ev.target.result}" alt="preview">` }
        reader.readAsDataURL(file)
    } else {
        thumbEl.innerHTML = '📄'
    }

    updateSendBtn()
}

function removeFile() {
    uploadedFile = null
    uploadType   = null
    $('uploadBar').style.display = 'none'
    $('upbarThumb').innerHTML    = '📄'
    $('imgUpload').value         = ''
    $('docUpload').value         = ''
    updateSendBtn()
}

// ══════════════════════════════════════
//  SEND MESSAGE
// ══════════════════════════════════════

async function sendMessage() {
    const text = $('msgInput').value.trim()
    if ((!text && !uploadedFile) || isProcessing) return

    isProcessing = true
    updateSendBtn()

    // Hide welcome on first message
    $('welcomeScreen').style.display = 'none'

    const msgText = text || (uploadedFile ? uploadedFile.name : '')

    // Show user message
    appendUserMessage(text, uploadedFile, uploadType)

    // Clear input
    $('msgInput').value = ''
    autoResize($('msgInput'))
    removeFile()

    // Show typing
    const typingEl = showTyping()

    // Get prediction
    const result = await demoPredict(text || 'image upload spam prize win free click', uploadedFile)

    // Remove typing, show result
    typingEl.remove()
    appendAIResult(result)

    // Update stats + history
    totalChecked++
    if (result.layer === 'SAFETY_OVERRIDE' || result.verdict === 0) totalSafe++
    else totalSpam++

    const histVerdict = result.layer === 'SAFETY_OVERRIDE' ? 'override' : result.verdict === 1 ? 'spam' : 'genuine'
    addHistory(msgText, histVerdict)
    updateStats()

    isProcessing = false
    updateSendBtn()
}

// ══════════════════════════════════════
//  RENDER USER BUBBLE
// ══════════════════════════════════════

function appendUserMessage(text, file, type) {
    const msgs = $('messages')
    const div  = document.createElement('div')
    div.className = 'msg-user'

    if (file) {
        let fileHTML = ''
        if (type === 'image') {
            const url = URL.createObjectURL(file)
            fileHTML  = `<img class="user-file-thumb" src="${url}" alt="screenshot">`
        } else {
            fileHTML = `<div class="user-doc-icon">📄</div>`
        }
        div.innerHTML = `
            <div class="msg-user-bubble with-file">
                ${fileHTML}
                <div>
                    <div style="font-size:12px;opacity:0.7;margin-bottom:4px;">${file.name}</div>
                    ${text ? `<div>${escapeHtml(text)}</div>` : '<div style="opacity:0.7;font-size:13px;">Analyzing this file...</div>'}
                </div>
            </div>`
    } else {
        div.innerHTML = `<div class="msg-user-bubble">${escapeHtml(text)}</div>`
    }

    msgs.appendChild(div)
    scrollBottom()
}

// ══════════════════════════════════════
//  RENDER AI RESULT CARD
// ══════════════════════════════════════

function appendAIResult(result) {
    const msgs = $('messages')
    const div  = document.createElement('div')
    div.className = 'msg-ai'

    const { verdict, confidence, layer, triggers, extracted } = result

    let type, icon, verdictText, subText, badgeText
    if (layer === 'SAFETY_OVERRIDE') {
        type = 'override'; icon = '🔒'; verdictText = 'GENUINE'
        subText = 'Safety override — this is a protected message'
        badgeText = '🔒 Protected'
    } else if (verdict === 1) {
        type = 'spam'; icon = '🚨'; verdictText = 'SPAM'
        subText = 'Do not click links or call numbers in this message'
        badgeText = '🚨 SPAM'
    } else {
        type = 'genuine'; icon = '✅'; verdictText = 'GENUINE'
        subText = 'This message appears safe and legitimate'
        badgeText = '✅ GENUINE'
    }

    const confPct   = type === 'genuine'
        ? (100 - confidence).toFixed(1) + '% safe'
        : confidence.toFixed(1) + '%'
    const confWidth = type === 'override' ? 100 : type === 'spam' ? confidence : (100 - confidence)

    let trigHTML = ''
    if (triggers && triggers.length > 0) {
        trigHTML = `
            <div class="insights-section">
                <div class="insights-title">Trigger Words Detected</div>
                <div class="trigger-chips">
                    ${triggers.map(t => `
                        <div class="trig ${t.type === 'spam' ? 'spam' : 'genuine'}">
                            <span class="trig-dot ${t.type === 'spam' ? 'spam' : 'genuine'}"></span>
                            ${t.word}
                        </div>`).join('')}
                </div>
            </div>`
    }

    let extractHTML = ''
    if (extracted) {
        extractHTML = `
            <div class="extracted-section">
                <div class="extracted-lbl">Text Extracted from Image</div>
                <div class="extracted-txt">${escapeHtml(extracted)}</div>
            </div>`
    }

    let overrideHTML = ''
    if (layer === 'SAFETY_OVERRIDE') {
        overrideHTML = `
            <div class="override-notice">
                <strong>Safety Override Activated</strong> — This message matches a critical pattern (OTP / Bank alert / Appointment). The ML model is bypassed and this message is hardcoded as <strong>genuine</strong>.
            </div>`
    }

    const wordCount = result.wordCount || '—'
    const charCount = result.charCount || '—'
    const hasUrl    = result.hasUrl ? 'Yes ⚠️' : 'No ✅'

    // Store confWidth in data attribute so history restore can re-animate
    div.innerHTML = `
        <div class="msg-ai-card">
            ${extractHTML}
            <div class="verdict-row">
                <div class="verdict-left">
                    <div class="verdict-icon">${icon}</div>
                    <div class="verdict-text ${type}">${verdictText}</div>
                    <div class="verdict-sub">${subText}</div>
                </div>
                <div class="verdict-badge ${type}">${badgeText}</div>
            </div>
            <div class="conf-section">
                <div class="conf-top">
                    <div class="conf-label">Confidence</div>
                    <div class="conf-value ${type}">${confPct}</div>
                </div>
                <div class="conf-track">
                    <div class="conf-fill ${type}" data-width="${confWidth}" style="width:0%"></div>
                </div>
            </div>
            ${overrideHTML}
            <div class="insights-section">
                <div class="insights-title">Message Insights</div>
                <div class="insights-grid">
                    <div class="insight-card">
                        <div class="insight-val">${wordCount}</div>
                        <div class="insight-lbl">Words</div>
                    </div>
                    <div class="insight-card">
                        <div class="insight-val">${charCount}</div>
                        <div class="insight-lbl">Characters</div>
                    </div>
                    <div class="insight-card">
                        <div class="insight-val">${hasUrl}</div>
                        <div class="insight-lbl">URL Found</div>
                    </div>
                </div>
            </div>
            ${trigHTML}
        </div>`

    msgs.appendChild(div)
    scrollBottom()

    // Animate confidence bar
    setTimeout(() => {
        div.querySelectorAll('.conf-fill').forEach(f => {
            f.style.width = f.dataset.width + '%'
        })
    }, 100)
}

// ══════════════════════════════════════
//  TYPING INDICATOR
// ══════════════════════════════════════

function showTyping() {
    const msgs = $('messages')
    const div  = document.createElement('div')
    div.className = 'msg-ai'
    div.innerHTML = `
        <div class="typing-indicator">
            <div class="typing-dot"></div>
            <div class="typing-dot"></div>
            <div class="typing-dot"></div>
        </div>`
    msgs.appendChild(div)
    scrollBottom()
    return div
}

// ══════════════════════════════════════
//  DEMO PREDICTION (Phase 1)
//  Phase 2 → replace with real API:
//
//  async function realPredict(msg, file) {
//      const fd = new FormData()
//      if (msg)  fd.append('message', msg)
//      if (file) fd.append('file', file)
//      const res = await fetch('/predict', { method:'POST', body:fd })
//      return await res.json()
//  }
// ══════════════════════════════════════

async function demoPredict(message, file) {
    await new Promise(r => setTimeout(r, file ? 1400 : 900))

    const msg = message.toLowerCase()

    const safePatterns = [
        /\botp\b/, /\bone.?time\b/, /\bcredited\b/, /\bdebited\b/,
        /\btransaction\b/, /\bpnr\b/, /\birctc\b/, /\baadhaar\b/,
        /\binterview\b.{0,30}(confirm|tomorrow|schedule)/,
        /\bsalary\b.{0,20}credited/, /\bappointment\b/,
        /\bjoining\b/, /\bblood.{0,10}(report|test)/,
        /\border\b.{0,20}(shipped|delivered)/,
        /\bdelivery\b.{0,20}(eta|arriving)/,
        /\brecharge\b.{0,15}successful/,
        /\belectricity\b.{0,20}bill/,
        /\bflight\b.{0,20}departs/,
        /\badmit card\b/,
    ]

    for (const p of safePatterns) {
        if (p.test(msg)) return {
            verdict:0, confidence:2, layer:'SAFETY_OVERRIDE', triggers:[],
            wordCount: message.split(' ').length, charCount: message.length, hasUrl: false,
            extracted: file ? '[Text read from uploaded image — OCR coming in Phase 3]' : null
        }
    }

    const spamWords = ['free','won','winner','prize','lucky','lottery',
        'congratulations','claim','click','urgent','immediately','limited',
        'offer','earn','guaranteed','lakh','crore','selected','reward',
        'gift','suspended','blocked','verify','casino','invest','profit',
        'download','install','apply','scheme','bumper','cash','register']

    const hamWords = ['meeting','lunch','tomorrow','class','exam','project',
        'notes','bro','hey','ok','sure','thanks','please','home','family',
        'mom','dad','college','office','work','today','dinner','friend']

    let spamScore = 0, hamScore = 0
    const triggers = []

    spamWords.forEach(w => { if (msg.includes(w)) { spamScore++; triggers.push({word:w, type:'spam'}) }})
    hamWords.forEach(w  => { if (msg.includes(w)) { hamScore++;  triggers.push({word:w, type:'ham'})  }})

    const excl   = (message.match(/!/g) || []).length
    const hasUrl = /http|www|bit\.ly/.test(msg)
    const caps   = (message.match(/[A-Z]/g) || []).length / Math.max(message.length, 1)

    spamScore += excl * 0.6
    if (hasUrl)      { spamScore += 3; triggers.push({word:'link detected', type:'spam'}) }
    if (caps > 0.35) { spamScore += 2; triggers.push({word:'all caps', type:'spam'}) }

    triggers.sort((a,b) => (b.type==='spam'?1:0) - (a.type==='spam'?1:0))

    const isSpam = spamScore > hamScore && spamScore >= 2
    const conf   = isSpam ? Math.min(97, 62 + spamScore*4) : Math.min(94, 58 + hamScore*5)

    return {
        verdict   : isSpam ? 1 : 0,
        confidence: conf,
        layer     : 'ML_MODEL',
        triggers  : triggers.slice(0, 6),
        wordCount : message.split(/\s+/).filter(Boolean).length,
        charCount : message.length,
        hasUrl    : hasUrl,
        extracted : file ? '[Text read from uploaded image — OCR coming in Phase 3]' : null
    }
}