# West Gate Bridge Collapse - soundtrack cue sheet

All sound is original: synthesized in numpy/scipy by `sfx_gen.py` / `instruments.py`, placed by `sfx.py` / `music.py`, mixed lean (`render_cache.py` + `lean_mix.py` + ffmpeg limiter).
Voice = `voice/voice.wav` (avocado_v2:vdc_3756, speed 135, natural length), gain only. Music +3 dB standard section targets (ducked -3 dB under speech), SFX events -6 dB under naive level, ambience beds unreduced. Music dead stop on the snap; quiet pad for the thirty-five killed (respectful).

## Master
- mix.wav: **-14 LUFS** integrated target, true peak <= **-1.2 dBTP** (ffmpeg ebur128 verified; see NOTES.md for measured), 48 kHz stereo 24-bit, exactly 65.735 s.

## Music cues
| time s | cue |
|---|---|
| 0.00 | hook: theme A1-A2 tutti, 7 whistlers, tuba/after-beats/snare; snare fill under hook |
| 4.00 | setting: theme A1-A2 light (glock + fife, tuba on 1/3, horns on 2/4, light snare) |
| 8.40 | full band: theme A3-A4, half-spans meet |
| 12.45 | action march: blocks, buckle, bolts (theme repeats) |
| 13.30 | action: snare roll crescendo into the dead stop on the snap |
| 14.25 | DEAD STOP on the snap - music silent, respectful |
| 18.70 | quiet pad: thirty-five killed, held breath, no march |
| 43.00 | analogy: music-box theme A1 over the bent-ruler analogy |
| 46.75 | stored force: march returns, 6 whistlers, theme A1-A4 |
| 51.69 | brief stop before Royal Commission |
| 53.90 | commission + redesign pad, soft brass, vibes |
| 60.85 | callback: memorial golden, relaxed swung version, vibes, pizzicato, brushes |
| 65.15 | final Bb chord on never came home, rings out |

## SFX cues
| time s | frame | cue | what | kind | naive LU | applied LU | measured rel voice |
|---|---|---|---|---|---|---|---|
| 0.00 | 0 | amb_farm | river air: breeze, water, distant site (hook to snap) | bed | -29 | -29.0 | -29.0 |
| 33.06 | 992 | amb_blast | collapse rumble settling, then quiet (respectful) | bed | -18 | -18.0 | -18.0 |
| 36.70 | 1101 | amb_farm2 | quiet river air returns (aftermath-analogy-memorial) | bed | -30 | -30.0 | -30.0 |
| 1.09 | 33 | bell_knock | steel clank on fell (hook) | event | -8 | -14.0 | -14.0 |
| 3.94 | 118 | family_murmur | construction site murmur + river birds | event | -10 | -16.0 | -16.1 |
| 11.82 | 355 | warning_clank | eleven centimetres: steel clank, measuring | event | -7 | -13.0 | -13.0 |
| 22.43 | 673 | release_clank | luckily: plan, tools and timber | event | -10 | -16.0 | -16.0 |
| 33.06 | 992 | exploded_hit | span snaps back: steel crash | event | -6 | -12.0 | -12.0 |
| 34.77 | 1043 | house_wreck | two thousand tonnes land: boom and dust | event | -5 | -11.0 | -11.0 |
| 24.70 | 741 | doors_smash | unluckily: bolts loosening, steel strain | event | -5 | -11.0 | -11.0 |
| 27.71 | 831 | fall_whistle | fifteenth of October: site whoosh, bolts | event | -6 | -12.0 | -12.0 |
| 14.59 | 438 | cat_bell | ten blocks: crane clink | event | -16 | -22.0 | -22.0 |
| 56.25 | 1687 | chickens_gone | work resumed / reopened: site murmur | event | -13 | -19.0 | -19.3 |
| 36.70 | 1101 | impact_boom | thirty-five killed: soft thud, then quiet | event | -12 | -18.0 | -18.0 |
| 42.41 | 1272 | squeeze_creak | bent ruler: creak under pressure | event | -9 | -15.0 | -15.0 |
| 46.54 | 1396 | hands_strain | stored force: creak + whoosh | event | -10 | -16.0 | -16.0 |
| 50.67 | 1520 | empty_swell | Royal Commission: quiet swell | event | -10 | -16.0 | -16.0 |
| 51.50 | 1545 | empty_pop | gavel tap | event | -5 | -11.0 | -11.0 |
| 56.25 | 1687 | survived_clank | redesigned: quiet steel clinks | event | -11 | -17.0 | -17.0 |
| 60.99 | 1830 | crater_steps | memorial steps, callback | event | -16 | -22.0 | -22.0 |
| 61.79 | 1854 | theatre_step | quiet memorial step 2/3 in callback | event | -16 | -22.0 | -22.0 |
| 62.59 | 1878 | theatre_step | quiet memorial step 3/3 in callback | event | -16 | -22.0 | -22.0 |
| 64.84 | 1945 | final_chime | soft triangle chime on the final chord | event | -12 | -18.0 | -18.0 |
