import React from "react";

const KEYWORDS = new Set([
  "import", "from", "export", "default", "as", "const", "let", "var", "function",
  "async", "await", "return", "yield", "if", "else", "elif", "for", "while", "do",
  "switch", "case", "break", "continue", "try", "catch", "except", "finally",
  "throw", "raise", "with", "pass", "lambda", "def", "class", "extends", "implements",
  "interface", "type", "enum", "new", "this", "self", "super", "in", "of", "is",
  "not", "and", "or", "fn", "pub", "mod", "use", "struct", "impl", "trait", "match",
  "mut", "ref", "where", "crate", "SELECT", "FROM", "WHERE", "INSERT", "INTO",
  "UPDATE", "DELETE", "CREATE", "TABLE", "JOIN", "ON", "GROUP", "BY", "ORDER",
]);

const LITERALS = new Set([
  "true", "false", "null", "undefined", "None", "True", "False", "NaN", "Infinity",
]);

const BUILTINS = new Set([
  "string", "number", "boolean", "void", "any", "unknown", "never", "object",
  "int", "str", "float", "bool", "list", "dict", "set", "tuple", "bytes",
  "i32", "i64", "u32", "u64", "usize", "f64", "String", "Vec", "Option", "Result",
  "Promise", "Record", "Partial", "React", "console", "print", "len", "range",
]);

const TOKEN_RE =
  /(\/\/[^\n]*|#[^\n]*|\/\*[\s\S]*?\*\/|"""[\s\S]*?"""|'''[\s\S]*?'''|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`|\b\d+(?:\.\d+)?\b|@[A-Za-z_][\w.]*|\b[A-Za-z_][A-Za-z0-9_]*\b(?=\s*\()|\b[A-Za-z_][A-Za-z0-9_]*\b)/g;

/**
 * Tokenizes source code into VS Code Dark+ colored React spans while preserving
 * exact character offsets so it aligns 1:1 beneath a transparent <textarea>.
 */
export function highlightCodeTokens(code: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  let lastIdx = 0;
  let key = 0;

  TOKEN_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = TOKEN_RE.exec(code)) !== null) {
    if (match.index > lastIdx) {
      nodes.push(code.slice(lastIdx, match.index));
    }
    const token = match[0];
    let cls = "text-[var(--text)]";

    if (token.startsWith("//") || token.startsWith("#") || token.startsWith("/*")) {
      cls = "text-[var(--syn-cmt)] italic";
    } else if (
      token.startsWith('"') ||
      token.startsWith("'") ||
      token.startsWith("`")
    ) {
      cls = "text-[var(--syn-str)]";
    } else if (token.startsWith("@")) {
      cls = "text-[var(--syn-fn)]";
    } else if (/^\d/.test(token)) {
      cls = "text-[var(--syn-num)]";
    } else if (KEYWORDS.has(token)) {
      cls = "text-[var(--syn-kw)]";
    } else if (LITERALS.has(token)) {
      cls = "text-[var(--syn-lit)]";
    } else if (BUILTINS.has(token) || /^[A-Z][A-Za-z0-9_]*$/.test(token)) {
      cls = "text-[var(--syn-type)]";
    } else {
      const nextChar = code[match.index + token.length];
      if (nextChar === "(" || /^\s*\(/.test(code.slice(match.index + token.length, match.index + token.length + 6))) {
        cls = "text-[var(--syn-fn)]";
      } else {
        cls = "text-[var(--syn-ident)]";
      }
    }

    nodes.push(
      <span key={key++} className={cls}>
        {token}
      </span>,
    );
    lastIdx = match.index + token.length;
  }

  if (lastIdx < code.length) {
    nodes.push(code.slice(lastIdx));
  }
  if (code.endsWith("\n") || code.length === 0) {
    nodes.push("\n");
  }
  return nodes;
}
