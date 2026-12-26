// QuickDraw-compatible drawable words for Party Mode.
// Every label matches classes recognized by Xenova/quickdraw-mobilevit-small.
const PARTY_WORDS = [
  "airplane",
  "apple",
  "banana",
  "baseball",
  "basketball",
  "bicycle",
  "bird",
  "birthday cake",
  "book",
  "bridge",
  "butterfly",
  "camera",
  "candle",
  "car",
  "castle",
  "cat",
  "chair",
  "clock",
  "cloud",
  "coffee cup",
  "cookie",
  "crown",
  "diamond",
  "dog",
  "dolphin",
  "donut",
  "dragon",
  "duck",
  "elephant",
  "envelope",
  "eye",
  "fish",
  "flower",
  "frog",
  "giraffe",
  "guitar",
  "hamburger",
  "hammer",
  "hat",
  "headphones",
  "helicopter",
  "hot air balloon",
  "house",
  "ice cream",
  "key",
  "kite",
  "lamp",
  "leaf",
  "lighthouse",
  "lightning",
  "lion",
  "moon",
  "mountain",
  "mushroom",
  "octopus",
  "owl",
  "palm tree",
  "penguin",
  "piano",
  "pizza",
  "rainbow",
  "rocket",
  "sailboat",
  "scissors",
  "shark",
  "snail",
  "snowman",
  "soccer ball",
  "spider",
  "star",
  "strawberry",
  "sun",
  "sword",
  "television",
  "tent",
  "tree",
  "umbrella",
  "whale",
];

function normalizeGuess(value) {
  if (typeof value !== "string") return "";
  return value
    .toLowerCase()
    .replace(/[_-]+/g, " ")
    .replace(/[^a-z0-9 ]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function maskWord(word) {
  return word
    .split(" ")
    .map((part) => part.replace(/./g, "_").split("").join(" "))
    .join("   ");
}

function pickWordChoices(count = 3, usedWords = new Set()) {
  const pool = PARTY_WORDS.filter((w) => !usedWords.has(w));
  const source = pool.length >= count ? pool : [...PARTY_WORDS];
  const picks = [];
  while (picks.length < count && source.length > 0) {
    const idx = Math.floor(Math.random() * source.length);
    picks.push(source.splice(idx, 1)[0]);
  }
  return picks;
}

function levenshtein(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const prev = new Array(b.length + 1);
  const curr = new Array(b.length + 1);
  for (let j = 0; j <= b.length; j++) prev[j] = j;
  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= b.length; j++) prev[j] = curr[j];
  }
  return prev[b.length];
}

function isCloseGuess(guess, secret) {
  const g = normalizeGuess(guess);
  const s = normalizeGuess(secret);
  if (!g || !s || g === s || s.length < 4) return false;
  const maxDist = s.length >= 7 ? 2 : 1;
  return levenshtein(g, s) <= maxDist;
}

module.exports = {
  PARTY_WORDS,
  normalizeGuess,
  maskWord,
  pickWordChoices,
  isCloseGuess,
};
