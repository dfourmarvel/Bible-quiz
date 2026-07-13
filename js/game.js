/**
 * BIBLE QUIZ GAME
 * Snakes & Ladders board game for Bible knowledge and trivia
 *
 * Features:
 * - Theme toggle (light/dark mode)
 * - Audio control system (music & sound effects toggles)
 * - Rules carousel with progress indicators
 * - "Don't show again" option for rules
 * - Better state management
 * - Improved interaction patterns
 * - Responsive design support
 */

/* ============================================================================
   CONSTANTS & CONFIGURATION
   ============================================================================ */

const BOARD_SIZE = 10;
const ENTRY_CORRECT_SIX_CHANCE = 0.65;
const AUDIO_PATH = "assets/audio";
const QUESTION_SOURCE_PATH = "Christian_Bible_Knowledge_Question_Bank_Converted.md";

/* AI answer accuracy per question difficulty */
const AI_ACCURACY = { easy: 0.8, medium: 0.6, hard: 0.45 };

/* Scoring */
const POINTS_PER_CORRECT = 10;
const STREAK_BONUS = 5;
const STREAK_BONUS_THRESHOLD = 3;

/*
 * Snakes & ladders mapped from the board artwork
 * (assets/images/bible_snakes_and_ladders_board.png). Every snake head/tail
 * and ladder top/bottom is marked with a "?" on the board image.
 */

/* Snakes: Landing position -> slide down to */
const snakes = {
  16: 6, 47: 26, 49: 11, 56: 53, 62: 19,
  64: 60, 87: 24, 93: 73, 95: 75, 98: 78,
};

/* Ladders: Landing position -> climb up to */
const ladders = {
  1: 38, 5: 14, 9: 31, 21: 42, 28: 84,
  36: 44, 51: 67, 71: 91, 80: 100,
};

/* Questions array - will be populated dynamically from questions.md */
let questions = [];
let questionBankReady = Promise.resolve();
let questionBankMetadata = {
  total: 0,
  byType: {},
  byDifficulty: {},
  bySection: {},
};

/*
 * QUESTION PARSER & LOADER
 * Parses questions.md at runtime to build the question bank
 */

/**
 * Parse the questions.md file and extract questions with answers
 * Categorizes them by difficulty based on section headings
 */
async function loadQuestionsFromMarkdown() {
  try {
    const response = await fetch(QUESTION_SOURCE_PATH);
    if (!response.ok) {
      console.warn(`Could not load ${QUESTION_SOURCE_PATH}, using fallback questions`);
      loadFallbackQuestions();
      return;
    }

    const markdown = await response.text();
    const parsedQuestions = parseQuestionsMarkdown(markdown);

    if (parsedQuestions.length === 0) {
      console.warn(`No questions parsed from ${QUESTION_SOURCE_PATH}, using fallback questions`);
      loadFallbackQuestions();
      return;
    }

    questions = parsedQuestions;
    console.log(`Loaded ${questions.length} questions from ${QUESTION_SOURCE_PATH}`);
    categorizeQuestionsByDifficulty();
  } catch (error) {
    console.warn(`Error loading ${QUESTION_SOURCE_PATH}:`, error);
    loadFallbackQuestions();
  }
}

/**
 * Parse markdown text to extract questions and answers
 * Recognizes both True/False and Q&A format questions
 * @param {string} markdown - The markdown content from questions.md
 * @returns {Array} Array of question objects with {question, answer, type, section, difficulty}
 */
function parseQuestionsMarkdown(markdown) {
  const structuredQuestions = parseStructuredQuestionMarkdown(markdown);
  if (structuredQuestions.length > 0) {
    applyOrderBasedDifficulty(structuredQuestions);
    return structuredQuestions;
  }

  const parsedQuestions = [];
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n');
  let currentSection = 'Introduction';
  let currentDifficulty = 'easy';
  let i = 0;

  while (i < lines.length) {
    const line = normalizeMarkdownLine(lines[i]);
    const heading = getSectionHeading(line);

    if (heading) {
      currentSection = heading;
      currentDifficulty = inferDifficultyFromSection(currentSection, parsedQuestions.length);
      i++;
      continue;
    }

    const bulletQuestion = parseBulletQuestion(line, lines, i, currentSection, currentDifficulty, parsedQuestions.length);
    if (bulletQuestion) {
      parsedQuestions.push(bulletQuestion.question);
      i = bulletQuestion.nextIndex;
      continue;
    }

    const blockQuestion = parseQuestionBlock(lines, i, currentSection, currentDifficulty, parsedQuestions.length);
    if (blockQuestion) {
      parsedQuestions.push(blockQuestion.question);
      i = blockQuestion.nextIndex;
      continue;
    }

    const inlineQuestions = parseInlineQuestionPairs(line, currentSection, currentDifficulty, parsedQuestions.length);
    if (inlineQuestions.length > 0) {
      parsedQuestions.push(...inlineQuestions);
      i++;
      continue;
    }

    i++;
  }

  applyOrderBasedDifficulty(parsedQuestions);
  return parsedQuestions;
}

function parseStructuredQuestionMarkdown(markdown) {
  const parsedQuestions = [];
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n');
  let currentSection = 'Introduction';
  let currentDifficulty = 'easy';
  let i = 0;

  while (i < lines.length) {
    const line = normalizeMarkdownLine(lines[i]);
    const block = parseStructuredQuestionBlock(lines, i, currentSection, currentDifficulty, parsedQuestions.length);
    if (block) {
      parsedQuestions.push(...block.questions);
      i = block.nextIndex;
      continue;
    }

    const heading = getSectionHeading(line);
    if (heading) {
      currentSection = heading;
      currentDifficulty = inferDifficultyFromSection(currentSection, parsedQuestions.length);
      i++;
      continue;
    }

    i++;
  }

  return parsedQuestions;
}

function parseStructuredQuestionBlock(allLines, lineIndex, section, difficulty, questionIndex) {
  const currentLine = normalizeMarkdownLine(allLines[lineIndex]);
  if (!/^###\s+TF-/i.test(currentLine)) {
    return null;
  }

  const blockLines = [];
  let cursor = lineIndex + 1;
  while (cursor < allLines.length) {
    const line = normalizeMarkdownLine(allLines[cursor]);
    if (!line) {
      cursor++;
      continue;
    }
    /* Stop at any markdown heading so section headings (## SECTION: ...)
       stay visible to the outer loop and difficulty tiers register */
    if (/^#{1,6}\s+/.test(line)) break;
    blockLines.push(line);
    cursor++;
  }

  const questions = [];
  let nextOrder = questionIndex + 1;

  const mcqCandidate = buildStructuredMcqQuestion(blockLines, section, difficulty, nextOrder, lineIndex + 1);
  const mcqQuestion = mcqCandidate?.type === 'mcq' ? mcqCandidate : null;

  /* Prefer building the True/False item from the MCQ options: the source
     bank marks every one of its True/False statements as "True", so we mix
     in false statements built from the MCQ distractors to keep guessing
     honest. Fall back to the source True/False item when no MCQ exists. */
  const tfQuestion = mcqQuestion
    ? buildTrueFalseVariantFromMcq(mcqQuestion, section, difficulty, nextOrder, lineIndex + 1)
    : buildStructuredTrueFalseQuestion(blockLines, section, difficulty, nextOrder, lineIndex + 1);
  if (tfQuestion) {
    questions.push(tfQuestion);
    nextOrder += 1;
  }

  if (mcqQuestion) {
    mcqQuestion.id = `q-${nextOrder}`;
    questions.push(mcqQuestion);
  }

  return { questions, nextIndex: cursor };
}

/**
 * Build a True/False question from a parsed MCQ. Half the time the statement
 * uses the correct option (answer: true); otherwise a random distractor
 * (answer: false), so both answers appear with equal probability.
 */
function buildTrueFalseVariantFromMcq(mcqQuestion, section, difficulty, order, sourceLine) {
  if (!mcqQuestion.options || mcqQuestion.options.length < 2) return null;

  const correctOption = mcqQuestion.options.find(opt => opt.label === mcqQuestion.answer);
  if (!correctOption) return null;

  const distractors = mcqQuestion.options.filter(opt => opt.label !== mcqQuestion.answer);
  const useCorrect = Math.random() < 0.5 || distractors.length === 0;
  const chosen = useCorrect
    ? correctOption
    : distractors[Math.floor(Math.random() * distractors.length)];

  const statement = `True or False: "${chosen.text}" is the correct answer to: ${mcqQuestion.question}`;
  const explanation = useCorrect
    ? mcqQuestion.explanation
    : `The correct answer is ${correctOption.text}. ${mcqQuestion.explanation || ''}`.trim();

  return buildQuestionRecord(statement, String(useCorrect), {
    section,
    difficulty,
    sourceLine,
    order,
    explanation,
    crossRefs: mcqQuestion.crossRefs,
  });
}

function buildStructuredTrueFalseQuestion(blockLines, section, difficulty, order, sourceLine) {
  const promptIndex = blockLines.findIndex(line => /^\*\*True or False:\*\*/i.test(line) || /^True or False:/i.test(line));
  if (promptIndex === -1) return null;

  const answerLine = blockLines.find(line => /^\*\*(?:Answer|Correct Answer):\*\*/i.test(line) || /^(?:Answer|Correct Answer):/i.test(line));
  if (!answerLine) return null;

  const promptText = blockLines[promptIndex]
    .replace(/^\*\*True or False:\*\*/i, '')
    .replace(/^True or False:/i, '')
    .trim();

  const answerValue = extractStructuredAnswerValue(answerLine);
  if (answerValue === null) return null;

  const explanation = extractStructuredExplanation(blockLines);
  return buildQuestionRecord(`True or False: ${promptText}`, String(answerValue), {
    section,
    difficulty,
    sourceLine,
    order,
    explanation,
    crossRefs: extractStructuredCrossRefs(blockLines),
  });
}

function buildStructuredMcqQuestion(blockLines, section, difficulty, order, sourceLine) {
  const headingIndex = blockLines.findIndex(line => /^\*\*MCQ-\d+/i.test(line) || /^MCQ-\d+/i.test(line));
  if (headingIndex === -1) return null;

  /* The MCQ answer/explanation lines come after the MCQ heading. Searching
     the whole block would find the True/False answer line instead. */
  const mcqLines = blockLines.slice(headingIndex);
  const answerLine = mcqLines.find(line => /^\*\*(?:Answer|Correct Answer):\*\*/i.test(line) || /^(?:Answer|Correct Answer):/i.test(line));
  if (!answerLine) return null;

  const headingLine = blockLines[headingIndex];
  const promptText = headingLine
    .replace(/^\*\*MCQ-\d+\.?/i, '')
    .replace(/^MCQ-\d+\.?/i, '')
    .replace(/\*\*/g, '')
    .trim();

  /* Strip bullet prefixes (they break option detection downstream) and the
     ✅/❌ correctness markers so options don't give the answer away */
  const optionLines = mcqLines
    .filter(line => /^[-*]?\s*[A-E]\)\s+/i.test(line))
    .map(line => line.replace(/^[-*]\s*/, '').replace(/\s*[✅❌]\s*/g, ' ').trim());
  const questionText = [promptText, ...optionLines].join('\n');
  const answerValue = extractStructuredAnswerValue(answerLine);
  if (answerValue === null) return null;

  const explanation = extractStructuredExplanation(mcqLines);
  return buildQuestionRecord(questionText, String(answerValue), {
    section,
    difficulty,
    sourceLine,
    order,
    explanation,
    crossRefs: extractStructuredCrossRefs(mcqLines),
  });
}

function extractStructuredAnswerValue(line) {
  const match = line.match(/^(?:\*\*(?:Answer|Correct Answer):\*\*|(?:Answer|Correct Answer):)\s*(.+)$/i);
  if (!match) return null;

  const raw = cleanMarkdownText(match[1]).replace(/^✅\s*/i, '').replace(/^❌\s*/i, '').trim();
  if (/^true$/i.test(raw)) return true;
  if (/^false$/i.test(raw)) return false;
  return raw.toUpperCase();
}

function extractStructuredExplanation(blockLines) {
  const explanationLine = blockLines.find(line => /^\*\*Explanation:\*\*/i.test(line) || /^Explanation:/i.test(line));
  if (!explanationLine) return '';
  return cleanMarkdownText(explanationLine.replace(/^\*\*Explanation:\*\*/i, '').replace(/^Explanation:/i, '').trim());
}

function extractStructuredCrossRefs(blockLines) {
  const refsLine = blockLines.find(line => /^\*\*Cross-Reference Verses:\*\*/i.test(line) || /^Cross-Reference Verses:/i.test(line));
  if (!refsLine) return '';
  return cleanMarkdownText(
    refsLine
      .replace(/^\*\*Cross-Reference Verses:\*\*/i, '')
      .replace(/^Cross-Reference Verses:/i, '')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1') // strip markdown links, keep text
      .trim()
  );
}

function normalizeMarkdownLine(line) {
  return line
    .replace(/<[^>]+>/g, '')
    .replace(/\\---/g, '---')
    .trim();
}

function cleanMarkdownText(text) {
  return text
    .replace(/^\s*[-*]\s*/, '')
    .replace(/^\s*\d+[.)]\s*/, '')
    .replace(/\*\*/g, '')
    .replace(/[_`]/g, '')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

function getSectionHeading(line) {
  if (!line) return null;

  const hashHeading = line.match(/^#{1,6}\s+(.+)$/);
  if (hashHeading) {
    return cleanMarkdownText(hashHeading[1]);
  }

  const boldHeading = line.match(/^\*\*([^*]+)\*\*$/);
  if (!boldHeading) return null;

  const heading = cleanMarkdownText(boldHeading[1]);
  if (/^(answer|correct answer|explanation|question\s*\d*|questions?\s*\d*|q\d+\.|\d+\\?[.)]\s*)/i.test(heading)) {
    return null;
  }
  if (heading.length > 95 || heading.endsWith('?') || /^true or false:/i.test(heading)) {
    return null;
  }

  return heading;
}

function inferDifficultyFromSection(section, questionCount) {
  const sectionText = section.toLowerCase();

  if (/basic|beginner|easy|questions?\s*1\s*[-–]\s*100/.test(sectionText)) {
    return 'easy';
  }
  if (/intermediate|medium|questions?\s*[1-4]\d\d\s*[-–]/.test(sectionText)) {
    return 'medium';
  }
  if (/advanced|hard|expert|questions?\s*[5-9]\d\d\s*[-–]/.test(sectionText)) {
    return 'hard';
  }

  if (questionCount < 600) return 'easy';
  if (questionCount < 1200) return 'medium';
  return 'hard';
}

function parseBulletQuestion(line, allLines, lineIndex, section, difficulty, questionIndex) {
  const questionMatch = line.match(/^[-*]\s+\*\*(.+?)\*\*\s*$/);
  if (!questionMatch || /^answer:/i.test(questionMatch[1])) return null;

  let cursor = lineIndex + 1;
  const questionLines = [questionMatch[1]];

  while (cursor < allLines.length) {
    const currentLine = normalizeMarkdownLine(allLines[cursor]);
    if (!currentLine) {
      cursor++;
      continue;
    }
    if (isAnswerLine(currentLine)) break;
    if (isQuestionStart(currentLine) || getSectionHeading(currentLine)) return null;
    questionLines.push(currentLine);
    cursor++;
  }

  const answerInfo = findAnswerAfterLine(allLines, lineIndex + 1);
  if (!answerInfo) return null;

  return {
    question: buildQuestionRecord(questionLines.join('\n'), answerInfo.answer, {
      section,
      difficulty,
      sourceLine: lineIndex + 1,
      order: questionIndex + 1,
    }),
    nextIndex: answerInfo.nextIndex,
  };
}

function parseQuestionBlock(allLines, lineIndex, section, difficulty, questionIndex) {
  const currentLine = normalizeMarkdownLine(allLines[lineIndex]);
  const questionNumberMatch = currentLine.match(/^\*\*Question\s+(\d+)\*\*\s*$/i);
  const namedQuestionMatch = currentLine.match(/^\*\*Question:\*\*\s*(.+)$/i);
  const shortQuestionMatch = currentLine.match(/^\*\*Q(\d+)\.\*\*\s*(.+)$/i);
  const numberedBoldMatch = currentLine.match(/^\*\*(\d+)\\?[.)]\s*(.+?)\*\*\s*$/);
  if (!questionNumberMatch && !namedQuestionMatch && !shortQuestionMatch && !numberedBoldMatch) return null;

  const inlineQuestionText = namedQuestionMatch?.[1] || shortQuestionMatch?.[2] || numberedBoldMatch?.[2] || '';
  const questionLines = inlineQuestionText ? [inlineQuestionText] : [];
  let cursor = lineIndex + 1;

  while (cursor < allLines.length) {
    const line = normalizeMarkdownLine(allLines[cursor]);
    if (!line) {
      cursor++;
      continue;
    }
    if (isAnswerLine(line)) break;
    if (isQuestionStart(line) || getSectionHeading(line)) return null;
    questionLines.push(line);
    cursor++;
  }

  const answerInfo = findAnswerAfterLine(allLines, cursor);
  if (!answerInfo || questionLines.length === 0) return null;

  return {
    question: buildQuestionRecord(questionLines.join(' '), answerInfo.answer, {
      section,
      difficulty,
      sourceLine: lineIndex + 1,
      order: questionIndex + 1,
      questionNumber: Number(questionNumberMatch?.[1] || shortQuestionMatch?.[1] || numberedBoldMatch?.[1]) || null,
    }),
    nextIndex: answerInfo.nextIndex,
  };
}

function parseInlineQuestionPairs(line, section, difficulty, questionIndex) {
  const inlinePattern = /(?:^|\s)(?:\d+[.)]\s*)?\*\*(.+?)\*\*\s*(?:\*\*Answer:\*\*|Answer:)\s*([^*]+?)(?=\s+\d+[.)]\s*\*\*|$)/gi;
  const parsed = [];
  let match;

  while ((match = inlinePattern.exec(line)) !== null) {
    parsed.push(buildQuestionRecord(match[1], match[2], {
      section,
      difficulty,
      sourceLine: null,
      order: questionIndex + parsed.length + 1,
    }));
  }

  return parsed;
}

function findAnswerAfterLine(allLines, startIndex) {
  for (let cursor = startIndex; cursor < allLines.length; cursor++) {
    const line = normalizeMarkdownLine(allLines[cursor]);
    if (!line) continue;
    if (isQuestionStart(line) || getSectionHeading(line)) return null;
    if (!isAnswerLine(line)) continue;

    const answer = extractAnswer(line, allLines, cursor);
    if (!answer.value) return null;
    return {
      answer: answer.value,
      nextIndex: answer.nextIndex,
    };
  }

  return null;
}

function extractAnswer(answerLine, allLines, lineIndex) {
  let answer = answerLine
    .replace(/^\*\*(Correct\s+Answer|Answer):\*\*:?\s*/i, '')
    .replace(/^\*\*(Correct\s+Answer|Answer):?\*\*\s*/i, '')
    .replace(/^(Correct\s+Answer|Answer):\s*/i, '')
    .trim();

  let cursor = lineIndex + 1;

  while (!answer && cursor < allLines.length) {
    const line = normalizeMarkdownLine(allLines[cursor]);
    if (!line) {
      cursor++;
      continue;
    }
    if (isQuestionStart(line) || isExplanationLine(line) || getSectionHeading(line)) break;
    answer = line;
    cursor++;
    break;
  }

  while (cursor < allLines.length) {
    const line = normalizeMarkdownLine(allLines[cursor]);
    if (!line) {
      cursor++;
      continue;
    }
    if (isQuestionStart(line) || isAnswerLine(line) || isExplanationLine(line) || getSectionHeading(line)) break;
    answer = `${answer} ${line}`;
    cursor++;
  }

  return {
    value: cleanMarkdownText(answer),
    nextIndex: cursor,
  };
}

function isQuestionStart(line) {
  return /^[-*]\s+\*\*.+\*\*/.test(line) ||
    /^\*\*Question\s+\d+\*\*/i.test(line) ||
    /^\*\*Question:\*\*/i.test(line) ||
    /^\*\*Q\d+\.\*\*/i.test(line) ||
    /^\*\*\d+\\?[.)]\s+.+\*\*/.test(line);
}

function isAnswerLine(line) {
  return /^\*\*(Correct\s+Answer|Answer):?\*\*/i.test(line) ||
    /^(Correct\s+Answer|Answer):/i.test(line);
}

function isExplanationLine(line) {
  return /^\*\*Explanation:?\*\*/i.test(line) || /^Explanation:?/i.test(line);
}

function buildQuestionRecord(questionText, answerText, metadata) {
  let cleanedQuestion = cleanMarkdownText(questionText).replace(/^Question:\s*/i, '');
  const cleanedAnswer = cleanMarkdownText(answerText);
  const normalizedAnswer = cleanedAnswer.toLowerCase();
  
  let options = [];
  let isMcq = false;
  let mcqAnswer = cleanedAnswer;

  const optionRegex = /(?:^|\n|\s+)([A-E])\)\s+(.+?)(?=(?:\n|\s+)[A-E]\)\s+|$)/gi;
  const matchArray = [...cleanedQuestion.matchAll(optionRegex)];
  
  if (matchArray.length >= 2) {
    isMcq = true;
    options = matchArray.map(match => ({ label: match[1].toUpperCase(), text: match[2].trim() }));
    cleanedQuestion = cleanedQuestion.substring(0, matchArray[0].index).trim();
    mcqAnswer = mcqAnswer.toUpperCase();
  }

  const isTrueFalse = !isMcq && (/^true\b/i.test(cleanedQuestion) || /^(true|false)\b/i.test(normalizedAnswer));

  return {
    id: `q-${metadata.order}`,
    question: cleanedQuestion,
    options: options,
    answer: isMcq ? mcqAnswer : (isTrueFalse ? normalizedAnswer.startsWith('true') : cleanedAnswer),
    answerText: cleanedAnswer,
    explanation: metadata.explanation || '',
    crossRefs: metadata.crossRefs || '',
    type: isMcq ? 'mcq' : (isTrueFalse ? 'true-false' : 'qa'),
    section: metadata.section,
    difficulty: metadata.difficulty,
    sourceLine: metadata.sourceLine,
    questionNumber: metadata.questionNumber || null,
  };
}

function applyOrderBasedDifficulty(parsedQuestions) {
  const total = parsedQuestions.length;
  if (total === 0) return;

  parsedQuestions.forEach((question, index) => {
    if (question.difficulty) return;

    const progress = index / total;
    if (progress < 0.34) {
      question.difficulty = 'easy';
    } else if (progress < 0.67) {
      question.difficulty = 'medium';
    } else {
      question.difficulty = 'hard';
    }
  });
}

/**
 * Summarize the loaded questions (counts by type/difficulty/section)
 */
function categorizeQuestionsByDifficulty() {
  questionBankMetadata = questions.reduce((metadata, question) => {
    metadata.total += 1;
    metadata.byType[question.type] = (metadata.byType[question.type] || 0) + 1;
    metadata.byDifficulty[question.difficulty] = (metadata.byDifficulty[question.difficulty] || 0) + 1;
    metadata.bySection[question.section] = (metadata.bySection[question.section] || 0) + 1;
    return metadata;
  }, {
    total: 0,
    byType: {},
    byDifficulty: {},
    bySection: {},
  });

  console.log('Question bank loaded', questionBankMetadata);
}

/**
 * Load a small built-in question set when the markdown bank can't be
 * fetched (e.g. the page was opened from file:// without a local server).
 */
function loadFallbackQuestions() {
  questions = [
    { question: "True or False: The Bible is divided into the Old and New Testaments.", answer: true, explanation: "The Old Testament covers creation to the prophets; the New Testament covers the life of Jesus and the early church.", type: 'true-false', difficulty: 'easy' },
    { question: "True or False: Genesis 1:1 says \"In the beginning God created the heaven and the earth.\"", answer: true, explanation: "Genesis 1:1 is the opening verse of the entire Bible.", type: 'true-false', difficulty: 'easy' },
    { question: "True or False: Moses built the ark that saved his family from the flood.", answer: false, explanation: "Noah built the ark (Genesis 6:14). Moses led Israel out of Egypt centuries later.", type: 'true-false', difficulty: 'easy' },
    { question: "True or False: David defeated Goliath with a sling and a stone.", answer: true, explanation: "1 Samuel 17 records David striking down Goliath with a stone from his sling.", type: 'true-false', difficulty: 'easy' },
    { question: "True or False: Jesus was born in Nazareth.", answer: false, explanation: "Jesus was born in Bethlehem (Matthew 2:1); he grew up in Nazareth.", type: 'true-false', difficulty: 'medium' },
    { question: "True or False: The Bible contains 66 books in the Protestant canon.", answer: true, explanation: "39 books in the Old Testament and 27 in the New Testament.", type: 'true-false', difficulty: 'medium' },
    { question: "True or False: Paul wrote the book of Hebrews.", answer: false, explanation: "The author of Hebrews is not named, and its authorship remains uncertain.", type: 'true-false', difficulty: 'hard' },
    { question: "True or False: Jonah was swallowed by a great fish for three days and three nights.", answer: true, explanation: "Jonah 1:17 says the LORD prepared a great fish to swallow Jonah.", type: 'true-false', difficulty: 'easy' },
  ].map((q, index) => ({
    id: `fallback-${index + 1}`,
    options: [],
    answerText: String(q.answer),
    section: 'Fallback',
    sourceLine: null,
    questionNumber: null,
    ...q,
  }));

  categorizeQuestionsByDifficulty();
  console.log('Using fallback questions');
}

/* Game rules for carousel display */
const gameRules = [
  {
    title: "How to Play",
    description: "Roll the dice to move your piece across the board. Answer Bible questions to climb ladders and avoid snakes. The first player to reach the final tile wins!",
    icon: "🎮"
  },
  {
    title: "Rolling the Dice",
    description: "You must roll a 6 to enter the board. After that, each roll moves your piece forward. Rolling a 6 gives you an extra turn!",
    icon: "🎲"
  },
  {
    title: "Snakes & Ladders",
    description: "Landing on a snake sends you down. Landing on a ladder moves you up. Answer Bible questions to decide your fate!",
    icon: "🐍"
  },
  {
    title: "Bible Questions",
    description: "Answer questions about Bible stories, scriptures, and characters. Get it right and you climb the ladder or avoid the snake!",
    icon: "❓"
  },
  {
    title: "Winning the Game",
    description: "Be the first player to reach square 100 to win. You must land exactly on 100 or bounce back if you overshoot.",
    icon: "🏆"
  },
  {
    title: "Scripture Study",
    description: "Explore the events, stories, and teachings of the Bible as you play!",
    icon: "📖"
  },
  {
    title: "Let's Begin!",
    description: "Configure your player names and click Start Game to begin. Have fun while testing and growing your Bible knowledge!",
    icon: "✨"
  }
];

/* ============================================================================
   GAME STATE MANAGEMENT
   ============================================================================ */

let gameState = createInitialGameState();

function createInitialGameState(playerConfigs = []) {
  const defaultAvatars = [
    "assets/images/player11.png",
    "assets/images/player22.png",
    "assets/images/player11.png",
    "assets/images/player22.png",
  ];
  const players = [];
  const count = Math.min(playerConfigs.length || 2, 4);
  for (let i = 0; i < count; i++) {
    const cfg = playerConfigs[i] || {};
    const name = typeof cfg === 'string' ? cfg : cfg.name || `Player ${i + 1}`;
    const avatar = typeof cfg === 'string' ? defaultAvatars[i] : cfg.avatar || defaultAvatars[i] || defaultAvatars[0];
    const isAI = typeof cfg === 'string' ? false : cfg.isAI || false;
    players.push({
      name,
      position: 0,
      element: null,
      avatar,
      hasStarted: false,
      score: 0,
      streak: 0,
      achievements: [],
      isAI,
    });
  }
  // Ensure at least two players for legacy UI
  while (players.length < 2) {
    const i = players.length;
    const name = `Player ${i + 1}`;
    const avatar = defaultAvatars[i] || defaultAvatars[0];
    players.push({
      name,
      position: 0,
      element: null,
      avatar,
      hasStarted: false,
      score: 0,
      streak: 0,
      achievements: [],
      isAI: false,
    });
  }
  return {
    currentPlayer: 0,
    players,
    isGameOver: false,
    isQuestionActive: false,
    isRolling: false,
    questionPool: [],
    usedQuestions: [],
    difficulty: localStorage.getItem('questionDifficulty') || 'all',
    timerSeconds: Number(localStorage.getItem('questionTimer')) || 0,
  };
}

/* APP STATE (UI preferences) */
let appState = {
  theme: localStorage.getItem('theme') || 'light',
  musicEnabled: localStorage.getItem('musicEnabled') !== 'false',
  soundEnabled: localStorage.getItem('soundEnabled') !== 'false',
  showRulesOnStart: localStorage.getItem('showRulesOnStart') !== 'false',
  readAloudEnabled: localStorage.getItem('readAloudEnabled') !== 'false',
};

/* Text-to-Speech Manager */
const speechManager = {
  utterance: null,
  isSupported: 'speechSynthesis' in window,
  isSpeaking: false,
  voices: [],
  
  /* Get the best available voice from system */
  getBestVoice() {
    /* Use cached voices if available (voices may load asynchronously) */
    let voices = this.voices.length ? this.voices : window.speechSynthesis.getVoices();
    if (!voices || voices.length === 0) return null;

    /* Priority: Try to find a natural-sounding English voice */
    const preferredNames = ['Google US English', 'Microsoft Zira', 'Daniel', 'Samantha', 'Victoria', 'Karen'];
    for (let preferred of preferredNames) {
      const match = voices.find(v => v.name.includes(preferred));
      if (match) return match;
    }

    /* Fallback: Use first English voice */
    const englishVoice = voices.find(v => v.lang && v.lang.startsWith && v.lang.startsWith('en'));
    return englishVoice || voices[0];
  },

  /* Initialize voice list and listen for changes */
  init() {
    try {
      this.voices = window.speechSynthesis.getVoices() || [];
      window.speechSynthesis.onvoiceschanged = () => {
        this.voices = window.speechSynthesis.getVoices() || [];
      };
    } catch (e) {
      this.voices = [];
    }
  },
  
  speak(text) {
    if (!this.isSupported || !appState.readAloudEnabled) return;
    
    /* Cancel any ongoing speech */
    this.stop();
    
    // Minimal timeout to let the cancellation register before starting new speech
    setTimeout(() => {
      this.utterance = new SpeechSynthesisUtterance(text);
      
      /* Natural voice settings */
      this.utterance.rate = 0.9;      /* Clear but natural speed */
      this.utterance.pitch = 0.95;    /* Slightly warm and natural */
      this.utterance.volume = 1;      /* Full volume */
      
      /* Use the best available system voice */
      const voice = this.getBestVoice();
      if (voice) {
        this.utterance.voice = voice;
      }
      
      this.utterance.onstart = () => {
        this.isSpeaking = true;
        elements.readAloudBtn?.classList.add('btn-active');
      };
      
      this.utterance.onend = () => {
        this.isSpeaking = false;
        elements.readAloudBtn?.classList.remove('btn-active');
      };
      
      this.utterance.onerror = () => {
        this.isSpeaking = false;
        elements.readAloudBtn?.classList.remove('btn-active');
      };
      
      window.speechSynthesis.speak(this.utterance);
    }, 50);
  },
  
  stop() {
    window.speechSynthesis.cancel();
    this.isSpeaking = false;
    elements.readAloudBtn?.classList.remove('btn-active');
  }
};

/* ============================================================================
   DOM ELEMENTS CACHE
   ============================================================================ */

const elements = {};
let aiTurnTimer = null;

function cacheElements() {
  Object.assign(elements, {
    // Navbar
    backBtn: document.getElementById('back-btn'),
    rulesBtn: document.getElementById('rules-btn'),
    historyBtn: document.getElementById('history-btn'),
    themeBtn: document.getElementById('theme-btn'),
    musicBtn: document.getElementById('music-btn'),
    soundBtn: document.getElementById('sound-btn'),
    readAloudBtn: document.getElementById('read-aloud-btn'),

    // Game board & controls
    boardImg: document.getElementById('board-img'),
    player1: document.getElementById('player1'),
    player2: document.getElementById('player2'),
    player3: document.getElementById('player3'),
    player4: document.getElementById('player4'),
    diceValueDisplay: document.getElementById('dice-value-display'),
    currentPlayerName: document.getElementById('current-player-name'),
    // name displays for up to 4 players
    player1NameDisplay: document.getElementById('player1-name-display'),
    player2NameDisplay: document.getElementById('player2-name-display'),
    player3NameDisplay: document.getElementById('player3-name-display'),
    player4NameDisplay: document.getElementById('player4-name-display'),
    player1Card: document.querySelector('.player-card-1'),
    player2Card: document.querySelector('.player-card-2'),
    player3Card: document.querySelector('.player-card-3'),
    player4Card: document.querySelector('.player-card-4'),
    player1CardAvatar: document.getElementById('player1-card-avatar'),
    player2CardAvatar: document.getElementById('player2-card-avatar'),
    player3CardAvatar: document.getElementById('player3-card-avatar'),
    player4CardAvatar: document.getElementById('player4-card-avatar'),

    // Buttons
    rollDiceBtn: document.getElementById('roll-dice'),
    restartBtn: document.getElementById('restart'),

    // Modals
    setupModal: document.getElementById('setup-modal'),
    questionModal: document.getElementById('question-modal'),
    winnerModal: document.getElementById('winner-modal'),

    // Setup modal - Rules carousel
    rulesCarousel: document.getElementById('rules-carousel'),
    carouselSlides: document.getElementById('carousel-slides'),
    carouselIndicators: document.getElementById('carousel-indicators'),
    carouselPrev: document.getElementById('carousel-prev'),
    carouselNext: document.getElementById('carousel-next'),
    skipRules: document.getElementById('skip-rules'),
    dontShowAgain: document.getElementById('dont-show-again'),

    // Setup modal - Player setup
    playerSetup: document.getElementById('player-setup'),
    player1NameInput: document.getElementById('player1-name'),
    player2NameInput: document.getElementById('player2-name'),
    player3NameInput: document.getElementById('player3-name'),
    player4NameInput: document.getElementById('player4-name'),
    playerCountSelect: document.getElementById('player-count'),
    player3InputGroup: document.getElementById('player3-input-group'),
    player4InputGroup: document.getElementById('player4-input-group'),
    player1AvatarSelection: document.getElementById('player1-avatar-selection'),
    player2AvatarSelection: document.getElementById('player2-avatar-selection'),
    player3AvatarSelection: document.getElementById('player3-avatar-selection'),
    player4AvatarSelection: document.getElementById('player4-avatar-selection'),
    aiToggles: document.querySelectorAll('.ai-toggle'),
    startGameBtn: document.getElementById('start-game'),
    difficultySelect: document.getElementById('difficulty-select'),
    timerSelect: document.getElementById('timer-select'),

    // Question modal
    questionTitle: document.getElementById('question-title'),
    questionText: document.getElementById('question-text'),
    mcqOptions: document.getElementById('mcq-options'),
    trueBtn: document.getElementById('true-btn'),
    falseBtn: document.getElementById('false-btn'),
    questionFeedback: document.getElementById('question-feedback'),
    feedbackIcon: document.getElementById('feedback-icon'),
    feedbackMessage: document.getElementById('feedback-message'),
    feedbackExplanation: document.getElementById('feedback-explanation'),
    feedbackCrossrefs: document.getElementById('feedback-crossrefs'),
    continueBtn: document.getElementById('continue-btn'),
    questionTimer: document.getElementById('question-timer'),
    questionTimerValue: document.getElementById('question-timer-value'),

    // Winner modal
    winnerText: document.getElementById('winner-text'),
    winnerAvatar: document.getElementById('winner-avatar'),
    winnerScores: document.getElementById('winner-scores'),
    playAgainBtn: document.getElementById('play-again-btn'),

    // Resume modal
    resumeModal: document.getElementById('resume-modal'),
    resumeSummary: document.getElementById('resume-summary'),
    resumeGameBtn: document.getElementById('resume-game-btn'),
    newGameBtn: document.getElementById('new-game-btn'),

    // History modal
    historyModal: document.getElementById('history-modal'),
    historyList: document.getElementById('history-list'),
    historyEmpty: document.getElementById('history-empty'),
    closeHistoryBtn: document.getElementById('close-history'),

    // Audio
    backgroundMusic: document.getElementById('background-music'),
    questionSound: document.getElementById('question-sound'),
    snakeSound: document.getElementById('snake-sound'),
    ladderSound: document.getElementById('ladder-sound'),
    diceSound: document.getElementById('dice-sound'),
    winSound: document.getElementById('win-sound'),
  });
}

function setupAvatarSelection() {
  const mapBtnHandlers = (container, tokenElement, cardElement) => {
    if (!container) return;
    container.querySelectorAll('.avatar-option').forEach(btn => {
      btn.addEventListener('click', () => {
        const avatar = btn.dataset.avatar;
        setSelectedAvatar(container, avatar, tokenElement, cardElement);
      });
    });
  };

  mapBtnHandlers(elements.player1AvatarSelection, elements.player1, elements.player1CardAvatar);
  mapBtnHandlers(elements.player2AvatarSelection, elements.player2, elements.player2CardAvatar);
  mapBtnHandlers(elements.player3AvatarSelection, elements.player3, elements.player3CardAvatar);
  mapBtnHandlers(elements.player4AvatarSelection, elements.player4, elements.player4CardAvatar);
  syncAvatarPicker(0, getSelectedAvatar(elements.player1AvatarSelection, "assets/images/player11.png"));
  syncAvatarPicker(1, getSelectedAvatar(elements.player2AvatarSelection, "assets/images/player22.png"));
  syncAvatarPicker(2, getSelectedAvatar(elements.player3AvatarSelection, "assets/images/player11.png"));
  syncAvatarPicker(3, getSelectedAvatar(elements.player4AvatarSelection, "assets/images/player22.png"));
}

function setSelectedAvatar(container, avatar, tokenElement, cardElement) {
  if (!container || !avatar) return;

  container.querySelectorAll('.avatar-option').forEach(btn => {
    const isSelected = btn.dataset.avatar === avatar;
    btn.classList.toggle('selected', isSelected);
    btn.setAttribute('aria-pressed', String(isSelected));
  });

  if (tokenElement) tokenElement.src = avatar;
  if (cardElement) cardElement.src = avatar;
}

function getSelectedAvatar(container, fallback) {
  return container?.querySelector('.avatar-option.selected')?.dataset.avatar || fallback;
}

function applyPlayerAvatar(playerIndex, avatar) {
  const player = gameState.players[playerIndex];
  if (!player || !avatar) return;

  player.avatar = avatar;
  const token = [elements.player1, elements.player2, elements.player3, elements.player4][playerIndex];
  if (player.element) player.element.src = avatar;
  if (token) token.src = avatar;

  const cardAvatar = [
    elements.player1CardAvatar,
    elements.player2CardAvatar,
    elements.player3CardAvatar,
    elements.player4CardAvatar,
  ][playerIndex];
  if (cardAvatar) cardAvatar.src = avatar;
}

function syncAvatarPicker(playerIndex, avatar) {
  const container = [
    elements.player1AvatarSelection,
    elements.player2AvatarSelection,
    elements.player3AvatarSelection,
    elements.player4AvatarSelection,
  ][playerIndex];
  const tokenElement = [elements.player1, elements.player2, elements.player3, elements.player4][playerIndex];
  const cardElement = [
    elements.player1CardAvatar,
    elements.player2CardAvatar,
    elements.player3CardAvatar,
    elements.player4CardAvatar,
  ][playerIndex];
  setSelectedAvatar(container, avatar, tokenElement, cardElement);
}

/* ============================================================================
   UTILITY FUNCTIONS
   ============================================================================ */

function wait(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function getPlayerToken(index) {
  return [elements.player1, elements.player2, elements.player3, elements.player4][index] || null;
}

function getPlayerNameDisplay(index) {
  return [
    elements.player1NameDisplay,
    elements.player2NameDisplay,
    elements.player3NameDisplay,
    elements.player4NameDisplay,
  ][index] || null;
}

function getPlayerCard(index) {
  return [
    elements.player1Card,
    elements.player2Card,
    elements.player3Card,
    elements.player4Card,
  ][index] || null;
}

function updatePlayerSetupVisibility() {
  const count = Number(elements.playerCountSelect?.value || 2);
  if (elements.player3InputGroup) elements.player3InputGroup.hidden = count < 3;
  if (elements.player4InputGroup) elements.player4InputGroup.hidden = count < 4;
}

function getAiSetting(playerNumber) {
  return Boolean(document.querySelector(`.ai-toggle[data-player="${playerNumber}"]`)?.checked);
}

function updatePlayersUi() {
  const activeCount = gameState.players.length;
  for (let i = 0; i < 4; i++) {
    const player = gameState.players[i];
    const isActive = i < activeCount;
    const token = getPlayerToken(i);
    const card = getPlayerCard(i);
    const nameDisplay = getPlayerNameDisplay(i);

    if (token) {
      token.hidden = !isActive;
      if (isActive) {
        token.alt = `${player.name} token`;
        token.src = player.avatar;
        player.element = token;
        updatePlayerPosition(i, player.position);
      }
    }

    if (card) {
      card.hidden = !isActive;
      card.classList.toggle('current-turn', isActive && i === gameState.currentPlayer);
    }
    if (nameDisplay && isActive) {
      nameDisplay.textContent = player.isAI ? `${player.name} (AI)` : player.name;
    }
    if (isActive) {
      applyPlayerAvatar(i, player.avatar);
      updateScoreDisplay(i);
    }
  }

  elements.currentPlayerName.textContent = gameState.players[gameState.currentPlayer]?.name || "Player 1";
}

function highlightCurrentPlayerCard() {
  gameState.players.forEach((_, i) => {
    getPlayerCard(i)?.classList.toggle('current-turn', i === gameState.currentPlayer);
  });
}

function showRulesStep() {
  elements.setupModal.classList.add('modal-active');
  elements.rulesCarousel.hidden = false;
  elements.playerSetup.hidden = true;
  elements.startGameBtn.hidden = true;
  currentRuleSlide = 0;
  updateCarouselSlide(0);
}

function showPlayerSetupStep() {
  elements.setupModal.classList.add('modal-active');
  elements.rulesCarousel.hidden = true;
  elements.playerSetup.hidden = false;
  elements.startGameBtn.hidden = false;
  updatePlayerSetupVisibility();
}

/* ---------------------------------------------------------------
   IndexedDB persistence helpers (fallback to localStorage)
   --------------------------------------------------------------- */
const DB_NAME = 'BibleQuizGameDB';
const DB_VERSION = 1;
const STORE_NAME = 'games';

function openDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = e => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id', autoIncrement: true });
        store.createIndex('byDate', 'timestamp');
        store.createIndex('current', 'isCurrent');
      }
    };
    request.onsuccess = e => resolve(e.target.result);
    request.onerror = e => reject(e.target.error);
  });
}

function idbRequest(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function transactionDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

/* Note: isCurrent is stored as 1/0 because booleans are not valid IndexedDB keys */
async function deleteCurrentRecord(store) {
  const curIdx = store.index('current');
  const curCursor = await idbRequest(curIdx.openCursor(IDBKeyRange.only(1)));
  if (curCursor) {
    curCursor.delete();
  }
}

async function clearCurrentGame() {
  if (!window.indexedDB) {
    localStorage.removeItem('bibleQuizGame_current');
    return;
  }

  const db = await openDB();
  const tx = db.transaction(STORE_NAME, 'readwrite');
  const store = tx.objectStore(STORE_NAME);
  await deleteCurrentRecord(store);
  await transactionDone(tx);
}

async function persistCurrentGame(state) {
  if (!window.indexedDB) {
    localStorage.setItem('bibleQuizGame_current', JSON.stringify(state));
    return;
  }
  const db = await openDB();
  const tx = db.transaction(STORE_NAME, 'readwrite');
  const store = tx.objectStore(STORE_NAME);
  await deleteCurrentRecord(store);
  store.put({ timestamp: Date.now(), isCurrent: 1, state });
  await transactionDone(tx);
}

async function loadCurrentGame() {
  if (!window.indexedDB) {
    const raw = localStorage.getItem('bibleQuizGame_current');
    return raw ? JSON.parse(raw) : null;
  }
  const db = await openDB();
  const tx = db.transaction(STORE_NAME, 'readonly');
  const idx = tx.objectStore(STORE_NAME).index('current');
  const cursor = await idbRequest(idx.openCursor(IDBKeyRange.only(1)));
  return cursor ? cursor.value.state : null;
}

async function archiveFinishedGame(state) {
  if (!window.indexedDB) {
    // store under a different key for history – simple array in localStorage
    const hist = JSON.parse(localStorage.getItem('bibleQuizGame_history') || '[]');
    hist.unshift({ timestamp: Date.now(), state });
    localStorage.setItem('bibleQuizGame_history', JSON.stringify(hist.slice(0, 50)));
    // also clear current record
    localStorage.removeItem('bibleQuizGame_current');
    return;
  }
  const db = await openDB();
  const tx = db.transaction(STORE_NAME, 'readwrite');
  const store = tx.objectStore(STORE_NAME);
  await deleteCurrentRecord(store);
  store.put({ timestamp: Date.now(), isCurrent: 0, state });
  await transactionDone(tx);
}

async function fetchGameHistory(limit = 10) {
  if (!window.indexedDB) {
    const raw = localStorage.getItem('bibleQuizGame_history');
    if (!raw) return [];
    const all = JSON.parse(raw);
    return all.slice(0, limit);
  }
  const db = await openDB();
  const tx = db.transaction(STORE_NAME, 'readonly');
  const store = tx.objectStore(STORE_NAME);
  const allGames = await idbRequest(store.getAll());
  return allGames
    .filter(game => !game.isCurrent)
    .sort((a, b) => b.timestamp - a.timestamp)
    .slice(0, limit);
}


function playSound(audio) {
  if (!appState.soundEnabled || !audio) return;
  audio.currentTime = 0;
  audio.play().catch(() => { /* Browser may block audio */ });
}

function playMusic(audio) {
  if (!appState.musicEnabled || !audio) return;
  audio.currentTime = 0;
  audio.play().catch(() => { /* Browser may block audio */ });
}

function stopMusic(audio) {
  if (!audio) return;
  audio.pause();
  audio.currentTime = 0;
}

/* Three.js 3D Dice Simulation Setup */
let dice3D = {
  scene: null,
  camera: null,
  renderer: null,
  diceMesh: null,
  isRolling: false,
  targetRotation: { x: 0, y: 0, z: 0 },
  currentRotation: { x: 0, y: 0, z: 0 },
  animationFrameId: null,
  rollStartTime: 0,
  rollDuration: 1400,
  startRotation: { x: 0, y: 0, z: 0 },
  tumbleSpeeds: { x: 0, y: 0, z: 0 },
};

function init3DDice() {
  const container = document.getElementById('dice-canvas-container');
  if (!container) return;

  /* Three.js loads from a CDN; without it the game falls back to a plain
     numeric dice display instead of crashing during initialization. */
  if (typeof THREE === 'undefined') {
    console.warn('Three.js not available; using plain dice display');
    return;
  }

  // Clear container
  container.innerHTML = '';

  const width = container.clientWidth || 120;
  const height = container.clientHeight || 120;

  // Scene
  dice3D.scene = new THREE.Scene();

  // Camera
  dice3D.camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100);
  dice3D.camera.position.set(0, 0, 4.5);

  // Renderer
  dice3D.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  dice3D.renderer.setSize(width, height);
  dice3D.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  dice3D.renderer.shadowMap.enabled = true;
  container.appendChild(dice3D.renderer.domElement);

  // Lighting
  const ambientLight = new THREE.AmbientLight(0xffffff, 0.7);
  dice3D.scene.add(ambientLight);

  const dirLight = new THREE.DirectionalLight(0xffffff, 0.8);
  dirLight.position.set(5, 5, 5);
  dirLight.castShadow = true;
  dice3D.scene.add(dirLight);

  const dirLight2 = new THREE.DirectionalLight(0x818cf8, 0.4);
  dirLight2.position.set(-5, -5, 2);
  dice3D.scene.add(dirLight2);

  // Create Dice Materials
  const materials = [];
  for (let face = 1; face <= 6; face++) {
    materials.push(new THREE.MeshStandardMaterial({
      map: createDiceFaceTexture(face),
      roughness: 0.15,
      metalness: 0.05
    }));
  }

  // BoxGeometry
  const geometry = new THREE.BoxGeometry(1.6, 1.6, 1.6);
  dice3D.diceMesh = new THREE.Mesh(geometry, materials);
  dice3D.diceMesh.castShadow = true;
  dice3D.scene.add(dice3D.diceMesh);

  // Default rotation facing 1
  setDice3DFaceAngle(1);

  // Resize listener
  const resizeObserver = new ResizeObserver(() => {
    if (!container || !dice3D.renderer || !dice3D.camera) return;
    const w = container.clientWidth || 120;
    const h = container.clientHeight || 120;
    dice3D.camera.aspect = w / h;
    dice3D.camera.updateProjectionMatrix();
    dice3D.renderer.setSize(w, h);
  });
  resizeObserver.observe(container);

  // Start static render loop
  renderStatic();
}

function renderStatic() {
  if (!dice3D.isRolling && dice3D.renderer && dice3D.scene && dice3D.camera) {
    dice3D.renderer.render(dice3D.scene, dice3D.camera);
  }
}

// Draw the canvas texture for rounded corners and pips
function createDiceFaceTexture(faceValue) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  // Background/Face Fill with Rounded Borders
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle border shading
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 16;
  ctx.strokeRect(0, 0, 256, 256);

  // Ambient shading on edges
  const gradient = ctx.createRadialGradient(128, 128, 10, 128, 128, 180);
  gradient.addColorStop(0, 'rgba(255, 255, 255, 0)');
  gradient.addColorStop(1, 'rgba(226, 232, 240, 0.6)');
  ctx.fillStyle = gradient;
  ctx.fillRect(8, 8, 240, 240);

  // Draw Pips
  ctx.fillStyle = '#1e293b';
  const pipRadius = 22;

  const positions = {
    tl: [65, 65],
    tr: [191, 65],
    ml: [65, 128],
    mc: [128, 128],
    mr: [191, 128],
    bl: [65, 191],
    br: [191, 191]
  };

  const pipsForFace = {
    1: ['mc'],
    2: ['tl', 'br'],
    3: ['tl', 'mc', 'br'],
    4: ['tl', 'tr', 'bl', 'br'],
    5: ['tl', 'tr', 'mc', 'bl', 'br'],
    6: ['tl', 'tr', 'ml', 'mr', 'bl', 'br']
  };

  const activePips = pipsForFace[faceValue] || [];
  activePips.forEach(posKey => {
    const [x, y] = positions[posKey];
    ctx.beginPath();
    ctx.arc(x, y, pipRadius, 0, Math.PI * 2);
    ctx.fill();

    // Specular highlight on pips
    ctx.beginPath();
    ctx.fillStyle = '#ffffff';
    ctx.arc(x - 5, y - 5, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1e293b'; // restore
  });

  return new THREE.CanvasTexture(canvas);
}

// Map rolled integers to exact Euler rotations
function getEulerForFace(face) {
  // Three.js order: right, left, top, bottom, front, back
  // Front: 1, Back: 2, Right: 3, Left: 4, Top: 5, Bottom: 6
  // We match standard texture mapping
  switch (face) {
    case 1: return { x: 0, y: 0, z: 0 };
    case 2: return { x: 0, y: Math.PI, z: 0 };
    case 3: return { x: 0, y: -Math.PI / 2, z: 0 };
    case 4: return { x: 0, y: Math.PI / 2, z: 0 };
    case 5: return { x: -Math.PI / 2, y: 0, z: 0 };
    case 6: return { x: Math.PI / 2, y: 0, z: 0 };
    default: return { x: 0, y: 0, z: 0 };
  }
}

function setDice3DFaceAngle(face) {
  if (!dice3D.diceMesh) return;
  const rot = getEulerForFace(face);
  dice3D.diceMesh.rotation.set(rot.x, rot.y, rot.z);
  dice3D.currentRotation = { ...rot };
}

function animateRoll(timestamp) {
  if (!dice3D.rollStartTime) {
    dice3D.rollStartTime = timestamp;
  }

  const elapsed = timestamp - dice3D.rollStartTime;
  const progress = Math.min(elapsed / dice3D.rollDuration, 1);

  // Easing: Cubic Out for deceleration
  const t = progress;
  const easeOut = 1 - Math.pow(1 - t, 3);

  // Update rotation with tumbling effect
  if (progress < 1) {
    // Add realistic tumble rotation which decays over time
    const decay = 1 - easeOut;
    dice3D.diceMesh.rotation.x = dice3D.startRotation.x + (dice3D.targetRotation.x - dice3D.startRotation.x) * easeOut + Math.sin(t * Math.PI * 3.5) * 2.5 * decay;
    dice3D.diceMesh.rotation.y = dice3D.startRotation.y + (dice3D.targetRotation.y - dice3D.startRotation.y) * easeOut + Math.cos(t * Math.PI * 3.5) * 2.5 * decay;
    dice3D.diceMesh.rotation.z = dice3D.startRotation.z + (dice3D.targetRotation.z - dice3D.startRotation.z) * easeOut + Math.sin(t * Math.PI * 2) * 1.5 * decay;

    // Simulate jumping/tumble path by modifying Z position slightly
    dice3D.diceMesh.position.z = Math.sin(t * Math.PI) * 0.8 * decay;

    dice3D.renderer.render(dice3D.scene, dice3D.camera);
    dice3D.animationFrameId = requestAnimationFrame(animateRoll);
  } else {
    // Settle rotation exactly on target
    dice3D.diceMesh.rotation.set(dice3D.targetRotation.x, dice3D.targetRotation.y, dice3D.targetRotation.z);
    dice3D.diceMesh.position.set(0, 0, 0);
    dice3D.currentRotation = { ...dice3D.targetRotation };
    dice3D.renderer.render(dice3D.scene, dice3D.camera);
    dice3D.isRolling = false;
    cancelAnimationFrame(dice3D.animationFrameId);
  }
}

function setDiceFace(face) {
  setDice3DFaceAngle(face);
  renderStatic();
  updateDiceValueDisplay(face);
}

function updateDiceValueDisplay(face) {
  const numSpan = elements.diceValueDisplay?.querySelector('.rolled-number');
  if (numSpan) {
    numSpan.textContent = face;
  } else if (elements.diceValueDisplay) {
    elements.diceValueDisplay.textContent = face;
  }

  document.getElementById('dice-canvas-container')
    ?.setAttribute('aria-label', `Dice showing ${face}`);
}

async function rollDice(options = {}) {
  return new Promise((resolve) => {
    playSound(elements.diceSound);

    // Add rolling state to value display
    elements.diceValueDisplay?.classList.add('value-rolling');

    // Determine target face
    let randomFace = Math.floor(Math.random() * 6) + 1;
    if (options.preferredFace && Math.random() < options.preferredFaceChance) {
      randomFace = options.preferredFace;
    }

    if (!dice3D.diceMesh) {
      // Fallback if Three.js failed to load
      setTimeout(() => {
        setDiceFace(randomFace);
        elements.diceValueDisplay?.classList.remove('value-rolling');
        resolve(randomFace);
      }, 1200);
      return;
    }

    // Cancel active animations
    if (dice3D.animationFrameId) {
      cancelAnimationFrame(dice3D.animationFrameId);
    }

    // Capture starting rotation
    dice3D.startRotation = {
      x: dice3D.diceMesh.rotation.x,
      y: dice3D.diceMesh.rotation.y,
      z: dice3D.diceMesh.rotation.z
    };

    // Calculate target rotation with multiples of 2PI for spinning
    const targetEuler = getEulerForFace(randomFace);
    const spinsX = (Math.floor(Math.random() * 3) + 2) * Math.PI * 2;
    const spinsY = (Math.floor(Math.random() * 3) + 2) * Math.PI * 2;

    dice3D.targetRotation = {
      x: targetEuler.x + spinsX,
      y: targetEuler.y + spinsY,
      z: targetEuler.z
    };

    dice3D.rollStartTime = 0;
    dice3D.isRolling = true;

    // Start animation loop
    requestAnimationFrame(animateRoll);

    // Reveal the rolled number only once the dice has settled
    setTimeout(() => {
      updateDiceValueDisplay(randomFace);
      elements.diceValueDisplay?.classList.remove('value-rolling');
      resolve(randomFace);
    }, dice3D.rollDuration);
  });
}

/* ============================================================================
   THEME MANAGEMENT
   ============================================================================ */

function initializeTheme() {
  document.documentElement.setAttribute('data-theme', appState.theme);
  updateThemeButton();
}

function toggleTheme() {
  appState.theme = appState.theme === 'light' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', appState.theme);
  localStorage.setItem('theme', appState.theme);
  updateThemeButton();
}

function updateThemeButton() {
  elements.themeBtn.setAttribute('aria-label', 
    `Switch to ${appState.theme === 'light' ? 'dark' : 'light'} theme`
  );
}

/* ============================================================================
   AUDIO CONTROL MANAGEMENT
   ============================================================================ */

function toggleMusic() {
  appState.musicEnabled = !appState.musicEnabled;
  localStorage.setItem('musicEnabled', appState.musicEnabled);
  
  if (appState.musicEnabled && !gameState.isGameOver) {
    playMusic(elements.backgroundMusic);
  } else {
    stopMusic(elements.backgroundMusic);
  }
  
  updateAudioButtons();
}

function toggleSound() {
  appState.soundEnabled = !appState.soundEnabled;
  localStorage.setItem('soundEnabled', appState.soundEnabled);
  updateAudioButtons();
}

function updateAudioButtons() {
  elements.musicBtn.setAttribute('aria-label',
    `${appState.musicEnabled ? 'Mute' : 'Play'} music`
  );
  elements.soundBtn.setAttribute('aria-label',
    `${appState.soundEnabled ? 'Mute' : 'Play'} sound effects`
  );
  elements.readAloudBtn?.setAttribute('aria-label',
    `${appState.readAloudEnabled ? 'Disable' : 'Enable'} read aloud`
  );

  /* Dim toggles that are switched off so their state is visible */
  elements.musicBtn.classList.toggle('btn-muted', !appState.musicEnabled);
  elements.soundBtn.classList.toggle('btn-muted', !appState.soundEnabled);
  elements.readAloudBtn?.classList.toggle('btn-muted', !appState.readAloudEnabled);
}

function toggleReadAloud() {
  appState.readAloudEnabled = !appState.readAloudEnabled;
  localStorage.setItem('readAloudEnabled', appState.readAloudEnabled);
  updateAudioButtons();
  
  /* Stop current speech if disabling */
  if (!appState.readAloudEnabled) {
    speechManager.stop();
  }
}

/* ============================================================================
   RULES CAROUSEL SYSTEM
   ============================================================================ */

let currentRuleSlide = 0;

function initializeCarousel() {
  renderCarouselSlides();
  renderCarouselIndicators();
  updateCarouselSlide(0);
}

function renderCarouselSlides() {
  elements.carouselSlides.innerHTML = gameRules.map((rule, idx) => `
    <div class="carousel-slide" data-slide="${idx}" ${idx === 0 ? '' : 'hidden'}>
      <div class="slide-icon">${rule.icon}</div>
      <h3 class="slide-title">${rule.title}</h3>
      <p class="slide-description">${rule.description}</p>
    </div>
  `).join('');
}

function renderCarouselIndicators() {
  elements.carouselIndicators.innerHTML = gameRules.map((_, idx) => `
    <button 
      class="indicator ${idx === 0 ? 'active' : ''}" 
      data-slide="${idx}"
      aria-label="Go to rule ${idx + 1}"
    ></button>
  `).join('');
  
  document.querySelectorAll('.indicator').forEach(indicator => {
    indicator.addEventListener('click', () => {
      updateCarouselSlide(parseInt(indicator.dataset.slide));
    });
  });
}

function updateCarouselSlide(slideIndex) {
  currentRuleSlide = Math.max(0, Math.min(slideIndex, gameRules.length - 1));
  
  /* Hide all slides, show current */
  document.querySelectorAll('.carousel-slide').forEach((slide, idx) => {
    slide.hidden = idx !== currentRuleSlide;
  });
  
  /* Update indicators */
  document.querySelectorAll('.indicator').forEach((indicator, idx) => {
    indicator.classList.toggle('active', idx === currentRuleSlide);
  });
  
  /* Update navigation buttons */
  elements.carouselPrev.disabled = currentRuleSlide === 0;
  elements.carouselNext.disabled = false;
  
  /* Read aloud the current rule */
  const currentRule = gameRules[currentRuleSlide];
  const ruleText = `${currentRule.title}. ${currentRule.description}`;
  speechManager.speak(ruleText);
  
  /* If last slide, change next button to continue */
  if (currentRuleSlide === gameRules.length - 1) {
    elements.carouselNext.innerHTML = `
      <span>Continue</span>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <polyline points="9 18 15 12 9 6"></polyline>
      </svg>
    `;
  } else {
    elements.carouselNext.innerHTML = `
      <span>Next</span>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <polyline points="9 18 15 12 9 6"></polyline>
      </svg>
    `;
  }
}

function moveToCarouselEnd() {
  showPlayerSetupStep();
  focusTrap.refocusFirst();
}

/* ============================================================================
   MODAL MANAGEMENT
   ============================================================================ */

/*
 * Keeps keyboard focus inside whichever modal is open and returns it to the
 * triggering element on close, so keyboard and screen-reader users can't tab
 * out into the game board behind the dialog.
 */
const focusTrap = {
  modal: null,
  previousFocus: null,
  handler: null,

  focusable(modal) {
    const selector = 'button:not([disabled]), [href], input:not([disabled]), ' +
      'select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    return [...modal.querySelectorAll(selector)]
      .filter(el => !el.hidden && el.offsetParent !== null);
  },

  activate(modal) {
    if (!modal) return;
    this.release();
    this.modal = modal;
    this.previousFocus = document.activeElement;

    const items = this.focusable(modal);
    (items[0] || modal).focus?.();

    this.handler = (e) => {
      if (e.key !== 'Tab') return;
      const focusables = this.focusable(modal);
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', this.handler, true);
  },

  release(restoreFocus = true) {
    if (this.handler) {
      document.removeEventListener('keydown', this.handler, true);
      this.handler = null;
    }
    if (restoreFocus && typeof this.previousFocus?.focus === 'function') {
      this.previousFocus.focus();
    }
    this.modal = null;
    this.previousFocus = null;
  },

  /* Move focus to the first control without changing the saved trigger,
     e.g. when the setup modal switches from the rules step to player setup. */
  refocusFirst() {
    if (!this.modal) return;
    this.focusable(this.modal)[0]?.focus();
  },
};

function showSetupModal(forceRules = false) {
  if (forceRules || appState.showRulesOnStart) {
    showRulesStep();
  } else {
    showPlayerSetupStep();
  }
  focusTrap.activate(elements.setupModal);
}

function hideSetupModal() {
  elements.setupModal.classList.remove('modal-active');
  speechManager.stop();
  focusTrap.release();
}

function showQuestionModal(questionText) {
  elements.questionText.textContent = questionText;
  elements.questionModal.hidden = false;
  elements.questionModal.classList.add('modal-active');
  playSound(elements.questionSound);

  /* Read aloud the question */
  speechManager.speak(questionText);
  focusTrap.activate(elements.questionModal);
}

function hideQuestionModal() {
  stopQuestionTimer();
  elements.questionModal.hidden = true;
  elements.questionModal.classList.remove('modal-active');
  focusTrap.release();
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

function showWinnerModal(playerName, playerElement) {
  elements.winnerText.textContent = `${playerName} wins the game!`;
  elements.winnerAvatar.src = playerElement?.src || "";
  elements.winnerAvatar.alt = `${playerName}'s avatar`;

  /* Final scoreboard, highest score first */
  if (elements.winnerScores) {
    const rows = [...gameState.players]
      .sort((a, b) => (b.score || 0) - (a.score || 0))
      .map(p => `<div class="winner-score-row"><span>${escapeHtml(p.name)}</span><span>${p.score || 0} pts</span></div>`)
      .join('');
    elements.winnerScores.innerHTML = rows;
  }

  elements.winnerModal.hidden = false;
  elements.winnerModal.classList.add('modal-active');
  playSound(elements.winSound);
  focusTrap.activate(elements.winnerModal);
}

function hideWinnerModal() {
  elements.winnerModal.hidden = true;
  elements.winnerModal.classList.remove('modal-active');
  focusTrap.release();
}

/* ---- Game history modal ---- */

async function showHistoryModal() {
  let games = [];
  try {
    games = await fetchGameHistory(10);
  } catch (error) {
    console.warn('Unable to load game history', error);
  }

  elements.historyList.innerHTML = games.map(game => {
    const state = game.state || {};
    const players = state.players || [];
    const winner = players.find(p => p.position === 100);
    const when = new Date(game.timestamp).toLocaleString(undefined, {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
    const playerSummary = players
      .map(p => `${escapeHtml(p.name)} — ${p.score || 0} pts`)
      .join('<span class="history-sep"> · </span>');
    return `
      <li class="history-entry">
        <div class="history-entry-top">
          <span class="history-winner">🏆 ${winner ? escapeHtml(winner.name) : 'Unfinished'}</span>
          <span class="history-date">${when}</span>
        </div>
        <div class="history-players">${playerSummary}</div>
      </li>
    `;
  }).join('');

  elements.historyEmpty.hidden = games.length > 0;
  elements.historyModal.hidden = false;
  elements.historyModal.classList.add('modal-active');
  focusTrap.activate(elements.historyModal);
}

function hideHistoryModal() {
  elements.historyModal.hidden = true;
  elements.historyModal.classList.remove('modal-active');
  focusTrap.release();
}

/* ---- Resume game modal ---- */

let pendingSavedGame = null;

function showResumeModal(saved) {
  pendingSavedGame = saved;
  const summary = (saved.players || [])
    .map(p => `${p.name} (square ${p.position || 'start'})`)
    .join(', ');
  elements.resumeSummary.textContent =
    `You have a game in progress: ${summary}. Would you like to continue where you left off?`;
  elements.resumeModal.hidden = false;
  elements.resumeModal.classList.add('modal-active');
  focusTrap.activate(elements.resumeModal);
}

function hideResumeModal() {
  elements.resumeModal.hidden = true;
  elements.resumeModal.classList.remove('modal-active');
  pendingSavedGame = null;
  focusTrap.release();
}

/* Restore a previously saved game into the live game state */
function applySavedGame(saved) {
  gameState = createInitialGameState(saved.players || []);
  gameState.players.forEach((p, i) => {
    const sp = saved.players?.[i] || {};
    p.position = sp.position || 0;
    p.score = sp.score || 0;
    p.streak = sp.streak || 0;
    p.achievements = sp.achievements || [];
    p.hasStarted = p.position > 0;
    p.element = getPlayerToken(i);
  });
  gameState.currentPlayer = saved.currentPlayer ?? 0;

  // Restore the shuffled question pool (IDs only) to keep uniqueness
  if (saved.questionPool?.length) {
    const playable = questions.filter(q => q.type === 'true-false' || q.type === 'mcq');
    gameState.questionPool = saved.questionPool
      .map(id => playable.find(q => q.id === id))
      .filter(Boolean);
  }
  if (!gameState.questionPool?.length) {
    initializeQuestionPool();
  }

  gameState.players.forEach((player, idx) => syncAvatarPicker(idx, player.avatar));
  updatePlayersUi();
  setRollButtonForCurrentPlayer();
  scheduleAiTurnIfNeeded();
}

/* ============================================================================
   GAME MECHANICS
   ============================================================================ */

function getPositionCoordinates(position) {
  if (position === 0) {
    // Off board: hide below the board
    return { x: -20, y: -20 };
  }

  const zeroBasedPosition = position - 1;
  const row = Math.floor(zeroBasedPosition / BOARD_SIZE);   // 0 = bottom row
  let col = zeroBasedPosition % BOARD_SIZE;                 // 0 = left column

  /* Boustrophedon (serpentine) board: odd rows go right-to-left */
  if (row % 2 === 1) {
    col = BOARD_SIZE - 1 - col;
  }

  /*
   * Board image calibration (image is 2000x2465, grid interior spans
   * x 123-1783px, y 449-2108px). The .game-board container matches the
   * image aspect ratio exactly, so image percentages map 1:1.
   *
   * Centre of each cell (token is centred on this point via CSS transform):
   *   x = 10.3  + col * 8.3   (% of container width, measured from left)
   *   y = 17.85 + row * 6.73  (% of container height, measured from bottom)
   */
  const x = 10.3 + col * 8.3;
  const y = 17.85 + row * 6.73;

  return { x, y };
}

function updatePlayerPosition(playerIndex, position) {
  const coordinates = getPositionCoordinates(position);
  const player = gameState.players[playerIndex];
  if (player.element) {
    player.element.style.left = `${coordinates.x}%`;
    player.element.style.bottom = `${coordinates.y}%`;
  }
}



function getBoardJump(position) {
  if (snakes[position]) {
    return { type: "snake", newPosition: snakes[position] };
  }
  if (ladders[position]) {
    return { type: "ladder", newPosition: ladders[position] };
  }
  return null;
}

// ---------------------------------------------------------------------------
// QUESTION HANDLING – session‑unique question pool
// ---------------------------------------------------------------------------

// Playable questions matching the selected difficulty ('all' = no filter).
// Falls back to every playable question if the filter would empty the pool.
function getPlayableQuestions() {
  const playable = questions.filter(q => q.type === 'true-false' || q.type === 'mcq');
  const difficulty = gameState.difficulty || 'all';
  if (difficulty === 'all') return playable;
  const filtered = playable.filter(q => q.difficulty === difficulty);
  return filtered.length > 0 ? filtered : playable;
}

// Initialize a shuffled pool of questions for the current game session.
function initializeQuestionPool() {
  const pool = [...getPlayableQuestions()];
  // Shuffle using Fisher‑Yates.
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  gameState.questionPool = pool; // array of question objects
  gameState.usedQuestions = [];
}

// Retrieve the next question from the session pool, rebuilding if exhausted.
function getNextQuestion() {
  if (!gameState.questionPool || gameState.questionPool.length === 0) {
    const recent = gameState.usedQuestions.slice(-5);
    const newPool = getPlayableQuestions().filter(q => !recent.includes(q));
    for (let i = newPool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [newPool[i], newPool[j]] = [newPool[j], newPool[i]];
    }
    gameState.questionPool = newPool;
    gameState.usedQuestions = [];
  }
  const next = gameState.questionPool.shift();
  if (!next) {
    // Last-resort guard so a turn can never crash on an empty bank
    return {
      id: 'fallback-guard',
      question: "True or False: The Bible is divided into the Old and New Testaments.",
      options: [],
      answer: true,
      answerText: 'true',
      explanation: 'The Old Testament covers creation to the prophets; the New Testament covers the life of Jesus and the early church.',
      type: 'true-false',
      difficulty: 'easy',
      section: 'Fallback',
    };
  }
  gameState.usedQuestions.push(next);
  return next;
}

function getExplanationForQuestion(q) {
  if (!q) return "";
  if (q.explanation) return q.explanation;

  const idx = questions.indexOf(q);
  // Try to find a nearby Q&A question that can serve as an explanation
  // Look at idx - 1 first, then idx + 1, then search within +/- 3 range
  for (let offset of [-1, 1, -2, 2, -3, 3]) {
    const neighborIdx = idx + offset;
    if (neighborIdx >= 0 && neighborIdx < questions.length) {
      const neighbor = questions[neighborIdx];
      if (neighbor && neighbor.type === 'qa') {
        // Check if they share some keywords to be sure they are related
        const qWords = q.question.toLowerCase().split(/\W+/).filter(w => w.length > 3);
        const nWords = neighbor.question.toLowerCase().split(/\W+/).filter(w => w.length > 3);
        const common = qWords.filter(w => nWords.includes(w));
        if (common.length >= 1) {
          return neighbor.answerText;
        }
      }
    }
  }
  // Fallback: if no close match, just describe the correct statement
  if (q.answer === true) {
    return `${q.question.replace(/^True or False:\s*/i, '')} is correct.`;
  } else {
    return `The statement "${q.question.replace(/^True or False:\s*/i, '')}" is actually false.`;
  }
}

/* Sentinel passed to handleSelect when the question timer expires */
const ANSWER_TIMEOUT = Symbol('answer-timeout');
let questionTimerInterval = null;

function stopQuestionTimer() {
  clearInterval(questionTimerInterval);
  questionTimerInterval = null;
  elements.questionTimer?.classList.add('hidden');
  elements.questionTimer?.classList.remove('timer-urgent');
}

function startQuestionTimer(onTimeout) {
  stopQuestionTimer();
  const seconds = gameState.timerSeconds;
  if (!seconds || !elements.questionTimer) return;

  let remaining = seconds;
  elements.questionTimerValue.textContent = remaining;
  elements.questionTimer.classList.remove('hidden');
  questionTimerInterval = setInterval(() => {
    remaining -= 1;
    elements.questionTimerValue.textContent = Math.max(remaining, 0);
    if (remaining <= 5) {
      elements.questionTimer.classList.add('timer-urgent');
    }
    if (remaining <= 0) {
      stopQuestionTimer();
      onTimeout();
    }
  }, 1000);
}

/* Update the player's score/streak after answering and refresh the display */
function recordAnswerResult(playerIndex, isCorrect) {
  const player = gameState.players[playerIndex];
  if (!player) return;

  if (isCorrect) {
    player.streak = (player.streak || 0) + 1;
    const bonus = player.streak >= STREAK_BONUS_THRESHOLD ? STREAK_BONUS : 0;
    player.score = (player.score || 0) + POINTS_PER_CORRECT + bonus;
  } else {
    player.streak = 0;
  }
  updateScoreDisplay(playerIndex);
}

function updateScoreDisplay(playerIndex) {
  const scoreEl = document.getElementById(`player${playerIndex + 1}-score`);
  const player = gameState.players[playerIndex];
  if (!scoreEl || !player) return;

  const streakBadge = (player.streak || 0) >= STREAK_BONUS_THRESHOLD ? ` 🔥${player.streak}` : '';
  scoreEl.textContent = `${player.score || 0} pts${streakBadge}`;
}

function renderCrossRefs(question) {
  const el = elements.feedbackCrossrefs;
  if (!el) return;

  const refs = (question.crossRefs || '')
    .split(';')
    .map(ref => ref.trim())
    .filter(Boolean);

  if (refs.length === 0) {
    el.classList.add('hidden');
    el.replaceChildren();
    return;
  }

  /* Build with DOM nodes (never string concatenation) so verse text from the
     question bank can never be interpreted as markup. */
  el.replaceChildren(document.createTextNode('📖 Read more: '));
  refs.forEach((ref, index) => {
    if (index > 0) el.appendChild(document.createTextNode(' · '));
    const a = document.createElement('a');
    a.href = `https://www.biblegateway.com/passage/?search=${encodeURIComponent(ref)}&version=KJV`;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.textContent = ref;
    el.appendChild(a);
  });
  el.classList.remove('hidden');
}

function showQuestion(callback) {
  // If the current player is AI, answer automatically without UI. The AI
  // consumes a real question and its accuracy depends on the difficulty.
  const currentPlayer = gameState.players[gameState.currentPlayer];
  const aiPlayerIndex = gameState.currentPlayer;
  if (currentPlayer.isAI) {
    if (questions.length === 0) loadFallbackQuestions();
    const aiQuestion = getNextQuestion();
    const accuracy = AI_ACCURACY[aiQuestion?.difficulty] ?? 0.6;
    const autoAnswer = Math.random() < accuracy;
    setTimeout(() => {
      recordAnswerResult(aiPlayerIndex, autoAnswer);
      callback(autoAnswer);
    }, 600);
    return;
  }

  // Ensure the question bank is ready.
  if (questions.length === 0) {
    loadFallbackQuestions();
  }

  // Get a unique question for this turn.
  const nextQuestion = getNextQuestion();

  // Reset the UI to initial question state
  elements.questionFeedback.classList.add('hidden');
  elements.continueBtn.classList.add('hidden');
  elements.mcqOptions.innerHTML = '';
  
  if (nextQuestion.type === 'mcq') {
    elements.trueBtn.classList.add('hidden');
    elements.falseBtn.classList.add('hidden');
    elements.mcqOptions.classList.remove('hidden');
    
    nextQuestion.options.forEach(opt => {
      const btn = document.createElement('button');
      btn.className = 'btn-mcq-option';
      btn.textContent = `${opt.label}) ${opt.text}`;
      btn.dataset.answer = opt.label;
      elements.mcqOptions.appendChild(btn);
      
      btn.addEventListener('click', () => handleSelect(opt.label, btn));
    });
  } else {
    elements.mcqOptions.classList.add('hidden');
    elements.trueBtn.classList.remove('hidden');
    elements.falseBtn.classList.remove('hidden');
    elements.trueBtn.addEventListener('click', onTrue);
    elements.falseBtn.addEventListener('click', onFalse);
  }

  showQuestionModal(nextQuestion.question);
  gameState.isQuestionActive = true;
  startQuestionTimer(() => handleSelect(ANSWER_TIMEOUT));

  function handleSelect(answer, clickedBtn = null) {
    stopQuestionTimer();

    if (nextQuestion.type === 'mcq') {
      const buttons = elements.mcqOptions.querySelectorAll('button');
      buttons.forEach(b => {
        b.disabled = true;
        if (b.dataset.answer === nextQuestion.answer) {
          b.classList.add('correct');
        } else if (b === clickedBtn) {
          b.classList.add('incorrect');
        }
      });
    } else {
      elements.trueBtn.removeEventListener('click', onTrue);
      elements.falseBtn.removeEventListener('click', onFalse);

      // Hide True/False buttons
      elements.trueBtn.classList.add('hidden');
      elements.falseBtn.classList.add('hidden');
    }

    const timedOut = answer === ANSWER_TIMEOUT;
    const isCorrect = !timedOut && (answer === nextQuestion.answer);
    const explanation = getExplanationForQuestion(nextQuestion);
    recordAnswerResult(gameState.currentPlayer, isCorrect);

    // Set feedback content
    if (isCorrect) {
      elements.questionFeedback.classList.remove('feedback-incorrect');
      elements.questionFeedback.classList.add('feedback-correct');
      elements.feedbackIcon.textContent = "🎉";
      elements.feedbackMessage.textContent = "Correct – well done!";
    } else {
      elements.questionFeedback.classList.remove('feedback-correct');
      elements.questionFeedback.classList.add('feedback-incorrect');
      elements.feedbackIcon.textContent = timedOut ? "⏱" : "❌";
      elements.feedbackMessage.textContent = timedOut
        ? "Time's up!"
        : "Incorrect – better luck next time.";
    }

    elements.feedbackExplanation.textContent = explanation;
    renderCrossRefs(nextQuestion);
    elements.questionFeedback.classList.remove('hidden');
    elements.continueBtn.classList.remove('hidden');

    // Speak feedback and explanation
    const feedbackText = (isCorrect
      ? "Correct – well done! "
      : timedOut ? "Time's up! " : "Incorrect – better luck next time. ") + explanation;
    speechManager.speak(feedbackText);

    function onContinue() {
      elements.continueBtn.removeEventListener('click', onContinue);
      speechManager.stop();
      hideQuestionModal();
      gameState.isQuestionActive = false;
      callback(isCorrect);
    }

    elements.continueBtn.addEventListener('click', onContinue);
  }

  function onTrue() { handleSelect(true); }
  function onFalse() { handleSelect(false); }
}

function askEntryQuestion() {
  return new Promise((resolve) => {
    showQuestion(resolve);
  });
}

async function handleTurn() {
  if (gameState.isGameOver || gameState.isQuestionActive || gameState.isRolling) {
    return;
  }

  gameState.isRolling = true;
  elements.rollDiceBtn.disabled = true;

  try {
    await questionBankReady;
    if (questions.length === 0) {
      loadFallbackQuestions();
    }

    const currentPlayer = gameState.players[gameState.currentPlayer];

    /* Opening roll: must roll 6 to start */
    if (!currentPlayer.hasStarted) {
      const earnedEntryBoost = await askEntryQuestion();
      const diceValue = await rollDice(
        earnedEntryBoost
          ? { preferredFace: 6, preferredFaceChance: ENTRY_CORRECT_SIX_CHANCE }
          : {}
      );

      if (diceValue === 6) {
        currentPlayer.hasStarted = true;
        await movePlayer(1);
        /* Square 1 can be a ladder bottom; rolling a 6 also keeps the turn */
        resolveBoardJump(1, true);
      } else {
        advanceTurn();
        completeTurnInteraction();
      }
      return;
    }

    const diceValue = await rollDice();

    /* Normal move */
    let newPosition = currentPlayer.position + diceValue;

    /* Bounce back if overshoot (player bounces back from 100) */
    if (newPosition > 100) {
      newPosition = 100 - (newPosition - 100);
    }

    await movePlayer(newPosition);

    /* Check if won */
    if (newPosition === 100) {
      finalizeTurn(newPosition);
      completeTurnInteraction();
      return;
    }

    /* Rolling a 6 grants another roll */
    resolveBoardJump(newPosition, diceValue === 6);
  } catch (error) {
    console.error('Unable to complete turn', error);
    completeTurnInteraction();
  }
}

/**
 * Resolve a landing square: if it's a snake or ladder, ask a Bible question
 * to decide the outcome; otherwise finish the turn where the player landed.
 */
function resolveBoardJump(position, extraTurn) {
  const boardJump = getBoardJump(position);
  if (!boardJump) {
    finalizeTurn(position, extraTurn);
    completeTurnInteraction();
    return;
  }

  /* Show preview of destination */
  updatePlayerPosition(gameState.currentPlayer, boardJump.newPosition);

  /* Ask a Bible question to decide the player's fate */
  showQuestion((correct) => {
    let finalPosition = position;

    if (correct && boardJump.type === "ladder") {
      finalPosition = boardJump.newPosition;
      playSound(elements.ladderSound);
    }

    if (!correct && boardJump.type === "snake") {
      finalPosition = boardJump.newPosition;
      playSound(elements.snakeSound);
    }

    finalizeTurn(finalPosition, extraTurn);
    completeTurnInteraction();
  });
}

async function movePlayer(position) {
  const currentPlayer = gameState.players[gameState.currentPlayer];
  currentPlayer.position = position;
  updatePlayerPosition(gameState.currentPlayer, position);
  await wait(500);
}

function finalizeTurn(newPosition, extraTurn = false) {
  const currentPlayer = gameState.players[gameState.currentPlayer];
  currentPlayer.position = newPosition;
  updatePlayerPosition(gameState.currentPlayer, newPosition);

  if (newPosition === 100) {
    gameState.isGameOver = true;
    elements.rollDiceBtn.hidden = true;
    elements.restartBtn.hidden = false;
    showWinnerModal(currentPlayer.name, currentPlayer.element);
    // Archive completed game and clear current save
    archiveFinishedGame({
      players: gameState.players.map(p => ({
        name: p.name,
        position: p.position,
        avatar: p.avatar,
        score: p.score,
        streak: p.streak,
        achievements: p.achievements,
        isAI: p.isAI,
      })),
      currentPlayer: gameState.currentPlayer,
      timestamp: Date.now(),
    }).catch(error => {
      console.warn('Unable to archive finished game', error);
    });
    clearCurrentGame().catch(error => {
      console.warn('Unable to clear current game', error);
    });
    return;
  }

  if (!extraTurn) {
    advanceTurn();
  }

  // Persist ongoing game state after each turn
  persistCurrentGame({
    players: gameState.players.map(p => ({
      name: p.name,
      position: p.position,
      avatar: p.avatar,
      score: p.score,
      streak: p.streak,
      achievements: p.achievements,
      isAI: p.isAI,
    })),
    currentPlayer: gameState.currentPlayer,
    questionPool: gameState.questionPool?.map(q => q.id) || [],
  }).catch(error => {
    console.warn('Unable to save game', error);
  });
}

function advanceTurn() {
  gameState.currentPlayer = (gameState.currentPlayer + 1) % gameState.players.length;
  elements.currentPlayerName.textContent = gameState.players[gameState.currentPlayer].name;
  highlightCurrentPlayerCard();
  setRollButtonForCurrentPlayer();
  scheduleAiTurnIfNeeded();
}

function scheduleAiTurnIfNeeded() {
  clearTimeout(aiTurnTimer);
  const currentPlayer = gameState.players[gameState.currentPlayer];
  if (!currentPlayer?.isAI || gameState.isGameOver || gameState.isQuestionActive || gameState.isRolling) {
    return;
  }

  elements.rollDiceBtn.disabled = true;
  aiTurnTimer = setTimeout(() => {
    handleTurn();
  }, 800);
}

function setRollButtonForCurrentPlayer() {
  if (gameState.isGameOver || gameState.isQuestionActive || gameState.isRolling) {
    elements.rollDiceBtn.disabled = true;
    return;
  }

  elements.rollDiceBtn.disabled = Boolean(gameState.players[gameState.currentPlayer]?.isAI);
}

function enableRollWhenQuestionsReady() {
  elements.rollDiceBtn.disabled = true;
  questionBankReady.finally(() => {
    setRollButtonForCurrentPlayer();
    scheduleAiTurnIfNeeded();
  });
}

function completeTurnInteraction() {
  gameState.isRolling = false;

  if (!gameState.isGameOver) {
    setRollButtonForCurrentPlayer();
    scheduleAiTurnIfNeeded();
  }
}

/* ============================================================================
   GAME SETUP & INITIALIZATION
   ============================================================================ */

function startGame() {
  clearTimeout(aiTurnTimer);
  const playerCount = Number(elements.playerCountSelect?.value || 2);
  const nameInputs = [
    elements.player1NameInput,
    elements.player2NameInput,
    elements.player3NameInput,
    elements.player4NameInput,
  ];
  const avatarSelections = [
    elements.player1AvatarSelection,
    elements.player2AvatarSelection,
    elements.player3AvatarSelection,
    elements.player4AvatarSelection,
  ];
  const defaultAvatars = [
    "assets/images/player11.png",
    "assets/images/player22.png",
    "assets/images/player11.png",
    "assets/images/player22.png",
  ];
  const playerConfigs = Array.from({ length: playerCount }, (_, index) => ({
    name: nameInputs[index]?.value.trim() || `Player ${index + 1}`,
    avatar: getSelectedAvatar(avatarSelections[index], defaultAvatars[index]),
    isAI: getAiSetting(index + 1),
  }));

  /* Check if user wants to hide rules on future starts */
  if (elements.dontShowAgain.checked) {
    localStorage.setItem('showRulesOnStart', 'false');
    appState.showRulesOnStart = false;
  }

  /* Persist chosen difficulty and timer for future sessions */
  const difficulty = elements.difficultySelect?.value || 'all';
  const timerSeconds = Number(elements.timerSelect?.value) || 0;
  localStorage.setItem('questionDifficulty', difficulty);
  localStorage.setItem('questionTimer', String(timerSeconds));

  gameState = createInitialGameState(playerConfigs);
  gameState.difficulty = difficulty;
  gameState.timerSeconds = timerSeconds;
  gameState.players.forEach((player, index) => {
    player.element = getPlayerToken(index);
    player.position = 0;
    player.hasStarted = false;
  });
  initializeQuestionPool();
  updatePlayersUi();

  hideSetupModal();
  
  gameState.currentPlayer = 0;
  gameState.isGameOver = false;
  gameState.isQuestionActive = false;
  gameState.isRolling = false;

  playMusic(elements.backgroundMusic);
  enableRollWhenQuestionsReady();
}

function resetGame() {
  clearTimeout(aiTurnTimer);
  hideWinnerModal();
  const playerConfigs = gameState.players.map(p => ({
    name: p.name,
    avatar: p.avatar,
    isAI: p.isAI,
  }));
  gameState = createInitialGameState(playerConfigs);
  gameState.players.forEach((player, index) => {
    player.element = getPlayerToken(index);
    syncAvatarPicker(index, player.avatar);
  });
  initializeQuestionPool();

  setDiceFace(1);
  updatePlayersUi();
  elements.rollDiceBtn.hidden = false;
  elements.restartBtn.hidden = true;

  gameState.players.forEach((player, index) => {
    updatePlayerPosition(index, 0);
  });

  playMusic(elements.backgroundMusic);
  enableRollWhenQuestionsReady();
}

function showRulesModal() {
  showSetupModal(true);
}

/* ============================================================================
   EVENT LISTENERS & INITIALIZATION
   ============================================================================ */

document.addEventListener('DOMContentLoaded', initGame);

function initGame() {
  cacheElements();
  setupAvatarSelection();
  // Initialize speech synthesis voices early so read-aloud works when requested
  speechManager.init();
  
  /* Initialize audio source paths (if using local files) */
  if (elements.backgroundMusic) {
    const backgroundSource = document.createElement('source');
    backgroundSource.src = `${AUDIO_PATH}/background-music.mp3`;
    backgroundSource.type = 'audio/mpeg';
    elements.backgroundMusic.appendChild(backgroundSource);
  }

  // Theme, audio, and carousel setup must be ready before the startup modal opens.
  initializeTheme();
  updateAudioButtons();
  initializeCarousel();
  showSetupModal();
  
  /* Load questions and then set up the session‑unique pool. If a previously
     saved game exists, offer to resume it instead of restoring silently. */
  questionBankReady = loadQuestionsFromMarkdown()
    .then(() => {
      initializeQuestionPool();
      return loadCurrentGame();
    })
    .then(saved => {
      const hasProgress = saved?.players?.some(p => (p.position || 0) > 0);
      if (hasProgress) {
        showResumeModal(saved);
      }
    })
    .catch(err => {
      console.warn('Failed to load game state', err);
      showSetupModal();
    });
  
  // Cache player elements for visual tokens
  gameState.players[0].element = elements.player1;
  gameState.players[1].element = elements.player2;
  
  // Event Listeners - Navigation
  elements.backBtn.addEventListener('click', () => {
    window.history.back();
  });
  
  elements.rulesBtn.addEventListener('click', showRulesModal);
  elements.historyBtn?.addEventListener('click', showHistoryModal);
  elements.closeHistoryBtn?.addEventListener('click', hideHistoryModal);
  elements.themeBtn.addEventListener('click', toggleTheme);

  // Resume-game prompt
  elements.resumeGameBtn?.addEventListener('click', () => {
    const saved = pendingSavedGame;
    hideResumeModal();
    hideSetupModal();
    if (saved) {
      applySavedGame(saved);
      playMusic(elements.backgroundMusic);
    }
  });
  elements.newGameBtn?.addEventListener('click', () => {
    hideResumeModal();
    clearCurrentGame().catch(error => {
      console.warn('Unable to clear saved game', error);
    });
  });

  // Restore last-used difficulty/timer choices in the setup form
  if (elements.difficultySelect) {
    elements.difficultySelect.value = localStorage.getItem('questionDifficulty') || 'all';
  }
  if (elements.timerSelect) {
    elements.timerSelect.value = localStorage.getItem('questionTimer') || '0';
  }

  // Offline support: cache the app shell + question bank via service worker
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('service-worker.js').catch(error => {
      console.warn('Service worker registration failed', error);
    });
  }
  elements.musicBtn.addEventListener('click', toggleMusic);
  elements.soundBtn.addEventListener('click', toggleSound);
  elements.readAloudBtn?.addEventListener('click', toggleReadAloud);
  
  // Initialize 3D Dice canvas
  try {
    init3DDice();
  } catch (error) {
    console.warn('3D dice initialization failed; using plain dice display', error);
  }

  // Event Listeners - Game Controls
  elements.rollDiceBtn.addEventListener('click', handleTurn);
  
  // Make 3D Dice container clickable to roll
  const diceContainer = document.getElementById('dice-canvas-container');
  if (diceContainer) {
    diceContainer.style.cursor = 'pointer';
    diceContainer.addEventListener('click', () => {
      if (!elements.rollDiceBtn.disabled && !elements.rollDiceBtn.hidden) {
        handleTurn();
      }
    });
  }
  elements.restartBtn.addEventListener('click', resetGame);
  
  // Event Listeners - Rules Carousel
  elements.carouselPrev.addEventListener('click', () => {
    updateCarouselSlide(currentRuleSlide - 1);
  });
  
  elements.carouselNext.addEventListener('click', () => {
    if (currentRuleSlide === gameRules.length - 1) {
      moveToCarouselEnd();
    } else {
      updateCarouselSlide(currentRuleSlide + 1);
    }
  });
  
  elements.skipRules.addEventListener('click', () => {
    moveToCarouselEnd();
  });
  
  // Event Listeners - Game Setup
  elements.startGameBtn.addEventListener('click', (e) => { e.preventDefault(); startGame(); });
  elements.playerCountSelect.addEventListener('change', updatePlayerSetupVisibility);
  
  // Play again button
  elements.playAgainBtn.addEventListener('click', resetGame);
  
  // Show setup modal on start (unless user disabled it) – now handled by loadCurrentGame

}


/* Keyboard shortcuts.
   Note: the question modal must NOT close on Escape — a question has to be
   answered for the turn to resolve, otherwise the game would soft-lock. */
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    speechManager.stop();
  }
});
