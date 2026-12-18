// Smart complaint classification (rule-based).
// It reads the complaint text and suggests a category and a priority.
// The department is then taken from the category's default department.
//
// How it works:
//   - every category has "strong" keywords (score 3) and "weak" keywords (score 1)
//   - the category with the highest total score wins
//   - priority is decided by urgent / high / low keywords

// Category names MUST match the names in the categories table.
const CATEGORY_RULES = [
  { category: 'Internet',
    strong: ['wifi', 'internet', 'network', 'router', 'bandwidth', 'lan cable'],
    weak:   ['slow', 'connection', 'connectivity', 'online', 'signal'] },
  { category: 'Computer Lab',
    strong: ['projector', 'software', 'keyboard', 'monitor', 'lab computer'],
    weak:   ['computer', 'lab', 'pc', 'mouse', 'printer', 'screen'] },
  { category: 'Electricity',
    strong: ['electric', 'power', 'bulb', 'ceiling fan', 'air conditioner', 'switch board', 'short circuit', 'generator', 'ups', 'load shedding'],
    weak:   ['light', 'fan', 'ac', 'socket', 'voltage', 'wiring', 'spark'] },
  { category: 'Classroom & Furniture',
    strong: ['chair', 'desk', 'bench', 'whiteboard', 'furniture', 'leak', 'plumbing', 'door', 'window', 'ceiling'],
    weak:   ['classroom', 'room', 'broken', 'tap', 'water'] },
  { category: 'Cleanliness & Washrooms',
    strong: ['washroom', 'toilet', 'clean', 'dirty', 'garbage', 'trash', 'dustbin', 'smell', 'hygiene'],
    weak:   ['dust', 'sanitary', 'soap', 'mess'] },
  { category: 'Transport',
    strong: ['bus', 'transport', 'driver', 'route', 'shuttle', 'van'],
    weak:   ['late', 'pickup', 'drop', 'seat'] },
  { category: 'Security',
    strong: ['security', 'theft', 'stolen', 'harass', 'guard', 'cctv', 'unsafe', 'threat', 'fight'],
    weak:   ['gate', 'lost', 'suspicious', 'camera'] },
  { category: 'Library',
    strong: ['library', 'librarian', 'book', 'journal', 'reading room'],
    weak:   ['borrow', 'return', 'shelf', 'study area'] },
  { category: 'Administration',
    strong: ['admission', 'fee', 'transcript', 'timetable', 'schedule', 'registration', 'result', 'exam', 'degree', 'scholarship'],
    weak:   ['office', 'document', 'form', 'certificate', 'teacher', 'class cancel'] }
];

// If nothing matches we fall back to this category.
const FALLBACK_CATEGORY = 'Other';

const URGENT_WORDS = ['fire', 'spark', 'short circuit', 'electric shock', 'gas leak', 'harass', 'theft', 'stolen', 'injur', 'accident', 'flood', 'danger', 'emergency', 'threat', 'fight'];
const HIGH_WORDS   = ['not working at all', 'no electricity', 'no power', 'power outage', 'blackout', 'leak', 'unsafe', 'exam', 'urgent', 'overheat', 'for several days', 'since last week', 'not been cleaned'];
const LOW_WORDS    = ['suggestion', 'suggest', 'minor', 'cosmetic', 'paint', 'when possible', 'slightly', 'would be nice', 'request', 'late every day'];

// Turn "Wi-Fi" into "wifi", lowercase everything, remove odd symbols.
function normalize(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/wi-fi/g, 'wifi')
    .replace(/[^a-z0-9\s-]/g, ' ');
}

// True when the keyword appears at the start of a word ("light" matches "lights").
function hasKeyword(text, keyword) {
  const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp('\\b' + escaped).test(text);
}

function classify(title, description) {
  const text = normalize(`${title} ${description}`);

  // 1. Score each category
  let best = { category: FALLBACK_CATEGORY, score: 0, matched: [] };
  for (const rule of CATEGORY_RULES) {
    let score = 0;
    const matched = [];
    for (const word of rule.strong) {
      if (hasKeyword(text, word)) { score += 3; matched.push(word); }
    }
    for (const word of rule.weak) {
      if (hasKeyword(text, word)) { score += 1; matched.push(word); }
    }
    if (score > best.score) best = { category: rule.category, score, matched };
  }

  // 2. Decide the priority (most serious level wins)
  let priority = 'Medium';
  if (URGENT_WORDS.some((w) => hasKeyword(text, w))) priority = 'Urgent';
  else if (HIGH_WORDS.some((w) => hasKeyword(text, w))) priority = 'High';
  else if (LOW_WORDS.some((w) => hasKeyword(text, w))) priority = 'Low';

  return { category: best.category, priority, matched: best.matched };
}

module.exports = { classify };
