import assert from 'assert';

import {
  classifyHandPose,
  consumeScrollChain,
  createOneEuroFilter,
  createPoseStabilizer,
  createScrollController,
  getSwipeAction,
  mapLandmarkToViewport,
  updatePinchState,
} from './gestureControl.js';

function createLandmarks({ fingers = [], pinchDistance = 0.14 } = {}) {
  const landmarks = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.7 }));
  const fingerMap = [
    ['index', 8, 6],
    ['middle', 12, 10],
    ['ring', 16, 14],
    ['pinky', 20, 18],
  ];

  for (const [finger, tipIndex, pipIndex] of fingerMap) {
    landmarks[pipIndex] = { x: 0.5, y: 0.5 };
    landmarks[tipIndex] = { x: 0.5, y: fingers.includes(finger) ? 0.25 : 0.7 };
  }

  landmarks[4] = { x: 0.5 + pinchDistance, y: 0.25 };
  landmarks[8] = { x: 0.5, y: fingers.includes('index') ? 0.25 : 0.7 };
  landmarks[9] = { x: 0.5, y: 0.45 };
  return landmarks;
}

function createSidewaysHand({ fingers = ['index'], pinchDistance = 0.14 } = {}) {
  const landmarks = Array.from({ length: 21 }, () => ({ x: 0.2, y: 0.5 }));
  landmarks[0] = { x: 0.2, y: 0.5 }; // wrist on left
  landmarks[5] = { x: 0.42, y: 0.44 };
  landmarks[9] = { x: 0.44, y: 0.5 };
  landmarks[13] = { x: 0.42, y: 0.56 };
  landmarks[17] = { x: 0.4, y: 0.62 };

  const fingerMap = [
    ['index', 8, 6, 0.44],
    ['middle', 12, 10, 0.5],
    ['ring', 16, 14, 0.56],
    ['pinky', 20, 18, 0.62],
  ];

  for (const [finger, tipIndex, pipIndex, y] of fingerMap) {
    landmarks[pipIndex] = { x: 0.56, y };
    landmarks[tipIndex] = fingers.includes(finger)
      ? { x: 0.78, y }
      : { x: 0.36, y };
  }

  landmarks[4] = { x: landmarks[8].x, y: landmarks[8].y + pinchDistance };
  return landmarks;
}

function runTests() {
  // 1. Standard upright pose classification
  const pointer = classifyHandPose(createLandmarks({ fingers: ['index'] }));
  assert.equal(pointer.isPointer, true);
  assert.equal(pointer.isScroll, false);

  const scroll = classifyHandPose(
    createLandmarks({ fingers: ['index', 'middle'] }),
  );
  assert.equal(scroll.isScroll, true);
  assert.equal(scroll.isOpenPalm, false);

  const threeFinger = classifyHandPose(
    createLandmarks({ fingers: ['index', 'middle', 'ring'] }),
  );
  assert.equal(threeFinger.isThreeFinger, true);

  const openPalm = classifyHandPose(
    createLandmarks({ fingers: ['index', 'middle', 'ring', 'pinky'] }),
  );
  assert.equal(openPalm.isOpenPalm, true);

  const fist = classifyHandPose(createLandmarks());
  assert.equal(fist.isFist, true);

  // 2. Rotation-invariant sideways hand classification
  const sidewaysPointer = classifyHandPose(createSidewaysHand({ fingers: ['index'] }));
  assert.equal(sidewaysPointer.isPointer, true);
  assert.equal(sidewaysPointer.isFist, false);

  const sidewaysScroll = classifyHandPose(
    createSidewaysHand({ fingers: ['index', 'middle'] }),
  );
  assert.equal(sidewaysScroll.isScroll, true);

  // 3. Pinch does not self-cancel when index bends toward thumb
  const curledPinchLandmarks = createSidewaysHand({ fingers: [], pinchDistance: 0.03 });
  curledPinchLandmarks[6] = { x: 0.56, y: 0.44 };
  curledPinchLandmarks[8] = { x: 0.48, y: 0.46 }; // bent toward thumb, away from wrist
  curledPinchLandmarks[4] = { x: 0.48, y: 0.49 };
  const curledPinch = classifyHandPose(curledPinchLandmarks);
  assert.equal(curledPinch.canPinch, true);
  assert.equal(
    updatePinchState(false, curledPinch.pinchDistance, { palmSize: curledPinch.palmSize }),
    true,
  );

  // 4. Legacy 2-argument & scale-normalized pinch hysteresis
  assert.equal(updatePinchState(false, 0.05), true);
  assert.equal(updatePinchState(true, 0.065), true);
  assert.equal(updatePinchState(true, 0.08), false);

  assert.equal(updatePinchState(false, 0.08, { palmSize: 0.35 }), true); // ratio ~0.228
  assert.equal(updatePinchState(true, 0.11, { palmSize: 0.35 }), true); // ratio ~0.314 < 0.39
  assert.equal(updatePinchState(true, 0.15, { palmSize: 0.35 }), false); // ratio ~0.428 > 0.39

  // 5. Swipe recognition
  assert.equal(
    getSwipeAction({ x: 0.7, y: 0.5 }, { x: 0.45, y: 0.51 }, 350),
    'next-page',
  );
  assert.equal(
    getSwipeAction({ x: 0.3, y: 0.5 }, { x: 0.57, y: 0.5 }, 350),
    'previous-page',
  );
  assert.equal(
    getSwipeAction({ x: 0.5, y: 0.4 }, { x: 0.54, y: 0.8 }, 350),
    null,
  );

  // 6. Viewport remapping reaches edges comfortably inside webcam FOV
  const topRight = mapLandmarkToViewport({ x: 0.13, y: 0.1 }, 1440, 900, { mirrorX: true });
  assert.ok(topRight.x >= 1430);
  assert.ok(topRight.y <= 10);

  const bottomLeft = mapLandmarkToViewport({ x: 0.87, y: 0.83 }, 1440, 900, { mirrorX: true });
  assert.ok(bottomLeft.x <= 10);
  assert.ok(bottomLeft.y >= 890);

  // 7. One Euro filter deadzone at rest + fast movement tracking
  const filter = createOneEuroFilter({ deadzonePx: 2 });
  const p0 = filter.filter(500, 500, 100);
  const p1 = filter.filter(500.4, 500.3, 133);
  assert.deepEqual(p1, p0);
  const p2 = filter.filter(780, 520, 166);
  assert.ok(p2.x > 550);

  // 8. Pose stabilizer suppresses 1-frame noise while keeping scroll alive
  const stabilizer = createPoseStabilizer({ enterFrames: 2, exitGraceFrames: 2 });
  assert.equal(stabilizer.update('pointer'), 'pointer');
  assert.equal(stabilizer.update('scroll'), 'pointer'); // 1st frame doesn't jump yet
  assert.equal(stabilizer.update('scroll'), 'scroll'); // 2nd consecutive frame commits
  assert.equal(stabilizer.update('idle'), 'scroll'); // 1 noisy idle frame tolerated
  assert.equal(stabilizer.update('scroll'), 'scroll'); // stays locked cleanly

  // 9. Knuckle-bridge scroll anchor stays stable vs fingertip
  assert.ok(scroll.scrollAnchor && typeof scroll.scrollAnchor.y === 'number');

  // 10. Boundary scroll chaining falls back from pinned/broken inner containers to outer scroller
  const inner = { scrollTop: 0, maxScroll: 100 };
  const outer = { scrollTop: 120, maxScroll: 500 };
  const throwingNode = { broken: true };
  const movedUp = consumeScrollChain([inner, throwingNode, outer], 'y', -25, (node, _dx, dy) => {
    if (node.broken) throw new Error('Detached node');
    const prev = node.scrollTop;
    node.scrollTop = Math.min(node.maxScroll, Math.max(0, prev + dy));
    return node.scrollTop - prev;
  });
  assert.equal(movedUp, -25);
  assert.equal(inner.scrollTop, 0);
  assert.equal(outer.scrollTop, 95);

  // 11. 60/120fps scroll controller preserves micro-deltas, respects axis lock, and coasts only on flicks
  const scroller = createScrollController({ baseGain: 1.5, deadbandPx: 0.8 });
  scroller.begin(500, 400, 100);
  scroller.pushSample(501, 412, 133, { scrollSpeed: 1.0 }); // vertical dominant with slight X wobble
  assert.equal(scroller.getAxisLock(), 'y');
  scroller.pushSample(501, 428, 166, { scrollSpeed: 1.0 });
  scroller.pushSample(501, 446, 200, { scrollSpeed: 1.0 });

  let totalDy = 0;
  for (let t = 149; t <= 213; t += 16) {
    const out = scroller.step(t);
    assert.equal(out.dx, 0);
    totalDy += out.dy;
  }
  assert.ok(totalDy > 14, `Expected smooth downward scroll accumulation, got ${totalDy}`);

  scroller.release(220); // quick release right after flick -> smooth inertia
  const coastStep = scroller.step(236);
  assert.ok(coastStep.dy > 0);

  // Holding still before releasing suppresses accidental coast overshoot
  const pausedScroller = createScrollController({ baseGain: 1.5, deadbandPx: 0.8 });
  pausedScroller.begin(500, 400, 100);
  pausedScroller.pushSample(500, 420, 133, { scrollSpeed: 1.0 });
  pausedScroller.release(300);
  assert.equal(pausedScroller.step(316).dy, 0);

  // Natural scroll inverts direction
  const invScroller = createScrollController({ baseGain: 1.5, deadbandPx: 0.8 });
  invScroller.begin(300, 300, 100);
  invScroller.pushSample(300, 320, 133, { naturalScroll: true, scrollSpeed: 1.0 });
  const invOut = invScroller.step(149);
  assert.ok(invOut.dy < 0);

  console.log('Gesture control classification tests passed.');
}

runTests();
