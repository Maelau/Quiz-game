const http = require('http');
const url = require('url');
const fs = require('fs');
const path = require('path');

// ============================================
// ⭐ ÉTAT DU JEU
// ============================================
let gameState = {
    currentQuestion: "En attente de la première question...",
    currentQuestionType: "texte",
    currentQuestionOptions: [],
    currentCorrectAnswer: null,
    currentQuestionImage: null,
    buzzedPlayer: null,
    players: {},
    teams: {},
    answers: {},
    buzzerActive: false,
    timerActive: false,
    timeLeft: 60,
    timerDuration: 60,
    questionNumber: 1,
    questionStatus: {},
    tournamentMode: false,
    tournamentRound: 1,
    tournamentPlayers: [],
    tournamentMatches: [],
    tournamentWinners: [],
    theme: 'clair',
    accentColor: '#3498db',
    badges: {
        'eclair': { name: '⚡ Éclair', description: '5 buzzs en premier', icon: '⚡', unlocked: [] },
        'sage': { name: '🧠 Sage', description: '10 bonnes réponses', icon: '🧠', unlocked: [] },
        'expert': { name: '🎯 Expert', description: '100% de réussite sur 5 questions', icon: '🎯', unlocked: [] },
        'perseverant': { name: '🦾 Persévérant', description: 'Participer à 10 questions', icon: '🦾', unlocked: [] },
        'equipe': { name: '👥 Esprit d\'équipe', description: 'Son équipe gagne un tournoi', icon: '👥', unlocked: [] },
        'champion': { name: '🏆 Champion', description: 'Gagner un tournoi', icon: '🏆', unlocked: [] }
    },
    questionHistory: [],
    playerStats: {},
    uploadedImages: {}
};

// ============================================
// ⭐ BANQUE DE QUESTIONS PREMIUM AVEC IMAGES
// ============================================
let questionBank = {
    "Informatique": [
        { 
            id: "info1",
            question: "Que signifie CPU ?", 
            options: ["Central Processing Unit", "Computer Personal Unit", "Central Program Utility", "Core Processing Unit"],
            correct: 0,
            type: "qcm",
            points: 10,
            difficulte: "facile",
            image: null
        },
        { 
            id: "info2",
            question: "La RAM est une mémoire volatile ?", 
            options: ["Vrai", "Faux"],
            correct: 0,
            type: "vrai-faux",
            points: 5,
            difficulte: "facile",
            image: null
        },
        { 
            id: "info3",
            question: "Qu'est-ce qu'un SSD ?", 
            reponse: "Solid State Drive",
            type: "texte",
            points: 15,
            difficulte: "moyen",
            image: null
        }
    ],
    "Réseaux": [
        { 
            id: "res1",
            question: "Que signifie IP ?", 
            options: ["Internet Protocol", "Internal Program", "Interface Port", "Internet Provider"],
            correct: 0,
            type: "qcm",
            points: 10,
            difficulte: "facile",
            image: null
        },
        { 
            id: "res2",
            question: "Le HTTP est plus sécurisé que le HTTPS ?", 
            options: ["Vrai", "Faux"],
            correct: 1,
            type: "vrai-faux",
            points: 10,
            difficulte: "moyen",
            image: null
        }
    ],
    "Sécurité": [
        { 
            id: "sec1",
            question: "Qu'est-ce qu'un phishing ?", 
            reponse: "hameçonnage",
            type: "texte",
            points: 20,
            difficulte: "difficile",
            image: null
        }
    ],
    "Bureautique": [],
    "Programmation": [],
    "Personnalisées": []
};

let categories = Object.keys(questionBank);
let globalTimer = null;
let timerDuration = 60;

// ============================================
// ⭐ FONCTIONS DE GESTION DU TIMER
// ============================================
function startTimer() {
    if (globalTimer) clearInterval(globalTimer);
    
    globalTimer = setInterval(() => {
        if (gameState.timerActive && gameState.timeLeft > 0) {
            gameState.timeLeft--;
            
            if (gameState.timeLeft === 0) {
                gameState.buzzerActive = false;
                gameState.timerActive = false;
                console.log("⏰ Temps de réponse écoulé");
            }
        }
    }, 1000);
}

function resetGameForNewQuestion() {
    gameState.buzzedPlayer = null;
    gameState.answers = {};
    gameState.buzzerActive = true;
    gameState.timerActive = false;
    gameState.timeLeft = timerDuration;
    gameState.questionNumber++;
    gameState.questionStatus = {};
    gameState.currentQuestionImage = null;
    
    if (globalTimer) clearInterval(globalTimer);
    console.log("🔄 Nouvelle question prête (timer:", timerDuration, "s)");
}

resetGameForNewQuestion();

// ============================================
// ⭐ FONCTIONS DE GESTION DES BADGES
// ============================================
function checkAndAwardBadges(playerName) {
    let player = gameState.players[playerName];
    if (!player) return;
    
    if (!gameState.playerStats[playerName]) {
        gameState.playerStats[playerName] = {
            buzzCount: 0,
            firstBuzzCount: 0,
            correctAnswers: 0,
            totalAnswers: 0,
            questionsParticipated: 0
        };
    }
    
    let stats = gameState.playerStats[playerName];
    
    if (stats.firstBuzzCount >= 5 && !gameState.badges.eclair.unlocked.includes(playerName)) {
        gameState.badges.eclair.unlocked.push(playerName);
        console.log(`⚡ Badge Éclair débloqué pour ${playerName}`);
    }
    
    if (stats.correctAnswers >= 10 && !gameState.badges.sage.unlocked.includes(playerName)) {
        gameState.badges.sage.unlocked.push(playerName);
        console.log(`🧠 Badge Sage débloqué pour ${playerName}`);
    }
    
    if (stats.totalAnswers >= 5 && stats.correctAnswers === stats.totalAnswers && 
        !gameState.badges.expert.unlocked.includes(playerName)) {
        gameState.badges.expert.unlocked.push(playerName);
        console.log(`🎯 Badge Expert débloqué pour ${playerName}`);
    }
    
    if (stats.questionsParticipated >= 10 && !gameState.badges.perseverant.unlocked.includes(playerName)) {
        gameState.badges.perseverant.unlocked.push(playerName);
        console.log(`🦾 Badge Persévérant débloqué pour ${playerName}`);
    }
}

// ============================================
// ⭐ FONCTIONS DE GESTION DU TOURNOI
// ============================================
function startTournament() {
    if (!gameState.tournamentMode) {
        gameState.tournamentMode = true;
        gameState.tournamentRound = 1;
        gameState.tournamentPlayers = [];
        gameState.tournamentMatches = [];
        gameState.tournamentWinners = [];
        
        for (let player in gameState.players) {
            gameState.tournamentPlayers.push(player);
        }
        
        for (let i = gameState.tournamentPlayers.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [gameState.tournamentPlayers[i], gameState.tournamentPlayers[j]] = 
            [gameState.tournamentPlayers[j], gameState.tournamentPlayers[i]];
        }
        
        for (let i = 0; i < gameState.tournamentPlayers.length; i += 2) {
            if (i + 1 < gameState.tournamentPlayers.length) {
                gameState.tournamentMatches.push({
                    player1: gameState.tournamentPlayers[i],
                    player2: gameState.tournamentPlayers[i + 1],
                    winner: null,
                    scores: { p1: 0, p2: 0 }
                });
            } else {
                gameState.tournamentMatches.push({
                    player1: gameState.tournamentPlayers[i],
                    player2: null,
                    winner: gameState.tournamentPlayers[i],
                    scores: { p1: 0, p2: 0 }
                });
            }
        }
        
        console.log("🏆 Mode tournoi activé !");
        return true;
    }
    return false;
}

function endTournament() {
    gameState.tournamentMode = false;
    gameState.tournamentRound = 1;
    gameState.tournamentPlayers = [];
    gameState.tournamentMatches = [];
    gameState.tournamentWinners = [];
    console.log("🏆 Mode tournoi désactivé");
}

function processTournamentMatch(matchIndex, winner) {
    if (!gameState.tournamentMode) return false;
    
    let match = gameState.tournamentMatches[matchIndex];
    if (!match || match.winner) return false;
    
    match.winner = winner;
    gameState.tournamentWinners.push(winner);
    
    if (!gameState.badges.champion.unlocked.includes(winner)) {
        gameState.badges.champion.unlocked.push(winner);
        console.log(`🏆 Badge Champion débloqué pour ${winner}`);
    }
    
    if (gameState.players[winner] && gameState.players[winner].team) {
        let team = gameState.players[winner].team;
        for (let member in gameState.players) {
            if (gameState.players[member].team === team && 
                !gameState.badges.equipe.unlocked.includes(member)) {
                gameState.badges.equipe.unlocked.push(member);
                console.log(`👥 Badge Esprit d'équipe débloqué pour ${member}`);
            }
        }
    }
    
    let allMatchesFinished = true;
    for (let i = 0; i < gameState.tournamentMatches.length; i++) {
        if (!gameState.tournamentMatches[i].winner) {
            allMatchesFinished = false;
            break;
        }
    }
    
    if (allMatchesFinished) {
        console.log("🏆 Tournoi terminé ! Vainqueur:", winner);
    }
    
    return true;
}

// ============================================
// ⭐ SERVEUR HTTP
// ============================================
const server = http.createServer((req, res) => {
    const parsedUrl = url.parse(req.url, true);
    const pathname = parsedUrl.pathname;

    // ========================================
    // PAGE D'ACCUEIL
    // ========================================
    if (pathname === '/' || pathname === '/index.html') {
        res.writeHead(200, {'Content-Type': 'text/html; charset=utf-8'});
        res.end(`<!DOCTYPE html>
<html>
<head>
    <title>Quiz Ultra Premium</title>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <style id="theme-style">
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body {
            font-family: 'Segoe UI', Arial, sans-serif;
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            min-height: 100vh;
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 20px;
            transition: background 0.3s ease;
        }
        body.night-mode {
            background: linear-gradient(135deg, #2c3e50 0%, #1a2634 100%);
        }
        .container { max-width: 800px; width: 100%; text-align: center; }
        .card {
            background: rgba(255, 255, 255, 0.95);
            padding: 40px;
            border-radius: 20px;
            box-shadow: 0 20px 40px rgba(0,0,0,0.2);
            margin-bottom: 30px;
            backdrop-filter: blur(10px);
            transition: all 0.3s ease;
        }
        body.night-mode .card {
            background: rgba(44, 62, 80, 0.95);
            color: #ecf0f1;
        }
        h1 {
            color: #2c3e50;
            font-size: 2.8em;
            margin-bottom: 10px;
            background: linear-gradient(135deg, #667eea, #764ba2);
            -webkit-background-clip: text;
            -webkit-text-fill-color: transparent;
            transition: all 0.3s ease;
        }
        body.night-mode h1 {
            background: linear-gradient(135deg, #f1c40f, #e67e22);
            -webkit-background-clip: text;
            -webkit-text-fill-color: transparent;
        }
        .subtitle {
            color: #7f8c8d;
            font-size: 1.2em;
            margin-bottom: 40px;
        }
        body.night-mode .subtitle {
            color: #bdc3c7;
        }
        .role-selection {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
            gap: 30px;
            margin-top: 40px;
        }
        .role-card {
            background: white;
            padding: 40px 30px;
            border-radius: 15px;
            cursor: pointer;
            transition: all 0.3s ease;
            border: 3px solid transparent;
            box-shadow: 0 10px 20px rgba(0,0,0,0.1);
        }
        body.night-mode .role-card {
            background: #34495e;
            color: #ecf0f1;
        }
        .role-card:hover {
            transform: translateY(-10px);
            border-color: #3498db;
            box-shadow: 0 15px 30px rgba(0,0,0,0.15);
        }
        .role-icon { font-size: 60px; margin-bottom: 20px; display: block; }
        .role-title {
            font-size: 1.8em;
            color: #2c3e50;
            margin-bottom: 15px;
            font-weight: bold;
        }
        body.night-mode .role-title {
            color: #ecf0f1;
        }
        .role-desc {
            color: #7f8c8d;
            line-height: 1.6;
            margin-bottom: 25px;
        }
        body.night-mode .role-desc {
            color: #bdc3c7;
        }
        .btn {
            display: inline-block;
            padding: 15px 40px;
            background: linear-gradient(135deg, #3498db, #2980b9);
            color: white;
            text-decoration: none;
            border-radius: 50px;
            font-weight: bold;
            font-size: 1.1em;
            transition: all 0.3s ease;
            border: none;
            cursor: pointer;
        }
        .btn:hover {
            transform: scale(1.05);
            box-shadow: 0 10px 20px rgba(52, 152, 219, 0.3);
        }
        .trainer-btn { background: linear-gradient(135deg, #e74c3c, #c0392b); }
        .student-btn { background: linear-gradient(135deg, #2ecc71, #27ae60); }
        .instructions {
            background: rgba(52, 152, 219, 0.1);
            padding: 25px;
            border-radius: 15px;
            margin-top: 40px;
            text-align: left;
        }
        body.night-mode .instructions {
            background: rgba(241, 196, 15, 0.1);
        }
        .instructions h3 { color: #2c3e50; margin-bottom: 15px; }
        body.night-mode .instructions h3 { color: #f1c40f; }
        .instructions ul { padding-left: 20px; }
        .instructions li {
            margin-bottom: 10px;
            color: #5d6d7e;
        }
        body.night-mode .instructions li { color: #bdc3c7; }
        @media (max-width: 768px) {
            .card { padding: 30px 20px; }
            h1 { font-size: 2.2em; }
            .role-selection { grid-template-columns: 1fr; }
        }
        .premium-badge {
            display: inline-block;
            background: linear-gradient(135deg, #f1c40f, #e67e22);
            color: white;
            padding: 5px 15px;
            border-radius: 50px;
            font-weight: bold;
            margin-top: 20px;
            font-size: 1.2em;
        }
        .theme-selector {
            position: fixed;
            top: 20px;
            right: 20px;
            background: white;
            padding: 15px;
            border-radius: 50px;
            box-shadow: 0 5px 15px rgba(0,0,0,0.2);
            display: flex;
            gap: 10px;
            z-index: 1000;
        }
        body.night-mode .theme-selector {
            background: #34495e;
        }
        .theme-btn {
            width: 40px;
            height: 40px;
            border-radius: 50%;
            border: 2px solid transparent;
            cursor: pointer;
            transition: all 0.3s;
        }
        .theme-btn:hover {
            transform: scale(1.1);
        }
        .theme-btn.selected {
            border-color: #f1c40f;
            transform: scale(1.1);
        }
        .theme-btn.clair { background: #f1c40f; }
        .theme-btn.nuit { background: #2c3e50; }
        .theme-btn.bleu { background: #3498db; }
        .theme-btn.vert { background: #2ecc71; }
        .theme-btn.violet { background: #9b59b6; }
        .theme-btn.rouge { background: #e74c3c; }
    </style>
</head>
<body>
    <div class="theme-selector">
        <div class="theme-btn clair" onclick="setTheme('clair', '#f1c40f')" title="Mode clair"></div>
        <div class="theme-btn nuit" onclick="setTheme('nuit', '#2c3e50')" title="Mode nuit"></div>
        <div class="theme-btn bleu" onclick="setAccent('bleu', '#3498db')" title="Accent bleu"></div>
        <div class="theme-btn vert" onclick="setAccent('vert', '#2ecc71')" title="Accent vert"></div>
        <div class="theme-btn violet" onclick="setAccent('violet', '#9b59b6')" title="Accent violet"></div>
        <div class="theme-btn rouge" onclick="setAccent('rouge', '#e74c3c')" title="Accent rouge"></div>
    </div>

    <div class="container">
        <div class="card">
            <h1>🎓 QUIZ ULTRA PREMIUM</h1>
            <p class="subtitle">Plateforme d'apprentissage ultime</p>
            <div class="premium-badge">⭐ NOUVEAU : THÈMES & IMAGES ⭐</div>

            <div class="role-selection">
                <div class="role-card" onclick="window.location.href='/trainer'">
                    <span class="role-icon">👨‍🏫</span>
                    <div class="role-title">FORMATEUR</div>
                    <div class="role-desc">
                        Posez des questions avec images, gérez les équipes,
                        lancez des tournois et personnalisez les thèmes.
                    </div>
                    <a href="/trainer" class="btn trainer-btn">ACCÉDER AU PANEL</a>
                </div>

                <div class="role-card" onclick="window.location.href='/student'">
                    <span class="role-icon">👨‍🎓</span>
                    <div class="role-title">APPRENANT</div>
                    <div class="role-desc">
                        Gagnez des badges, participez aux tournois,
                        suivez votre progression en mode nuit/clair.
                    </div>
                    <a href="/student" class="btn student-btn">REJOINDRE LE QUIZ</a>
                </div>
            </div>

            <div class="instructions">
                <h3>📋 Fonctionnalités Ultra Premium + :</h3>
                <ul>
                    <li><strong>🎨 Thèmes personnalisables</strong> : Mode clair/nuit + 5 couleurs d'accent</li>
                    <li><strong>🌙 Mode nuit automatique</strong> : S'active selon l'heure (19h-7h)</li>
                    <li><strong>🖼️ Questions avec images</strong> : Ajoutez des images aux questions</li>
                    <li><strong>🏅 Badges</strong> : Éclair, Sage, Expert, Persévérant, Champion</li>
                    <li><strong>📊 Graphiques</strong> : Progression individuelle, heatmap des réponses</li>
                    <li><strong>🏆 Tournoi</strong> : Mode compétitif avec élimination directe</li>
                </ul>
            </div>
        </div>
        <div style="color: white; margin-top: 20px; opacity: 0.8;">
            IP du serveur : 192.168.68.107:3000
        </div>
    </div>
    <script>
        function setTheme(mode, color) {
            if (mode === 'nuit') {
                document.body.classList.add('night-mode');
            } else {
                document.body.classList.remove('night-mode');
            }
            
            let btns = document.querySelectorAll('.theme-btn');
            for (let i = 0; i < btns.length; i++) {
                btns[i].classList.remove('selected');
            }
            event.target.classList.add('selected');
            
            fetch('/api/set-theme', {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({ theme: mode, accent: color })
            });
        }

        function setAccent(colorName, color) {
            document.documentElement.style.setProperty('--accent-color', color);
            let btns = document.querySelectorAll('.theme-btn');
            for (let i = 0; i < btns.length; i++) {
                btns[i].classList.remove('selected');
            }
            event.target.classList.add('selected');
            
            fetch('/api/set-theme', {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({ accent: colorName, color: color })
            });
        }

        // Mode nuit automatique (19h - 7h)
        let hour = new Date().getHours();
        if (hour >= 19 || hour < 7) {
            document.body.classList.add('night-mode');
        }

        if (/Mobi|Android/i.test(navigator.userAgent)) {
            document.body.style.padding = "10px";
        }
    </script>
</body>
</html>`);
    }

    // ========================================
    // PAGE APPRENANT AVEC THÈMES ET IMAGES
    // ========================================
    else if (pathname === '/student') {
        res.writeHead(200, {'Content-Type': 'text/html; charset=utf-8'});
        res.end(`<!DOCTYPE html>
<html>
<head>
    <title>Apprenant - Quiz Ultra</title>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <style id="theme-style">
        * { margin: 0; padding: 0; box-sizing: border-box; }
        :root {
            --accent-color: #3498db;
            --bg-gradient: linear-gradient(135deg, #2ecc71 0%, #27ae60 100%);
            --card-bg: rgba(255, 255, 255, 0.95);
            --text-color: #2c3e50;
            --text-secondary: #7f8c8d;
        }
        body {
            font-family: 'Segoe UI', Arial, sans-serif;
            background: var(--bg-gradient);
            min-height: 100vh;
            padding: 20px;
            transition: all 0.3s ease;
        }
        body.night-mode {
            --bg-gradient: linear-gradient(135deg, #2c3e50 0%, #1a2634 100%);
            --card-bg: rgba(44, 62, 80, 0.95);
            --text-color: #ecf0f1;
            --text-secondary: #bdc3c7;
        }
        .container { max-width: 800px; margin: 0 auto; }
        .header {
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-bottom: 30px;
            background: var(--card-bg);
            padding: 20px;
            border-radius: 15px;
            box-shadow: 0 10px 20px rgba(0,0,0,0.1);
            color: var(--text-color);
        }
        .back-btn {
            padding: 10px 25px;
            background: var(--accent-color);
            color: white;
            text-decoration: none;
            border-radius: 50px;
            font-weight: bold;
            transition: all 0.3s ease;
        }
        .back-btn:hover {
            filter: brightness(1.1);
            transform: scale(1.05);
        }
        .student-info { text-align: center; flex-grow: 1; }
        .student-name {
            font-size: 1.8em;
            color: var(--text-color);
            font-weight: bold;
        }
        .team-badge {
            display: inline-block;
            padding: 5px 15px;
            border-radius: 50px;
            font-size: 0.9em;
            font-weight: bold;
            margin-top: 5px;
            color: white;
        }
        .student-score {
            font-size: 1.4em;
            color: var(--accent-color);
            font-weight: bold;
        }
        .team-score {
            font-size: 1.2em;
            color: var(--accent-color);
            font-weight: bold;
        }
        
        .badges-container {
            background: var(--card-bg);
            border-radius: 15px;
            padding: 20px;
            margin: 20px 0;
            box-shadow: 0 10px 20px rgba(0,0,0,0.1);
            color: var(--text-color);
        }
        .badges-grid {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
            gap: 15px;
            margin-top: 15px;
        }
        .badge-card {
            background: linear-gradient(145deg, #f8f9fa, #e9ecef);
            padding: 15px;
            border-radius: 10px;
            text-align: center;
            transition: all 0.3s;
            border: 2px solid transparent;
        }
        body.night-mode .badge-card {
            background: #34495e;
            color: #ecf0f1;
        }
        .badge-card.unlocked {
            border-color: #f1c40f;
            background: linear-gradient(145deg, #fff9e6, #ffeaa7);
        }
        body.night-mode .badge-card.unlocked {
            background: #f39c12;
            color: #2c3e50;
        }
        .badge-icon {
            font-size: 2.5em;
            margin-bottom: 10px;
        }
        .badge-name {
            font-weight: bold;
            margin-bottom: 5px;
        }
        .badge-desc {
            font-size: 0.8em;
            color: var(--text-secondary);
        }
        
        .stats-container {
            background: var(--card-bg);
            border-radius: 15px;
            padding: 20px;
            margin: 20px 0;
            box-shadow: 0 10px 20px rgba(0,0,0,0.1);
            color: var(--text-color);
        }
        .progress-bar {
            width: 100%;
            height: 30px;
            background: #ecf0f1;
            border-radius: 15px;
            margin: 10px 0;
            overflow: hidden;
        }
        body.night-mode .progress-bar {
            background: #2c3e50;
        }
        .progress-fill {
            height: 100%;
            background: linear-gradient(90deg, var(--accent-color), #2ecc71);
            border-radius: 15px;
            transition: width 0.3s ease;
            display: flex;
            align-items: center;
            justify-content: flex-end;
            padding-right: 10px;
            color: white;
            font-weight: bold;
            font-size: 0.9em;
        }
        .stat-row {
            display: flex;
            justify-content: space-between;
            margin: 10px 0;
            padding: 10px;
            background: #f8f9fa;
            border-radius: 8px;
        }
        body.night-mode .stat-row {
            background: #2c3e50;
        }
        .stat-label {
            font-weight: 500;
        }
        .stat-value {
            font-weight: bold;
            color: var(--accent-color);
        }
        
        .tournament-bracket {
            background: var(--card-bg);
            border-radius: 15px;
            padding: 20px;
            margin: 20px 0;
            box-shadow: 0 10px 20px rgba(0,0,0,0.1);
            color: var(--text-color);
        }
        .match {
            display: flex;
            justify-content: space-between;
            align-items: center;
            padding: 15px;
            margin: 10px 0;
            background: #f8f9fa;
            border-radius: 10px;
            border-left: 5px solid var(--accent-color);
        }
        body.night-mode .match {
            background: #2c3e50;
        }
        .match.winner {
            border-left-color: #f1c40f;
            background: #fff9e6;
        }
        body.night-mode .match.winner {
            background: #f39c12;
            color: #2c3e50;
        }
        .match-players {
            flex: 1;
        }
        .match-vs {
            font-weight: bold;
            color: #e74c3c;
            margin: 0 10px;
        }
        .match-score {
            font-size: 1.2em;
            font-weight: bold;
            color: #2ecc71;
        }
        .tournament-badge {
            background: #e74c3c;
            color: white;
            padding: 5px 15px;
            border-radius: 50px;
            font-size: 0.9em;
            display: inline-block;
            margin-bottom: 15px;
        }
        
        .question-card {
            background: var(--card-bg);
            padding: 40px;
            border-radius: 20px;
            margin-bottom: 30px;
            box-shadow: 0 15px 30px rgba(0,0,0,0.15);
            min-height: 200px;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            text-align: center;
            border-left: 10px solid var(--accent-color);
            color: var(--text-color);
        }
        .question-text {
            font-size: 1.8em;
            line-height: 1.5;
            font-weight: 500;
            margin-bottom: 20px;
        }
        .question-image {
            max-width: 100%;
            max-height: 300px;
            border-radius: 10px;
            margin: 20px 0;
            box-shadow: 0 5px 15px rgba(0,0,0,0.2);
        }
        .question-type-badge {
            background: var(--accent-color);
            color: white;
            padding: 5px 15px;
            border-radius: 50px;
            font-size: 0.9em;
            font-weight: bold;
            display: inline-block;
            margin-bottom: 15px;
        }
        
        .team-selection {
            background: var(--card-bg);
            border-radius: 15px;
            padding: 30px;
            margin: 20px 0;
            text-align: center;
            box-shadow: 0 10px 20px rgba(0,0,0,0.1);
            color: var(--text-color);
        }
        .team-selection h2 { color: var(--text-color); margin-bottom: 20px; }
        .team-grid {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
            gap: 15px;
            margin: 25px 0;
        }
        .team-card {
            background: linear-gradient(145deg, #f8f9fa, #e9ecef);
            padding: 20px;
            border-radius: 10px;
            cursor: pointer;
            transition: all 0.3s;
            border: 3px solid transparent;
        }
        body.night-mode .team-card {
            background: #34495e;
            color: #ecf0f1;
        }
        .team-card:hover {
            transform: translateY(-5px);
            box-shadow: 0 10px 20px rgba(0,0,0,0.1);
        }
        .team-card.selected {
            border-color: #f1c40f;
            transform: scale(1.02);
        }
        .team-color {
            width: 50px;
            height: 50px;
            border-radius: 50%;
            margin: 0 auto 15px;
        }
        .team-name {
            font-weight: bold;
            font-size: 1.2em;
            margin-bottom: 5px;
        }
        .team-members {
            color: var(--text-secondary);
            font-size: 0.9em;
            margin-bottom: 10px;
        }
        .team-join-btn {
            background: var(--accent-color);
            color: white;
            border: none;
            padding: 8px 20px;
            border-radius: 50px;
            font-weight: bold;
            cursor: pointer;
            transition: all 0.3s;
        }
        .team-join-btn:hover {
            filter: brightness(1.1);
            transform: scale(1.05);
        }
        .create-team {
            margin-top: 20px;
            padding: 20px;
            background: #f8f9fa;
            border-radius: 10px;
        }
        body.night-mode .create-team {
            background: #2c3e50;
        }
        .create-team input {
            padding: 12px;
            border: 2px solid #ddd;
            border-radius: 8px;
            width: 200px;
            margin-right: 10px;
            background: var(--card-bg);
            color: var(--text-color);
        }
        .create-team button {
            padding: 12px 25px;
            background: #2ecc71;
            color: white;
            border: none;
            border-radius: 8px;
            font-weight: bold;
            cursor: pointer;
        }
        
        .buzzer-section { text-align: center; margin: 40px 0; }
        .buzzer-btn {
            width: 250px; height: 250px;
            border-radius: 50%;
            background: linear-gradient(135deg, #e74c3c, #c0392b);
            color: white;
            font-size: 2em;
            font-weight: bold;
            border: none;
            cursor: pointer;
            transition: all 0.3s ease;
            box-shadow: 0 15px 30px rgba(231, 76, 60, 0.3);
            margin: 20px;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            position: relative;
            overflow: hidden;
        }
        .buzzer-btn:disabled {
            background: linear-gradient(135deg, #95a5a6, #7f8c8d);
            cursor: not-allowed;
            transform: none !important;
            box-shadow: 0 5px 15px rgba(149, 165, 166, 0.3);
        }
        .buzzer-btn.active { animation: pulse 1.5s infinite; }
        @keyframes pulse {
            0% { transform: scale(1); box-shadow: 0 15px 30px rgba(231, 76, 60, 0.3); }
            50% { transform: scale(1.05); box-shadow: 0 20px 40px rgba(231, 76, 60, 0.4); }
            100% { transform: scale(1); box-shadow: 0 15px 30px rgba(231, 76, 60, 0.3); }
        }
        .buzzer-btn.buzzed {
            background: linear-gradient(135deg, #2ecc71, #27ae60);
            animation: none;
            transform: scale(1);
        }
        .buzzer-btn.buzzed::after {
            content: "✓";
            position: absolute;
            font-size: 3em;
            opacity: 0.3;
        }
        .answer-section {
            background: var(--card-bg);
            padding: 30px;
            border-radius: 15px;
            margin-top: 30px;
            display: none;
            box-shadow: 0 10px 20px rgba(0,0,0,0.1);
        }
        .answer-section.active {
            display: block;
            animation: slideUp 0.5s ease;
        }
        @keyframes slideUp {
            from { transform: translateY(20px); opacity: 0; }
            to { transform: translateY(0); opacity: 1; }
        }
        .answer-section h3 {
            color: var(--text-color);
            margin-bottom: 20px;
            font-size: 1.5em;
        }
        
        .qcm-options {
            display: grid;
            grid-template-columns: repeat(2, 1fr);
            gap: 15px;
            margin: 20px 0;
        }
        .qcm-option {
            background: white;
            border: 2px solid #ddd;
            border-radius: 10px;
            padding: 20px;
            cursor: pointer;
            transition: all 0.3s;
            font-weight: 500;
            text-align: left;
            display: flex;
            align-items: center;
            gap: 10px;
        }
        body.night-mode .qcm-option {
            background: #2c3e50;
            border-color: #7f8c8d;
            color: #ecf0f1;
        }
        .qcm-option:hover {
            border-color: var(--accent-color);
            transform: translateY(-2px);
            box-shadow: 0 5px 15px rgba(0,0,0,0.1);
        }
        .qcm-option.selected {
            border-color: #2ecc71;
            background: rgba(46, 204, 113, 0.1);
        }
        body.night-mode .qcm-option.selected {
            background: #27ae60;
            color: white;
        }
        .qcm-option .letter {
            background: var(--accent-color);
            color: white;
            width: 30px;
            height: 30px;
            border-radius: 50%;
            display: flex;
            align-items: center;
            justify-content: center;
            font-weight: bold;
        }
        
        .vf-options {
            display: flex;
            gap: 20px;
            justify-content: center;
            margin: 30px 0;
        }
        .vf-btn {
            padding: 20px 40px;
            font-size: 1.5em;
            border: none;
            border-radius: 10px;
            cursor: pointer;
            transition: all 0.3s;
            font-weight: bold;
        }
        .vf-btn.true {
            background: #2ecc71;
            color: white;
        }
        .vf-btn.true:hover {
            background: #27ae60;
            transform: scale(1.05);
        }
        .vf-btn.false {
            background: #e74c3c;
            color: white;
        }
        .vf-btn.false:hover {
            background: #c0392b;
            transform: scale(1.05);
        }
        .vf-btn.selected {
            border: 4px solid #f1c40f;
            transform: scale(1.05);
        }
        
        .answer-input {
            width: 100%;
            padding: 20px;
            font-size: 1.2em;
            border: 2px solid #ddd;
            border-radius: 10px;
            margin-bottom: 20px;
            box-sizing: border-box;
            transition: border 0.3s;
            background: var(--card-bg);
            color: var(--text-color);
        }
        .answer-input:focus {
            border-color: var(--accent-color);
            outline: none;
            box-shadow: 0 0 0 3px rgba(52, 152, 219, 0.2);
        }
        .submit-btn {
            padding: 15px 40px;
            background: linear-gradient(135deg, #3498db, #2980b9);
            color: white;
            border: none;
            border-radius: 50px;
            font-size: 1.1em;
            font-weight: bold;
            cursor: pointer;
            transition: all 0.3s ease;
        }
        .submit-btn:hover {
            transform: scale(1.05);
            box-shadow: 0 10px 20px rgba(52, 152, 219, 0.3);
        }
        .timer {
            font-size: 1.5em;
            font-weight: bold;
            margin: 20px;
            padding: 15px 30px;
            background: var(--card-bg);
            border-radius: 50px;
            display: inline-block;
            color: var(--text-color);
        }
        .timer.urgent {
            color: #e74c3c;
            animation: blink 1s infinite;
        }
        @keyframes blink {
            0%, 100% { opacity: 1; }
            50% { opacity: 0.7; }
        }
        .timer.inactive { color: #95a5a6; }
        .status-message {
            padding: 20px;
            background: var(--card-bg);
            border-radius: 15px;
            margin: 20px 0;
            font-size: 1.1em;
            font-weight: 500;
            color: var(--text-color);
        }
        .validation-status {
            margin: 15px 0;
            padding: 15px;
            border-radius: 10px;
            font-weight: bold;
            font-size: 1.1em;
            text-align: center;
            animation: fadeIn 0.5s ease;
        }
        @keyframes fadeIn {
            from { opacity: 0; }
            to { opacity: 1; }
        }
        .validation-status.validated {
            background: rgba(46, 204, 113, 0.2);
            color: #27ae60;
            border: 2px solid #27ae60;
        }
        .validation-status.failed {
            background: rgba(231, 76, 60, 0.2);
            color: #c0392b;
            border: 2px solid #c0392b;
        }
        .validation-status.pending {
            background: rgba(52, 152, 219, 0.2);
            color: #2980b9;
            border: 2px solid #2980b9;
        }
        .question-history {
            background: var(--card-bg);
            padding: 20px;
            border-radius: 15px;
            margin-top: 20px;
            color: var(--text-color);
        }
        .history-item {
            display: flex;
            justify-content: space-between;
            align-items: center;
            padding: 10px;
            border-bottom: 1px solid #eee;
        }
        body.night-mode .history-item {
            border-bottom-color: #34495e;
        }
        .history-item:last-child { border-bottom: none; }
        .history-question {
            flex: 1;
            text-align: left;
        }
        .history-status {
            font-weight: bold;
            font-size: 1.2em;
            min-width: 40px;
            text-align: center;
        }
        @media (max-width: 768px) {
            .buzzer-btn { width: 200px; height: 200px; font-size: 1.5em; }
            .question-text { font-size: 1.5em; }
            .header { flex-direction: column; gap: 15px; }
            .qcm-options { grid-template-columns: 1fr; }
            .vf-options { flex-direction: column; }
            .team-grid { grid-template-columns: 1fr; }
        }
        @keyframes vibrate {
            0% { transform: translate(0); }
            20% { transform: translate(-2px, 2px); }
            40% { transform: translate(-2px, -2px); }
            60% { transform: translate(2px, 2px); }
            80% { transform: translate(2px, -2px); }
            100% { transform: translate(0); }
        }
        .vibrate { animation: vibrate 0.3s linear; }
        
        .team-red { background: #e74c3c; }
        .team-blue { background: #3498db; }
        .team-green { background: #2ecc71; }
        .team-purple { background: #9b59b6; }
        .team-orange { background: #e67e22; }
    </style>
</head>
<body>
    <audio id="buzzSound" preload="auto">
        <source src="https://assets.mixkit.co/sfx/preview/mixkit-game-show-wrong-answer-buzz-950.mp3">
    </audio>
    <audio id="successSound" preload="auto">
        <source src="https://assets.mixkit.co/sfx/preview/mixkit-winning-chimes-2015.mp3">
    </audio>

    <div class="container">
        <div class="header">
            <a href="/" class="back-btn">← Accueil</a>
            <div class="student-info">
                <div class="student-name" id="studentName">-</div>
                <div id="teamBadge" class="team-badge" style="display: none;"></div>
                <div class="student-score">Score: <span id="studentScore">0</span> pts</div>
                <div class="team-score" id="teamScore"></div>
            </div>
            <div class="timer inactive" id="timer">
                ⏱️ <span id="timeValue">--</span>s
                <div style="font-size: 0.7em; margin-top: 5px;" id="timerMessage">(démarre après buzz)</div>
            </div>
        </div>

        <div class="badges-container">
            <h3>🏅 Mes badges</h3>
            <div class="badges-grid" id="badgesList"></div>
        </div>

        <div class="stats-container">
            <h3>📊 Ma progression</h3>
            <div class="stat-row">
                <span class="stat-label">Taux de réussite</span>
                <span class="stat-value" id="successRate">0%</span>
            </div>
            <div class="progress-bar">
                <div class="progress-fill" id="successProgress" style="width: 0%">0%</div>
            </div>
            <div class="stat-row">
                <span class="stat-label">Questions participées</span>
                <span class="stat-value" id="totalQuestions">0</span>
            </div>
            <div class="stat-row">
                <span class="stat-label">Bonnes réponses</span>
                <span class="stat-value" id="correctAnswers">0</span>
            </div>
            <div class="stat-row">
                <span class="stat-label">Buzzs en premier</span>
                <span class="stat-value" id="firstBuzzs">0</span>
            </div>
        </div>

        <div class="tournament-bracket" id="tournamentSection" style="display: none;">
            <div class="tournament-badge">🏆 MODE TOURNOI ACTIF</div>
            <div id="tournamentBracket"></div>
        </div>

        <div id="teamSelection" class="team-selection">
            <h2>👥 Rejoindre une équipe</h2>
            <div class="team-grid" id="teamGrid"></div>
            
            <div class="create-team">
                <h3>➕ Créer une nouvelle équipe</h3>
                <input type="text" id="newTeamName" placeholder="Nom de l'équipe">
                <button onclick="createTeam()">Créer l'équipe</button>
            </div>
        </div>

        <div id="gameArea" style="display: none;">
            <div id="validationDisplay" class="validation-status pending" style="display: none;">
                ⏳ En attente de validation
            </div>

            <div class="question-card">
                <div id="questionTypeBadge" class="question-type-badge">📝 Texte libre</div>
                <div class="question-text" id="questionDisplay">
                    En attente de la première question...
                </div>
                <img id="questionImage" class="question-image" style="display: none;" alt="Image de la question">
            </div>

            <div class="buzzer-section">
                <button class="buzzer-btn" id="buzzerButton" onclick="buzz()">BUZZER</button>
            </div>

            <div class="status-message" id="statusMessage">
                Prêt à répondre? Buzzez quand vous connaissez la réponse!
            </div>

            <div class="answer-section" id="answerSection">
                <h3 id="answerSectionTitle">📝 Votre réponse</h3>
                
                <div id="qcmContainer" style="display: none;">
                    <div class="qcm-options" id="qcmOptions"></div>
                </div>
                
                <div id="vfContainer" style="display: none;">
                    <div class="vf-options">
                        <button class="vf-btn true" onclick="selectVF(true)" id="vfTrueBtn">✅ VRAI</button>
                        <button class="vf-btn false" onclick="selectVF(false)" id="vfFalseBtn">❌ FAUX</button>
                    </div>
                </div>
                
                <div id="textContainer">
                    <textarea class="answer-input" id="answerInput"
                              placeholder="Écrivez votre réponse complète ici..."
                              rows="6"></textarea>
                </div>
                
                <div style="display: flex; gap: 15px; justify-content: center;">
                    <button class="submit-btn" onclick="submitAnswer()" style="background: linear-gradient(135deg, #2ecc71, #27ae60);">
                        ✅ Envoyer la réponse
                    </button>
                    <button class="submit-btn" onclick="cancelAnswer()" style="background: linear-gradient(135deg, #95a5a6, #7f8c8d);">
                        ❌ Annuler
                    </button>
                </div>
            </div>

            <div class="question-history" id="questionHistory" style="display: none;">
                <h3>📊 Historique des questions</h3>
                <div id="historyList"></div>
            </div>
        </div>
    </div>

    <script>
        let playerName = "", playerTeam = null, playerScore = 0, teamScore = 0;
        let hasBuzzed = false, hasAnswered = false;
        let lastQuestion = "", questionHistory = [], responseTimer = null, responseTimeLeft = 60;
        let currentTimerDuration = 60;
        let currentQuestionType = "texte";
        let selectedQCM = null;
        let selectedVF = null;
        let playerBadges = [];
        let playerStats = {
            questionsParticipated: 0,
            correctAnswers: 0,
            firstBuzzs: 0
        };
        
        const teamColors = {
            'Rouge': 'team-red',
            'Bleu': 'team-blue',
            'Vert': 'team-green',
            'Violet': 'team-purple',
            'Orange': 'team-orange'
        };

        // Mode nuit automatique
        let hour = new Date().getHours();
        if (hour >= 19 || hour < 7) {
            document.body.classList.add('night-mode');
        }

        function vibrateDevice() { if (navigator.vibrate) navigator.vibrate([100, 50, 100]); }
        function playSound(soundId) {
            try {
                const sound = document.getElementById(soundId);
                if (sound) { sound.currentTime = 0; sound.play().catch(e => {}); }
            } catch (e) {}
        }

        function updateResponseTimer() {
            if (responseTimer) clearInterval(responseTimer);
            responseTimeLeft = currentTimerDuration;
            const timer = document.getElementById('timer');
            const timeVal = document.getElementById('timeValue');
            timer.classList.remove('inactive');
            timeVal.textContent = responseTimeLeft;
            responseTimer = setInterval(() => {
                responseTimeLeft--;
                timeVal.textContent = responseTimeLeft;
                if (responseTimeLeft <= 10) timer.classList.add('urgent');
                else timer.classList.remove('urgent');
                if (responseTimeLeft <= 0) {
                    clearInterval(responseTimer);
                    timer.classList.add('inactive');
                    timeVal.textContent = "0";
                    document.getElementById('statusMessage').textContent = "⏰ Temps de réponse écoulé!";
                    if (hasBuzzed && !hasAnswered) submitAnswer();
                }
            }, 1000);
        }

        function stopResponseTimer() {
            if (responseTimer) clearInterval(responseTimer);
            document.getElementById('timer').classList.add('inactive');
            document.getElementById('timeValue').textContent = "--";
        }

        function updateTimerMessage(seconds) {
            document.getElementById('timerMessage').textContent = 
                '(démarre après buzz - ' + seconds + 's)';
        }

        function updateBadges(badges) {
            let badgesList = document.getElementById('badgesList');
            let html = '';
            
            for (let badgeId in badges) {
                let badge = badges[badgeId];
                let unlocked = badge.unlocked && badge.unlocked.includes(playerName);
                let unlockedClass = unlocked ? 'unlocked' : '';
                
                html += '<div class="badge-card ' + unlockedClass + '">';
                html += '<div class="badge-icon">' + badge.icon + '</div>';
                html += '<div class="badge-name">' + badge.name + '</div>';
                html += '<div class="badge-desc">' + badge.description + '</div>';
                html += '</div>';
            }
            
            badgesList.innerHTML = html;
        }

        function updateStats() {
            let successRate = playerStats.questionsParticipated > 0 
                ? Math.round((playerStats.correctAnswers / playerStats.questionsParticipated) * 100) 
                : 0;
            
            document.getElementById('successRate').textContent = successRate + '%';
            document.getElementById('successProgress').style.width = successRate + '%';
            document.getElementById('successProgress').textContent = successRate + '%';
            document.getElementById('totalQuestions').textContent = playerStats.questionsParticipated;
            document.getElementById('correctAnswers').textContent = playerStats.correctAnswers;
            document.getElementById('firstBuzzs').textContent = playerStats.firstBuzzs;
        }

        function updateTournament(data) {
            if (data.tournamentMode) {
                document.getElementById('tournamentSection').style.display = 'block';
                let bracket = document.getElementById('tournamentBracket');
                let html = '<h4>Round ' + data.tournamentRound + '</h4>';
                
                if (data.tournamentMatches) {
                    for (let i = 0; i < data.tournamentMatches.length; i++) {
                        let match = data.tournamentMatches[i];
                        let winnerClass = match.winner ? 'winner' : '';
                        let players = match.player1;
                        if (match.player2) players += ' vs ' + match.player2;
                        
                        html += '<div class="match ' + winnerClass + '">';
                        html += '<div class="match-players">' + players + '</div>';
                        if (match.winner) {
                            html += '<div class="match-score">🏆 ' + match.winner + '</div>';
                        }
                        html += '</div>';
                    }
                }
                
                bracket.innerHTML = html;
            } else {
                document.getElementById('tournamentSection').style.display = 'none';
            }
        }

        function askName() {
            const name = prompt("Entrez votre prénom:");
            if (name && name.trim() !== "") {
                playerName = name.trim();
                document.getElementById('studentName').textContent = playerName;
                loadTeams();
            } else { askName(); }
        }

        function loadTeams() {
            fetch('/api/get-teams')
                .then(r => r.json())
                .then(data => {
                    let teams = data.teams || {};
                    let grid = document.getElementById('teamGrid');
                    let html = '';
                    
                    for (let teamName in teams) {
                        let teamData = teams[teamName];
                        let color = teamData.color || 'Bleu';
                        let colorClass = teamColors[color] || 'team-blue';
                        let members = teamData.members || [];
                        let memberCount = members.length;
                        let memberList = members.join(', ');
                        
                        html += '<div class="team-card" onclick="selectTeam(\'' + teamName + '\')" id="team-' + teamName + '">';
                        html += '<div class="team-color ' + colorClass + '"></div>';
                        html += '<div class="team-name">' + teamName + '</div>';
                        html += '<div class="team-members">' + memberCount + ' membre(s) : ' + memberList + '</div>';
                        html += '<button class="team-join-btn" onclick="joinTeam(\'' + teamName + '\')">Rejoindre</button>';
                        html += '</div>';
                    }
                    
                    grid.innerHTML = html || '<p style="grid-column: 1/-1; color: #7f8c8d;">Aucune équipe créée</p>';
                });
        }

        function createTeam() {
            let teamName = document.getElementById('newTeamName').value.trim();
            if (!teamName) {
                alert("Veuillez entrer un nom d'équipe");
                return;
            }
            
            fetch('/api/create-team', {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({ 
                    name: teamName,
                    creator: playerName
                })
            }).then(() => {
                document.getElementById('newTeamName').value = "";
                loadTeams();
            });
        }

        function selectTeam(teamName) {
            let cards = document.querySelectorAll('.team-card');
            for (let i = 0; i < cards.length; i++) {
                cards[i].classList.remove('selected');
            }
            let selected = document.getElementById('team-' + teamName);
            if (selected) selected.classList.add('selected');
        }

        function joinTeam(teamName) {
            fetch('/api/join-team', {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({ 
                    team: teamName,
                    player: playerName
                })
            }).then(() => {
                playerTeam = teamName;
                document.getElementById('teamSelection').style.display = 'none';
                document.getElementById('gameArea').style.display = 'block';
                
                fetch('/api/get-team-info?team=' + teamName)
                    .then(r => r.json())
                    .then(data => {
                        let badge = document.getElementById('teamBadge');
                        badge.style.display = 'inline-block';
                        badge.textContent = teamName;
                        badge.className = 'team-badge ' + (teamColors[data.color] || 'team-blue');
                        
                        document.getElementById('teamScore').textContent = 
                            'Score équipe: ' + (data.score || 0) + ' pts';
                    });
                
                alert("✅ Vous avez rejoint l'équipe " + teamName);
            });
        }

        function buzz() {
            if (hasBuzzed || hasAnswered) {
                alert(hasBuzzed ? "Vous avez déjà buzzé!" : "Vous avez déjà répondu!");
                return;
            }
            if (!playerTeam) {
                alert("Vous devez d'abord rejoindre une équipe!");
                return;
            }
            vibrateDevice(); playSound('buzzSound');
            hasBuzzed = true;
            playerStats.firstBuzzs++;
            updateStats();
            
            let btn = document.getElementById('buzzerButton');
            btn.classList.add('vibrate');
            setTimeout(function() { btn.classList.remove('vibrate'); }, 300);
            btn.classList.remove('active'); btn.classList.add('buzzed');
            btn.disabled = true; btn.innerHTML = "BUZZÉ! 🎉";
            updateResponseTimer();
            document.getElementById('answerSection').classList.add('active');
            document.getElementById('statusMessage').textContent = "🎉 Vous avez buzzé! Choisissez/rédigez votre réponse (" + currentTimerDuration + " secondes).";
            fetch('/api/buzz', {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({ player: playerName })
            });
        }

        function selectQCM(index) {
            selectedQCM = index;
            let options = document.querySelectorAll('.qcm-option');
            for (let i = 0; i < options.length; i++) {
                if (i === index) {
                    options[i].classList.add('selected');
                } else {
                    options[i].classList.remove('selected');
                }
            }
        }

        function selectVF(value) {
            selectedVF = value;
            document.getElementById('vfTrueBtn').classList.remove('selected');
            document.getElementById('vfFalseBtn').classList.remove('selected');
            if (value) {
                document.getElementById('vfTrueBtn').classList.add('selected');
            } else {
                document.getElementById('vfFalseBtn').classList.add('selected');
            }
        }

        function submitAnswer() {
            let answer = "";
            
            if (currentQuestionType === 'qcm') {
                if (selectedQCM === null) {
                    alert("Veuillez sélectionner une réponse!");
                    return;
                }
                answer = "Option " + String.fromCharCode(65 + selectedQCM);
            } else if (currentQuestionType === 'vrai-faux') {
                if (selectedVF === null) {
                    alert("Veuillez choisir Vrai ou Faux!");
                    return;
                }
                answer = selectedVF ? "Vrai" : "Faux";
            } else {
                answer = document.getElementById('answerInput').value.trim();
                if (!answer) {
                    alert("Veuillez écrire une réponse!");
                    return;
                }
            }
            
            playSound('successSound');
            hasAnswered = true; stopResponseTimer();
            playerStats.questionsParticipated++;
            
            fetch('/api/answer', {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({ player: playerName, answer: answer })
            }).then(function() {
                document.getElementById('statusMessage').textContent = "✅ Réponse envoyée! Attendez la validation.";
                let btns = document.querySelectorAll('.submit-btn');
                for (let i = 0; i < btns.length; i++) btns[i].disabled = true;
                let vd = document.getElementById('validationDisplay');
                vd.style.display = 'block';
                vd.className = 'validation-status pending';
                vd.innerHTML = '⏳ En attente de validation...';
            });
        }

        function cancelAnswer() {
            if (!confirm("Annuler votre réponse?")) return;
            hasBuzzed = false;
            playerStats.firstBuzzs--;
            let btn = document.getElementById('buzzerButton');
            btn.classList.remove('buzzed');
            btn.disabled = false; btn.innerHTML = "BUZZER";
            stopResponseTimer();
            document.getElementById('answerSection').classList.remove('active');
            document.getElementById('answerInput').value = "";
            selectedQCM = null;
            selectedVF = null;
            document.getElementById('statusMessage').textContent = "Réponse annulée.";
            document.getElementById('validationDisplay').style.display = 'none';
            fetch('/api/cancel-buzz', {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({ player: playerName })
            });
            updateStats();
        }

        function resetForNextQuestion() {
            hasBuzzed = false; hasAnswered = false;
            selectedQCM = null;
            selectedVF = null;
            let btn = document.getElementById('buzzerButton');
            btn.classList.remove('buzzed');
            btn.disabled = true; btn.innerHTML = "BUZZER";
            stopResponseTimer();
            document.getElementById('answerSection').classList.remove('active');
            document.getElementById('answerInput').value = "";
            document.getElementById('answerInput').disabled = false;
            let btns = document.querySelectorAll('.submit-btn');
            for (let i = 0; i < btns.length; i++) btns[i].disabled = false;
        }

        function updateDisplay() {
            fetch('/api/state').then(function(r) { return r.json(); }).then(function(data) {
                let q = data.currentQuestion;
                document.getElementById('questionDisplay').textContent = q;
                
                // Gestion de l'image
                if (data.currentQuestionImage) {
                    let img = document.getElementById('questionImage');
                    img.src = '/images/' + data.currentQuestionImage;
                    img.style.display = 'block';
                } else {
                    document.getElementById('questionImage').style.display = 'none';
                }
                
                if (data.badges) updateBadges(data.badges);
                updateTournament(data);
                
                if (data.currentQuestionType) {
                    currentQuestionType = data.currentQuestionType;
                    let badge = document.getElementById('questionTypeBadge');
                    if (currentQuestionType === 'qcm') {
                        badge.innerHTML = '🔘 QCM';
                        badge.style.background = '#9b59b6';
                    } else if (currentQuestionType === 'vrai-faux') {
                        badge.innerHTML = '✓✗ Vrai/Faux';
                        badge.style.background = '#f39c12';
                    } else {
                        badge.innerHTML = '📝 Texte libre';
                        badge.style.background = '#3498db';
                    }
                    
                    document.getElementById('qcmContainer').style.display = currentQuestionType === 'qcm' ? 'block' : 'none';
                    document.getElementById('vfContainer').style.display = currentQuestionType === 'vrai-faux' ? 'block' : 'none';
                    document.getElementById('textContainer').style.display = currentQuestionType === 'texte' ? 'block' : 'none';
                    
                    if (currentQuestionType === 'qcm' && data.currentQuestionOptions) {
                        let qcmHtml = '';
                        let letters = ['A', 'B', 'C', 'D'];
                        for (let idx = 0; idx < data.currentQuestionOptions.length; idx++) {
                            let opt = data.currentQuestionOptions[idx];
                            qcmHtml += '<div class="qcm-option" onclick="selectQCM(' + idx + ')">';
                            qcmHtml += '<span class="letter">' + letters[idx] + '</span>';
                            qcmHtml += '<span>' + opt + '</span>';
                            qcmHtml += '</div>';
                        }
                        document.getElementById('qcmOptions').innerHTML = qcmHtml;
                    }
                }
                
                if (data.timerDuration) {
                    currentTimerDuration = data.timerDuration;
                    updateTimerMessage(currentTimerDuration);
                }
                
                if (q !== lastQuestion) {
                    lastQuestion = q; resetForNextQuestion();
                    document.getElementById('validationDisplay').style.display = 'none';
                }
                
                if (data.questionStatus && data.questionStatus[playerName]) {
                    let s = data.questionStatus[playerName];
                    let vd = document.getElementById('validationDisplay');
                    vd.style.display = 'block';
                    if (s === 'validated') {
                        vd.className = 'validation-status validated';
                        vd.innerHTML = '✅ Question validée! Bravo!';
                        playerStats.correctAnswers++;
                        updateStats();
                    } else if (s === 'failed') {
                        vd.className = 'validation-status failed';
                        vd.innerHTML = '❌ Question échouée.';
                    } else if (s === 'partial') {
                        vd.className = 'validation-status validated';
                        vd.innerHTML = '👍 Réponse partiellement bonne!';
                        playerStats.correctAnswers += 0.5;
                        updateStats();
                    } else {
                        vd.className = 'validation-status pending';
                        vd.innerHTML = '⏳ En attente...';
                    }
                }
                
                if (data.players && data.players[playerName]) {
                    playerScore = data.players[playerName].score || 0;
                    document.getElementById('studentScore').textContent = playerScore;
                }
                
                if (playerTeam && data.teams && data.teams[playerTeam]) {
                    teamScore = data.teams[playerTeam].score || 0;
                    document.getElementById('teamScore').textContent = 
                        '🏆 Équipe: ' + teamScore + ' pts';
                }
                
                let canBuzz = data.buzzerActive && !data.buzzedPlayer && !hasBuzzed && !hasAnswered;
                document.getElementById('buzzerButton').disabled = !canBuzz;
                if (canBuzz) {
                    document.getElementById('buzzerButton').classList.add('active');
                    document.getElementById('statusMessage').textContent = "Prêt à répondre? Buzzez!";
                } else if (data.buzzedPlayer === playerName) {
                    document.getElementById('statusMessage').textContent = "🎉 Vous avez buzzé! Choisissez/rédigez votre réponse.";
                } else if (data.buzzedPlayer) {
                    document.getElementById('statusMessage').textContent = "⏳ " + data.buzzedPlayer + " a buzzé!";
                } else if (!data.buzzerActive) {
                    document.getElementById('statusMessage').textContent = "⏸️ Buzzer désactivé - Attendez.";
                }
                
                if (questionHistory.length > 0) {
                    document.getElementById('questionHistory').style.display = 'block';
                }
            });
        }

        function addToHistory(question, status) {
            let shortQuestion = question.length > 50 ? question.substring(0,50) + "..." : question;
            let historyItem = {
                question: shortQuestion,
                status: status,
                time: new Date().toLocaleTimeString()
            };
            questionHistory.unshift(historyItem);
            if (questionHistory.length > 5) questionHistory = questionHistory.slice(0,5);
            let html = '';
            for (let i = 0; i < questionHistory.length; i++) {
                let item = questionHistory[i];
                let icon = item.status === 'validated' ? '✅' : (item.status === 'partial' ? '👍' : '❌');
                html += '<div class="history-item"><div class="history-question">' + item.question + '</div><div class="history-status">' + icon + '</div></div>';
            }
            document.getElementById('historyList').innerHTML = html;
        }

        askName();
        setInterval(updateDisplay, 1000);
        updateDisplay();
    </script>
</body>
</html>`);
    }

    // ========================================
    // PAGE FORMATEUR
    // ========================================
    else if (pathname === '/trainer') {
        res.writeHead(200, {'Content-Type': 'text/html; charset=utf-8'});
        res.end(`<!DOCTYPE html>
<html>
<head>
    <title>Formateur - Panel Ultra Premium</title>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <style id="theme-style">
        * { margin: 0; padding: 0; box-sizing: border-box; }
        :root {
            --accent-color: #3498db;
            --bg-gradient: linear-gradient(135deg, #e74c3c 0%, #c0392b 100%);
            --card-bg: rgba(255, 255, 255, 0.95);
            --text-color: #2c3e50;
            --text-secondary: #7f8c8d;
        }
        body {
            font-family: 'Segoe UI', Arial, sans-serif;
            background: var(--bg-gradient);
            min-height: 100vh;
            padding: 20px;
            transition: all 0.3s ease;
        }
        body.night-mode {
            --bg-gradient: linear-gradient(135deg, #2c3e50 0%, #1a2634 100%);
            --card-bg: rgba(44, 62, 80, 0.95);
            --text-color: #ecf0f1;
            --text-secondary: #bdc3c7;
        }
        .container { max-width: 1400px; margin: 0 auto; }
        .header {
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-bottom: 30px;
            background: var(--card-bg);
            padding: 25px;
            border-radius: 15px;
            box-shadow: 0 10px 20px rgba(0,0,0,0.1);
            color: var(--text-color);
        }
        .back-btn {
            padding: 12px 30px;
            background: var(--accent-color);
            color: white;
            text-decoration: none;
            border-radius: 50px;
            font-weight: bold;
            transition: all 0.3s ease;
        }
        .back-btn:hover {
            filter: brightness(1.1);
            transform: scale(1.05);
        }
        .trainer-title { text-align: center; flex-grow: 1; }
        .trainer-title h1 { color: var(--text-color); font-size: 2.2em; margin-bottom: 5px; }
        .trainer-title p { color: var(--text-secondary); font-size: 1.1em; }
        
        .theme-panel {
            position: fixed;
            top: 20px;
            right: 20px;
            background: var(--card-bg);
            padding: 15px;
            border-radius: 50px;
            box-shadow: 0 5px 15px rgba(0,0,0,0.2);
            display: flex;
            gap: 10px;
            z-index: 1000;
        }
        .theme-btn {
            width: 40px;
            height: 40px;
            border-radius: 50%;
            border: 2px solid transparent;
            cursor: pointer;
            transition: all 0.3s;
        }
        .theme-btn:hover { transform: scale(1.1); }
        .theme-btn.selected { border-color: #f1c40f; transform: scale(1.1); }
        .theme-btn.clair { background: #f1c40f; }
        .theme-btn.nuit { background: #2c3e50; }
        .theme-btn.bleu { background: #3498db; }
        .theme-btn.vert { background: #2ecc71; }
        .theme-btn.violet { background: #9b59b6; }
        .theme-btn.rouge { background: #e74c3c; }
        
        .image-upload {
            margin: 20px 0;
            padding: 20px;
            background: linear-gradient(145deg, #f8f9fa, #e9ecef);
            border-radius: 10px;
            border: 2px dashed var(--accent-color);
        }
        body.night-mode .image-upload {
            background: #2c3e50;
        }
        .image-upload input[type="file"] {
            margin: 10px 0;
            color: var(--text-color);
        }
        .image-preview {
            max-width: 200px;
            max-height: 150px;
            margin: 10px 0;
            border-radius: 5px;
        }
        
        .dashboard {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 30px;
            margin-bottom: 30px;
        }
        @media (max-width: 1200px) { .dashboard { grid-template-columns: 1fr; } }
        .panel-card {
            background: var(--card-bg);
            border-radius: 15px;
            padding: 30px;
            box-shadow: 0 10px 20px rgba(0,0,0,0.1);
            color: var(--text-color);
        }
        .panel-card h2 {
            color: var(--text-color);
            margin-bottom: 25px;
            padding-bottom: 15px;
            border-bottom: 3px solid var(--accent-color);
            font-size: 1.8em;
        }
        
        .teams-container {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
            gap: 20px;
            margin-bottom: 30px;
        }
        .team-card {
            background: white;
            border-radius: 15px;
            padding: 20px;
            box-shadow: 0 5px 15px rgba(0,0,0,0.1);
            border-left: 5px solid;
        }
        body.night-mode .team-card {
            background: #34495e;
            color: #ecf0f1;
        }
        .team-header {
            display: flex;
            align-items: center;
            gap: 10px;
            margin-bottom: 15px;
        }
        .team-color {
            width: 30px;
            height: 30px;
            border-radius: 50%;
        }
        .team-name {
            font-size: 1.3em;
            font-weight: bold;
            flex: 1;
        }
        .team-score {
            font-size: 1.2em;
            font-weight: bold;
            color: #e67e22;
        }
        .team-members {
            margin: 15px 0;
            padding: 10px;
            background: #f8f9fa;
            border-radius: 8px;
        }
        body.night-mode .team-members {
            background: #2c3e50;
        }
        .team-member {
            display: flex;
            justify-content: space-between;
            align-items: center;
            padding: 8px;
            border-bottom: 1px solid #eee;
        }
        body.night-mode .team-member {
            border-bottom-color: #34495e;
        }
        .team-member:last-child { border-bottom: none; }
        .team-member .name { font-weight: 500; }
        .team-member .score { color: #2ecc71; font-weight: bold; }
        .team-member .actions { display: flex; gap: 5px; }
        .team-member .move-btn {
            padding: 3px 8px;
            background: var(--accent-color);
            color: white;
            border: none;
            border-radius: 3px;
            cursor: pointer;
            font-size: 0.8em;
        }
        .team-member .remove-btn {
            padding: 3px 8px;
            background: #e74c3c;
            color: white;
            border: none;
            border-radius: 3px;
            cursor: pointer;
            font-size: 0.8em;
        }
        .create-team-form {
            display: flex;
            gap: 10px;
            margin-top: 20px;
            padding: 20px;
            background: #f8f9fa;
            border-radius: 10px;
        }
        body.night-mode .create-team-form {
            background: #2c3e50;
        }
        .create-team-form input, .create-team-form select {
            padding: 12px;
            border: 2px solid #ddd;
            border-radius: 8px;
            background: var(--card-bg);
            color: var(--text-color);
        }
        .create-team-form button {
            padding: 12px 25px;
            background: #2ecc71;
            color: white;
            border: none;
            border-radius: 8px;
            font-weight: bold;
            cursor: pointer;
        }
        
        .team-red { border-color: #e74c3c; background: #e74c3c; }
        .team-blue { border-color: #3498db; background: #3498db; }
        .team-green { border-color: #2ecc71; background: #2ecc71; }
        .team-purple { border-color: #9b59b6; background: #9b59b6; }
        .team-orange { border-color: #e67e22; background: #e67e22; }
        
        .badges-container {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
            gap: 15px;
            margin: 20px 0;
        }
        .badge-stat {
            background: linear-gradient(145deg, #f8f9fa, #e9ecef);
            padding: 15px;
            border-radius: 10px;
            text-align: center;
        }
        body.night-mode .badge-stat {
            background: #34495e;
        }
        .badge-icon { font-size: 2em; margin-bottom: 5px; }
        .badge-name { font-weight: bold; }
        .badge-count {
            font-size: 1.2em;
            color: var(--accent-color);
            font-weight: bold;
        }
        
        .tournament-controls {
            display: flex;
            gap: 15px;
            margin: 20px 0;
            padding: 20px;
            background: linear-gradient(145deg, #e8f4fd, #d4e9fa);
            border-radius: 15px;
        }
        body.night-mode .tournament-controls {
            background: #2c3e50;
        }
        .tournament-btn {
            padding: 15px 30px;
            border: none;
            border-radius: 10px;
            font-weight: bold;
            cursor: pointer;
            transition: all 0.3s;
            flex: 1;
        }
        .tournament-btn.start {
            background: linear-gradient(135deg, #27ae60, #229954);
            color: white;
        }
        .tournament-btn.end {
            background: linear-gradient(135deg, #e74c3c, #c0392b);
            color: white;
        }
        .tournament-btn:hover { transform: scale(1.05); }
        
        .stats-container {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
            gap: 20px;
            margin: 20px 0;
        }
        .stat-card {
            background: white;
            padding: 20px;
            border-radius: 10px;
            text-align: center;
            box-shadow: 0 5px 15px rgba(0,0,0,0.1);
        }
        body.night-mode .stat-card {
            background: #34495e;
            color: #ecf0f1;
        }
        .stat-value {
            font-size: 2em;
            font-weight: bold;
            color: var(--accent-color);
        }
        .stat-label {
            color: var(--text-secondary);
            margin-top: 5px;
        }
        
        .player-list { max-height: 400px; overflow-y: auto; }
        .player-item {
            display: flex;
            justify-content: space-between;
            align-items: center;
            padding: 15px;
            margin-bottom: 10px;
            background: #f8f9fa;
            border-radius: 10px;
            border-left: 5px solid var(--accent-color);
            transition: all 0.3s ease;
        }
        body.night-mode .player-item {
            background: #2c3e50;
        }
        .player-item.buzzed {
            border-left-color: #e74c3c;
            background: #ffeaa7;
        }
        body.night-mode .player-item.buzzed {
            background: #f39c12;
            color: #2c3e50;
        }
        @keyframes highlight {
            from { background: #ffeaa7; }
            to { background: #fdcb6e; }
        }
        .player-item .info {
            display: flex;
            flex-direction: column;
        }
        .player-item .name {
            font-weight: bold;
            font-size: 1.1em;
        }
        .player-item .team {
            font-size: 0.9em;
            color: var(--text-secondary);
        }
        .player-item .score {
            color: #2ecc71;
            font-weight: bold;
            font-size: 1.2em;
        }
        .player-actions {
            display: flex;
            gap: 10px;
            flex-wrap: wrap;
        }
        .action-btn {
            padding: 8px 15px;
            border: none;
            border-radius: 5px;
            cursor: pointer;
            font-weight: bold;
            transition: all 0.3s ease;
            font-size: 0.9em;
        }
        .action-btn.add-points { background: #2ecc71; color: white; }
        .action-btn.add-points:hover { background: #27ae60; transform: scale(1.05); }
        .action-btn.wrong { background: #e74c3c; color: white; }
        .action-btn.wrong:hover { background: #c0392b; transform: scale(1.05); }
        .action-btn.remove { background: #95a5a6; color: white; }
        .action-btn.remove:hover { background: #7f8c8d; transform: scale(1.05); }
        
        .question-control { display: flex; flex-direction: column; gap: 20px; }
        .question-input {
            width: 100%;
            padding: 20px;
            font-size: 1.1em;
            border: 2px solid #ddd;
            border-radius: 10px;
            margin-bottom: 10px;
            box-sizing: border-box;
            min-height: 150px;
            resize: vertical;
            background: var(--card-bg);
            color: var(--text-color);
        }
        .question-input:focus {
            border-color: var(--accent-color);
            outline: none;
            box-shadow: 0 0 0 3px rgba(52, 152, 219, 0.2);
        }
        .control-buttons { display: flex; gap: 15px; flex-wrap: wrap; }
        .control-btn {
            padding: 15px 30px;
            border: none;
            border-radius: 10px;
            font-weight: bold;
            cursor: pointer;
            transition: all 0.3s ease;
            font-size: 1em;
            flex: 1;
            min-width: 150px;
        }
        .control-btn.primary { background: linear-gradient(135deg, #3498db, #2980b9); color: white; }
        .control-btn.primary:hover { transform: scale(1.05); box-shadow: 0 10px 20px rgba(52,152,219,0.3); }
        .control-btn.secondary { background: linear-gradient(135deg, #95a5a6, #7f8c8d); color: white; }
        .control-btn.secondary:hover { transform: scale(1.05); box-shadow: 0 10px 20px rgba(149,165,166,0.3); }
        .control-btn.success { background: linear-gradient(135deg, #2ecc71, #27ae60); color: white; }
        .control-btn.success:hover { transform: scale(1.05); box-shadow: 0 10px 20px rgba(46,204,113,0.3); }
        .control-btn.danger { background: linear-gradient(135deg, #e74c3c, #c0392b); color: white; }
        .control-btn.danger:hover { transform: scale(1.05); box-shadow: 0 10px 20px rgba(231,76,60,0.3); }
        
        .answers-panel { margin-top: 30px; }
        .answer-item {
            background: #f8f9fa;
            padding: 20px;
            margin-bottom: 15px;
            border-radius: 10px;
            border-left: 5px solid #9b59b6;
        }
        body.night-mode .answer-item {
            background: #2c3e50;
        }
        .answer-item .player {
            font-weight: bold;
            margin-bottom: 10px;
            font-size: 1.1em;
            display: flex;
            justify-content: space-between;
            align-items: center;
        }
        .answer-item .player .time {
            font-size: 0.9em;
            color: var(--text-secondary);
            font-weight: normal;
        }
        .answer-item .answer {
            color: var(--text-secondary);
            line-height: 1.5;
            background: white;
            padding: 15px;
            border-radius: 8px;
            margin-top: 10px;
            white-space: pre-wrap;
            word-break: break-word;
        }
        body.night-mode .answer-item .answer {
            background: #34495e;
            color: #ecf0f1;
        }
        .answer-actions {
            margin-top: 15px;
            display: flex;
            gap: 10px;
            flex-wrap: wrap;
        }
        .stats {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
            gap: 20px;
            margin-top: 20px;
        }
        .stat-card-mini {
            background: var(--accent-color);
            color: white;
            padding: 20px;
            border-radius: 10px;
            text-align: center;
        }
        .stat-card-mini .number { font-size: 2em; font-weight: bold; margin-bottom: 5px; }
        .stat-card-mini .label { font-size: 0.9em; opacity: 0.9; }
        .stat-card-mini.green { background: #2ecc71; }
        .stat-card-mini.red { background: #e74c3c; }
        .stat-card-mini.purple { background: #9b59b6; }
        .stat-card-mini.orange { background: #e67e22; }
        
        .timer-control {
            display: flex;
            align-items: center;
            gap: 15px;
            margin: 20px 0;
            background: #f8f9fa;
            padding: 15px;
            border-radius: 10px;
        }
        body.night-mode .timer-control {
            background: #2c3e50;
        }
        .timer-control span { font-weight: bold; }
        .timer-value {
            font-size: 1.5em;
            color: #e74c3c;
            font-weight: bold;
        }
        .current-question {
            background: #f8f9fa;
            padding: 20px;
            border-radius: 10px;
            margin: 20px 0;
            border-left: 5px solid var(--accent-color);
        }
        body.night-mode .current-question {
            background: #2c3e50;
        }
        .current-question h3 { margin-top: 0; }
        .question-number {
            background: var(--accent-color);
            color: white;
            padding: 5px 15px;
            border-radius: 20px;
            font-size: 0.9em;
            display: inline-block;
            margin-bottom: 10px;
        }
        .badge {
            padding: 3px 10px;
            border-radius: 15px;
            font-size: 0.8em;
            font-weight: bold;
            margin-left: 10px;
        }
        .badge.good { background: #2ecc71; color: white; }
        .badge.partial { background: #f39c12; color: white; }
        .badge.wrong { background: #e74c3c; color: white; }
        .badge.pending { background: #95a5a6; color: white; }
        .timer-status {
            font-size: 0.9em;
            color: var(--text-secondary);
            margin-top: 5px;
        }
        .timer-status.active {
            color: #e74c3c;
            font-weight: bold;
        }
    </style>
</head>
<body>
    <div class="theme-panel">
        <div class="theme-btn clair" onclick="setTheme('clair', '#f1c40f')" title="Mode clair"></div>
        <div class="theme-btn nuit" onclick="setTheme('nuit', '#2c3e50')" title="Mode nuit"></div>
        <div class="theme-btn bleu" onclick="setAccent('bleu', '#3498db')" title="Accent bleu"></div>
        <div class="theme-btn vert" onclick="setAccent('vert', '#2ecc71')" title="Accent vert"></div>
        <div class="theme-btn violet" onclick="setAccent('violet', '#9b59b6')" title="Accent violet"></div>
        <div class="theme-btn rouge" onclick="setAccent('rouge', '#e74c3c')" title="Accent rouge"></div>
    </div>

    <div class="container">
        <div class="header">
            <a href="/" class="back-btn">← Accueil</a>
            <div class="trainer-title">
                <h1>👨‍🏫 PANEL FORMATEUR ULTRA</h1>
                <p>Thèmes • Images • Badges • Tournois • Équipes • Export CSV</p>
            </div>
            <div style="width: 120px;"></div>
        </div>
        
        <div class="dashboard">
            <div class="panel-card" style="border: 3px solid #f1c40f;">
                <div style="display: flex; align-items: center; gap: 10px; margin-bottom: 20px;">
                    <span style="font-size: 2em;">⭐</span>
                    <h2 style="margin: 0; font-size: 1.8em;">BANQUE ULTRA</h2>
                    <span style="background: #f1c40f; color: #2c3e50; padding: 5px 15px; border-radius: 20px; font-weight: bold; margin-left: auto;">COMPLET</span>
                </div>
                
                <div style="display: flex; gap: 12px; margin-bottom: 25px; border-bottom: 3px solid #f1c40f; padding-bottom: 12px; flex-wrap: wrap;">
                    <button class="tab-btn active" onclick="showTab('poser')" id="tab-poser" 
                            style="background: #3498db; color: white; padding: 12px 28px; border: none; border-radius: 50px; font-weight: bold; cursor: pointer;">
                        📝 Poser
                    </button>
                    <button class="tab-btn" onclick="showTab('banque')" id="tab-banque" 
                            style="background: #95a5a6; color: white; padding: 12px 28px; border: none; border-radius: 50px; font-weight: bold; cursor: pointer;">
                        📚 Banque
                    </button>
                    <button class="tab-btn" onclick="showTab('stats')" id="tab-stats" 
                            style="background: #95a5a6; color: white; padding: 12px 28px; border: none; border-radius: 50px; font-weight: bold; cursor: pointer;">
                        📊 Stats
                    </button>
                    <button class="tab-btn" onclick="showTab('images')" id="tab-images" 
                            style="background: #95a5a6; color: white; padding: 12px 28px; border: none; border-radius: 50px; font-weight: bold; cursor: pointer;">
                        🖼️ Images
                    </button>
                </div>
                
                <div id="tab-poser-content" style="display: block;">
                    <div class="current-question">
                        <div class="question-number">Question #<span id="questionNumber">1</span></div>
                        <div id="currentQuestionText">En attente...</div>
                        <img id="currentQuestionImagePreview" style="max-width: 200px; max-height: 150px; margin-top: 10px; display: none;" alt="Aperçu">
                    </div>
                    <div class="question-control">
                        <textarea class="question-input" id="questionInput" placeholder="Votre question..."></textarea>
                        <div class="image-upload">
                            <h4>🖼️ Ajouter une image à la question</h4>
                            <input type="file" id="imageUpload" accept="image/*" onchange="previewImage(this)">
                            <div id="imagePreviewContainer"></div>
                            <button onclick="uploadImage()" style="margin-top: 10px; padding: 8px 15px; background: var(--accent-color); color: white; border: none; border-radius: 5px; cursor: pointer;">
                                📤 Associer l'image
                            </button>
                        </div>
                        <div class="control-buttons">
                            <button class="control-btn primary" onclick="sendQuestion()">📤 Envoyer</button>
                            <button class="control-btn secondary" onclick="clearQuestion()">🗑️ Effacer</button>
                            <button class="control-btn success" onclick="activateBuzzer()">🔊 Activer buzzer</button>
                            <button class="control-btn danger" onclick="nextQuestion()">⏭️ Suivant</button>
                        </div>
                    </div>
                </div>
                
                <div id="tab-banque-content" style="display: none;">
                    <div style="display: flex; justify-content: space-between; margin-bottom: 20px;">
                        <h3>📚 Questions disponibles</h3>
                        <span id="totalQuestionsBadge" style="background: #3498db; color: white; padding: 8px 20px; border-radius: 50px;"></span>
                    </div>
                    <div id="questionBankList" style="max-height: 400px; overflow-y: auto;"></div>
                </div>
                
                <div id="tab-stats-content" style="display: none;">
                    <h3>📊 Statistiques</h3>
                    <div style="display: grid; grid-template-columns: repeat(3,1fr); gap: 15px; margin-bottom: 20px;">
                        <div style="background: #3498db; color: white; padding: 20px; border-radius: 10px; text-align: center;">
                            <div style="font-size: 2em; font-weight: bold;" id="totalQuestions">0</div>
                            <div>Total</div>
                        </div>
                        <div style="background: #2ecc71; color: white; padding: 20px; border-radius: 10px; text-align: center;">
                            <div style="font-size: 2em; font-weight: bold;" id="totalQCM">0</div>
                            <div>QCM</div>
                        </div>
                        <div style="background: #e67e22; color: white; padding: 20px; border-radius: 10px; text-align: center;">
                            <div style="font-size: 2em; font-weight: bold;" id="totalVF">0</div>
                            <div>Vrai/Faux</div>
                        </div>
                    </div>
                    <div id="categoryStats" style="background: white; padding: 20px; border-radius: 10px;">
                        <h4>📁 Par catégorie</h4>
                        <div id="categoryList" style="display: grid; grid-template-columns: repeat(2,1fr); gap: 10px;"></div>
                    </div>
                </div>
                
                <div id="tab-images-content" style="display: none;">
                    <h3>🖼️ Gestion des images</h3>
                    <div class="image-upload">
                        <h4>📤 Upload une image</h4>
                        <input type="file" id="standaloneImageUpload" accept="image/*">
                        <button onclick="uploadStandaloneImage()" style="margin-top: 10px; padding: 10px 20px; background: var(--accent-color); color: white; border: none; border-radius: 5px; cursor: pointer;">
                            📤 Uploader l'image
                        </button>
                    </div>
                    <div id="imageGallery" style="display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 15px; margin-top: 20px;">
                        <!-- Images uploadées apparaîtront ici -->
                    </div>
                </div>
                
                <div style="margin-top: 20px; background: linear-gradient(145deg, #e8f4fd, #d4e9fa); padding: 20px; border-radius: 15px; border-left: 5px solid #3498db;">
                    <div style="display: flex; align-items: center; gap: 10px; margin-bottom: 15px;">
                        <span style="font-size: 1.8em;">⏱️</span>
                        <div>
                            <h4 style="margin: 0;">Timer personnalisable</h4>
                            <p style="font-size: 0.9em; margin: 5px 0 0 0;">Choisissez la durée de réponse après buzz</p>
                        </div>
                    </div>
                    
                    <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 15px;">
                        <button onclick="setTimerDuration(30)" id="timer-30" 
                                style="background: linear-gradient(145deg, #3498db, #2980b9); 
                                       color: white; padding: 15px 5px; border: none; 
                                       border-radius: 12px; font-weight: bold; font-size: 1.1em;
                                       cursor: pointer; transition: all 0.2s; opacity: 0.7;
                                       box-shadow: 0 4px 8px rgba(52,152,219,0.3);">
                            30s
                        </button>
                        <button onclick="setTimerDuration(60)" id="timer-60" 
                                style="background: linear-gradient(145deg, #3498db, #2980b9); 
                                       color: white; padding: 15px 5px; border: 2px solid #f1c40f; 
                                       border-radius: 12px; font-weight: bold; font-size: 1.1em;
                                       cursor: pointer; transition: all 0.2s; opacity: 1;
                                       box-shadow: 0 4px 8px rgba(52,152,219,0.3);">
                            60s
                        </button>
                        <button onclick="setTimerDuration(90)" id="timer-90" 
                                style="background: linear-gradient(145deg, #3498db, #2980b9); 
                                       color: white; padding: 15px 5px; border: none; 
                                       border-radius: 12px; font-weight: bold; font-size: 1.1em;
                                       cursor: pointer; transition: all 0.2s; opacity: 0.7;
                                       box-shadow: 0 4px 8px rgba(52,152,219,0.3);">
                            90s
                        </button>
                        <button onclick="setTimerDuration(120)" id="timer-120" 
                                style="background: linear-gradient(145deg, #3498db, #2980b9); 
                                       color: white; padding: 15px 5px; border: none; 
                                       border-radius: 12px; font-weight: bold; font-size: 1.1em;
                                       cursor: pointer; transition: all 0.2s; opacity: 0.7;
                                       box-shadow: 0 4px 8px rgba(52,152,219,0.3);">
                            120s
                        </button>
                    </div>
                    
                    <div style="display: flex; justify-content: space-between; align-items: center; background: white; padding: 10px 15px; border-radius: 50px;">
                        <span style="font-weight: 500;">Durée actuelle :</span>
                        <span style="background: #3498db; color: white; padding: 5px 20px; border-radius: 50px; font-weight: bold; font-size: 1.2em;" id="currentTimerDuration">60</span>
                        <span>secondes</span>
                    </div>
                    
                    <div style="margin-top: 10px; font-size: 0.85em; text-align: center; font-style: italic;">
                        ⚡ Le timer démarre uniquement après qu'un apprenant a buzzé
                    </div>
                </div>
                
                <div style="margin-top: 20px; border-top: 2px solid #f1c40f; padding-top: 20px;">
                    <div class="timer-control">
                        <span>⏱️ Temps réponse :</span>
                        <span class="timer-value" id="globalTimer">--</span>
                        <span class="timer-status" id="timerStatus">(démarre après buzz)</span>
                    </div>
                    <div class="stats">
                        <div class="stat-card-mini"><span class="number" id="playerCount">0</span> Apprenants</div>
                        <div class="stat-card-mini green"><span class="number" id="activeCount">0</span> Connectés</div>
                        <div class="stat-card-mini red"><span class="number" id="buzzedCount">0</span> Buzzés</div>
                        <div class="stat-card-mini purple"><span class="number" id="answeredCount">0</span> Réponses</div>
                    </div>
                </div>
            </div>
            
            <div class="panel-card">
                <h2>🏆 GESTION ULTRA</h2>
                
                <div class="tournament-controls">
                    <button class="tournament-btn start" onclick="startTournament()">🏆 Démarrer le tournoi</button>
                    <button class="tournament-btn end" onclick="endTournament()">🏁 Terminer le tournoi</button>
                </div>
                
                <div class="badges-container" id="badgesStats"></div>
                
                <div class="stats-container" id="globalStats"></div>
                
                <h3>👥 ÉQUIPES</h3>
                <div class="teams-container" id="teamsList"></div>
                
                <div class="create-team-form">
                    <input type="text" id="newTeamName" placeholder="Nom de l'équipe">
                    <select id="teamColor">
                        <option value="Rouge">🔴 Rouge</option>
                        <option value="Bleu" selected>🔵 Bleu</option>
                        <option value="Vert">🟢 Vert</option>
                        <option value="Violet">🟣 Violet</option>
                        <option value="Orange">🟠 Orange</option>
                    </select>
                    <button onclick="createTeam()">➕ Créer une équipe</button>
                </div>
                
                <h3 style="margin: 30px 0 15px;">📋 Apprenants sans équipe</h3>
                <div class="player-list" id="unassignedPlayers"></div>
                
                <div class="answers-panel" id="answersPanel"></div>
                
                <div style="margin-top: 25px; background: linear-gradient(145deg, #f8f9fa, #e9ecef); padding: 20px; border-radius: 15px;">
                    <h3 style="margin-bottom: 15px; display: flex; align-items: center; gap: 8px;">
                        📊 TÉLÉCHARGER LES DONNÉES
                    </h3>
                    
                    <div style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px;">
                        <button onclick="downloadResults('complet')" 
                                style="background: linear-gradient(145deg, #27ae60, #229954); 
                                       color: white; padding: 15px; border: none; 
                                       border-radius: 10px; font-weight: bold; cursor: pointer;
                                       display: flex; align-items: center; justify-content: center; gap: 8px;
                                       transition: all 0.3s ease;">
                            📥 Complet (CSV)
                        </button>
                        
                        <button onclick="downloadResults('scores')" 
                                style="background: linear-gradient(145deg, #3498db, #2980b9); 
                                       color: white; padding: 15px; border: none; 
                                       border-radius: 10px; font-weight: bold; cursor: pointer;
                                       display: flex; align-items: center; justify-content: center; gap: 8px;
                                       transition: all 0.3s ease;">
                            🏆 Classement
                        </button>
                        
                        <button onclick="downloadResults('reponses')" 
                                style="background: linear-gradient(145deg, #9b59b6, #8e44ad); 
                                       color: white; padding: 15px; border: none; 
                                       border-radius: 10px; font-weight: bold; cursor: pointer;
                                       display: flex; align-items: center; justify-content: center; gap: 8px;
                                       transition: all 0.3s ease;">
                            📝 Réponses
                        </button>
                        
                        <button onclick="copyResultsToClipboard()" 
                                style="background: linear-gradient(145deg, #f39c12, #e67e22); 
                                       color: white; padding: 15px; border: none; 
                                       border-radius: 10px; font-weight: bold; cursor: pointer;
                                       display: flex; align-items: center; justify-content: center; gap: 8px;
                                       transition: all 0.3s ease;">
                            📋 Copier
                        </button>
                    </div>
                </div>
            </div>
        </div>
    </div>
    
    <script>
        // Variables pour les images
        let currentImageData = null;
        let uploadedImages = {};

        // Mode nuit automatique
        let hour = new Date().getHours();
        if (hour >= 19 || hour < 7) {
            document.body.classList.add('night-mode');
        }

        function setTheme(mode, color) {
            if (mode === 'nuit') {
                document.body.classList.add('night-mode');
            } else {
                document.body.classList.remove('night-mode');
            }
            
            let btns = document.querySelectorAll('.theme-btn');
            for (let i = 0; i < btns.length; i++) {
                btns[i].classList.remove('selected');
            }
            event.target.classList.add('selected');
            
            fetch('/api/set-theme', {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({ theme: mode, accent: color })
            });
        }

        function setAccent(colorName, color) {
            document.documentElement.style.setProperty('--accent-color', color);
            let btns = document.querySelectorAll('.theme-btn');
            for (let i = 0; i < btns.length; i++) {
                btns[i].classList.remove('selected');
            }
            event.target.classList.add('selected');
            
            fetch('/api/set-theme', {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({ accent: colorName, color: color })
            });
        }

        function previewImage(input) {
            if (input.files && input.files[0]) {
                let reader = new FileReader();
                reader.onload = function(e) {
                    let preview = document.getElementById('imagePreviewContainer');
                    preview.innerHTML = '<img src="' + e.target.result + '" class="image-preview" alt="Aperçu">';
                    currentImageData = e.target.result;
                };
                reader.readAsDataURL(input.files[0]);
            }
        }

        function uploadImage() {
            if (!currentImageData) {
                alert("Veuillez d'abord sélectionner une image");
                return;
            }
            
            fetch('/api/upload-image', {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({ image: currentImageData })
            }).then(r => r.json())
              .then(data => {
                  if (data.success) {
                      alert("✅ Image uploadée avec succès");
                      document.getElementById('currentQuestionImagePreview').src = currentImageData;
                      document.getElementById('currentQuestionImagePreview').style.display = 'block';
                      currentImageData = data.filename;
                  }
              });
        }

        function uploadStandaloneImage() {
            let input = document.getElementById('standaloneImageUpload');
            if (input.files && input.files[0]) {
                let reader = new FileReader();
                reader.onload = function(e) {
                    fetch('/api/upload-image', {
                        method: 'POST',
                        headers: {'Content-Type': 'application/json'},
                        body: JSON.stringify({ image: e.target.result })
                    }).then(r => r.json())
                      .then(data => {
                          if (data.success) {
                              alert("✅ Image uploadée avec succès");
                              loadImageGallery();
                          }
                      });
                };
                reader.readAsDataURL(input.files[0]);
            }
        }

        function loadImageGallery() {
            fetch('/api/get-images')
                .then(r => r.json())
                .then(data => {
                    let gallery = document.getElementById('imageGallery');
                    let html = '';
                    for (let img of data.images) {
                        html += '<div style="text-align: center;">';
                        html += '<img src="/images/' + img + '" style="max-width: 100%; max-height: 100px; border-radius: 5px;">';
                        html += '<br><button onclick="useImage(\'' + img + '\')" style="margin-top: 5px; padding: 5px 10px;">Utiliser</button>';
                        html += '</div>';
                    }
                    gallery.innerHTML = html;
                });
        }

        function useImage(filename) {
            currentImageData = filename;
            document.getElementById('currentQuestionImagePreview').src = '/images/' + filename;
            document.getElementById('currentQuestionImagePreview').style.display = 'block';
        }

        function sendQuestion() {
            let q = document.getElementById('questionInput').value.trim();
            if (!q) { alert("Écrivez une question!"); return; }
            
            let data = { question: q };
            if (currentImageData) {
                data.image = currentImageData;
            }
            
            fetch('/api/question', {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify(data)
            }).then(() => {
                alert("✅ Question envoyée!");
                document.getElementById('questionInput').value = "";
            });
        }

        function activateBuzzer() {
            fetch('/api/activate-buzzer', { method: 'POST' })
                .then(() => alert("🔊 Buzzer activé!"));
        }

        function nextQuestion() {
            if (!confirm("Passer à la question suivante?")) return;
            fetch('/api/next-question', { method: 'POST' })
                .then(() => alert("⏭️ Question suivante"));
        }

        function clearQuestion() {
            document.getElementById('questionInput').value = "";
            document.getElementById('currentQuestionImagePreview').style.display = 'none';
            currentImageData = null;
        }

        function givePoints(name, pts) {
            fetch('/api/give-points', {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({ player: name, points: pts, status: pts===10?'validated':pts===5?'partial':'failed' })
            }).then(() => alert("✅ "+pts+" points à "+name));
        }

        function markWrongAnswer(name) {
            if (!confirm("Marquer comme incorrect?")) return;
            fetch('/api/wrong-answer', {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({ player: name, status: 'failed' })
            }).then(() => alert("❌ Réponse incorrecte"));
        }

        function removeAnswer(name) {
            if (!confirm("Supprimer cette réponse?")) return;
            fetch('/api/remove-answer', {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({ player: name })
            }).then(() => alert("🗑️ Réponse supprimée"));
        }

        function showTab(tab) {
            let tabs = ['poser','banque','stats','images'];
            for (let i = 0; i < tabs.length; i++) {
                let t = tabs[i];
                document.getElementById('tab-'+t+'-content').style.display = 'none';
                document.getElementById('tab-'+t).style.background = '#95a5a6';
            }
            document.getElementById('tab-'+tab+'-content').style.display = 'block';
            document.getElementById('tab-'+tab).style.background = '#3498db';
            if (tab === 'banque') loadQuestionBank();
            if (tab === 'stats') loadStats();
            if (tab === 'images') loadImageGallery();
        }

        function loadQuestionBank() {
            fetch('/api/get-question-bank').then(r=>r.json()).then(data => {
                let bank = data.bank || {};
                let total = 0;
                let html = '';
                for (let cat in bank) total += bank[cat].length;
                document.getElementById('totalQuestionsBadge').innerHTML = '📊 '+total+' questions';
                for (let cat in bank) {
                    if (bank[cat].length === 0) continue;
                    html += '<div style="margin-bottom:20px;"><h4>📁 '+cat+' ('+bank[cat].length+')</h4>';
                    html += '<div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(250px,1fr)); gap:10px;">';
                    for (let j = 0; j < bank[cat].length; j++) {
                        let q = bank[cat][j];
                        let color = q.difficulte==='facile'?'#2ecc71':q.difficulte==='moyen'?'#f39c12':'#e74c3c';
                        let typeIcon = q.type==='qcm'?'🔘':q.type==='vrai-faux'?'✓✗':'📝';
                        let typeText = q.type==='qcm'?'QCM':q.type==='vrai-faux'?'Vrai/Faux':'Texte';
                        html += '<div style="background:#f8f9fa; padding:15px; border-radius:10px; border-left:5px solid '+color+';">';
                        html += '<div style="display:flex; justify-content:space-between;"><span style="background:'+color+'; color:white; padding:3px 10px; border-radius:15px;">'+q.difficulte+'</span>';
                        html += '<span style="font-size:1.2em;" title="'+typeText+'">'+typeIcon+'</span></div>';
                        html += '<p style="font-weight:bold; margin:10px 0;">'+q.question+'</p>';
                        if (q.image) {
                            html += '<img src="/images/' + q.image + '" style="max-width:100%; max-height:80px; margin:5px 0; border-radius:5px;">';
                        }
                        html += '<div style="display:flex; justify-content:space-between;"><span style="color:#e67e22;">'+q.points+' pts</span>';
                        html += '<button onclick="useQuestion(\''+cat+'\',\''+q.id+'\')" style="background:#3498db; color:white; border:none; padding:5px 15px; border-radius:5px; cursor:pointer;">📤 Utiliser</button></div>';
                        html += '</div>';
                    }
                    html += '</div></div>';
                }
                document.getElementById('questionBankList').innerHTML = html || '<p style="text-align:center; padding:40px;">Aucune question</p>';
            });
        }

        function useQuestion(cat, id) {
            fetch('/api/use-question', {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({ category: cat, questionId: id })
            }).then(() => {
                alert("✅ Question chargée!");
                showTab('poser');
                setTimeout(() => fetch('/api/state').then(r=>r.json()).then(d => {
                    document.getElementById('currentQuestionText').textContent = d.currentQuestion;
                    if (d.currentQuestionImage) {
                        document.getElementById('currentQuestionImagePreview').src = '/images/' + d.currentQuestionImage;
                        document.getElementById('currentQuestionImagePreview').style.display = 'block';
                        currentImageData = d.currentQuestionImage;
                    }
                }), 100);
            });
        }

        function loadStats() {
            fetch('/api/get-question-bank').then(r=>r.json()).then(data => {
                let bank = data.bank || {};
                let total=0, qcm=0, vf=0;
                for (let cat in bank) {
                    total += bank[cat].length;
                    for (let j = 0; j < bank[cat].length; j++) {
                        let q = bank[cat][j];
                        if (q.type === 'qcm') qcm++;
                        else if (q.type === 'vrai-faux') vf++;
                    }
                }
                document.getElementById('totalQuestions').textContent = total;
                document.getElementById('totalQCM').textContent = qcm;
                document.getElementById('totalVF').textContent = vf;
                let catHtml = '';
                for (let cat in bank) {
                    if (bank[cat].length > 0) {
                        catHtml += '<div style="background:#f8f9fa; padding:10px; border-radius:5px; display:flex; justify-content:space-between;">';
                        catHtml += '<span>📁 '+cat+'</span><span style="background:#3498db; color:white; padding:2px 10px; border-radius:15px;">'+bank[cat].length+'</span></div>';
                    }
                }
                document.getElementById('categoryList').innerHTML = catHtml || '<p>Aucune catégorie</p>';
            });
        }

        let currentTimerDuration = 60;

        function setTimerDuration(seconds) {
            currentTimerDuration = seconds;
            
            document.getElementById('timer-30').style.opacity = '0.7';
            document.getElementById('timer-30').style.border = 'none';
            document.getElementById('timer-60').style.opacity = '0.7';
            document.getElementById('timer-60').style.border = 'none';
            document.getElementById('timer-90').style.opacity = '0.7';
            document.getElementById('timer-90').style.border = 'none';
            document.getElementById('timer-120').style.opacity = '0.7';
            document.getElementById('timer-120').style.border = 'none';
            
            document.getElementById('timer-' + seconds).style.opacity = '1';
            document.getElementById('timer-' + seconds).style.border = '2px solid #f1c40f';
            
            document.getElementById('currentTimerDuration').textContent = seconds;
            
            fetch('/api/set-timer-duration', {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({ duration: seconds })
            }).then(() => {
                console.log("✅ Timer réglé sur", seconds, "secondes");
            });
        }

        function loadTeams() {
            fetch('/api/get-teams')
                .then(r => r.json())
                .then(data => {
                    let teams = data.teams || {};
                    let players = data.players || {};
                    let container = document.getElementById('teamsList');
                    let html = '';
                    
                    let teamColors = {
                        'Rouge': 'team-red',
                        'Bleu': 'team-blue',
                        'Vert': 'team-green',
                        'Violet': 'team-purple',
                        'Orange': 'team-orange'
                    };
                    
                    for (let teamName in teams) {
                        let teamData = teams[teamName];
                        let color = teamData.color || 'Bleu';
                        let colorClass = teamColors[color] || 'team-blue';
                        let members = teamData.members || [];
                        let teamScore = teamData.score || 0;
                        
                        html += '<div class="team-card" style="border-color: ' + color.toLowerCase() + ';">';
                        html += '<div class="team-header">';
                        html += '<div class="team-color ' + colorClass + '"></div>';
                        html += '<div class="team-name">' + teamName + '</div>';
                        html += '<div class="team-score">' + teamScore + ' pts</div>';
                        html += '</div>';
                        
                        html += '<div class="team-members">';
                        for (let i = 0; i < members.length; i++) {
                            let member = members[i];
                            let memberScore = players[member] ? players[member].score || 0 : 0;
                            html += '<div class="team-member">';
                            html += '<span class="name">' + member + '</span>';
                            html += '<span class="score">' + memberScore + ' pts</span>';
                            html += '<div class="actions">';
                            html += '<button class="move-btn" onclick="movePlayer(\'' + member + '\')">↔️</button>';
                            html += '<button class="remove-btn" onclick="removeFromTeam(\'' + member + '\')">✖️</button>';
                            html += '</div></div>';
                        }
                        html += '</div></div>';
                    }
                    
                    container.innerHTML = html || '<p style="grid-column: 1/-1; text-align: center; color: #7f8c8d;">Aucune équipe créée</p>';
                    
                    let unassigned = document.getElementById('unassignedPlayers');
                    let uhtml = '';
                    for (let name in players) {
                        let data = players[name];
                        if (!data.team) {
                            uhtml += '<div class="player-item">';
                            uhtml += '<div class="info"><span class="name">' + name + '</span>';
                            uhtml += '<span class="score">' + (data.score || 0) + ' pts</span></div>';
                            uhtml += '<select onchange="assignToTeam(\'' + name + '\', this.value)">';
                            uhtml += '<option value="">Choisir une équipe</option>';
                            for (let team in teams) {
                                uhtml += '<option value="' + team + '">' + team + '</option>';
                            }
                            uhtml += '</select></div>';
                        }
                    }
                    unassigned.innerHTML = uhtml || '<p style="text-align: center; padding: 20px;">Tous les apprenants sont dans une équipe</p>';
                });
        }

        function createTeam() {
            let name = document.getElementById('newTeamName').value.trim();
            let color = document.getElementById('teamColor').value;
            if (!name) { alert("Nom d'équipe requis"); return; }
            
            fetch('/api/create-team', {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({ name: name, color: color })
            }).then(() => {
                document.getElementById('newTeamName').value = "";
                loadTeams();
            });
        }

        function assignToTeam(player, team) {
            if (!team) return;
            fetch('/api/assign-to-team', {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({ player: player, team: team })
            }).then(() => loadTeams());
        }

        function movePlayer(player) {
            let team = prompt("Nom de l'équipe de destination:");
            if (team) assignToTeam(player, team);
        }

        function removeFromTeam(player) {
            if (!confirm("Retirer " + player + " de son équipe?")) return;
            fetch('/api/remove-from-team', {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({ player: player })
            }).then(() => loadTeams());
        }

        function startTournament() {
            fetch('/api/start-tournament', { method: 'POST' })
                .then(() => alert("🏆 Tournoi démarré !"));
        }

        function endTournament() {
            fetch('/api/end-tournament', { method: 'POST' })
                .then(() => alert("🏁 Tournoi terminé"));
        }

        function updateBadgesStats(data) {
            if (!data.badges) return;
            let badges = data.badges;
            let container = document.getElementById('badgesStats');
            let html = '';
            
            for (let badgeId in badges) {
                let badge = badges[badgeId];
                html += '<div class="badge-stat">';
                html += '<div class="badge-icon">' + badge.icon + '</div>';
                html += '<div class="badge-name">' + badge.name + '</div>';
                html += '<div class="badge-count">' + (badge.unlocked ? badge.unlocked.length : 0) + ' débloqués</div>';
                html += '</div>';
            }
            
            container.innerHTML = html;
        }

        function updateGlobalStats(data) {
            let players = data.players || {};
            let playerCount = 0;
            let totalScore = 0;
            let totalAnswers = 0;
            
            for (let p in players) {
                playerCount++;
                totalScore += players[p].score || 0;
            }
            
            for (let a in data.answers) totalAnswers++;
            
            let statsContainer = document.getElementById('globalStats');
            let html = '';
            
            html += '<div class="stat-card"><div class="stat-value">' + playerCount + '</div><div class="stat-label">Apprenants</div></div>';
            html += '<div class="stat-card"><div class="stat-value">' + totalScore + '</div><div class="stat-label">Points totaux</div></div>';
            html += '<div class="stat-card"><div class="stat-value">' + totalAnswers + '</div><div class="stat-label">Réponses</div></div>';
            html += '<div class="stat-card"><div class="stat-value">' + data.questionNumber + '</div><div class="stat-label">Questions</div></div>';
            
            statsContainer.innerHTML = html;
        }

        function downloadResults(type) {
            if (!type) type = 'complet';
            fetch('/api/get-csv?type=' + type)
                .then(response => response.blob())
                .then(blob => {
                    let url = window.URL.createObjectURL(blob);
                    let a = document.createElement('a');
                    a.href = url;
                    
                    let date = new Date();
                    let dateStr = date.toISOString().split('T')[0];
                    let timeStr = date.toTimeString().split(' ')[0].replace(/:/g, '-');
                    
                    let filename = 'quiz-';
                    if (type === 'complet') filename += 'complet';
                    else if (type === 'scores') filename += 'classement';
                    else if (type === 'reponses') filename += 'reponses';
                    
                    a.download = filename + '-' + dateStr + '-' + timeStr + '.csv';
                    
                    document.body.appendChild(a);
                    a.click();
                    document.body.removeChild(a);
                    window.URL.revokeObjectURL(url);
                    
                    alert("✅ Téléchargement terminé !");
                })
                .catch(error => {
                    console.error('Erreur:', error);
                    alert("❌ Erreur lors du téléchargement");
                });
        }

        function copyResultsToClipboard() {
            fetch('/api/get-csv?type=complet')
                .then(response => response.text())
                .then(text => {
                    navigator.clipboard.writeText(text).then(() => {
                        alert("📋 Données copiées dans le presse-papier !");
                    }).catch(() => {
                        alert("❌ Erreur de copie");
                    });
                });
        }

        function updateTrainerPanel() {
            fetch('/api/state').then(r => r.json()).then(data => {
                document.getElementById('currentQuestionText').textContent = data.currentQuestion;
                document.getElementById('questionNumber').textContent = data.questionNumber || 1;
                
                let timer = document.getElementById('globalTimer');
                let status = document.getElementById('timerStatus');
                if (data.timerActive && data.timeLeft>0) {
                    timer.textContent = data.timeLeft + 's';
                    status.textContent = '⏳ En cours...';
                    status.className = 'timer-status active';
                } else {
                    timer.textContent = '--';
                    status.textContent = data.buzzedPlayer ? '✅ Réponse en cours' : '(démarre après buzz)';
                    status.className = 'timer-status';
                }
                
                let players = data.players || {};
                let pc = 0;
                for (let p in players) pc++;
                document.getElementById('playerCount').textContent = pc;
                document.getElementById('activeCount').textContent = pc;
                document.getElementById('buzzedCount').textContent = data.buzzedPlayer ? 1 : 0;
                let ansCount = 0;
                for (let a in data.answers) ansCount++;
                document.getElementById('answeredCount').textContent = ansCount;
                
                updateBadgesStats(data);
                updateGlobalStats(data);
                loadTeams();
                
                let ahtml = '';
                for (let player in data.answers) {
                    let answer = data.answers[player];
                    ahtml += '<div class="answer-item"><div class="player">👤 ' + player + '</div>';
                    ahtml += '<div class="answer">' + answer + '</div>';
                    ahtml += '<div class="answer-actions">';
                    ahtml += '<button class="action-btn add-points" onclick="givePoints(\'' + player + '\',10)">✅ +10</button>';
                    ahtml += '<button class="action-btn add-points" onclick="givePoints(\'' + player + '\',5)">👍 +5</button>';
                    ahtml += '<button class="action-btn wrong" onclick="markWrongAnswer(\'' + player + '\')">❌ 0</button>';
                    ahtml += '<button class="action-btn remove" onclick="removeAnswer(\'' + player + '\')">🗑️</button>';
                    ahtml += '</div></div>';
                }
                document.getElementById('answersPanel').innerHTML = ahtml || '<p style="text-align:center; padding:20px;">Aucune réponse</p>';
            });
        }

        setInterval(updateTrainerPanel, 1000);
        setInterval(loadTeams, 2000);
        updateTrainerPanel();
        loadTeams();
        showTab('poser');
    </script>
</body>
</html>`);
    }

    // ========================================
    // API ENDPOINTS
    // ========================================
    else if (pathname === '/api/state') {
        res.writeHead(200, {'Content-Type': 'application/json'});
        let stateWithTimer = {
            ...gameState,
            timerDuration: timerDuration,
            teams: gameState.teams,
            badges: gameState.badges,
            tournamentMode: gameState.tournamentMode,
            tournamentRound: gameState.tournamentRound,
            tournamentMatches: gameState.tournamentMatches
        };
        res.end(JSON.stringify(stateWithTimer));
    }
    else if (pathname === '/api/join' && req.method === 'POST') {
        let body = '';
        req.on('data', chunk => body += chunk);
        req.on('end', () => {
            let data = JSON.parse(body);
            if (!gameState.players[data.name]) {
                gameState.players[data.name] = { 
                    score: 0, 
                    joinedAt: new Date(),
                    hasBuzzed: false,
                    hasAnswered: false,
                    status: null,
                    team: null
                };
                gameState.playerStats[data.name] = {
                    buzzCount: 0,
                    firstBuzzCount: 0,
                    correctAnswers: 0,
                    totalAnswers: 0,
                    questionsParticipated: 0
                };
            }
            res.writeHead(200);
            res.end();
        });
    }
    else if (pathname === '/api/get-teams' && req.method === 'GET') {
        res.writeHead(200, {'Content-Type': 'application/json'});
        res.end(JSON.stringify({ 
            teams: gameState.teams || {},
            players: gameState.players
        }));
    }
    else if (pathname === '/api/create-team' && req.method === 'POST') {
        let body = '';
        req.on('data', chunk => body += chunk);
        req.on('end', () => {
            let data = JSON.parse(body);
            if (!gameState.teams) gameState.teams = {};
            gameState.teams[data.name] = {
                color: data.color || 'Bleu',
                members: [],
                score: 0,
                createdAt: new Date()
            };
            console.log("✅ Équipe créée:", data.name);
            res.writeHead(200);
            res.end();
        });
    }
    else if (pathname === '/api/join-team' && req.method === 'POST') {
        let body = '';
        req.on('data', chunk => body += chunk);
        req.on('end', () => {
            let data = JSON.parse(body);
            if (gameState.teams && gameState.teams[data.team]) {
                for (let t in gameState.teams) {
                    let idx = gameState.teams[t].members.indexOf(data.player);
                    if (idx !== -1) gameState.teams[t].members.splice(idx, 1);
                }
                gameState.teams[data.team].members.push(data.player);
                if (gameState.players[data.player]) {
                    gameState.players[data.player].team = data.team;
                }
                console.log("👥", data.player, "a rejoint", data.team);
            }
            res.writeHead(200);
            res.end();
        });
    }
    else if (pathname === '/api/assign-to-team' && req.method === 'POST') {
        let body = '';
        req.on('data', chunk => body += chunk);
        req.on('end', () => {
            let data = JSON.parse(body);
            if (gameState.teams && gameState.teams[data.team]) {
                for (let t in gameState.teams) {
                    let idx = gameState.teams[t].members.indexOf(data.player);
                    if (idx !== -1) gameState.teams[t].members.splice(idx, 1);
                }
                gameState.teams[data.team].members.push(data.player);
                if (gameState.players[data.player]) {
                    gameState.players[data.player].team = data.team;
                }
                console.log("👤", data.player, "assigné à", data.team);
            }
            res.writeHead(200);
            res.end();
        });
    }
    else if (pathname === '/api/remove-from-team' && req.method === 'POST') {
        let body = '';
        req.on('data', chunk => body += chunk);
        req.on('end', () => {
            let data = JSON.parse(body);
            for (let t in gameState.teams) {
                let idx = gameState.teams[t].members.indexOf(data.player);
                if (idx !== -1) {
                    gameState.teams[t].members.splice(idx, 1);
                    if (gameState.players[data.player]) {
                        gameState.players[data.player].team = null;
                    }
                    console.log("👤", data.player, "retiré de", t);
                    break;
                }
            }
            res.writeHead(200);
            res.end();
        });
    }
    else if (pathname === '/api/get-team-info' && req.method === 'GET') {
        let parsedUrl = url.parse(req.url, true);
        let query = parsedUrl.query;
        let teamName = query.team;
        
        let team = gameState.teams && gameState.teams[teamName];
        let score = 0;
        if (team && team.members) {
            for (let i = 0; i < team.members.length; i++) {
                let m = team.members[i];
                if (gameState.players[m]) score += gameState.players[m].score || 0;
            }
            team.score = score;
        }
        
        res.writeHead(200, {'Content-Type': 'application/json'});
        res.end(JSON.stringify({ 
            name: teamName,
            color: team ? team.color : 'Bleu',
            members: team ? team.members : [],
            score: score
        }));
    }
    else if (pathname === '/api/question' && req.method === 'POST') {
        let body = '';
        req.on('data', chunk => body += chunk);
        req.on('end', () => {
            let data = JSON.parse(body);
            gameState.currentQuestion = data.question;
            gameState.currentQuestionType = "texte";
            if (data.image) {
                gameState.currentQuestionImage = data.image;
            }
            resetGameForNewQuestion();
            for (let p in gameState.players) {
                gameState.players[p].hasBuzzed = false;
                gameState.players[p].hasAnswered = false;
                gameState.players[p].status = null;
            }
            console.log("📝 Nouvelle question texte:", data.question);
            res.writeHead(200);
            res.end();
        });
    }
    else if (pathname === '/api/buzz' && req.method === 'POST') {
        let body = '';
        req.on('data', chunk => body += chunk);
        req.on('end', () => {
            let data = JSON.parse(body);
            if (gameState.buzzerActive && !gameState.buzzedPlayer) {
                gameState.buzzedPlayer = data.player;
                gameState.timerActive = true;
                startTimer();
                if (gameState.players[data.player]) {
                    gameState.players[data.player].hasBuzzed = true;
                    if (gameState.playerStats[data.player]) {
                        gameState.playerStats[data.player].firstBuzzCount++;
                        gameState.playerStats[data.player].questionsParticipated++;
                    }
                }
                console.log("🔔", data.player, "a buzzé!");
            }
            res.writeHead(200);
            res.end();
        });
    }
    else if (pathname === '/api/cancel-buzz' && req.method === 'POST') {
        let body = '';
        req.on('data', chunk => body += chunk);
        req.on('end', () => {
            let data = JSON.parse(body);
            if (gameState.buzzedPlayer === data.player) {
                gameState.buzzedPlayer = null;
                gameState.timerActive = false;
                if (gameState.players[data.player]) {
                    gameState.players[data.player].hasBuzzed = false;
                    if (gameState.playerStats[data.player]) {
                        gameState.playerStats[data.player].firstBuzzCount--;
                    }
                }
                console.log(data.player, "a annulé son buzz");
            }
            res.writeHead(200);
            res.end();
        });
    }
    else if (pathname === '/api/answer' && req.method === 'POST') {
        let body = '';
        req.on('data', chunk => body += chunk);
        req.on('end', () => {
            let data = JSON.parse(body);
            gameState.answers[data.player] = data.answer;
            if (gameState.players[data.player]) {
                gameState.players[data.player].hasAnswered = true;
                gameState.players[data.player].answeredAt = new Date();
                gameState.players[data.player].status = 'pending';
                if (gameState.playerStats[data.player]) {
                    gameState.playerStats[data.player].totalAnswers++;
                }
            }
            console.log("📝", data.player, "a répondu");
            res.writeHead(200);
            res.end();
        });
    }
    else if (pathname === '/api/give-points' && req.method === 'POST') {
        let body = '';
        req.on('data', chunk => body += chunk);
        req.on('end', () => {
            let data = JSON.parse(body);
            if (gameState.players[data.player]) {
                gameState.players[data.player].score += data.points;
                gameState.players[data.player].status = data.status || (data.points === 10 ? 'validated' : 'partial');
                gameState.questionStatus[data.player] = data.status || (data.points === 10 ? 'validated' : 'partial');
                
                if (data.status === 'validated' || data.points === 10) {
                    if (gameState.playerStats[data.player]) {
                        gameState.playerStats[data.player].correctAnswers++;
                    }
                }
                
                let team = gameState.players[data.player].team;
                if (team && gameState.teams && gameState.teams[team]) {
                    let teamScore = 0;
                    for (let i = 0; i < gameState.teams[team].members.length; i++) {
                        let m = gameState.teams[team].members[i];
                        if (gameState.players[m]) teamScore += gameState.players[m].score || 0;
                    }
                    gameState.teams[team].score = teamScore;
                }
                
                checkAndAwardBadges(data.player);
                console.log("✅", data.points, "points à", data.player);
            }
            res.writeHead(200);
            res.end();
        });
    }
    else if (pathname === '/api/wrong-answer' && req.method === 'POST') {
        let body = '';
        req.on('data', chunk => body += chunk);
        req.on('end', () => {
            let data = JSON.parse(body);
            if (gameState.players[data.player]) {
                gameState.players[data.player].status = 'failed';
                gameState.questionStatus[data.player] = 'failed';
                console.log("❌ Mauvaise réponse pour", data.player);
            }
            res.writeHead(200);
            res.end();
        });
    }
    else if (pathname === '/api/remove-answer' && req.method === 'POST') {
        let body = '';
        req.on('data', chunk => body += chunk);
        req.on('end', () => {
            let data = JSON.parse(body);
            delete gameState.answers[data.player];
            if (gameState.players[data.player]) {
                gameState.players[data.player].hasAnswered = false;
                gameState.players[data.player].status = null;
                delete gameState.questionStatus[data.player];
            }
            console.log("🗑️ Réponse supprimée pour", data.player);
            res.writeHead(200);
            res.end();
        });
    }
    else if (pathname === '/api/activate-buzzer' && req.method === 'POST') {
        gameState.buzzerActive = true;
        console.log("🔊 Buzzer activé");
        res.writeHead(200);
        res.end();
    }
    else if (pathname === '/api/next-question' && req.method === 'POST') {
        gameState.currentQuestion = "Préparez-vous pour la prochaine question...";
        gameState.currentQuestionType = "texte";
        gameState.currentQuestionImage = null;
        resetGameForNewQuestion();
        for (let p in gameState.players) {
            gameState.players[p].hasBuzzed = false;
            gameState.players[p].hasAnswered = false;
            gameState.players[p].status = null;
        }
        gameState.answers = {};
        gameState.questionStatus = {};
        console.log("⏭️ Question suivante");
        res.writeHead(200);
        res.end();
    }
    else if (pathname === '/api/get-question-bank' && req.method === 'GET') {
        res.writeHead(200, {'Content-Type': 'application/json'});
        res.end(JSON.stringify({ bank: questionBank, categories: Object.keys(questionBank) }));
    }
    else if (pathname === '/api/use-question' && req.method === 'POST') {
        let body = '';
        req.on('data', chunk => body += chunk);
        req.on('end', () => {
            let data = JSON.parse(body);
            let question = null;
            if (questionBank[data.category]) {
                for (let i = 0; i < questionBank[data.category].length; i++) {
                    if (questionBank[data.category][i].id === data.questionId) {
                        question = questionBank[data.category][i];
                        break;
                    }
                }
            }
            if (question) {
                gameState.currentQuestion = question.question;
                gameState.currentQuestionType = question.type;
                if (question.image) {
                    gameState.currentQuestionImage = question.image;
                }
                if (question.type === 'qcm' || question.type === 'vrai-faux') {
                    gameState.currentQuestionOptions = question.options;
                    gameState.currentCorrectAnswer = question.correct;
                } else {
                    gameState.currentQuestionOptions = [];
                    gameState.currentCorrectAnswer = null;
                }
                resetGameForNewQuestion();
                console.log("✅ Question utilisée:", question.question.substring(0,40)+"...", "Type:", question.type);
            }
            res.writeHead(200);
            res.end();
        });
    }
    else if (pathname === '/api/get-csv' && req.method === 'GET') {
        let parsedUrl = url.parse(req.url, true);
        let query = parsedUrl.query;
        let exportType = query.type || 'complet';
        
        res.writeHead(200, {
            'Content-Type': 'text/csv; charset=utf-8',
            'Content-Disposition': 'attachment; filename="quiz-resultats.csv"'
        });
        
        let csv = '';
        let date = new Date().toLocaleString();

        csv += '=== RAPPORT DE SESSION ULTRA ===\n';
        csv += 'Date d\'export,' + date + '\n';
        csv += 'Nombre de questions,' + gameState.questionNumber + '\n';
        let playerCount = 0;
        for (let p in gameState.players) playerCount++;
        csv += 'Nombre d\'apprenants,' + playerCount + '\n';
        let teamCount = 0;
        for (let t in gameState.teams) teamCount++;
        csv += 'Nombre d\'équipes,' + teamCount + '\n';
        csv += 'Mode tournoi,' + (gameState.tournamentMode ? 'Actif' : 'Inactif') + '\n';
        csv += '\n';

        csv += '=== BADES DÉBLOQUÉS ===\n';
        for (let badgeId in gameState.badges) {
            let badge = gameState.badges[badgeId];
            csv += badge.icon + ' ' + badge.name + ',' + (badge.unlocked ? badge.unlocked.length : 0) + ' joueurs\n';
        }
        csv += '\n';

        csv += '=== CLASSEMENT DES ÉQUIPES ===\n';
        csv += 'Équipe,Score,Membres\n';
        
        let teams = gameState.teams || {};
        for (let team in teams) {
            let data = teams[team];
            csv += team + ',' + (data.score || 0) + ',"';
            if (data.members) {
                for (let i = 0; i < data.members.length; i++) {
                    if (i > 0) csv += ', ';
                    csv += data.members[i];
                }
            }
            csv += '"\n';
        }
        csv += '\n';

        csv += '=== CLASSEMENT INDIVIDUEL ===\n';
        csv += 'Rang,Nom,Équipe,Score,Réponses données,Dernière activité\n';
        
        let playersArray = [];
        for (let name in gameState.players) {
            playersArray.push([name, gameState.players[name]]);
        }
        playersArray.sort(function(a, b) {
            return (b[1].score || 0) - (a[1].score || 0);
        });
        
        for (let i = 0; i < playersArray.length; i++) {
            let name = playersArray[i][0];
            let data = playersArray[i][1];
            let reponses = 0;
            for (let a in gameState.answers) {
                if (a === name) reponses++;
            }
            let derniereActivite = data.answeredAt ? new Date(data.answeredAt).toLocaleTimeString() : 'N/A';
            let team = data.team || 'Aucune';
            csv += (i+1) + ',' + name + ',' + team + ',' + (data.score || 0) + ',' + reponses + ',' + derniereActivite + '\n';
        }
        
        csv += '\n';

        if (exportType === 'complet' || exportType === 'reponses') {
            csv += '=== DÉTAIL DES RÉPONSES ===\n';
            csv += 'Apprenant,Équipe,Réponse,Horodatage,Statut\n';
            
            let answers = gameState.answers || {};
            let questionStatus = gameState.questionStatus || {};
            
            for (let player in answers) {
                let answer = answers[player];
                let status = questionStatus[player] || 'pending';
                let statusLabel = {
                    'validated': '✅ Validé',
                    'partial': '👍 Partiel',
                    'failed': '❌ Échoué',
                    'pending': '⏳ En attente'
                }[status] || status;
                
                let team = gameState.players[player] ? gameState.players[player].team || 'Aucune' : 'Aucune';
                let escapedAnswer = answer.replace(/"/g, '""');
                csv += '"' + player + '","' + team + '","' + escapedAnswer + '",' + new Date().toLocaleTimeString() + ',' + statusLabel + '\n';
            }
            
            csv += '\n';
        }

        if (exportType === 'complet' || exportType === 'scores') {
            csv += '=== INFORMATIONS SESSION ===\n';
            csv += 'Question actuelle,' + gameState.currentQuestion + '\n';
            csv += 'Type de question,' + (gameState.currentQuestionType || 'texte') + '\n';
            csv += 'Joueur ayant buzzé,' + (gameState.buzzedPlayer || 'Aucun') + '\n';
            csv += 'Timer actif,' + (gameState.timerActive ? 'Oui' : 'Non') + '\n';
            csv += 'Temps restant,' + gameState.timeLeft + 's\n';
            csv += 'Durée configurée,' + timerDuration + 's\n';
        }

        res.end(csv);
    }
    else if (pathname === '/api/set-timer-duration' && req.method === 'POST') {
        let body = '';
        req.on('data', chunk => body += chunk);
        req.on('end', () => {
            let data = JSON.parse(body);
            timerDuration = data.duration;
            console.log("⏱️ Timer réglé sur", timerDuration, "secondes");
            res.writeHead(200);
            res.end();
        });
    }
    else if (pathname === '/api/start-tournament' && req.method === 'POST') {
        startTournament();
        res.writeHead(200);
        res.end();
    }
    else if (pathname === '/api/end-tournament' && req.method === 'POST') {
        endTournament();
        res.writeHead(200);
        res.end();
    }
    else if (pathname === '/api/set-theme' && req.method === 'POST') {
        let body = '';
        req.on('data', chunk => body += chunk);
        req.on('end', () => {
            let data = JSON.parse(body);
            if (data.theme) gameState.theme = data.theme;
            if (data.accent) gameState.accentColor = data.color || '#3498db';
            console.log("🎨 Thème réglé sur", data.theme || data.accent);
            res.writeHead(200);
            res.end();
        });
    }
    else if (pathname === '/api/upload-image' && req.method === 'POST') {
        let body = '';
        req.on('data', chunk => body += chunk);
        req.on('end', () => {
            let data = JSON.parse(body);
            let imageData = data.image;
            // Ici on simule le stockage de l'image
            let filename = 'img_' + Date.now() + '.jpg';
            gameState.uploadedImages[filename] = imageData;
            console.log("🖼️ Image uploadée:", filename);
            res.writeHead(200, {'Content-Type': 'application/json'});
            res.end(JSON.stringify({ success: true, filename: filename }));
        });
    }
    else if (pathname === '/api/get-images' && req.method === 'GET') {
        res.writeHead(200, {'Content-Type': 'application/json'});
        res.end(JSON.stringify({ images: Object.keys(gameState.uploadedImages) }));
    }
    else if (pathname.startsWith('/images/')) {
        let filename = pathname.substring(8);
        let imageData = gameState.uploadedImages[filename];
        if (imageData) {
            let base64Data = imageData.replace(/^data:image\/\w+;base64,/, '');
            let imgBuffer = Buffer.from(base64Data, 'base64');
            res.writeHead(200, {
                'Content-Type': 'image/jpeg',
                'Content-Length': imgBuffer.length
            });
            res.end(imgBuffer);
        } else {
            res.writeHead(404);
            res.end();
        }
    }
    else {
        res.writeHead(404);
        res.end('Page non trouvée');
    }
});

server.listen(3000, '0.0.0.0', () => {
    console.log('══════════════════════════════════════════════════════════');
    console.log('🚀 QUIZ ULTIMATE - SERVEUR PRÊT !');
    console.log('══════════════════════════════════════════════════════════');
    console.log('');
    console.log('⭐ MODE ULTIMATE COMPLET ⭐');
    console.log('   ✅ ÉTAPE 1 : Banque de questions (6 questions)');
    console.log('   ✅ ÉTAPE 2 : Export CSV (3 formats)');
    console.log('   ✅ ÉTAPE 3 : Timer personnalisable (30s, 60s, 90s, 120s)');
    console.log('   ✅ ÉTAPE 4 : Types de questions (QCM, Vrai/Faux, Texte)');
    console.log('   ✅ ÉTAPE 5 : Système d\'équipes avec couleurs');
    console.log('   ✅ ÉTAPE 6 : Badges et récompenses (6 badges)');
    console.log('   ✅ ÉTAPE 7 : Graphiques et statistiques');
    console.log('   ✅ ÉTAPE 8 : Mode tournoi avec élimination');
    console.log('   ✅ NOUVEAU : Thèmes personnalisables (clair/sombre)');
    console.log('   ✅ NOUVEAU : Mode nuit automatique');
    console.log('   ✅ NOUVEAU : Questions avec images');
    console.log('');
    console.log('🎨 NOUVELLES FONCTIONNALITÉS :');
    console.log('   • 🎨 Thèmes : 2 thèmes (clair/nuit) + 5 couleurs d\'accent');
    console.log('   • 🌙 Mode nuit : S\'active automatiquement entre 19h et 7h');
    console.log('   • 🖼️ Images : Ajoutez des images à vos questions');
    console.log('');
    console.log('🏅 BADGES DISPONIBLES :');
    console.log('   • ⚡ Éclair : 5 buzzs en premier');
    console.log('   • 🧠 Sage : 10 bonnes réponses');
    console.log('   • 🎯 Expert : 100% de réussite sur 5 questions');
    console.log('   • 🦾 Persévérant : Participer à 10 questions');
    console.log('   • 👥 Esprit d\'équipe : Son équipe gagne un tournoi');
    console.log('   • 🏆 Champion : Gagner un tournoi');
    console.log('');
    console.log('📱 PAGES :');
    console.log('   • Accueil    : http://localhost:3000');
    console.log('   • Formateur  : http://localhost:3000/trainer');
    console.log('   • Apprenant  : http://localhost:3000/student');
    console.log('');
    console.log('👥 POUR LES ÉLÈVES :');
    console.log('   http://192.168.68.107:3000');
    console.log('══════════════════════════════════════════════════════════');
});
