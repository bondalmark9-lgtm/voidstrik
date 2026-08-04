(function () {
  'use strict';

  angular.module('animeShooter', [])
    .controller('MainCtrl', ['$scope', '$timeout', function ($scope, $timeout) {
      const vm = this;

      /* ================= STATIC DATA ================= */

      const ASSET_BASE = 'src/assets/images/';

      vm.players = [
        { name: 'SAKURA', desc: 'Balanced striker, twin blossom cannon.', primary: '#ff2e93', secondary: '#ffd1e8', speedStat: 65, fireStat: 60, dmgStat: 55, speed: 6.2, fireRate: 230, dmg: 1, img: ASSET_BASE + 'players/sakura.png' },
        { name: 'KAITO', desc: 'Rapid interceptor, thin but relentless.', primary: '#00e5ff', secondary: '#c6faff', speedStat: 90, fireStat: 85, dmgStat: 30, speed: 8.0, fireRate: 140, dmg: 1, img: ASSET_BASE + 'players/kaito.png' },
        { name: 'RAIDEN', desc: 'Heavy gunship, slow and devastating.', primary: '#8b5cf6', secondary: '#e4d6ff', speedStat: 40, fireStat: 35, dmgStat: 90, speed: 4.6, fireRate: 340, dmg: 3, img: ASSET_BASE + 'players/raiden.png' },
        { name: 'NOVA', desc: 'Glass cannon, blistering fire rate.', primary: '#ffd23f', secondary: '#fff3c4', speedStat: 70, fireStat: 95, dmgStat: 45, speed: 6.6, fireRate: 110, dmg: 1, img: ASSET_BASE + 'players/nova.png' }
      ];

      vm.maps = [
        { name: 'SAKURA SKY', desc: 'Petals drift over a pink dusk.', sky: ['#3a1030', '#ff2e93'], particle: 'petals', accent: '#ff2e93', img: ASSET_BASE + 'maps/sakura_sky.jpg' },
        { name: 'NEON CITY', desc: 'Skyline streaks beneath violet clouds.', sky: ['#0a0e2e', '#5b21b6'], particle: 'streaks', accent: '#00e5ff', img: ASSET_BASE + 'maps/neon_city.jpg' },
        { name: 'STAR VOID', desc: 'Silent deep space, endless stars.', sky: ['#02030c', '#141a3d'], particle: 'stars', accent: '#8b5cf6', img: ASSET_BASE + 'maps/star_void.jpg' },
        { name: 'CRIMSON CALDERA', desc: 'Embers rise over a molten horizon.', sky: ['#2b0705', '#7a1f0d'], particle: 'embers', accent: '#ff4655', img: ASSET_BASE + 'maps/crimson_caldera.jpg' }
      ];

      const ENEMY_IMG = ASSET_BASE + 'enemies/drone.png';
      const BOSS_IMG = ASSET_BASE + 'enemies/boss.png';
      const BULLET_PLAYER_IMG = ASSET_BASE + 'ui/bullet_player.png';
      const BULLET_ENEMY_IMG = ASSET_BASE + 'ui/bullet_enemy.png';

      vm.tierMeta = [
        { name: 'ROOKIE WING', from: 1, to: 10, color: '#00e5ff' },
        { name: 'STORM WING', from: 11, to: 20, color: '#8b5cf6' },
        { name: 'BLOSSOM WING', from: 21, to: 30, color: '#ff2e93' },
        { name: 'INFERNO WING', from: 31, to: 40, color: '#ffd23f' },
        { name: 'VOID WING', from: 41, to: 50, color: '#ff4655' }
      ];
      vm.tiers = vm.tierMeta.map(function (t) {
        const nums = [];
        for (let i = t.from; i <= t.to; i++) nums.push(i);
        return angular.extend({}, t, { nums: nums });
      });

      vm.livesSlots = [0, 1, 2];

      const GameDb = window.GameDb;
      vm.currentUser = null;
      vm.screen = 'signIn';
      vm.authMode = 'signIn';
      GameDb.getCurrentUser().then(function (user) {
        $scope.$applyAsync(function () {
          vm.currentUser = user;
          if (user) {
            applyUserProgress(user);
            vm.screen = 'menu';
          }
        });
      }).catch(function () {
        $scope.$applyAsync(function () {
          vm.screen = 'signIn';
        });
      });
      vm.auth = {
        username: '',
        email: '',
        password: ''
      };
      vm.authError = '';
      vm.authBusy = false;
      vm.selectedPlayer = 0;
      vm.selectedMap = 0;
      vm.unlockedLevel = 1;
      vm.level = 1;
      vm.score = 0;
      vm.lives = 3;
      vm.bossActive = false;
      vm.bossHpPct = 100;
      vm.spawned = 0;
      vm.enemiesAlive = 0;
      vm.levelCfg = {};
      vm.isTouch = ('ontouchstart' in window);

      const defaultSettings = {
        sfxVol: 0.7,
        musicVol: 0.4,
        difficulty: 'normal',
        scheme: 'arrows',
        screenShake: true
      };
      vm.settings = angular.copy(defaultSettings);

      applyUserProgress(vm.currentUser);

      vm.goTo = function (screen) { vm.screen = screen; };
      vm.showAuth = function (mode) {
        vm.authMode = mode;
        vm.screen = mode;
        vm.authError = '';
      };
      vm.submitAuth = function () {
        vm.authError = '';
        vm.authBusy = true;
        const action = vm.authMode === 'signUp' ? GameDb.signUp(vm.auth) : GameDb.signIn(vm.auth);
        action.then(function (user) {
          $scope.$applyAsync(function () {
            vm.currentUser = user;
            vm.auth.password = '';
            vm.authBusy = false;
            applyUserProgress(user);
            vm.screen = 'menu';
          });
        }).catch(function (error) {
          $scope.$applyAsync(function () {
            vm.authBusy = false;
            vm.authError = error.message || 'Unable to continue.';
          });
        });
      };
      vm.signOut = function () {
        GameDb.signOut();
        vm.currentUser = null;
        vm.screen = 'signIn';
        vm.authMode = 'signIn';
        vm.auth.password = '';
      };
      vm.selectPlayer = function (i) { vm.selectedPlayer = i; saveProfile(); };
      vm.selectMap = function (i) { vm.selectedMap = i; saveProfile(); };

      vm.startLevel = function (n) {
        if (n > vm.unlockedLevel) return;
        vm.level = n;
        vm.score = 0;
        vm.lives = 3;
        beginLevel();
        vm.screen = 'game';
      };
      vm.nextLevel = function () {
        vm.level = Math.min(vm.level + 1, 50);
        beginLevel();
        vm.screen = 'game';
      };
      vm.restartLevel = function () {
        vm.score = 0;
        vm.lives = 3;
        beginLevel();
        vm.screen = 'game';
      };
      vm.pauseGame = function () { if (vm.screen === 'game') vm.screen = 'pause'; };
      vm.resumeGame = function () { vm.screen = 'game'; };
      vm.quitToMenu = function () { vm.screen = 'menu'; };
      vm.applyMusicVolume = function () { setMusicGain(vm.settings.musicVol); saveProfile(); };
      vm.saveSettings = saveProfile;
      vm.setKey = function (k, v) { keys[k] = v; };

      function applyUserProgress(user) {
        if (!user || !user.progress) return;
        const progress = user.progress;
        vm.unlockedLevel = Math.max(1, Math.min(50, progress.unlockedLevel || 1));
        vm.selectedPlayer = Math.max(0, Math.min(vm.players.length - 1, progress.selectedPlayer || 0));
        vm.selectedMap = Math.max(0, Math.min(vm.maps.length - 1, progress.selectedMap || 0));
        vm.settings = angular.extend(angular.copy(defaultSettings), progress.settings || {});
      }

      function saveProfile() {
        if (!vm.currentUser) return;
        const user = GameDb.saveProgress(vm.currentUser.id, {
          unlockedLevel: vm.unlockedLevel,
          selectedPlayer: vm.selectedPlayer,
          selectedMap: vm.selectedMap,
          settings: angular.copy(vm.settings)
        });
        if (user) vm.currentUser = user;
      }

      function difficultyMult() {
        return { easy: 0.72, normal: 1, hard: 1.4 }[vm.settings.difficulty] || 1;
      }

      function levelConfig(n) {
        const boss = (n % 10 === 0);
        const mult = difficultyMult();
        return {
          boss: boss,
          enemyCount: boss ? 1 : Math.min(6 + Math.floor(n * 1.4), 42),
          enemyHp: Math.max(1, Math.ceil((boss ? (14 + n * 1.6) : (1 + Math.floor(n / 6))) * mult)),
          enemySpeed: (boss ? 1.1 : (1.3 + n * 0.028)) * mult,
          spawnInterval: Math.max(1300 - n * 14, 320),
          enemyFireChance: Math.min(0.0015 + n * 0.00035, 0.02) * mult,
          bulletSpeed: (boss ? 3.2 : 2.6 + n * 0.02) * (0.85 + mult * 0.15)
        };
      }

      const canvas = document.getElementById('gameCanvas');
      const ctx = canvas.getContext('2d');
      let W = 0, H = 0, DPR = Math.min(window.devicePixelRatio || 1, 2);

      const imgCache = {};
      function getImg(src) {
        if (!imgCache[src]) { const im = new Image(); im.src = src; imgCache[src] = im; }
        return imgCache[src];
      }
      function drawImgCentered(img, x, y, w, h, alpha) {
        if (!img.complete || !img.naturalWidth) return;
        ctx.save();
        if (alpha !== undefined) ctx.globalAlpha = alpha;
        ctx.drawImage(img, x - w / 2, y - h / 2, w, h);
        ctx.restore();
      }
      function drawImgCover(img, x, y, w, h) {
        if (!img.complete || !img.naturalWidth) return false;
        const ir = img.naturalWidth / img.naturalHeight;
        const tr = w / h;
        let sx, sy, sw, sh;
        if (ir > tr) { sh = img.naturalHeight; sw = sh * tr; sx = (img.naturalWidth - sw) / 2; sy = 0; }
        else { sw = img.naturalWidth; sh = sw / tr; sx = 0; sy = (img.naturalHeight - sh) / 2; }
        ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
        return true;
      }
      vm.players.forEach(function (p) { getImg(p.img); });
      vm.maps.forEach(function (m) { getImg(m.img); });
      getImg(ENEMY_IMG); getImg(BOSS_IMG); getImg(BULLET_PLAYER_IMG); getImg(BULLET_ENEMY_IMG);

      function resize() {
        W = window.innerWidth; H = window.innerHeight;
        canvas.width = W * DPR; canvas.height = H * DPR;
        canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
        ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      }
      window.addEventListener('resize', resize);
      resize();

      const keys = { left: false, right: false, fire: false };
      window.addEventListener('keydown', function (e) {
        handleKey(e.key, true);
        if (e.key === 'Escape') { $scope.$applyAsync(function () { vm.pauseGame(); }); }
      });
      window.addEventListener('keyup', function (e) { handleKey(e.key, false); });
      function handleKey(key, val) {
        const scheme = vm.settings.scheme;
        const k = key.length === 1 ? key.toLowerCase() : key;
        if (k === 'ArrowLeft' || (scheme === 'wasd' && k === 'a')) keys.left = val;
        if (k === 'ArrowRight' || (scheme === 'wasd' && k === 'd')) keys.right = val;
        if (k === ' ' || k === 'Spacebar') keys.fire = val;
      }

      let player, bullets, enemyBullets, enemies, spawnTimer, invuln, muzzleFlash;
      let ambientParticles = [];
      let shakeT = 0, shakeMag = 0;

      function beginLevel() {
        vm.levelCfg = levelConfig(vm.level);
        vm.bossActive = vm.levelCfg.boss;
        vm.bossHpPct = 100;
        vm.spawned = 0;
        vm.enemiesAlive = 0;
        bullets = []; enemyBullets = []; enemies = [];
        spawnTimer = 0; invuln = 90; muzzleFlash = 0;
        const pilot = vm.players[vm.selectedPlayer];
        player = { x: W / 2, y: H - 90, w: 44, h: 44, speed: pilot.speed, fireRate: pilot.fireRate, dmg: pilot.dmg, lastShot: 0 };
        seedAmbient(vm.maps[vm.selectedMap], 46);
      }

      function spawnEnemy() {
        const cfg = vm.levelCfg;
        const boss = cfg.boss;
        const x = boss ? W / 2 : 30 + Math.random() * (W - 60);
        const e = {
          x: x, y: -40,
          w: boss ? 120 : 34, h: boss ? 100 : 30,
          hp: cfg.enemyHp, maxHp: cfg.enemyHp,
          speed: cfg.enemySpeed * (0.85 + Math.random() * 0.3),
          boss: boss,
          phase: Math.random() * Math.PI * 2,
          baseX: x,
          dir: Math.random() < 0.5 ? -1 : 1,
          hue: 200 + Math.random() * 120
        };
        enemies.push(e);
        vm.spawned++;
        vm.enemiesAlive = enemies.length;
      }

      function fireBullet() {
        const now = performance.now();
        if (now - player.lastShot < player.fireRate) return;
        player.lastShot = now;
        bullets.push({ x: player.x - 10, y: player.y - 20, vy: -11, dmg: player.dmg });
        bullets.push({ x: player.x + 10, y: player.y - 20, vy: -11, dmg: player.dmg });
        muzzleFlash = 6;
        beep(880, 0.04, 'square', vm.settings.sfxVol * 0.35);
      }

      function beep(freq, dur, type, vol) {
        if (!audioCtx || vol <= 0) return;
        try {
          const o = audioCtx.createOscillator();
          const g = audioCtx.createGain();
          o.type = type || 'sine';
          o.frequency.value = freq;
          g.gain.value = vol;
          g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
          o.connect(g); g.connect(audioCtx.destination);
          o.start(); o.stop(audioCtx.currentTime + dur);
        } catch (e) {}
      }

      function triggerShake(mag) { if (vm.settings.screenShake) { shakeT = 12; shakeMag = mag; } }

      function updateGame(dt) {
        const cfg = vm.levelCfg;
        if (invuln > 0) invuln -= dt;
        if (muzzleFlash > 0) muzzleFlash -= dt;
        if (shakeT > 0) shakeT -= dt;

        if (keys.left) player.x -= player.speed * dt;
        if (keys.right) player.x += player.speed * dt;
        player.x = Math.max(30, Math.min(W - 30, player.x));
        if (keys.fire) fireBullet();

        if (!cfg.boss || (cfg.boss && vm.spawned < cfg.enemyCount)) {
          spawnTimer -= dt * 16.6667;
          if (spawnTimer <= 0 && vm.spawned < cfg.enemyCount) {
            spawnEnemy();
            spawnTimer = cfg.spawnInterval;
          }
        }

        for (let i = bullets.length - 1; i >= 0; i--) { const b = bullets[i]; b.y += b.vy * dt; if (b.y < -20) bullets.splice(i, 1); }
        for (let i = enemyBullets.length - 1; i >= 0; i--) {
          const eb = enemyBullets[i]; eb.x += eb.vx * dt; eb.y += eb.vy * dt;
          if (eb.y > H + 20 || eb.x < -20 || eb.x > W + 20) { enemyBullets.splice(i, 1); continue; }
          if (invuln <= 0 && dist(eb.x, eb.y, player.x, player.y) < 22) {
            enemyBullets.splice(i, 1);
            hitPlayer();
          }
        }

        for (let i = enemies.length - 1; i >= 0; i--) {
          const en = enemies[i];
          en.phase += 0.05 * dt;
          en.y += en.speed * dt * (en.boss ? 0.5 : 1);
          if (en.boss) {
            en.y = Math.min(en.y, 110);
            en.x = en.baseX + Math.sin(en.phase) * (W * 0.28);
          } else {
            en.x += Math.sin(en.phase) * 1.4 * dt * en.dir;
          }
          if (Math.random() < cfg.enemyFireChance * dt) {
            const ang = Math.atan2(player.y - en.y, player.x - en.x);
            enemyBullets.push({ x: en.x, y: en.y + en.h / 2, vx: Math.cos(ang) * cfg.bulletSpeed, vy: Math.sin(ang) * cfg.bulletSpeed });
          }
          if (!en.boss && en.y > H + 60) { enemies.splice(i, 1); continue; }
          if (invuln <= 0 && rectHit(en, player)) {
            enemies.splice(i, 1);
            hitPlayer();
            continue;
          }
          for (let j = bullets.length - 1; j >= 0; j--) {
            const bl = bullets[j];
            if (bl.x > en.x - en.w / 2 && bl.x < en.x + en.w / 2 && bl.y > en.y - en.h / 2 && bl.y < en.y + en.h / 2) {
              en.hp -= bl.dmg;
              bullets.splice(j, 1);
              spawnHit(bl.x, bl.y, en.boss ? '#ff4655' : '#ffd23f');
              if (en.hp <= 0) {
                spawnExplosion(en.x, en.y, en.boss ? 70 : 26);
                beep(en.boss ? 140 : 220, en.boss ? 0.4 : 0.12, 'sawtooth', vm.settings.sfxVol * 0.6);
                triggerShake(en.boss ? 10 : 3);
                enemies.splice(i, 1);
                addScore(en.boss ? 500 : (10 + vm.level));
              }
              break;
            }
          }
        }
        vm.enemiesAlive = enemies.length;
        if (cfg.boss && enemies[0]) {
          vm.bossHpPct = Math.max(0, (enemies[0].hp / enemies[0].maxHp) * 100);
        }

        updateFx(dt);
        updateAmbient(dt);

        const doneSpawning = vm.spawned >= cfg.enemyCount;
        if (doneSpawning && enemies.length === 0 && vm.lives > 0) {
          onLevelClear();
        }
      }

      function hitPlayer() {
        vm.lives--;
        invuln = 100;
        triggerShake(8);
        beep(120, 0.25, 'sawtooth', vm.settings.sfxVol * 0.7);
        $scope.$applyAsync();
        if (vm.lives <= 0) {
          $timeout(function () { vm.screen = 'gameOver'; }, 250);
        }
      }

      function addScore(v) { vm.score += v; $scope.$applyAsync(); }

      function onLevelClear() {
        if (vm.level >= vm.unlockedLevel && vm.level < 50) vm.unlockedLevel = vm.level + 1;
        if (vm.level === 50) vm.unlockedLevel = 50;
        saveProfile();
        $timeout(function () {
          vm.screen = (vm.level >= 50) ? 'victory' : 'levelComplete';
        }, 200);
      }

      function dist(x1, y1, x2, y2) { return Math.hypot(x1 - x2, y1 - y2); }
      function rectHit(en, pl) {
        return Math.abs(en.x - pl.x) < (en.w + pl.w) / 2.6 && Math.abs(en.y - pl.y) < (en.h + pl.h) / 2.6;
      }

      const fx = [];
      function spawnHit(x, y, color) {
        for (let i = 0; i < 4; i++) fx.push({ x: x, y: y, vx: (Math.random() - 0.5) * 3, vy: (Math.random() - 0.5) * 3, life: 14, max: 14, color: color, r: 2 });
      }
      function spawnExplosion(x, y, size) {
        for (let i = 0; i < 18; i++) {
          const a = Math.random() * Math.PI * 2, sp = Math.random() * (size / 12);
          fx.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 26, max: 26, color: i % 2 ? '#ffd23f' : '#ff4655', r: 3 + Math.random() * 4 });
        }
      }
      function updateFx(dt) {
        for (let i = fx.length - 1; i >= 0; i--) {
          const p = fx[i]; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt;
          if (p.life <= 0) fx.splice(i, 1);
        }
      }

      function seedAmbient(map, count) {
        ambientParticles = [];
        for (let i = 0; i < count; i++) ambientParticles.push(makeAmbient(map));
      }
      function makeAmbient(map) {
        const type = map.particle;
        if (type === 'petals') return { x: Math.random() * W, y: Math.random() * H, vx: -0.4 - Math.random() * 0.6, vy: 0.6 + Math.random() * 0.8, r: 3 + Math.random() * 4, rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.05, type: type };
        if (type === 'streaks') return { x: Math.random() * W, y: Math.random() * H, vx: 0, vy: 3 + Math.random() * 5, len: 20 + Math.random() * 60, type: type };
        if (type === 'stars') return { x: Math.random() * W, y: Math.random() * H, r: Math.random() * 1.8 + 0.3, tw: Math.random() * 6.28, type: type };
        return { x: Math.random() * W, y: H + Math.random() * 100, vx: (Math.random() - 0.5) * 0.5, vy: -0.5 - Math.random() * 1.2, r: 1.5 + Math.random() * 3, life: 200 + Math.random() * 200, type: type };
      }
      function updateAmbient(dt) {
        const map = vm.maps[vm.selectedMap];
        for (let i = 0; i < ambientParticles.length; i++) {
          const p = ambientParticles[i];
          if (p.type === 'petals') { p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt; if (p.y > H + 10) angular.extend(p, makeAmbient(map), { y: -10 }); }
          else if (p.type === 'streaks') { p.y += p.vy * dt; if (p.y > H) p.y = -p.len; }
          else if (p.type === 'stars') { p.tw += 0.03 * dt; }
          else { p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; if (p.life < 0 || p.y < -20) angular.extend(p, makeAmbient(map)); }
        }
      }

      function drawSky(map) {
        const drew = drawImgCover(getImg(map.img), 0, 0, W, H);
        if (!drew) {
          const g = ctx.createLinearGradient(0, 0, 0, H);
          g.addColorStop(0, map.sky[0]); g.addColorStop(1, map.sky[1]);
          ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
        }
      }

      function drawAmbient(map) {
        ctx.save();
        for (let i = 0; i < ambientParticles.length; i++) {
          const p = ambientParticles[i];
          if (p.type === 'petals') {
            ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
            ctx.fillStyle = 'rgba(255,182,213,0.85)';
            ctx.beginPath(); ctx.ellipse(0, 0, p.r, p.r * 0.6, 0, 0, 6.28); ctx.fill();
            ctx.restore();
          } else if (p.type === 'streaks') {
            ctx.strokeStyle = 'rgba(0,229,255,0.25)'; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x, p.y - p.len); ctx.stroke();
          } else if (p.type === 'stars') {
            const a = 0.4 + Math.sin(p.tw) * 0.4 + 0.2;
            ctx.fillStyle = 'rgba(255,255,255,' + a + ')';
            ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.28); ctx.fill();
          } else {
            const lf = Math.max(0, p.life / 300);
            ctx.fillStyle = 'rgba(255,140,60,' + (0.3 + lf * 0.5) + ')';
            ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.28); ctx.fill();
          }
        }
        ctx.restore();
      }

      function drawShip(img, x, y, w, h, flame) {
        if (flame > 0) {
          ctx.save();
          ctx.globalAlpha = Math.min(1, flame / 6) * 0.7;
          const fg = ctx.createRadialGradient(x, y + h / 2, 2, x, y + h / 2, 18);
          fg.addColorStop(0, 'rgba(255,230,150,0.9)'); fg.addColorStop(1, 'rgba(255,140,40,0)');
          ctx.fillStyle = fg;
          ctx.beginPath(); ctx.arc(x, y + h / 2, 18, 0, 6.28); ctx.fill();
          ctx.restore();
        }
        drawImgCentered(img, x, y, w, h);
      }

      function drawEnemy(en) {
        const img = en.boss ? getImg(BOSS_IMG) : getImg(ENEMY_IMG);
        drawImgCentered(img, en.x, en.y, en.w * 1.35, en.h * 1.35);
        if (en.hp < en.maxHp && !en.boss) {
          ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.fillRect(en.x - 16, en.y - en.h / 2 - 10, 32, 4);
          ctx.fillStyle = '#ff4655'; ctx.fillRect(en.x - 16, en.y - en.h / 2 - 10, 32 * (en.hp / en.maxHp), 4);
        }
      }

      function renderGame() {
        const map = vm.maps[vm.selectedMap];
        ctx.save();
        if (shakeT > 0) ctx.translate((Math.random() - 0.5) * shakeMag, (Math.random() - 0.5) * shakeMag);
        drawSky(map);
        drawAmbient(map);

        const pilot = vm.players[vm.selectedPlayer];
        const bImg = getImg(BULLET_PLAYER_IMG), ebImg = getImg(BULLET_ENEMY_IMG);
        bullets.forEach(function (b) { drawImgCentered(bImg, b.x, b.y, 14, 26); });
        enemyBullets.forEach(function (b) { drawImgCentered(ebImg, b.x, b.y, 16, 16); });

        enemies.forEach(drawEnemy);

        if (invuln <= 0 || Math.floor(invuln / 6) % 2 === 0) {
          drawShip(getImg(pilot.img), player.x, player.y, player.w * 1.7, player.h * 1.7, muzzleFlash);
        }

        fx.forEach(function (p) {
          ctx.fillStyle = p.color; ctx.globalAlpha = Math.max(0, p.life / p.max);
          ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.28); ctx.fill(); ctx.globalAlpha = 1;
        });

        ctx.restore();
      }

      function renderAmbient() {
        const map = vm.maps[vm.selectedMap];
        drawSky(map);
        drawAmbient(map);
      }

      let audioCtx = null;
      try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {}
      let musicGain;
      function setMusicGain(v) { if (musicGain) musicGain.gain.value = v * 0.12; }
      function startMusic() {
        if (!audioCtx) return;
        musicGain = audioCtx.createGain();
        musicGain.gain.value = vm.settings.musicVol * 0.12;
        musicGain.connect(audioCtx.destination);
        const notes = [220, 246.94, 277.18, 329.63];
        let i = 0;
        setInterval(function () {
          if (!audioCtx || audioCtx.state === 'suspended') return;
          const o = audioCtx.createOscillator(), g = audioCtx.createGain();
          o.type = 'triangle'; o.frequency.value = notes[i % notes.length];
          g.gain.value = 0.0001;
          g.gain.linearRampToValueAtTime(1, audioCtx.currentTime + 0.05);
          g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + 0.9);
          o.connect(g); g.connect(musicGain);
          o.start(); o.stop(audioCtx.currentTime + 0.9);
          i++;
        }, 950);
      }
      document.addEventListener('click', resumeAudioOnce, { once: true });
      document.addEventListener('keydown', resumeAudioOnce, { once: true });
      function resumeAudioOnce() { if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume(); startMusic(); }

      seedAmbient(vm.maps[vm.selectedMap], 60);
      let lastTime = performance.now();
      function frame(ts) {
        requestAnimationFrame(frame);
        const dt = Math.min((ts - lastTime) / 16.6667, 3);
        lastTime = ts;
        if (vm.screen === 'game') { updateGame(dt); renderGame(); }
        else if (vm.screen === 'pause') { renderGame(); }
        else { updateAmbient(dt); renderAmbient(); }
      }
      requestAnimationFrame(frame);

    }]);
})();
