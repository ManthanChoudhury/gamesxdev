import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

const root = process.cwd();
const screenshotsDir = path.join(root, 'artifacts', 'screenshots');
const videoDir = path.join(root, 'artifacts', 'video');
await fs.mkdir(screenshotsDir, { recursive: true });
await fs.mkdir(videoDir, { recursive: true });

const browser = await chromium.launch({
  headless: true,
  args: [
    '--enable-webgl',
    '--ignore-gpu-blocklist',
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--disable-dev-shm-usage',
  ],
});
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  recordVideo: { dir: videoDir, size: { width: 1440, height: 900 } },
});
const page = await context.newPage();
const pageErrors = [];
const modelResponses = new Map();
page.on('pageerror', (error) => pageErrors.push(error.message));
page.on('response', (response) => {
  const match = response.url().match(/\/models\/enemies\/([^/?]+\.glb)(?:\?|$)/i);
  if (match) modelResponses.set(match[1].replace(/\.glb$/i, ''), response.status());
});

const qa = {
  viewport: { width: 1440, height: 900 },
  level: 6,
  expectedEnemyKinds: ['trooper', 'brute', 'blaster', 'flyer'],
  modelLoads: {},
  playerClips: [],
  rangedFire: null,
};

try {
  await page.goto('http://127.0.0.1:4173/', { waitUntil: 'domcontentloaded' });
  await page.locator('#btn-launch-mission').waitFor({ state: 'visible', timeout: 20000 });
  await page.screenshot({ path: path.join(screenshotsDir, '01-title-screen.png'), fullPage: true });

  // Level 6 is the first encounter containing a Brute, Blasters and a Flyer.
  await page.locator('#btn-open-missions').click();
  await page.locator('#btn-world-desert').click();
  await page.locator('#btn-start-level-6').click();

  await page.waitForFunction(() => {
    const game = window.__RISE_OF_THE_ZORDS_QA__?.getGame?.();
    return Boolean(game && game.phase === 'playing' && game.enemies?.length);
  }, { timeout: 20000 });

  // Wait for the actual Babylon GLB rigs to attach, not merely for HTTP requests.
  await page.waitForFunction((kinds) => {
    const game = window.__RISE_OF_THE_ZORDS_QA__?.getGame?.();
    if (!game?.rangerRig?.isLoaded?.()) return false;
    return kinds.every((kind) => game.enemies.some(
      (enemy) => enemy.kind === kind && enemy.glbRig?.importedMeshes?.length > 0
    ));
  }, qa.expectedEnemyKinds, { timeout: 30000 });

  qa.modelLoads = await page.evaluate((kinds) => {
    const game = window.__RISE_OF_THE_ZORDS_QA__.getGame();
    return Object.fromEntries(kinds.map((kind) => {
      const enemy = game.enemies.find((entry) => entry.kind === kind && entry.glbRig);
      const placeholders = enemy.root.getChildMeshes(false).filter((mesh) =>
        /^(ebody_|ehead_|evisor_|earm|eleg)/.test(mesh.name)
      );
      return [kind, {
        importedMeshCount: enemy.glbRig.importedMeshes.length,
        enabledImportedMeshCount: enemy.glbRig.importedMeshes.filter((mesh) => mesh.isEnabled()).length,
        placeholderCount: placeholders.length,
        hiddenPlaceholderCount: placeholders.filter((mesh) => !mesh.isEnabled()).length,
        animations: enemy.glbRig.animationGroups.map((group) => group.name),
        skeletonBoneNames: enemy.glbRig.getSkeletonBoneNames(),
        weaponMeshNames: enemy.glbRig.importedMeshes
          .filter((mesh) => /weapon_/i.test(mesh.name))
          .map((mesh) => mesh.name),
        weaponSkinning: enemy.glbRig.importedMeshes
          .filter((mesh) => /weapon_/i.test(mesh.name))
          .map((mesh) => ({
            name: mesh.name,
            hasSkeleton: Boolean(mesh.skeleton),
            handBoneIndex: mesh.skeleton?.bones.findIndex((bone) => bone.name === 'hand.R') ?? -1,
          })),
      }];
    }));
  }, qa.expectedEnemyKinds);

  for (const kind of qa.expectedEnemyKinds) {
    assert.ok(qa.modelLoads[kind].importedMeshCount > 0, `${kind}: GLB rig has no meshes`);
    assert.ok(qa.modelLoads[kind].enabledImportedMeshCount > 0, `${kind}: GLB meshes are not enabled`);
    assert.ok(
      qa.modelLoads[kind].placeholderCount === qa.modelLoads[kind].hiddenPlaceholderCount,
      `${kind}: procedural block placeholders remain visible`
    );
    assert.equal(modelResponses.get(kind), 200, `${kind}.glb did not return HTTP 200`);
  }

  const trooper = qa.modelLoads.trooper;
  for (const clip of ['idle', 'patrol', 'attack', 'hit_reaction', 'death']) {
    assert.ok(
      trooper.animations.some((name) => name.toLowerCase().includes(clip)),
      `trooper: missing ${clip} animation clip`
    );
  }
  assert.ok(trooper.skeletonBoneNames.includes('hand.R'), 'trooper: right-hand bone is missing');
  assert.ok(trooper.weaponMeshNames.length >= 8, 'trooper: multi-part weapon is not present');
  assert.ok(
    trooper.weaponSkinning.length === trooper.weaponMeshNames.length &&
      trooper.weaponSkinning.every((part) => part.hasSkeleton && part.handBoneIndex >= 0),
    'trooper: weapon meshes are not skinned to the hand.R skeleton'
  );

  // Use two independent Trooper instances: one is used to exercise terminal death
  // animation selection, while the other is exercised through the live AI melee path.
  qa.trooperAnimationTransitions = await page.evaluate(() => {
    const game = window.__RISE_OF_THE_ZORDS_QA__.getGame();
    const troopers = game.enemies.filter((entry) => entry.kind === 'trooper' && entry.glbRig);
    if (troopers.length < 2) throw new Error(`Expected 2 Troopers for clip QA, found ${troopers.length}`);
    const probe = troopers[1];
    const transitions = {};
    for (const state of ['idle', 'walk', 'hit', 'death']) {
      probe.glbRig.play(state, state === 'walk');
      transitions[state] = probe.glbRig.getActiveClipName();
    }
    probe.root.setEnabled(false);
    return transitions;
  });
  assert.ok(qa.trooperAnimationTransitions.idle?.toLowerCase().includes('idle'),
    'Trooper did not select its authored idle clip');
  assert.ok(qa.trooperAnimationTransitions.walk?.toLowerCase().includes('patrol'),
    'Trooper walk state did not select its dedicated patrol clip');
  assert.ok(qa.trooperAnimationTransitions.hit?.toLowerCase().includes('hit_reaction'),
    'Trooper hit state did not select its hit-reaction clip');
  assert.ok(qa.trooperAnimationTransitions.death?.toLowerCase().includes('death'),
    'Trooper death state did not select its death clip');

  qa.trooperAiMelee = await page.evaluate(() => {
    const game = window.__RISE_OF_THE_ZORDS_QA__.getGame();
    const enemy = game.enemies.find((entry) => entry.kind === 'trooper' && entry.glbRig && entry.root.isEnabled());
    if (!enemy) throw new Error('No enabled Trooper enemy found for AI melee test');
    game.playerPos.set(0, 0, 0);
    enemy.position.set(0, 0, 2.2);
    enemy.root.position.set(0, 0, 2.2);
    enemy.velocity.set(0, 0, 0);
    enemy.yaw = Math.PI;
    enemy.root.rotation.y = enemy.yaw;
    enemy.staggerTimer = 0;
    enemy.hurtTimer = 0;
    enemy.poise = enemy.maxPoise;
    enemy.attackMotionTimer = 0;
    enemy.windupTimer = 0.02;
    enemy.attackCooldown = 0;
    game.updateEnemies(0.03);
    const state = enemy.glbRig.getActiveState();
    const clip = enemy.glbRig.getActiveClipName();
    enemy.glbRig.play('idle');
    enemy.position.set(-4.5, enemy.hoverHeight, 7.5);
    enemy.root.position.set(-4.5, enemy.hoverHeight, 7.5);
    enemy.windupTimer = 0;
    enemy.attackMotionTimer = 0;
    enemy.attackCooldown = 8;
    return { state, clip };
  });
  assert.equal(qa.trooperAiMelee.state, 'attack', 'Trooper AI did not select its melee animation');
  assert.ok(qa.trooperAiMelee.clip?.toLowerCase().includes('attack'),
    'Trooper AI did not start its authored melee animation group');

  // Stage a camera-facing formation so the screenshots judge silhouettes rather than
  // distant perimeter spawns. The models and animation groups remain the actual loaded GLBs.
  qa.visualFormation = await page.evaluate((kinds) => {
    const game = window.__RISE_OF_THE_ZORDS_QA__.getGame();
    const xPositions = [-4.5, -1.5, 1.5, 4.5];
    const zPosition = 7.5;
    const chosen = kinds.map((kind) => game.enemies.find((entry) => entry.kind === kind && entry.glbRig));
    for (const enemy of game.enemies) {
      if (!chosen.includes(enemy)) {
        enemy.root.setEnabled(false);
        continue;
      }
      const index = kinds.indexOf(enemy.kind);
      const x = xPositions[index];
      enemy.root.setEnabled(true);
      enemy.position.set(x, enemy.hoverHeight, zPosition);
      enemy.velocity.set(0, 0, 0);
      enemy.yaw = Math.atan2(-x, -zPosition);
      enemy.windupTimer = 0;
      enemy.attackMotionTimer = 0;
      enemy.shotTimer = 0;
      enemy.attackCooldown = 8;
      enemy.root.position.set(x, enemy.hoverHeight, zPosition);
      enemy.root.rotation.y = enemy.yaw;
    }
    game.playerPos.set(0, 0, 0);
    game.playerYaw = 0;
    game.camYaw = 0;
    return chosen.map((enemy) => ({ kind: enemy.kind, x: enemy.position.x, z: enemy.position.z }));
  }, qa.expectedEnemyKinds);

  await page.waitForTimeout(650);
  await page.screenshot({ path: path.join(screenshotsDir, '02-desert-enemy-encounter.png'), fullPage: true });

  // Trigger combat through the actual HUD buttons, then verify the selected GLB clip.
  await page.locator('.hotbar .ability-btn').filter({ hasText: 'COMBO' }).click();
  await page.waitForFunction(() => {
    const game = window.__RISE_OF_THE_ZORDS_QA__?.getGame?.();
    return game?.rangerRig?.getCurrentClip?.().startsWith('LightAttack');
  }, { timeout: 5000 });
  await page.waitForFunction(() => {
    const game = window.__RISE_OF_THE_ZORDS_QA__?.getGame?.();
    return game?.rangerRig?.getSwordVisualState?.().trailEnabled === true;
  }, { timeout: 5000 });
  qa.swordVisual = await page.evaluate(() => window.__RISE_OF_THE_ZORDS_QA__.getGame().rangerRig.getSwordVisualState());
  assert.ok(qa.swordVisual.socketReady, 'Red Ranger weapon socket did not load');
  assert.ok(qa.swordVisual.bladeMeshCount > 0, 'Red Ranger imported sword mesh is not enabled');
  assert.ok(qa.swordVisual.trailEnabled, 'Sword swing ribbon did not activate during the attack');
  qa.playerClips.push(await page.evaluate(() => window.__RISE_OF_THE_ZORDS_QA__.getGame().rangerRig.getCurrentClip()));
  await page.screenshot({ path: path.join(screenshotsDir, '03-red-ranger-light-combo.png'), fullPage: true });

  await page.locator('.hotbar .ability-btn').filter({ hasText: 'HEAVY' }).click();
  await page.waitForFunction(() => {
    const game = window.__RISE_OF_THE_ZORDS_QA__?.getGame?.();
    return game?.rangerRig?.getCurrentClip?.() === 'HeavyAttack';
  }, { timeout: 5000 });
  qa.playerClips.push(await page.evaluate(() => window.__RISE_OF_THE_ZORDS_QA__.getGame().rangerRig.getCurrentClip()));
  await page.screenshot({ path: path.join(screenshotsDir, '04-red-ranger-heavy-attack.png'), fullPage: true });

  // Drive one real blaster wind-up through the same updateEnemies firing branch.
  // This removes timing randomness while still exercising projectile creation and the rig state.
  qa.rangedFire = await page.evaluate(() => {
    const game = window.__RISE_OF_THE_ZORDS_QA__.getGame();
    const enemy = game.enemies.find((entry) => entry.kind === 'blaster' && entry.glbRig);
    if (!enemy) throw new Error('No loaded Blaster enemy found');
    // The staged light/heavy demo can legitimately hit and stagger the nearby Blaster.
    // Clear those combat states so this ranged-fire assertion is deterministic.
    enemy.staggerTimer = 0;
    enemy.hurtTimer = 0;
    enemy.poise = enemy.maxPoise;
    enemy.velocity.set(0, 0, 0);
    enemy.attackMotionTimer = 0;
    enemy.phaseTransitionTimer = 0;
    enemy.shotTimer = 0;
    enemy.windupTimer = 0.015;
    enemy.attackCooldown = 0;
    const projectileCountBefore = game.projectiles.length;
    game.updateEnemies(0.02);
    return {
      animationState: enemy.glbRig.getActiveState(),
      shotTimer: enemy.shotTimer,
      projectileCountBefore,
      projectileCountAfter: game.projectiles.length,
    };
  });
  assert.equal(qa.rangedFire.animationState, 'shoot', 'Blaster did not enter shoot animation');
  assert.ok(qa.rangedFire.shotTimer > 0, 'Blaster shoot animation window was not set');
  assert.ok(qa.rangedFire.projectileCountAfter > qa.rangedFire.projectileCountBefore, 'Blaster did not spawn a projectile');

  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(screenshotsDir, '05-blaster-shooting.png'), fullPage: true });

  // Verify terminal enemy death animation lifecycle & idempotent scoring/disposal
  qa.deathLifecycle = await page.evaluate(() => {
    const game = window.__RISE_OF_THE_ZORDS_QA__.getGame();
    const target = game.enemies.find((entry) => entry.kind === 'blaster' && entry.glbRig);
    if (!target) throw new Error('No loaded Blaster enemy found for death test');
    const scoreBefore = game.score;
    const defeatedBefore = game.enemiesDefeated;
    const targetId = target.id;
    const expectedBonus = target.scoreValue;

    game.applyDamageToEnemy(target, game.enemies.indexOf(target), target.hp + 999, true);
    const inActiveAfter = game.enemies.some((entry) => entry.id === targetId);
    const dyingEntry = game.dyingEnemies.find((entry) => entry.id === targetId);
    const deathState = dyingEntry?.glbRig?.getActiveState?.() ?? null;
    const deathLocked = dyingEntry?.glbRig?.isDeathLocked?.() ?? false;
    const scoreAfterFirst = game.score;
    const defeatedAfterFirst = game.enemiesDefeated;

    // Duplicate defeat & extra damage calls must be safe no-ops
    game.applyDamageToEnemy(target, 0, 500, true);
    game.defeatEnemy(target);

    return {
      inActiveAfter,
      enteredDyingPool: Boolean(dyingEntry),
      deathState,
      deathLocked,
      cannotInterruptWithIdle: dyingEntry?.glbRig ? !dyingEntry.glbRig.play('idle') : false,
      scoreDeltaFirst: scoreAfterFirst - scoreBefore,
      scoreUnchangedOnRepeat: game.score === scoreAfterFirst,
      defeatedIncrementedOnce: defeatedAfterFirst - defeatedBefore === 1 && game.enemiesDefeated === defeatedAfterFirst,
      expectedBonus,
    };
  });
  assert.equal(qa.deathLifecycle.inActiveAfter, false, 'Dead enemy remained in active AI array');
  assert.equal(qa.deathLifecycle.enteredDyingPool, true, 'Dead enemy did not enter dyingEnemies pool');
  assert.equal(qa.deathLifecycle.deathState, 'death', 'GLB death clip did not start');
  assert.equal(qa.deathLifecycle.deathLocked, true, 'Death lock was not engaged');
  assert.equal(qa.deathLifecycle.cannotInterruptWithIdle, true, 'Idle interrupted death animation');
  assert.equal(qa.deathLifecycle.scoreUnchangedOnRepeat, true, 'Duplicate damage/defeat modified score');
  assert.equal(qa.deathLifecycle.defeatedIncrementedOnce, true, 'Kill counter incremented more than once');

  // Advance until death clip completes and verify cleanup
  await page.waitForFunction(() => {
    const game = window.__RISE_OF_THE_ZORDS_QA__?.getGame?.();
    return Boolean(game && game.dyingEnemies.length === 0);
  }, { timeout: 6000 });
  qa.deathLifecycle.disposedAfterCompletion = true;

  qa.perfSnapshot = await page.evaluate(() => window.__ZORDS_PERF__?.snapshot?.() ?? null);
  qa.modelResponses = Object.fromEntries(modelResponses);
  qa.pageErrors = pageErrors;
  await fs.writeFile(path.join(root, 'artifacts', 'gameplay-visual-qa.json'), JSON.stringify(qa, null, 2) + '\n');

  assert.deepEqual(pageErrors, [], `Browser page errors: ${pageErrors.join('; ')}`);
  console.log(JSON.stringify({ status: 'passed', ...qa }, null, 2));
} finally {
  await context.close();
  await browser.close();
}
