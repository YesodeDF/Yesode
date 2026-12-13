const MAX_DOCUMENT_LENGTH = 1_000_000;
const MAX_FORMATTED_LENGTH = 4_000_000;
const MAX_DEPTH = 200;
const TOKEN_PATTERN = /"(?:\\.|[^"\\])*"|[{}\[\],:]|[^\s{}\[\],:"]+/g;

export class JsonDocument {
  private constructor(private readonly tokens: readonly string[]) {}

  public static create(source: string): JsonDocument {
    if (source.length > MAX_DOCUMENT_LENGTH) throw new Error('JSON exceeds the local size limit.');
    JSON.parse(source);
    const tokens = source.match(TOKEN_PATTERN) ?? [];
    let depth = 0;
    for (const token of tokens) {
      if (token === '{' || token === '[') depth += 1;
      if (token === '}' || token === ']') depth -= 1;
      if (depth > MAX_DEPTH) throw new Error('JSON nesting exceeds the local limit.');
    }
    return new JsonDocument(tokens);
  }

  public minify(): string {
    return this.tokens.join('');
  }

  public format(indentation: 2 | 4 = 2): string {
    let depth = 0;
    const newline = () => '\n' + ' '.repeat(depth * indentation);
    const output: string[] = [];
    let outputLength = 0;
    const append = (...parts: string[]) => {
      outputLength += parts.reduce((total, part) => total + part.length, 0);
      if (outputLength > MAX_FORMATTED_LENGTH) throw new Error('Formatted JSON exceeds the local output limit.');
      output.push(...parts);
    };
    for (let index = 0; index < this.tokens.length; index += 1) {
      const token = this.tokens[index];
      const previous = this.tokens[index - 1];
      const next = this.tokens[index + 1];
      if (token === '{' || token === '[') {
        append(token);
        depth += 1;
        if (next !== '}' && next !== ']') append(newline());
      } else if (token === '}' || token === ']') {
        depth -= 1;
        if (previous !== '{' && previous !== '[') append(newline());
        append(token);
      } else if (token === ',') {
        append(',', newline());
      } else if (token === ':') {
        append(': ');
      } else {
        append(token);
      }
    }
    return output.join('');
  }
}
