import { FilterEngine } from ".";
import { Signal } from "../Signal";

export type FilterFieldType = "num" | "time" | "text" | "bytes" | "list";

export type FilterTerm = {
  readonly name: string;
  readonly type: FilterFieldType;
  readonly example?: string;
};

export type FilterPredicate<T> = (value: T) => boolean;

export type CombinatorNode<N> =
  | { type: "and"; children: N[] }
  | { type: "or"; children: N[] }
  | { type: "not"; child: N };

export type Tree<L> =
  | L
  | { type: "and"; children: Tree<L>[] }
  | { type: "or"; children: Tree<L>[] }
  | { type: "not"; child: Tree<L> };

export type FilterPredicateLeaf<T> = {
  type: "predicate";
  predicate: FilterPredicate<T>;
};
export type FilterExpression<T> = Tree<FilterPredicateLeaf<T>>;

export type ValueLiteralAddress = {
  address: number[];
};
export type LiteralParseResult = {
  address: ValueLiteralAddress;
  token: StringToken | null;
};
export const ValueLiteralAddressEverything: ValueLiteralAddress = {
  address: [],
};
export type BytePattern = {
  values: Uint8Array;
  masks: Uint8Array;
};

export type ComparisonOp = "eq" | "gt" | "lt" | "gte" | "lte";

export type ValueLeaf =
  | {
      type: "string";
      value: string;
      address: ValueLiteralAddress;
    }
  | {
      type: "number";
      value: number;
      raw: string;
      address: ValueLiteralAddress;
      comparison: ComparisonOp;
      prefixExp?: number;
    }
  | {
      type: "bitPattern";
      pattern: BytePattern;
      raw: string;
      address: ValueLiteralAddress;
    };
export type ValueExpression = Tree<ValueLeaf>;

export type ParseResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: ParseError };

export type ParseError = {
  message: string;
  position: number;
};
export type StringToken = {
  value: string;
  position: number;
};
export interface TermFactory<T> {
  createTerm(
    category: StringToken,
    parameter: ValueExpression,
  ): FilterPredicate<T>;
}

export interface FilterModel {
  filterTerms: Array<FilterTerm>;
  currentFilter: string;
  setFilter(filterExpression: string): ParseError | null;
  onFilterChanged: Signal<void>;
}

export interface MatchingFilterModel<T> extends FilterModel {
  isMatching(value: T): boolean;
}

export abstract class ASTFilterModel<T> implements MatchingFilterModel<T> {
  public abstract filterTerms: Array<FilterTerm>;
  private ast: FilterEngine<T>;
  currentFilter: string = "";
  setFilter(filterExpression: string): ParseError | null {
    let s = this.ast.parse(filterExpression);
    this.currentFilter = filterExpression;
    this.filterChangedSource.trigger();

    if (s.ok === true) {
      return null;
    } else {
      return s.error;
    }
  }
  isMatching(value: T): boolean {
    return this.ast.isMatching(value);
  }
  private readonly filterChangedSource = Signal.create<void>();

  public get onFilterChanged(): Signal<void> {
    return this.filterChangedSource.signal;
  }

  constructor(termFactory: TermFactory<T>) {
    this.ast = new FilterEngine<T>(termFactory);
  }
}
