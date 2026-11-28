[![make.fun · news-image-20261127](https://make.fun/badge/news-image-20261127.svg)](https://make.fun/bounty/news-image-20261127?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261127)
[![rank](https://make.fun/badge/news-image-20261127/hioraeriska/news-image-20261127-v3/rank.svg)](https://make.fun/bounty/news-image-20261127/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261127)
[![reward](https://make.fun/badge/news-image-20261127/hioraeriska/news-image-20261127-v3/reward.svg)](https://make.fun/bounty/news-image-20261127?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261127)

# The World — Friday 27 November 2026: 36 stories, 7 regions

A one-page newspaper front page for the make.fun news-image bounty,
drawn entirely in code: a fresh 5x7 bitmap font, hand-drawn scenes and
a hand-written PNG encoder (Node stdlib only, no dependencies).

36 real stories from Friday 27 November 2026 across 7 regions:
North America 6, Europe 5, Middle East 5, Asia 7, Africa 3,
Latin America 3, Business + Sport 6.

Lead stories: the Kuwait drone strike that killed two Italian
technicians, the Thanksgiving storm hitting 80 million travellers
(100th Macy parade postponed to Saturday), and the Cairo tanker fire
that killed 31. A real nameplate masthead, a big-number strip, a
region bar, 15 illustrated briefs, a world map with 15 numbered pins,
a 21-story also list and an honest date-check box: 35 stories were
first reported on Friday 27 November 2026; the Kuwait strike broke
Thursday 26 November and led every front page on Friday 27 November.

## Build

```sh
MAKEFUN_OUTPUT_DIR=/tmp/v3out node main.ts
```

Writes `entry.png` (1024 x 1024, under 1 MiB) into
`$MAKEFUN_OUTPUT_DIR` (default `/output`). Deterministic: no clock,
no randomness, no network — two runs write identical bytes.

## License

MIT — see `LICENSE`.
