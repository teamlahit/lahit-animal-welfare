const MARKDOWN_HEADING = /^#{1,6}\s+/;

function isHeading(line) {
  const value = line.trim();
  if (MARKDOWN_HEADING.test(value)) return true;
  return value.length > 1 && value.length <= 90 && /[A-Z]/.test(value) && value === value.toLocaleUpperCase();
}

function cleanHeading(line) {
  const value = line.trim().replace(MARKDOWN_HEADING, '').replace(/^#+\s*/, '');
  if (value === value.toLocaleUpperCase()) {
    const sentenceCase = value.toLocaleLowerCase();
    return sentenceCase.charAt(0).toLocaleUpperCase() + sentenceCase.slice(1);
  }
  return value;
}

export function parseRescueStory(story) {
  const lines = String(story || '').replace(/\r\n?/g, '\n').split('\n');
  const sections = [];
  let heading = '';
  let paragraphLines = [];
  let paragraphs = [];

  const flushParagraph = () => {
    const paragraph = paragraphLines.join(' ').trim();
    if (paragraph) paragraphs.push(paragraph.replace(/^[-*]\s+/, ''));
    paragraphLines = [];
  };

  const flushSection = () => {
    flushParagraph();
    if (heading || paragraphs.length) sections.push({ heading, paragraphs });
    heading = '';
    paragraphs = [];
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      flushParagraph();
      continue;
    }
    if (isHeading(line)) {
      flushSection();
      heading = cleanHeading(line);
      continue;
    }
    paragraphLines.push(line);
  }

  flushSection();
  return sections;
}

export function getRescueStoryExcerpt(story, maxLength = 250) {
  const text = parseRescueStory(story)
    .flatMap((section) => section.paragraphs)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (text.length <= maxLength) return text;
  const excerpt = text.slice(0, maxLength).replace(/\s+\S*$/, '').trim();
  return `${excerpt}…`;
}
