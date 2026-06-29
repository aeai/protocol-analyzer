import {
  FilterExpression,
  FilterPredicate,
  FilterPredicateLeaf,
  ParseResult,
  StringToken,
  TermFactory,
  ValueExpression,
  ValueLeaf,
} from "./types";
import { tokenize } from "./tokenizer";
import { parseValueExpression } from "./valueExpression";
import { compileTree, parseCombinator } from "./combinator";

export class FilterEngine<T> {
  private predicate: FilterPredicate<T>;

  public parse(text: string): ParseResult<void> {
    const cleanedText: string = text.trim();
    if (cleanedText === "") {
      this.predicate = null;
      return { ok: true, value: undefined };
    }
    let token: StringToken = { position: 0, value: `(${cleanedText})` };
    let res = this.parseImpl(token);
    if (res.ok === true) {
      this.predicate = this.compile(res.value);
      return { ok: true, value: undefined };
    } else {
      return res;
    }
  }
  private parseImpl(token: StringToken): ParseResult<FilterExpression<T>> {
    return parseCombinator(
      token,
      (t) => this.createPredicate(t),
      (operator, children) => this.createExpression(operator, children),
    );
  }
  private createExpression(
    operator: string,
    predicates: FilterExpression<T>[],
  ): FilterExpression<T> {
    switch (operator) {
      case "and":
        return { type: "and", children: [...predicates] };
      case "":
        return { type: "and", children: [...predicates] };
      case "or":
        return { type: "or", children: [...predicates] };
      case "not":
        if (predicates.length !== 1) {
          throw new Error("NOT expects exactly one operand");
        }
        return { type: "not", child: predicates[0] };
      default:
        throw new Error("Unknown filter operator: " + operator);
    }
  }
  private createPredicate(
    token: StringToken,
  ): ParseResult<FilterExpression<T>> {
    let tokens: StringToken[] = tokenize(token.value, ":", token.position);
    if (tokens.length != 2) {
      return {
        ok: false,
        error: {
          message: "Failed to tokenize token: " + token.value,
          position: token.position,
        },
      };
    }
    let pvl = parseValueExpression(tokens[1]);
    if (pvl.ok == false) {
      return pvl;
    } else {
      return {
        ok: true,
        value: {
          type: "predicate",
          predicate: this.compileValueExpression(tokens[0], pvl.value),
        },
      };
    }
  }
  private compileValueExpression(
    category: StringToken,
    expr: ValueExpression,
  ): FilterPredicate<T> {
    return compileTree<ValueLeaf, T>(expr, (leaf) =>
      this.termFactory.createTerm(category, leaf),
    );
  }

  public isMatching(obj: T): boolean {
    return this.predicate?.(obj) ?? true;
  }

  private compile(expr: FilterExpression<T>): FilterPredicate<T> {
    return compileTree<FilterPredicateLeaf<T>, T>(expr, (leaf) => leaf.predicate);
  }

  constructor(public readonly termFactory: TermFactory<T>) {}
}
