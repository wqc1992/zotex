import { citationCommands, splitList } from './latex';

type CitationGroup = {
  start: number;
  end: number;
  prefix: string;
  contents: string[];
};

function* citationGroups(source: string, command: string) {
  let group: CitationGroup | undefined;
  for (const match of citationCommands(source, command)) {
    const start = match.index!;
    const end = start + match[0].length;
    // Include the opening brace so command names, stars and optional notes must agree.
    const prefix = match[0].slice(0, -match[1].length - 1);
    if (group && group.prefix === prefix && /^ *$/.test(source.slice(group.end, start))) {
      group.end = end;
      group.contents.push(match[1]);
    } else {
      if (group) {
        yield group;
      }
      group = { start, end, prefix, contents: [match[1]] };
    }
  }
  if (group) {
    yield group;
  }
}

export function citationEdit(source: string, cursor: number, command: string, keys: string[]) {
  // Only literal spaces may separate the cursor from a citation. A tie goes left.
  let left = cursor;
  let right = cursor;
  while (source[left - 1] === ' ') {
    left--;
  }
  while (source[right] === ' ') {
    right++;
  }

  let nearest: CitationGroup | undefined;
  let nearestDistance = Infinity;
  for (const group of citationGroups(source, command)) {
    if (group.start > right) {
      break;
    }
    if (group.end < left) {
      continue;
    }
    const distance = Math.max(group.start - cursor, cursor - group.end, 0);
    if (distance < nearestDistance) {
      nearest = group;
      nearestDistance = distance;
    }
  }

  if (!nearest) {
    return { start: cursor, end: cursor, text: '\\' + command + '{' + keys.join(', ') + '}' };
  }
  const end = nearest.end - 1;
  const content = nearest.contents.join(',');
  const existing = splitList(content).filter(Boolean);
  const unique = new Set(existing);
  const additions = keys.filter(key => !unique.has(key));
  if (nearest.contents.length > 1 || existing.length !== unique.size || /,\s*$/.test(content)) {
    return { start: nearest.start + nearest.prefix.length, end, text: [...unique, ...additions].join(', ') };
  }
  if (!additions.length) {
    return;
  }
  const offset = end - (content.length - content.trimEnd().length);
  return { start: offset, end: offset, text: (existing.length ? ', ' : '') + additions.join(', ') };
}
