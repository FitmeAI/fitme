/* FitMe advanced per-muscle training: extra gym exercises, intensity techniques and muscle programs. */
(() => {
  const D = window.FX;
  const E = (id, n, p, m, eq, lvl, steps, cues, mistakes, avoid = []) => ({ id, n, p, m, eq, lvl, steps, cues, mistakes, avoid, track: null });
  D.ex.push(
    // Chest
    E('inclinebb','Incline barbell press','chest','Upper chest, front delts','g',2,['Set the bench to 30 degrees, eyes under the bar.','Lower the bar to your upper chest, elbows about 60 degrees from your torso.','Press up and slightly back over your shoulders.'],['Shoulder blades pinned','Feet driving into the floor'],['Bench too steep (turns into a shoulder press)'],['shoulder']),
    E('declinedb','Decline dumbbell press','chest','Lower chest, triceps','g',2,['Hook your feet on a decline bench.','Press the dumbbells over your lower chest.','Lower until you feel a deep stretch.'],['Control the stretch'],['Bouncing at the bottom'],['bp']),
    E('cablecross','Cable crossover (high to low)','chest','Lower and mid chest','g',2,['Pulleys high, step forward into a split stance.','Sweep the handles down and together in front of your hips.','Squeeze for one second, then let the arms open slowly.'],['Slight elbow bend locked in','Chest up'],['Turning it into a press'],[]),
    E('lowcable','Low-to-high cable fly','chest','Upper chest','g',2,['Pulleys at the lowest setting.','Scoop the handles up and together to eye level.','Lower slowly to a stretch.'],['Lead with the pinkies'],['Shrugging the shoulders'],[]),
    E('pecdeck','Pec deck fly','chest','Chest','g',1,['Set the seat so the handles are at mid-chest.','Bring the handles together with a slight elbow bend.','Open until you feel a stretch, not pain.'],['Squeeze hard at the middle'],['Letting the weight stack slam'],[]),
    E('weightdip','Weighted chest dip','chest','Lower chest, triceps','g',3,['Add weight with a dip belt.','Lean your torso forward about 30 degrees.','Lower until shoulders are just below elbows, then press up.'],['Elbows slightly flared for chest'],['Going too deep with sore shoulders'],['shoulder']),
    E('svend','Plate squeeze press','chest','Inner chest','g',1,['Squeeze two small plates together at your chest.','Press straight out while squeezing.','Return slowly.'],['Never stop squeezing'],[],[]),
    // Back
    E('wpullup','Weighted pull-up','back','Lats, upper back, biceps','g',3,['Add weight with a belt or a dumbbell between your feet.','Pull from a dead hang until your chin clears the bar.','Lower fully under control.'],['Chest to the bar','Elbows to your back pockets'],['Half reps','Kipping'],['shoulder']),
    E('pendlay','Pendlay row','back','Mid back, lats','g',3,['Torso parallel to the floor, bar on the ground.','Explosively row the bar to your lower chest.','Return the bar to the floor each rep.'],['Flat back','Do not lift your torso'],['Using momentum from the hips'],['back']),
    E('tbar','T-bar row','back','Mid back, lats','g',2,['Straddle the bar, hinge to about 45 degrees.','Row the handle to your stomach.','Lower until your arms are long.'],['Squeeze the shoulder blades'],['Standing up as you row'],['back']),
    E('csrow','Chest-supported row','back','Upper back, rear delts','g',1,['Lie chest-down on an incline bench with dumbbells.','Row the weights toward your hips.','Lower to a full stretch.'],['Chest stays on the pad'],['Shrugging instead of rowing'],[]),
    E('straightarm','Straight-arm pulldown','back','Lats','g',1,['Face a high cable with a rope or bar.','Arms straight, sweep the handle down to your thighs.','Return slowly overhead.'],['Hinge slightly, ribs down'],['Bending the elbows'],[]),
    E('meadows','Meadows row','back','Lats, upper back','g',3,['Stand side-on to a landmine bar, staggered stance.','Grip the end of the bar overhand and row it toward your hip.','Lower to a deep stretch.'],['Drive the elbow high and back'],['Twisting the torso'],['back']),
    E('sacpull','Single-arm cable pulldown','back','Lats','g',2,['Kneel under a high cable with one handle.','Pull your elbow down to your side.','Let the arm reach up for a stretch.'],['Think elbow to hip'],['Leaning far to the side'],[]),
    // Shoulders and traps
    E('arnold','Arnold press','delts','Front and side delts','g',2,['Start with dumbbells in front of your chest, palms facing you.','Rotate palms forward as you press overhead.','Reverse the rotation on the way down.'],['Smooth rotation'],['Arching the lower back'],['shoulder']),
    E('cablelat','Cable lateral raise','delts','Side delts','g',2,['Stand side-on to a low cable, handle in the far hand.','Raise your arm out to shoulder height.','Lower slowly across your body.'],['Lead with the elbow'],['Shrugging'],[]),
    E('leanlat','Lean-away lateral raise','delts','Side delts','gd',2,['Hold a pole with one hand and lean away.','Raise a dumbbell out to the side with the other arm.','Lower over 3 seconds.'],['Constant tension at the bottom'],['Swinging'],[]),
    E('revpec','Reverse pec deck','delts','Rear delts','g',1,['Face the pec deck pad, handles at shoulder height.','Sweep your arms back in a wide arc.','Return slowly.'],['Arms slightly bent, pinkies lead'],['Squeezing shoulder blades instead of moving the arms'],[]),
    E('pushpress','Push press','delts','Shoulders, triceps, power','g',3,['Bar on your front shoulders.','Dip slightly at the knees, then drive up explosively.','Use the leg drive to press the bar overhead and lock out.'],['Short, sharp dip'],['Dipping too deep'],['shoulder','back']),
    E('bbshrug','Barbell shrug','traps','Upper traps','g',1,['Hold a barbell at your thighs.','Shrug your shoulders straight up toward your ears.','Pause, then lower fully.'],['Straight up and down, no rolling'],['Using a weight that kills range'],[]),
    E('dbshrug','Dumbbell shrug','traps','Upper traps','gd',1,['Dumbbells at your sides.','Shrug straight up, hold for 2 seconds.','Lower slowly.'],['Hold the top'],[],[]),
    E('farmer','Farmer’s carry','traps','Traps, grip, core','gd',1,['Pick up heavy dumbbells or handles.','Walk tall for the set distance or time.','Set them down with a flat back.'],['Shoulders down and back'],['Leaning to one side'],[]),
    // Biceps
    E('inclinecurl','Incline dumbbell curl','biceps','Biceps (long head)','gd',2,['Sit on a 45-degree bench, arms hanging behind your torso.','Curl up without moving your upper arm.','Lower to a full stretch.'],['Elbows stay back'],['Bringing elbows forward'],[]),
    E('preacher','Preacher curl','biceps','Biceps (short head)','g',2,['Upper arms flat on the preacher pad.','Curl the bar or dumbbell up.','Lower until your arm is almost straight.'],['Slow lowering'],['Dropping fast to lockout (elbow strain)'],[]),
    E('bayesian','Bayesian cable curl','biceps','Biceps (long head)','g',2,['Face away from a low cable, handle in one hand behind you.','Curl forward keeping the elbow behind your body.','Lower to a full stretch.'],['Stagger your stance'],['Letting the elbow drift forward'],[]),
    E('spider','Spider curl','biceps','Biceps (short head)','g',2,['Lie chest-down on an incline bench, arms hanging straight.','Curl the weights up.','Squeeze, then lower.'],['Upper arms vertical'],['Swinging'],[]),
    E('ezcurl','EZ-bar curl','biceps','Biceps','g',1,['Grip the angled part of an EZ bar.','Curl up without hip swing.','Lower over 2 to 3 seconds.'],['Elbows pinned'],['Leaning back'],[]),
    // Triceps
    E('cgbench','Close-grip bench press','triceps','Triceps, chest','g',2,['Grip about shoulder-width on the bench.','Lower the bar to your lower chest, elbows tucked.','Press up by straightening the arms.'],['Elbows close to the body'],['Grip too narrow (wrist pain)'],['shoulder']),
    E('skull','EZ-bar skull crusher','triceps','Triceps (long head)','g',2,['Lie on a bench, EZ bar over your forehead.','Bend at the elbows to lower the bar behind your head.','Extend back up.'],['Upper arms slightly angled back'],['Flaring elbows'],[]),
    E('ohcable','Overhead cable extension','triceps','Triceps (long head)','g',2,['Face away from a cable with a rope overhead.','Extend your arms forward and up.','Return to a deep stretch behind your head.'],['Elbows point forward'],['Arching the back'],['shoulder']),
    E('jmpress','JM press','triceps','Triceps','g',3,['Close grip on the bench, like a mix of skull crusher and press.','Lower the bar toward your chin, letting elbows drift forward.','Press back up.'],['Light weight first to learn it'],['Ego loading'],['shoulder']),
    E('sapush','Single-arm reverse-grip pushdown','triceps','Triceps (medial head)','g',1,['Underhand grip on a single cable handle.','Press down to full lockout.','Return to 90 degrees.'],['Elbow pinned'],[],[]),
    // Forearms
    E('wristcurl','Wrist curl','forearms','Forearm flexors','gd',1,['Forearms on your thighs, palms up.','Curl the weight up with your wrists only.','Lower to a stretch.'],['Full range'],[],[]),
    E('revcurl','Reverse curl','forearms','Brachioradialis, forearms','gd',1,['Overhand grip on an EZ bar or dumbbells.','Curl up keeping wrists straight.','Lower slowly.'],['Wrists neutral'],[],[]),
    E('deadhang','Dead hang','forearms','Grip, shoulders','gb',1,['Hang from a pull-up bar with straight arms.','Hold for time, shoulders active.'],['Breathe'],[],['shoulder']),
    // Quads
    E('hack','Hack squat','quads','Quads','g',2,['Shoulders under the pads, feet mid-platform, shoulder-width.','Lower as deep as you can with heels down.','Drive back up without locking out hard.'],['Knees travel forward over toes'],['Cutting depth'],['knee']),
    E('legext','Leg extension','quads','Quads','g',1,['Pad on your lower shins, knees in line with the pivot.','Extend until legs are straight, squeeze.','Lower over 3 seconds.'],['Hold the top for one second'],['Swinging the weight'],['knee']),
    E('heelsquat','Heels-elevated Smith squat','quads','Quads','g',2,['Heels on a plate, feet close under the Smith bar.','Squat deep with an upright torso.','Drive up through the whole foot.'],['Knees forward'],['Rising onto toes'],['knee']),
    E('sissy','Sissy squat','quads','Quads','gb',3,['Hold a support, rise onto your toes.','Lean back and let knees travel far forward as you lower.','Return using your quads.'],['Straight line from knees to shoulders'],['Folding at the hips'],['knee']),
    // Hamstrings and glutes
    E('lyingcurl','Lying leg curl','hams','Hamstrings','g',1,['Lie face down, pad above your heels.','Curl your heels to your glutes.','Lower slowly to a full stretch.'],['Hips stay down'],['Lifting the hips'],[]),
    E('seatedcurl','Seated leg curl','hams','Hamstrings','g',1,['Sit with thigh pad locked down.','Curl the pad under the seat.','Return slowly.'],['Lean forward slightly for more stretch'],[],[]),
    E('nordic','Nordic hamstring curl','hams','Hamstrings','gb',3,['Kneel with ankles anchored.','Lower your body forward as slowly as possible.','Catch with your hands and push back up.'],['Hips straight'],['Bending at the hips'],['knee']),
    E('sldl','Stiff-leg deadlift','hams','Hamstrings, glutes','g',2,['Legs almost straight, bar at your thighs.','Hinge down until you feel a strong hamstring stretch.','Stand up by squeezing glutes.'],['Spine neutral'],['Rounding to reach lower'],['back']),
    E('ghr','Glute-ham raise','hams','Hamstrings, glutes','g',3,['Lock feet in the GHD, knees on the pad.','Lower your torso until parallel.','Curl back up using hamstrings.'],['Squeeze glutes throughout'],[],['knee']),
    E('kickback','Cable glute kickback','glutes','Glutes','g',1,['Ankle strap on a low cable.','Kick the leg back and slightly out.','Return slowly.'],['Hips square'],['Arching the lower back'],[]),
    E('abductor','Hip abduction machine','glutes','Glute medius','g',1,['Sit tall, pads outside your knees.','Push your knees out.','Return slowly.'],['Lean forward slightly for upper glutes'],[],[]),
    E('bstance','B-stance hip thrust','glutes','Glutes','g',2,['Set up like a hip thrust with one foot slightly forward on its heel.','Drive through the back foot.','Lock out and squeeze.'],['Most weight on the working leg'],[],['preg']),
    E('deficitlunge','Deficit reverse lunge','glutes','Glutes, quads','gd',2,['Stand on a low step with dumbbells.','Step back down into a deep lunge.','Drive back up through the front heel.'],['Lean slightly forward for glutes'],[],['knee']),
    // Calves
    E('seatedcalf','Seated calf raise','calves','Soleus','g',1,['Knees under the pad, balls of feet on the edge.','Lower heels to a deep stretch.','Rise as high as possible, pause.'],['Two-second pause at the bottom'],['Bouncing'],[]),
    E('lpcalf','Leg-press calf raise','calves','Calves','g',1,['Balls of feet on the bottom edge of the platform.','Push through your toes.','Lower to a full stretch.'],['Knees soft but fixed'],[],[]),
    E('slcalf','Single-leg calf raise','calves','Calves','gdb',1,['Stand on one foot on a step, hold a dumbbell.','Lower the heel below the step.','Rise up fully.'],['Slow and full range'],[],[]),
    // Abs
    E('cablecrunch','Kneeling cable crunch','abs','Upper abs','g',1,['Kneel facing a high cable, rope by your head.','Crunch your ribs toward your hips.','Return slowly.'],['Hips stay still'],['Pulling with the arms'],['preg']),
    E('abwheel','Ab wheel rollout','abs','Whole core','gdb',3,['Kneel holding the wheel under your shoulders.','Roll out as far as you can with a flat back.','Pull back using your abs.'],['Posterior pelvic tilt'],['Sagging lower back'],['back','preg']),
    E('declinesit','Weighted decline sit-up','abs','Abs, hip flexors','g',2,['Hook feet on a decline bench, plate on your chest.','Lower back under control.','Curl up.'],['Round the spine on the way up'],['Yanking with momentum'],['back','preg']),
    E('dragon','Dragon flag','abs','Whole core','gb',3,['Lie on a bench gripping it behind your head.','Lift your body to vertical on your upper back.','Lower as one straight unit.'],['Body stays straight'],['Bending at the hips'],['back','preg']),
  );

  D.techniques = {
    drop: ['Drop set', 'On the last set, reach failure, drop the weight by about 25%, and continue straight away. Repeat once more.'],
    rp: ['Rest-pause', 'On the last set, reach 1 rep shy of failure, rest 15 seconds, do as many reps as you can, rest 15 seconds, repeat once.'],
    ss: ['Superset', 'Do this exercise and the next one back to back, then rest.'],
    myo: ['Myo-reps', 'One activation set of 12 to 15 reps, then 3 to 5 mini-sets of 3 to 5 reps with 5 breaths rest between.'],
    tempo: ['Tempo 3-1-1', 'Lower for 3 seconds, pause 1 second in the stretch, lift for 1 second.'],
    part: ['Lengthened partials', 'After failure, keep doing half reps in the stretched part of the range.'],
    pause: ['Pause reps', 'Pause for 2 seconds at the hardest point of every rep.'],
    top: ['Top set + back-off', 'Work up to 1 heavy set of 6, then drop 10% for the remaining sets.'],
  };

  // [exerciseId, sets, reps, rest seconds, technique]
  D.muscles = [
    { id: 'chest', n: 'Chest', side: 'front', title: 'Chest: thickness and upper shelf', note: 'Heavy press first, then stretch-focused flys.',
      ex: [['inclinebb',4,'6-8',150,'top'],['dbbench',3,'8-10',120,''],['weightdip',3,'8-10',120,''],['lowcable',3,'12-15',60,'ss'],['cablecross',3,'12-15',60,'drop'],['svend',2,'15',45,'']] },
    { id: 'back', n: 'Back', side: 'back', title: 'Back: width and thickness', note: 'Vertical pulls for width, rows for thickness.',
      ex: [['wpullup',4,'6-8',150,''],['pendlay',4,'6-8',150,''],['csrow',3,'10-12',90,'pause'],['sacpull',3,'10-12',75,''],['straightarm',3,'12-15',60,'drop'],['meadows',2,'10-12',75,'']] },
    { id: 'shoulders', n: 'Shoulders', side: 'front', title: 'Shoulders: 3D delts', note: 'Side and rear delts get the most volume for width.',
      ex: [['pushpress',4,'5-6',150,''],['arnold',3,'8-10',90,''],['cablelat',4,'12-15',60,'myo'],['leanlat',3,'12-15',60,'part'],['revpec',4,'15-20',60,'drop'],['facepull',3,'15',60,'']] },
    { id: 'traps', n: 'Traps', side: 'back', title: 'Traps and upper back', note: 'Heavy holds and long pauses.',
      ex: [['bbshrug',4,'8-12',90,'pause'],['dbshrug',3,'12-15',75,''],['farmer',4,'40 m',90,''],['facepull',3,'15-20',60,'']] },
    { id: 'biceps', n: 'Biceps', side: 'front', title: 'Biceps: long and short head', note: 'Stretched curls plus shortened curls for full development.',
      ex: [['ezcurl',4,'6-8',90,'top'],['inclinecurl',3,'10-12',75,'tempo'],['bayesian',3,'10-12',60,''],['preacher',3,'10-12',60,'drop'],['hammer',3,'12',60,'ss'],['revcurl',2,'15',45,'']] },
    { id: 'triceps', n: 'Triceps', side: 'back', title: 'Triceps: horseshoe', note: 'The long head grows best from overhead work.',
      ex: [['cgbench',4,'6-8',150,''],['skull',3,'8-10',90,''],['ohcable',3,'10-12',75,'part'],['jmpress',3,'8-10',90,''],['sapush',3,'15',45,'drop']] },
    { id: 'forearms', n: 'Forearms', side: 'front', title: 'Forearms and grip', note: 'High reps and long holds.',
      ex: [['wristcurl',3,'15-20',45,''],['revcurl',3,'12-15',60,''],['hammer',3,'10-12',60,''],['deadhang',3,'max time',60,''],['farmer',3,'40 m',90,'']] },
    { id: 'quads', n: 'Quads', side: 'front', title: 'Quads: sweep and teardrop', note: 'Deep knee flexion under load.',
      ex: [['backsquat',4,'5-6',180,'top'],['hack',3,'8-10',150,'tempo'],['splitsquat',3,'10 each leg',90,''],['legext',3,'12-15',60,'myo'],['sissy',2,'max',60,'']] },
    { id: 'hams', n: 'Hamstrings', side: 'back', title: 'Hamstrings: hinge and curl', note: 'Train both hip-hinge and knee-flexion.',
      ex: [['rdl',4,'6-8',150,''],['seatedcurl',4,'10-12',75,'drop'],['nordic',3,'4-6',120,''],['lyingcurl',3,'12-15',60,'part'],['ghr',2,'8-10',90,'']] },
    { id: 'glutes', n: 'Glutes', side: 'back', title: 'Glutes: power and shape', note: 'Heavy thrusts, deep lunges and abduction.',
      ex: [['hipthrust',4,'6-8',150,'pause'],['bstance',3,'10 each leg',90,''],['deficitlunge',3,'10 each leg',90,''],['kickback',3,'15',45,'ss'],['abductor',3,'20',45,'drop']] },
    { id: 'calves', n: 'Calves', side: 'back', title: 'Calves', note: 'Long pauses in the stretch; calves are stubborn.',
      ex: [['calfraise',4,'8-10',75,'pause'],['seatedcalf',4,'15-20',60,'myo'],['lpcalf',3,'12-15',60,''],['slcalf',2,'max',45,'']] },
    { id: 'abs', n: 'Abs', side: 'front', title: 'Abs and core strength', note: 'Load your abs like any other muscle.',
      ex: [['cablecrunch',4,'10-12',60,''],['legraise',3,'10-15',75,''],['abwheel',3,'8-12',75,''],['declinesit',3,'12',60,''],['pallof',3,'12 each side',45,'']] },
  ];

  // Body-part split templates by days per week (muscle ids per day)
  D.splits = {
    4: [['chest','triceps'],['back','biceps'],['quads','hams','calves'],['shoulders','traps','abs']],
    5: [['chest'],['back','traps'],['quads','hams','calves'],['shoulders','abs'],['biceps','triceps','forearms']],
    6: [['chest','triceps'],['back','biceps'],['quads','calves'],['shoulders','traps'],['hams','glutes','abs'],['biceps','triceps','forearms']],
  };
})();
