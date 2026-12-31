/** Marathon Monday: when it is on, where the lines are, and what people shout. The lanes are found on the map by what is nearest. */
export const RACE = {
  day: 5, from: 10, to: 15,
  /** Places near the course: where the player's stretch starts and ends, and the two tables. */ start: [-176, 40] as const, finish: [79, 198] as const, bibs: [-171, 43] as const, water: [-72, 101] as const,
  /** Seconds between one runner and the next. */ gap: 9,
  cheer: ['Looking good! Looking terrible, but good!', 'You are almost there! I have no idea how far it is!', 'Go! Go! Whoever you are, go!', 'Only a few more hills! There are no more hills!', 'That is my dentist! Go, Dr. Marsh! No? Go anyway!', 'Keep moving! They tow here!', 'Smile! There is a camera somewhere, probably!'],
  hers: ['Go, whoever you are!', 'You pinned that number on five minutes ago! I love it!', 'Is she in jeans? Go, jeans!', 'Run like Carmody is behind you!'],
};
/** The same six runners again in another shirt: the colour it was, and the colour it is. */
export const DYE: Record<string, [string, string]> = { run7: ['#d8452e', '#f2f0e8'], run8: ['#2f6fb0', '#e07a2a'], run9: ['#f0c83a', '#3fa7a0'], run10: ['#e7e3d8', '#2f4f8a'], run11: ['#3f8a4e', '#c23a52'], run12: ['#7a4aa0', '#9ac43a'] };
