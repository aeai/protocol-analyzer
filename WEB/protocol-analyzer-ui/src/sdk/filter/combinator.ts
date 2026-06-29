import {
  CombinatorNode,
  FilterPredicate,
  ParseResult,
  StringToken,
  Tree,
} from "./types";
import { tokenize } from "./tokenizer";

function isCombinator<L extends { type: string }>(
  node: Tree<L>,
): node is CombinatorNode<Tree<L>> {
  return node.type === "and" || node.type === "or" || node.type === "not";
}

export function compileTree<L extends { type: string }, T>(
  node: Tree<L>,
  compileLeaf: (leaf: L) => FilterPredicate<T>,
): FilterPredicate<T> {
  if (!isCombinator(node)) {
    return compileLeaf(node);
  }
  switch (node.type) {
    case "and": {
      const children = node.children.map((c) => compileTree(c, compileLeaf));
      return (item: T) => children.every((child) => child(item));
    }
    case "or": {
      const children = node.children.map((c) => compileTree(c, compileLeaf));
      return (item: T) => children.some((child) => child(item));
    }
    case "not": {
      const child = compileTree(node.child, compileLeaf);
      return (item: T) => !child(item);
    }
    default: {
      const exhaustive: never = node;
      throw new Error(
        "Unknown combinator node type: " +
          (exhaustive as { type: string }).type,
      );
    }
  }
}

export function parseCombinator<R>(
  token: StringToken,
  parseLeaf: (token: StringToken) => ParseResult<R>,
  makeNode: (operator: string, children: R[]) => R,
): ParseResult<R> {
  if (token.value[0] === "(") {
    if (token.value[token.value.length - 1] !== ")") {
      return {
        ok: false,
        error: {
          message: "Missing closing parenthesis",
          position: token.position + token.value.length,
        },
      };
    }
    const tokens = tokenize(
      token.value.substring(1, token.value.length - 1),
      " ",
      token.position + 1,
    );

    const orSegments: R[] = [];
    let andOperands: R[] = [];

    const flushAnd = (): void => {
      if (andOperands.length === 1) {
        orSegments.push(andOperands[0]);
      } else if (andOperands.length > 1) {
        orSegments.push(makeNode("and", andOperands));
      }
      andOperands = [];
    };

    for (let index = 0; index < tokens.length; index++) {
      const lctoken = tokens[index].value.toLowerCase();
      if (lctoken === "or") {
        flushAnd();
      } else if (lctoken === "and") {
        // Explicit AND is just a separator, adjacency already implies AND.
      } else {
        const ls = parseCombinator(tokens[index], parseLeaf, makeNode);
        if (ls.ok === false) {
          return ls;
        }
        andOperands.push(ls.value);
      }
    }
    flushAnd();

    if (orSegments.length === 1) {
      return { ok: true, value: orSegments[0] };
    }
    if (orSegments.length === 0) {
      return { ok: true, value: makeNode("and", []) };
    }
    return { ok: true, value: makeNode("or", orSegments) };
  }

  if (token.value[0] === "!") {
    const ls = parseCombinator(
      { value: token.value.substring(1), position: token.position + 1 },
      parseLeaf,
      makeNode,
    );
    if (ls.ok === false) {
      return ls;
    }
    return { ok: true, value: makeNode("not", [ls.value]) };
  }

  return parseLeaf(token);
}
