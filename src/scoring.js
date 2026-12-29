export function starsFor(level, result) {
  if (!result || result.state !== 'won') return 0;
  if (result.flips <= level.parFlips && result.time <= level.parTime) return 3;
  if (result.flips <= level.parFlips + 2) return 2;
  return 1;
}

export function betterBest(previous, candidate) {
  if (!previous) return candidate;
  if (candidate.stars !== previous.stars) {
    return candidate.stars > previous.stars ? candidate : previous;
  }
  if (candidate.flips !== previous.flips) {
    return candidate.flips < previous.flips ? candidate : previous;
  }
  return candidate.time < previous.time ? candidate : previous;
}

export function recordFor(level, result) {
  return {
    levelId: level.id,
    stars: starsFor(level, result),
    flips: result.flips,
    time: result.time
  };
}

export function formatStars(stars) {
  return '★'.repeat(stars) + '☆'.repeat(3 - stars);
}
