const MAX_DOCUMENT_LENGTH = 1_000_000;
const TOKEN_PATTERN = /"(?:\\.|[^"\\])*"|[{}\[\],:]|[^\s{}\[\],:"]+/g;

export class JsonDocument {
  private constructor(private readonly tokens: readonly string[]) {}

  public static create(source: string): JsonDocument {
    if (source.length > MAX_DOCUMENT_LENGTH) throw new Error('JSON exceeds the local size limit.');
    JSON.parse(source);
    return new JsonDocument(source.match(TOKEN_PATTERN) ?? []);
  }

  public minify(): string {
    return this.tokens.join('');
  }

  public format(indentation: 2 | 4 = 2): string {
    let depth = 0;
    const newline = () => '\n' + ' '.repeat(depth * indentation);
    const output: string[] = [];
    for (let index = 0; index < this.tokens.length; index += 1) {
      const token = this.tokens[index];
      const previous = this.tokens[index - 1];
      const next = this.tokens[index + 1];
      if (token === '{' || token === '[') {
        output.push(token);
        depth += 1;
        if (next !== '}' && next !== ']') output.push(newline());
      } else if (token === '}' || token === ']') {
        depth -= 1;
        if (previous !== '{' && previous !== '[') output.push(newline());
        output.push(token);
      } else if (token === ',') {
        output.push(',', newline());
      } else if (token === ':') {
        output.push(': ');
      } else {
        output.push(token);
      }
      if (depth > 200) throw new Error('JSON nesting exceeds the local formatting limit.');
    }
    return output.join('');
  }
}
