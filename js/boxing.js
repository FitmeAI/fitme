/* FitMe boxing: technique guide and round-based programs.
   Programs are added to FX.classes so the normal player runs them.
   Block item: [name, seconds, rest after (s), combo calls[], coaching tip] */
(() => {
  const D = window.FX;
  D.boxTech = [
    { id: 'stance', n: 'Stance', num: '', fig: 'guard', steps: ['Feet shoulder-width apart, lead foot forward (left foot if you are right-handed).', 'Rear heel slightly raised, knees soft, weight 50/50.', 'Turn your hips about 45 degrees so you are a smaller target.'], cue: 'Light on your feet, like you could move any direction.', mistake: 'Feet on one line: you lose balance when you punch.' },
    { id: 'guard', n: 'Guard', num: '', fig: 'guard', steps: ['Rear fist on your cheek, lead fist at eye level, a fist-width in front.', 'Elbows in, covering your ribs.', 'Chin down, eyes looking through your eyebrows.'], cue: 'Hands always come back to the guard after every punch.', mistake: 'Dropping the rear hand when you jab.' },
    { id: 'jab', n: 'Jab', num: '1', fig: 'jab', steps: ['Snap the lead hand straight out from the guard.', 'Turn the fist palm-down at the end and keep the shoulder up to protect your chin.', 'Pull it back along the same line, faster than it went out.'], cue: 'Fast and light. The jab sets up everything.', mistake: 'Locking the elbow or pawing without turning the fist.' },
    { id: 'cross', n: 'Cross', num: '2', fig: 'cross', steps: ['Push off the rear foot and pivot it like crushing a bug.', 'Rotate hips and shoulders, rear hand goes straight down the middle.', 'Lead hand stays on your face.'], cue: 'Power comes from the floor up, not the arm.', mistake: 'Leaning forward past your front knee.' },
    { id: 'lhook', n: 'Lead hook', num: '3', fig: 'hook', steps: ['Shift weight slightly onto the lead leg.', 'Pivot the lead foot and turn hips; arm bent about 90 degrees, elbow level with the fist.', 'Hit with the first two knuckles, then return to guard.'], cue: 'Turn the body, the arm just goes along.', mistake: 'Winding up or swinging wide.' },
    { id: 'rhook', n: 'Rear hook', num: '4', fig: 'hook', steps: ['From the guard, pivot the rear foot.', 'Rotate through the hips with a bent arm.', 'Keep the lead hand up as the rear hand travels.'], cue: 'Short and tight.', mistake: 'Over-rotating and losing balance.' },
    { id: 'lupper', n: 'Lead uppercut', num: '5', fig: 'upper', steps: ['Dip slightly onto the lead side.', 'Drive up from the legs, palm facing you.', 'Fist stops at chin height.'], cue: 'Legs drive it, not the shoulder.', mistake: 'Dropping the hand low before throwing.' },
    { id: 'rupper', n: 'Rear uppercut', num: '6', fig: 'upper', steps: ['Dip slightly onto the rear side.', 'Pivot the rear foot and drive up through the hip.', 'Return to guard quickly.'], cue: 'Great after a lead hook (3-6).', mistake: 'Leaning back as you throw.' },
    { id: 'slip', n: 'Slip', num: '', fig: 'duck', steps: ['Rotate the shoulders and bend the knees slightly to move your head off the centre line.', 'Slip outside a jab, or inside a cross.', 'Your head moves about 15 cm. Small is fast.'], cue: 'Move the head, keep the eyes on the target.', mistake: 'Bending at the waist and looking at the floor.' },
    { id: 'roll', n: 'Roll (duck and weave)', num: '', fig: 'duck', steps: ['Bend the knees and draw a U shape under the punch.', 'Come up on the other side in your stance.', 'Hands stay up the whole time.'], cue: 'Squat under it, don’t bow.', mistake: 'Ducking straight down with no lateral move.' },
    { id: 'foot', n: 'Footwork and pivot', num: '', fig: 'guard', steps: ['Step-drag: the foot closest to where you go moves first.', 'Never cross your feet.', 'Pivot on the lead foot to change angles after a combo.'], cue: 'Punch, then move. Don’t stand in front of the bag.', mistake: 'Bouncing high and wasting energy.' },
  ];
  D.boxSafety = ['Wrap your hands for bag work and wear 12 to 16 oz gloves.', 'Warm up shoulders, wrists and hips before throwing hard.', 'Exhale sharply with every punch.', 'Never fully lock your elbow. Snap back instead.', 'Shadow boxing needs no gloves. Don’t hold dumbbells while punching.', 'Sparring only with a qualified coach and proper protection.'];

  const warm = [['Jump rope (or skip in place)', 180, 30, null, 'Stay on the balls of your feet, wrists turn the rope.'], ['Shadow boxing: stance and footwork', 120, 30, ['Step forward', 'Step back', 'Circle left', 'Circle right', 'Pivot'], 'Step-drag. Never cross your feet.']];
  const cool = [['Cool-down: chest and shoulder stretch', 60, 0, null, 'Hands behind back, open the chest.'], ['Cool-down: hip flexor and calf stretch', 60, 0, null, 'Half-kneeling lunge, then a wall calf stretch.']];
  const P = [
    { id: 'box_fund', n: 'Boxing fundamentals', lvl: 'Beginner', tag: 'Boxing', gear: 'No equipment', box: true, rounds: 1, block: [...warm,
      ['Round 1: Jab (1)', 120, 60, ['1', '1', '1, 1', 'Double jab', 'Jab to the body'], 'Snap it back to your face every time.'],
      ['Round 2: Jab-cross (1-2)', 120, 60, ['1-2', '1', '1-2', '1-1-2', '1-2, step back'], 'Pivot the back foot on the 2.'],
      ['Round 3: Add the lead hook (1-2-3)', 120, 60, ['1-2', '1-2-3', '3', '1-3', '1-2-3, pivot'], 'Short hook. Turn the hips.'],
      ['Round 4: Defence, slip and roll', 120, 60, ['Slip left', 'Slip right', 'Roll under', '1-2, slip', 'Roll, 3'], 'Bend the knees, not the waist.'],
      ['Round 5: Freestyle', 120, 60, ['1-2', '1-2-3', 'Slip, 2', '1-1-2', '3-2', 'Move!'], 'Mix punches and movement. Breathe out on every shot.'],
      ['Core: plank', 45, 15, null, 'Squeeze glutes, ribs down.'], ...cool] },
    { id: 'box_bag', n: 'Heavy bag rounds', lvl: 'Intermediate', tag: 'Boxing', gear: 'Bag, gloves, wraps', box: true, rounds: 1, block: [...warm,
      ...[['Round 1: Jab and move', ['1', '1-1', '1-2', 'Circle left', '1, pivot']], ['Round 2: Straight punches', ['1-2', '1-2-1-2', '1-1-2', '2-1-2']], ['Round 3: Hooks', ['1-2-3', '3-2-3', '1-3', '2-3-2']], ['Round 4: Body and head', ['1-2 body', '3 body, 3 head', '2 body, 3', '1-2-3 body']], ['Round 5: Uppercuts', ['5-6', '1-2-5-2', '3-6-3', '6-3-2']], ['Round 6: Power finisher', ['1-2', '1-2-3-2', '3-2', 'Everything! 10 seconds!']]]
        .map(([n, c], i) => [n, 180, 60, c, i === 5 ? 'Last round. Hard and sharp, stay in your stance.' : 'Punch through the bag, then move. Hands home after every combo.']),
      ['Core: Russian twists', 45, 15, null, 'Rotate from the ribs.'], ['Core: plank shoulder taps', 45, 15, null, 'Hips still.'], ...cool] },
    { id: 'box_hiit', n: 'Boxing HIIT, no equipment', lvl: 'All levels', tag: 'Boxing', gear: 'No equipment', box: true, hi: true, rounds: 3, block: [
      ['Fast straight punches', 30, 15, ['1-2', 'Faster!', '1-2-1-2', 'Keep going!'], 'Stay light, hands back to the face.'],
      ['Squat + 1-2', 30, 15, ['Squat', '1-2', 'Squat', '1-2'], 'Full squat, then two punches.'],
      ['Hooks, fast', 30, 15, ['3-4', '3-4-3-4', 'Faster!'], 'Turn the hips on every hook.'],
      ['Sprawl + 1-2-3', 30, 15, ['Sprawl', '1-2-3', 'Sprawl', '1-2-3'], 'Hips to the floor, back up to stance.'],
      ['Duck and weave', 30, 30, ['Roll left', 'Roll right', 'Roll, 1-2'], 'U shape with the knees.']] },
    { id: 'box_fight', n: 'Fight conditioning', lvl: 'Advanced', tag: 'Boxing', gear: 'Bag, gloves, wraps', box: true, hi: true, rounds: 1, block: [...warm,
      ...[['Round 1: Jab volume', ['1', '1-1', '1-1-2', 'Double jab, step out']], ['Round 2: Counter punching', ['Slip, 2', 'Roll, 3-2', 'Block, 1-2', 'Pull, 2']], ['Round 3: Body work', ['3 body', '1-2 body, 3 head', '6-3', '2 body, 3 body']], ['Round 4: Angles', ['1-2, pivot', '3, step out', '1-2-3, circle', 'Pivot, 2-3']], ['Round 5: Combos', ['1-2-3-2', '1-6-3-2', '5-2-3', '1-1-2-3-2']], ['Round 6: 30 on, 10 off pace', ['All out!', 'Light!', 'All out!', 'Light!']], ['Round 7: Inside fighting', ['5-6', '3-6-3', '6-5-6', 'Roll, 3-6']], ['Round 8: Championship round', ['Everything!', '1-2-3-2', 'Move!', 'Last 10 seconds!']]]
        .map(([n, c]) => [n, 180, 60, c, 'Breathe out on every punch. Rest is active: walk and shake out.']),
      ['Burpee to sprawl', 60, 30, null, 'Steady pace.'], ['Core: hollow hold', 40, 20, null, 'Lower back on the floor.'], ...cool] },
  ];
  P.forEach(c => { c.min = Math.round(c.rounds * c.block.reduce((a, x) => a + x[1] + (x[2] ?? 0), 0) / 60); });
  D.classes.push(...P);
})();
