// Keep newlines, literals (including raw strings), comments, compound operators
// and identifier boundaries. Only whitespace between tokens is optional.
export const tokens =
  /(?:u8|[LuU])?R"([^\s()\\]{0,16})\([\s\S]*?\)\1"|(?:u8|[LuU])?(?:"(?:\\[\s\S]|[^"\\\n])*"?|'(?:\\[\s\S]|[^'\\\n])*'?)|\/\/(?:\\\n|[^\n])*|\/\*[\s\S]*?(?:\*\/|$)|[a-zA-Z_\p{L}][\w\p{L}]*|(?:\d|\.\d)(?:(?:[EePp][+-])|[\w.'])*|<=>|<<=|>>=|->\*|\.\.\.|::|##|->|\.\*|\+\+|--|&&|\|\||<<|>>|[*/%+\-<>&^|!=]=|<:|:>|<%|%>|%:|[^ \t]/gu
