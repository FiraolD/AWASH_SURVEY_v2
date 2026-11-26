export type SqlInspection = {
  statements: string[];
  hasMultipleStatements: boolean;
  leadingKeyword: string;
  destructive: boolean;
  deleteAll: boolean;
  readOnlyViolation: string | null;
};

type Token = { kind: "word" | "symbol"; value: string };

/**
 * Splits SQL into top-level semicolon-delimited statements while respecting
 * single-quoted strings, double-quoted identifiers, dollar-quoted blocks,
 * line comments (`--`), and nested block comments (`/* ... * /`).
 */
export function splitSqlStatements(sql: string): string[] {
  const out: string[] = [];
  let start = 0;
  let i = 0;
  const n = sql.length;

  while (i < n) {
    const ch = sql[i];
    const next = sql[i + 1];

    // Line comment
    if (ch === "-" && next === "-") {
      i += 2;
      while (i < n && sql[i] !== "\n") i++;
      continue;
    }

    // Nested block comment (PostgreSQL supports nesting)
    if (ch === "/" && next === "*") {
      let depth = 1;
      i += 2;
      while (i < n && depth > 0) {
        if (sql[i] === "/" && sql[i + 1] === "*") {
          depth++;
          i += 2;
        } else if (sql[i] === "*" && sql[i + 1] === "/") {
          depth--;
          i += 2;
        } else {
          i++;
        }
      }
      continue;
    }

    // Single-quoted string literal (handles '' escape)
    if (ch === "'") {
      i++;
      while (i < n) {
        if (sql[i] === "'" && sql[i + 1] === "'") {
          i += 2;
        } else if (sql[i] === "'") {
          i++;
          break;
        } else {
          i++;
        }
      }
      continue;
    }

    // Double-quoted identifier (handles "" escape)
    if (ch === '"') {
      i++;
      while (i < n) {
        if (sql[i] === '"' && sql[i + 1] === '"') {
          i += 2;
        } else if (sql[i] === '"') {
          i++;
          break;
        } else {
          i++;
        }
      }
      continue;
    }

    // Dollar-quoted literal $tag$...$tag$
    if (ch === "$") {
      const rest = sql.slice(i);
      const tagMatch = /^\$([A-Za-z_][A-Za-z0-9_]*)?\$/.exec(rest);
      if (tagMatch) {
        const tag = tagMatch[0];
        const endIdx = sql.indexOf(tag, i + tag.length);
        if (endIdx === -1) {
          i = n;
          break;
        }
        i = endIdx + tag.length;
        continue;
      }
    }

    if (ch === ";") {
      const stmt = sql.slice(start, i).trim();
      if (stmt.length > 0 && hasExecutableTokens(stmt)) {
        out.push(stmt);
      }
      start = i + 1;
    }
    i++;
  }

  const tail = sql.slice(start).trim();
  if (tail.length > 0 && hasExecutableTokens(tail)) {
    out.push(tail);
  }
  return out;
}

function tokenizeNonLiteralSql(sql: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  const n = sql.length;

  while (i < n) {
    const ch = sql[i];
    const next = sql[i + 1];

    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    // Line comment
    if (ch === "-" && next === "-") {
      i += 2;
      while (i < n && sql[i] !== "\n") i++;
      continue;
    }

    // Block comment
    if (ch === "/" && next === "*") {
      let depth = 1;
      i += 2;
      while (i < n && depth > 0) {
        if (sql[i] === "/" && sql[i + 1] === "*") {
          depth++;
          i += 2;
        } else if (sql[i] === "*" && sql[i + 1] === "/") {
          depth--;
          i += 2;
        } else {
          i++;
        }
      }
      continue;
    }

    // Skip string literals cleanly so words inside strings never trigger false positives
    if (ch === "'") {
      i++;
      while (i < n) {
        if (sql[i] === "'" && sql[i + 1] === "'") i += 2;
        else if (sql[i] === "'") {
          i++;
          break;
        } else i++;
      }
      continue;
    }

    // Double-quoted identifier
    if (ch === '"') {
      i++;
      while (i < n) {
        if (sql[i] === '"' && sql[i + 1] === '"') i += 2;
        else if (sql[i] === '"') {
          i++;
          break;
        } else i++;
      }
      continue;
    }

    // Dollar-quoted literal
    if (ch === "$") {
      const tagMatch = /^\$([A-Za-z_][A-Za-z0-9_]*)?\$/.exec(sql.slice(i));
      if (tagMatch) {
        const tag = tagMatch[0];
        const endIdx = sql.indexOf(tag, i + tag.length);
        i = endIdx === -1 ? n : endIdx + tag.length;
        continue;
      }
    }

    if (/[A-Za-z_]/.test(ch)) {
      let j = i + 1;
      while (j < n && /[A-Za-z0-9_$]/.test(sql[j])) j++;
      tokens.push({ kind: "word", value: sql.slice(i, j).toUpperCase() });
      i = j;
      continue;
    }

    tokens.push({ kind: "symbol", value: ch });
    i++;
  }

  return tokens;
}

function hasExecutableTokens(stmt: string): boolean {
  return tokenizeNonLiteralSql(stmt).length > 0;
}

const ALLOWED_READONLY_STARTS = new Set([
  "SELECT",
  "WITH",
  "EXPLAIN",
  "SHOW",
  "VALUES",
  "TABLE",
]);

const FORBIDDEN_READONLY_KEYWORDS = new Set([
  "INSERT",
  "UPDATE",
  "DELETE",
  "MERGE",
  "DROP",
  "TRUNCATE",
  "ALTER",
  "CREATE",
  "GRANT",
  "REVOKE",
  "COPY",
  "CALL",
  "DO",
  "EXECUTE",
  "PREPARE",
  "DEALLOCATE",
  "LOCK",
  "VACUUM",
  "CLUSTER",
  "REINDEX",
  "REFRESH",
  "COMMENT",
  "SECURITY",
  "SET",
  "RESET",
  "BEGIN",
  "START",
  "COMMIT",
  "END",
  "ROLLBACK",
  "SAVEPOINT",
  "RELEASE",
  "LISTEN",
  "NOTIFY",
  "UNLISTEN",
  "DISCARD",
  "IMPORT",
  "INTO",
]);

const HAZARDOUS_READONLY_FUNCTIONS = new Set([
  "PG_SLEEP",
  "PG_TERMINATE_BACKEND",
  "PG_CANCEL_BACKEND",
  "PG_READ_FILE",
  "PG_READ_BINARY_FILE",
  "PG_LS_DIR",
  "PG_STAT_FILE",
  "PG_RELOAD_CONF",
  "PG_ROTATE_LOGFILE",
  "LO_IMPORT",
  "LO_EXPORT",
  "DBLINK",
  "DBLINK_EXEC",
  "QUERY_TO_XML",
]);

const DESTRUCTIVE_KEYWORDS = new Set(["DROP", "TRUNCATE"]);

export function inspectSql(text: string): SqlInspection {
  const statements = splitSqlStatements(text);
  const hasMultipleStatements = statements.length > 1;
  const tokens = tokenizeNonLiteralSql(text);
  const words = tokens.filter((t) => t.kind === "word").map((t) => t.value);
  const leadingKeyword = words[0] ?? "";

  let destructive = false;
  let deleteAll = false;

  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (DESTRUCTIVE_KEYWORDS.has(w)) destructive = true;
    if (w === "ALTER" && words[i + 1] === "TABLE") destructive = true;
    if (w === "DELETE" && words[i + 1] === "FROM") {
      destructive = true;
      // Check current statement tokens for WHERE
      const stmtWords = statements.length === 1 ? words : [];
      if (stmtWords.length > 0 && !stmtWords.includes("WHERE")) {
        deleteAll = true;
      }
    }
  }

  let readOnlyViolation: string | null = null;
  if (hasMultipleStatements) {
    readOnlyViolation =
      "Multiple SQL statements are not allowed. Submit one statement at a time.";
  } else if (!leadingKeyword || !ALLOWED_READONLY_STARTS.has(leadingKeyword)) {
    readOnlyViolation =
      "Read-only mode only permits a single SELECT, WITH, EXPLAIN, SHOW, TABLE, or VALUES query.";
  } else {
    for (let i = 0; i < words.length; i++) {
      const w = words[i];
      if (FORBIDDEN_READONLY_KEYWORDS.has(w)) {
        readOnlyViolation = `Keyword "${w}" is not permitted in read-only mode.`;
        break;
      }
      if (HAZARDOUS_READONLY_FUNCTIONS.has(w)) {
        readOnlyViolation = `Administrative function "${w}" is blocked in read-only mode.`;
        break;
      }
      if (w === "FOR" && (words[i + 1] === "UPDATE" || words[i + 1] === "SHARE" || words[i + 1] === "NO" || words[i + 1] === "KEY")) {
        readOnlyViolation = "Row-locking clauses (FOR UPDATE / FOR SHARE) are not permitted in read-only mode.";
        break;
      }
    }
  }

  return {
    statements,
    hasMultipleStatements,
    leadingKeyword,
    destructive,
    deleteAll,
    readOnlyViolation,
  };
}
