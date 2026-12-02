// Defender order never changes the type-chart result or learning record.
export function matchupKey(attack, defenders) {
  return `${attack}>${[...defenders].sort().join('+')}`;
}
export function normalizeKey(key) {
  const [attack, defenders] = key.split('>');
  return matchupKey(attack, defenders.split('+'));
}

// Each directed matchup appears once. A neighboring third question can always separate a reciprocal pair.
export function spaceReversedMatchups(questions) {
  if (questions.length < 3) return questions;
  for (let i = 1; i < questions.length; i++) {
    const previous = questions[i - 1];
    const current = questions[i];
    if (previous.ds.length !== 1 || current.ds.length !== 1) continue;
    if (previous.a !== current.ds[0] || current.a !== previous.ds[0]) continue;

    // Insert the following question between them, or the preceding one if the pair is last.
    const swap = i + 1 < questions.length ? i : i - 2;
    [questions[swap], questions[swap + 1]] = [questions[swap + 1], questions[swap]];
  }
  return questions;
}
