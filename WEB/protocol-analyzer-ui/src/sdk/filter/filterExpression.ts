import {
  FilterExpression,
  FilterPredicate,
  ParseResult,
  StringToken,
  TermFactory,
  ValueExpression,
} from "./types";
import { tokenize } from "./tokenizer";
import { parseValueExpression } from "./valueExpression";

export class FilterEngine<T> {
  private predicate: FilterPredicate<T>;

  public parse(text: string): ParseResult<string> {
    const cleanedText: string = text.trim();
    if (cleanedText === "") {
      this.predicate = null;
      return {
        ok: true,
        value: "",
      };
    }
    let token: StringToken = { position: 0, value: `(${text})` };
    let res = this.parseImpl(token);
    if (res.ok === true) {
      this.predicate = this.compile(res.value);
      return {
        ok: true,
        value: "",
      };
    } else {
      return res;
    }
  }
  private parseImpl(token: StringToken): ParseResult<FilterExpression<T>> {
    if (token.value[0] === "(") {
      if (token.value[token.value.length - 1] != ")") {
        return {
          ok: false,
          error: {
            message: "Missing closing parenthes",
            position: token.position + token.value.length,
          },
        };
      }
      let tokens: StringToken[] = tokenize(
        token.value.substring(1, token.value.length - 1),
        " ",
        token.position + 1,
      );
      const partial: FilterExpression<T>[] = [];
      let operator: string = "";
      for (let index = 0; index < tokens.length; index++) {
        const lctoken = tokens[index].value.toLowerCase();

        if (lctoken === "and" || lctoken === "or") {
          if (partial.length != 0 && operator != "" && operator != lctoken) {
            let exp = this.createExpression(operator, partial);
            partial.length = 0;
            partial.push(exp);
          }
          operator = lctoken;
        } else {
          let ls = this.parseImpl(tokens[index]);
          if (ls.ok === false) {
            return ls;
          }
          partial.push(ls.value);
        }
      }
      return {
        ok: true,
        value: this.createExpression(operator, partial),
      };
    } else {
      let res = this.createPredicate(token);
      if (res.ok === false) {
        return res;
      } else {
        return {
          ok: true,
          value: res.value,
        };
      }
    }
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
    switch (expr.type) {
      case "number":
      case "string":
      case "bitPattern":
        return this.termFactory.createTerm(category, expr);

      case "or": {
        const children = expr.children.map((child) =>
          this.compileValueExpression(category, child),
        );

        return (item) => children.some((child) => child(item));
      }

      case "and": {
        const children = expr.children.map((child) =>
          this.compileValueExpression(category, child),
        );

        return (item) => children.every((child) => child(item));
      }

      case "not": {
        const child = this.compileValueExpression(category, expr.child);
        return (item) => !child(item);
      }
    }
  }

  public isMatching(obj: T): boolean {
    return this.predicate?.(obj) ?? true;
  }

  private compile(expr: FilterExpression<T>): FilterPredicate<T> {
    switch (expr.type) {
      case "predicate":
        return expr.predicate;

      case "and": {
        const children = expr.children.map((x) => this.compile(x));
        return (itm: T): boolean => {
          for (const child of children) {
            if (!child(itm)) {
              return false;
            }
          }
          return true;
        };
      }
      case "or": {
        const children = expr.children.map((x) => this.compile(x));
        return (itm: T): boolean => {
          for (const child of children) {
            if (child(itm)) {
              return true;
            }
          }
          return false;
        };
      }
      case "not": {
        const child = this.compile(expr.child);
        return (itm) => !child(itm);
      }
    }
  }

  constructor(public readonly termFactory: TermFactory<T>) {}
}
